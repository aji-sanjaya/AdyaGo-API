package deliveryoutstanding

import (
	"database/sql"
	"errors"
	"fmt"
	"math"
	"strings"
	"time"

	"factoryhub-go/internal/database"
)

const MaxWorkingDays = 30

var ErrValidation = errors.New("validation error")

type Service struct {
	db *database.DBInstance
}

func NewService(db *database.DBInstance) *Service {
	return &Service{db: db}
}

func (s *Service) sqlDB() *sql.DB {
	sqlDB, _ := s.db.DB.DB()
	return sqlDB
}

// CountWorkingDays counts Monday–Friday days between start and end (inclusive).
func CountWorkingDays(start, end time.Time) int {
	cursor := time.Date(start.Year(), start.Month(), start.Day(), 0, 0, 0, 0, time.UTC)
	last := time.Date(end.Year(), end.Month(), end.Day(), 0, 0, 0, 0, time.UTC)
	count := 0
	for !cursor.After(last) {
		wd := cursor.Weekday()
		if wd != time.Saturday && wd != time.Sunday {
			count++
		}
		cursor = cursor.AddDate(0, 0, 1)
	}
	return count
}

func (s *Service) GetOptions(clientID int64) (*OptionsResponse, error) {
	if clientID <= 0 {
		clientID = 1000000
	}

	rows, err := s.sqlDB().Query(`
		SELECT c_bpartner_id, COALESCE(value, ''), COALESCE(name, '')
		FROM c_bpartner
		WHERE isactive = 'Y'
		  AND ad_client_id = $1
		  AND iscustomer = 'Y'
		  AND isemployee = 'N'
		ORDER BY name ASC
	`, clientID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	customers := make([]FilterOption, 0)
	for rows.Next() {
		var opt FilterOption
		if err := rows.Scan(&opt.ID, &opt.Value, &opt.Name); err == nil {
			if opt.Value != "" {
				opt.Label = fmt.Sprintf("%s - %s", opt.Value, opt.Name)
			} else {
				opt.Label = opt.Name
			}
			customers = append(customers, opt)
		}
	}

	return &OptionsResponse{
		Customers:      customers,
		MaxWorkingDays: MaxWorkingDays,
	}, nil
}

func (s *Service) QueryReport(
	clientID int64,
	bpartnerID int64,
	poReference string,
	doReference string,
	search string,
	startDateRaw string,
	endDateRaw string,
	page int,
	perPage int,
	exportAll bool,
) (*ReportResponse, error) {
	if clientID <= 0 {
		clientID = 1000000
	}

	now := time.Now()
	todayStr := now.Format("2006-01-02")
	if strings.TrimSpace(startDateRaw) == "" {
		startDateRaw = todayStr
	}
	if strings.TrimSpace(endDateRaw) == "" {
		endDateRaw = todayStr
	}

	startDate, err := time.Parse("2006-01-02", strings.TrimSpace(startDateRaw))
	if err != nil {
		return nil, fmt.Errorf("%w: invalid start_date format (expected YYYY-MM-DD)", ErrValidation)
	}
	endDate, err := time.Parse("2006-01-02", strings.TrimSpace(endDateRaw))
	if err != nil {
		return nil, fmt.Errorf("%w: invalid end_date format (expected YYYY-MM-DD)", ErrValidation)
	}

	if startDate.After(endDate) {
		return nil, fmt.Errorf("%w: Start Date cannot be greater than End Date", ErrValidation)
	}

	workingDays := CountWorkingDays(startDate, endDate)
	if workingDays > MaxWorkingDays {
		return nil, fmt.Errorf(
			"%w: Maximum date range is %d working days (excluding Saturday and Sunday). Currently selected: %d working days.",
			ErrValidation, MaxWorkingDays, workingDays,
		)
	}

	if page < 1 {
		page = 1
	}
	if perPage < 1 || perPage > 200 {
		perPage = 25
	}

	args := []any{
		clientID,
		startDate.Format("2006-01-02") + " 00:00:00",
		endDate.Format("2006-01-02") + " 23:59:59",
	}
	argIdx := 4

	var lineFilters []string
	if bpartnerID > 0 {
		lineFilters = append(lineFilters, fmt.Sprintf("AND l.c_bpartner_id = $%d", argIdx))
		args = append(args, bpartnerID)
		argIdx++
	}

	var headerFilters []string
	if po := strings.TrimSpace(poReference); po != "" {
		headerFilters = append(headerFilters, fmt.Sprintf("AND COALESCE(o.poreference, '-') ILIKE $%d", argIdx))
		args = append(args, "%"+po+"%")
		argIdx++
	}
	if do := strings.TrimSpace(doReference); do != "" {
		headerFilters = append(headerFilters, fmt.Sprintf("AND COALESCE(o.doreference, '-') ILIKE $%d", argIdx))
		args = append(args, "%"+do+"%")
		argIdx++
	}
	if q := strings.TrimSpace(search); q != "" {
		headerFilters = append(headerFilters, fmt.Sprintf(`AND (
			bp.value ILIKE $%d OR
			bp.name ILIKE $%d OR
			o.documentno ILIKE $%d OR
			COALESCE(o.poreference, '') ILIKE $%d OR
			COALESCE(o.doreference, '') ILIKE $%d OR
			p.value ILIKE $%d OR
			p.name ILIKE $%d
		)`, argIdx, argIdx, argIdx, argIdx, argIdx, argIdx, argIdx))
		args = append(args, "%"+q+"%")
		argIdx++
	}

	fullSQL := fmt.Sprintf(`
		WITH ol AS MATERIALIZED (
			SELECT
				l.c_orderline_id,
				l.c_order_id,
				l.c_bpartner_id,
				l.m_product_id,
				l.c_uom_id,
				l.line,
				l.dateordered,
				l.datepromised,
				l.qtyordered,
				l.qtydelivered,
				l.qtyordered - l.qtydelivered AS qtytodeliver
			FROM c_orderline l
			WHERE l.ad_client_id = $1
			  AND l.datepromised BETWEEN $2 AND $3
			  AND l.qtyordered > l.qtydelivered
			  %s
		),
		ia AS (
			SELECT
				il.c_orderline_id,
				il.m_product_id,
				SUM(CASE WHEN c.processed = 'N' THEN c.targetqty ELSE 0 END) AS qtyunconfirmed_raw,
				SUM(CASE WHEN c.processed = 'Y' AND i.docstatus = 'IP' THEN c.confirmedqty ELSE 0 END) AS qtyintransit_raw
			FROM m_inoutline il
			INNER JOIN m_inout i ON i.m_inout_id = il.m_inout_id AND i.c_doctype_id = 1000011
			INNER JOIN m_inoutlineconfirm c ON c.m_inoutline_id = il.m_inoutline_id
			WHERE il.c_orderline_id IN (SELECT c_orderline_id FROM ol)
			GROUP BY il.c_orderline_id, il.m_product_id
		)
		SELECT
			l.c_bpartner_id,
			COALESCE(bp.value, '') AS customer_value,
			COALESCE(bp.name, '') AS customer_name,
			COALESCE(o.documentno, '') AS documentno,
			COALESCE(o.poreference, '-') AS poreference,
			COALESCE(o.doreference, '-') AS doreference,
			COALESCE(TO_CHAR(l.dateordered, 'YYYY-MM-DD'), '') AS dateordered,
			COALESCE(TO_CHAR(l.datepromised, 'YYYY-MM-DD'), '') AS datepromised,
			COALESCE(l.line, 0) AS line,
			COALESCE(p.value, '') AS product_id,
			COALESCE(p.name, '') AS product_name,
			'' AS jo_number,
			COALESCE(l.qtyordered, 0) AS qtyordered,
			COALESCE(l.qtydelivered, 0) AS qtydelivered,
			COALESCE(u.uomsymbol, '') AS uomsymbol,
			COALESCE(
				l.qtytodeliver - COALESCE(
					NULLIF(ia.qtyunconfirmed_raw, 0),
					NULLIF(ia.qtyintransit_raw, 0),
					0
				),
				0
			) AS qtytodeliver2,
			COALESCE(ia.qtyunconfirmed_raw, 0) AS qtyunconfirmed,
			COALESCE(ia.qtyintransit_raw, 0) AS qtyintransit
		FROM ol l
		INNER JOIN c_order o ON o.c_order_id = l.c_order_id
			AND o.issotrx = 'Y'
			AND o.docstatus IN ('CO', 'CL')
		INNER JOIN c_doctype dt ON dt.c_doctype_id = o.c_doctype_id
			AND dt.docbasetype = 'SOO'
			AND dt.docsubtypeso <> 'ON'
		INNER JOIN m_product p ON p.m_product_id = l.m_product_id
		INNER JOIN c_bpartner bp ON bp.c_bpartner_id = o.c_bpartner_id
		INNER JOIN c_uom u ON u.c_uom_id = l.c_uom_id
		LEFT JOIN ia ON ia.c_orderline_id = l.c_orderline_id AND ia.m_product_id = l.m_product_id
		WHERE TRUE
		  %s
		ORDER BY bp.name ASC, l.datepromised ASC, o.documentno ASC, l.line ASC
	`, strings.Join(lineFilters, " "), strings.Join(headerFilters, " "))

	rows, err := s.sqlDB().Query(fullSQL, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	allRows := make([]OutstandingRow, 0)
	customerSet := make(map[int64]struct{})
	orderSet := make(map[string]struct{})
	summary := Summary{
		WorkingDays: workingDays,
	}

	for rows.Next() {
		var r OutstandingRow
		if err := rows.Scan(
			&r.BPartnerID,
			&r.CustomerValue,
			&r.CustomerName,
			&r.DocumentNo,
			&r.POReference,
			&r.DOReference,
			&r.DateOrdered,
			&r.DatePromised,
			&r.Line,
			&r.ProductID,
			&r.ProductName,
			&r.JONumber,
			&r.QtyOrdered,
			&r.QtyDelivered,
			&r.UoMSymbol,
			&r.QtyToDeliver,
			&r.QtyUnconfirmed,
			&r.QtyInTransit,
		); err != nil {
			return nil, err
		}
		allRows = append(allRows, r)
		customerSet[r.BPartnerID] = struct{}{}
		orderSet[r.DocumentNo] = struct{}{}
		summary.TotalQtyOrdered += r.QtyOrdered
		summary.TotalQtyDelivered += r.QtyDelivered
		summary.TotalQtyMinus += r.QtyToDeliver
		summary.TotalUnconfirmed += r.QtyUnconfirmed
		summary.TotalInTransit += r.QtyInTransit
	}

	summary.TotalLines = len(allRows)
	summary.TotalCustomers = len(customerSet)
	summary.TotalOrders = len(orderSet)

	total := len(allRows)
	var paged []OutstandingRow
	totalPages := 1

	if exportAll {
		paged = allRows
		page = 1
		perPage = total
	} else {
		totalPages = int(math.Ceil(float64(total) / float64(perPage)))
		if totalPages < 1 {
			totalPages = 1
		}
		if page > totalPages {
			page = totalPages
		}
		startIdx := (page - 1) * perPage
		endIdx := startIdx + perPage
		if startIdx >= total {
			paged = []OutstandingRow{}
		} else {
			if endIdx > total {
				endIdx = total
			}
			paged = allRows[startIdx:endIdx]
		}
	}

	return &ReportResponse{
		Summary:    summary,
		Data:       paged,
		Total:      total,
		Page:       page,
		PerPage:    perPage,
		TotalPages: totalPages,
		StartDate:  startDate.Format("2006-01-02"),
		EndDate:    endDate.Format("2006-01-02"),
	}, nil
}
