package customerrecapshipment

import (
	"database/sql"
	"errors"
	"fmt"
	"math"
	"strings"
	"time"

	"factoryhub-go/internal/database"
)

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

// latestEndDate mirrors Carbon::parse(startDate)->addMonthNoOverflow()->subDay().
func latestEndDate(start time.Time) time.Time {
	year, month, day := start.Date()
	nextMonth := month + 1
	nextYear := year
	if nextMonth > 12 {
		nextMonth = 1
		nextYear++
	}
	// Clamp day to last day of nextMonth (addMonthNoOverflow)
	lastOfNext := time.Date(nextYear, nextMonth+1, 0, 0, 0, 0, 0, time.UTC).Day()
	if day > lastOfNext {
		day = lastOfNext
	}
	return time.Date(nextYear, nextMonth, day, 0, 0, 0, 0, time.UTC).AddDate(0, 0, -1)
}

func (s *Service) GetOptions(clientID int64) (*OptionsResponse, error) {
	if clientID <= 0 {
		clientID = 1000000
	}

	whRows, err := s.sqlDB().Query(`
		SELECT m_warehouse_id, COALESCE(name, '')
		FROM m_warehouse
		WHERE ad_client_id = $1
		  AND (isactive = 'Y' OR LOWER(name) LIKE '%material penunjang%')
		ORDER BY CASE WHEN isactive = 'Y' THEN 0 ELSE 1 END, m_warehouse_id ASC
	`, clientID)
	if err != nil {
		return nil, err
	}
	defer whRows.Close()

	warehouses := make([]FilterOption, 0)
	for whRows.Next() {
		var opt FilterOption
		if err := whRows.Scan(&opt.ID, &opt.Name); err == nil {
			opt.Label = opt.Name
			warehouses = append(warehouses, opt)
		}
	}

	var defaultWarehouseID int64
	if len(warehouses) > 0 {
		defaultWarehouseID = warehouses[0].ID
	}

	custRows, err := s.sqlDB().Query(`
		SELECT c_bpartner_id, COALESCE(value, ''), COALESCE(name, '')
		FROM c_bpartner
		WHERE isactive = 'Y'
		  AND ad_client_id = $1
		  AND iscustomer = 'Y'
		ORDER BY c_bpartner_id ASC
	`, clientID)
	if err != nil {
		return nil, err
	}
	defer custRows.Close()

	customers := make([]FilterOption, 0)
	for custRows.Next() {
		var opt FilterOption
		if err := custRows.Scan(&opt.ID, &opt.Value, &opt.Name); err == nil {
			if opt.Value != "" {
				opt.Label = fmt.Sprintf("%s - %s", opt.Value, opt.Name)
			} else {
				opt.Label = opt.Name
			}
			customers = append(customers, opt)
		}
	}

	docStatuses := []StatusOption{
		{ID: "CO", Label: "Completed (CO)"},
		{ID: "CL", Label: "Closed (CL)"},
		{ID: "DR", Label: "Drafted (DR)"},
		{ID: "IN", Label: "Inactive (IN)"},
		{ID: "IP", Label: "In Progress (IP)"},
		{ID: "RE", Label: "Reversed (RE)"},
		{ID: "VO", Label: "Voided (VO)"},
	}

	return &OptionsResponse{
		Warehouses:         warehouses,
		DefaultWarehouseID: defaultWarehouseID,
		Customers:          customers,
		DocStatuses:        docStatuses,
		DefaultDocStatus:   "CO",
	}, nil
}

func (s *Service) QueryReport(
	clientID int64,
	warehouseID int64,
	bpartnerIDs []int64,
	soNumber string,
	doReference string,
	locatorValue string,
	docStatus string,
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

	// Default to first active warehouse if omitted
	if warehouseID <= 0 {
		_ = s.sqlDB().QueryRow(`
			SELECT m_warehouse_id
			FROM m_warehouse
			WHERE ad_client_id = $1
			  AND (isactive = 'Y' OR LOWER(name) LIKE '%material penunjang%')
			ORDER BY CASE WHEN isactive = 'Y' THEN 0 ELSE 1 END, m_warehouse_id ASC
			LIMIT 1
		`, clientID).Scan(&warehouseID)
	}
	if warehouseID <= 0 {
		return nil, fmt.Errorf("%w: Warehouse is required (select 1 warehouse)", ErrValidation)
	}

	todayStr := time.Now().Format("2006-01-02")
	if strings.TrimSpace(startDateRaw) == "" {
		startDateRaw = todayStr
	}
	if strings.TrimSpace(endDateRaw) == "" {
		endDateRaw = todayStr
	}

	startDate, err := time.Parse("2006-01-02", strings.TrimSpace(startDateRaw))
	if err != nil {
		return nil, fmt.Errorf("%w: Invalid start_date format (expected YYYY-MM-DD)", ErrValidation)
	}
	endDate, err := time.Parse("2006-01-02", strings.TrimSpace(endDateRaw))
	if err != nil {
		return nil, fmt.Errorf("%w: Invalid end_date format (expected YYYY-MM-DD)", ErrValidation)
	}

	if endDate.Before(startDate) {
		return nil, fmt.Errorf("%w: End Date cannot be earlier than Start Date", ErrValidation)
	}
	if endDate.After(latestEndDate(startDate)) {
		return nil, fmt.Errorf("%w: Maximum date range is 1 month", ErrValidation)
	}

	endExclusive := endDate.AddDate(0, 0, 1)

	if page < 1 {
		page = 1
	}
	if perPage < 1 || perPage > 200 {
		perPage = 25
	}

	args := []any{
		clientID,
		warehouseID,
		startDate.Format("2006-01-02") + " 00:00:00",
		endExclusive.Format("2006-01-02") + " 00:00:00",
	}
	argIdx := 5

	var filters []string

	if len(bpartnerIDs) > 0 {
		placeholders := make([]string, len(bpartnerIDs))
		for i, id := range bpartnerIDs {
			placeholders[i] = fmt.Sprintf("$%d", argIdx)
			args = append(args, id)
			argIdx++
		}
		filters = append(filters, fmt.Sprintf("AND r.c_bpartner_id IN (%s)", strings.Join(placeholders, ",")))
	}

	if so := strings.TrimSpace(soNumber); so != "" {
		filters = append(filters, fmt.Sprintf("AND o.documentno ILIKE $%d", argIdx))
		args = append(args, "%"+so+"%")
		argIdx++
	}

	if doRef := strings.TrimSpace(doReference); doRef != "" {
		filters = append(filters, fmt.Sprintf("AND (io.doreference ILIKE $%d OR o.doreference ILIKE $%d)", argIdx, argIdx))
		args = append(args, "%"+doRef+"%")
		argIdx++
	}

	if loc := strings.TrimSpace(locatorValue); loc != "" {
		filters = append(filters, fmt.Sprintf("AND r.locatorvalue ILIKE $%d", argIdx))
		args = append(args, "%"+loc+"%")
		argIdx++
	}

	ds := strings.TrimSpace(strings.ToUpper(docStatus))
	if ds != "" && ds != "ALL" {
		validStatuses := map[string]bool{"CO": true, "CL": true, "DR": true, "IN": true, "IP": true, "RE": true, "VO": true}
		if !validStatuses[ds] {
			return nil, fmt.Errorf("%w: Invalid document status", ErrValidation)
		}
		filters = append(filters, fmt.Sprintf("AND r.docstatus = $%d", argIdx))
		args = append(args, ds)
		argIdx++
	}

	if q := strings.TrimSpace(search); q != "" {
		filters = append(filters, fmt.Sprintf(`AND (
			r.documentno ILIKE $%d OR
			COALESCE(o.documentno, '') ILIKE $%d OR
			COALESCE(o.poreference, '') ILIKE $%d OR
			COALESCE(io.doreference, o.doreference, '') ILIKE $%d OR
			COALESCE(bp.value, '') ILIKE $%d OR
			COALESCE(bp.name, '') ILIKE $%d OR
			COALESCE(p.value, '') ILIKE $%d OR
			COALESCE(p.name, '') ILIKE $%d OR
			COALESCE(r.locatorvalue, '') ILIKE $%d
		)`, argIdx, argIdx, argIdx, argIdx, argIdx, argIdx, argIdx, argIdx, argIdx))
		args = append(args, "%"+q+"%")
		argIdx++
	}

	query := fmt.Sprintf(`
		SELECT
			COALESCE(r.documentno, '') AS documentno,
			COALESCE(r.line, 0) AS line,
			COALESCE(TO_CHAR(r.movementdate, 'YYYY-MM-DD'), '') AS movementdate,
			COALESCE(r.docstatus, '') AS docstatus,
			COALESCE(r.movementtype, '') AS movementtype,
			COALESCE(o.documentno, '-') AS order_no,
			COALESCE(o.poreference, '') AS po_reference,
			COALESCE(NULLIF(io.doreference, ''), o.doreference, '-') AS do_reference,
			COALESCE(w.name, '') AS warehouse_name,
			COALESCE(bp.value, '') AS customer_value,
			COALESCE(bp.name, '') AS customer_name,
			COALESCE(p.value, '') AS product_code,
			COALESCE(p.name, '') AS product_name,
			COALESCE(r.description, '') AS line_description,
			COALESCE(r.movementqty, 0) AS movementqty,
			COALESCE(r.priceactual, 0) AS priceactual,
			COALESCE(u.uomsymbol, '') AS uomsymbol,
			COALESCE(r.locatorvalue, '') AS locatorvalue
		FROM rv_inoutdetails r
		LEFT JOIN m_inout io ON r.m_inout_id = io.m_inout_id
		LEFT JOIN c_bpartner bp ON r.c_bpartner_id = bp.c_bpartner_id
		LEFT JOIN m_product p ON r.m_product_id = p.m_product_id
		LEFT JOIN m_warehouse w ON r.m_warehouse_id = w.m_warehouse_id
		LEFT JOIN c_uom u ON r.c_uom_id = u.c_uom_id
		LEFT JOIN c_order o ON r.c_order_id = o.c_order_id
		WHERE r.issotrx = 'Y'
		  AND r.ad_client_id = $1
		  AND r.m_warehouse_id = $2
		  AND r.movementdate >= $3
		  AND r.movementdate < $4
		  %s
		ORDER BY r.movementdate DESC, r.documentno ASC, r.line ASC
	`, strings.Join(filters, " "))

	rows, err := s.sqlDB().Query(query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	allRows := make([]ShipmentDetailRow, 0)
	shipmentSet := make(map[string]struct{})
	customerSet := make(map[string]struct{})
	var summary Summary

	for rows.Next() {
		var r ShipmentDetailRow
		if err := rows.Scan(
			&r.DocumentNo,
			&r.Line,
			&r.MovementDate,
			&r.DocStatus,
			&r.MovementType,
			&r.OrderNo,
			&r.POReference,
			&r.DOReference,
			&r.WarehouseName,
			&r.CustomerValue,
			&r.CustomerName,
			&r.ProductCode,
			&r.ProductName,
			&r.LineDescription,
			&r.MovementQty,
			&r.PriceActual,
			&r.UoMSymbol,
			&r.LocatorValue,
		); err != nil {
			return nil, err
		}
		allRows = append(allRows, r)
		shipmentSet[r.DocumentNo] = struct{}{}
		if r.CustomerName != "" {
			customerSet[r.CustomerName] = struct{}{}
		}
		summary.TotalQty += r.MovementQty
		summary.TotalAmount += r.MovementQty * r.PriceActual
	}

	summary.TotalLines = len(allRows)
	summary.TotalShipments = len(shipmentSet)
	summary.TotalCustomers = len(customerSet)

	total := len(allRows)
	var paged []ShipmentDetailRow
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
			paged = []ShipmentDetailRow{}
		} else {
			if endIdx > total {
				endIdx = total
			}
			paged = allRows[startIdx:endIdx]
		}
	}

	return &ReportResponse{
		Summary:     summary,
		Data:        paged,
		Total:       total,
		Page:        page,
		PerPage:     perPage,
		TotalPages:  totalPages,
		StartDate:   startDate.Format("2006-01-02"),
		EndDate:     endDate.Format("2006-01-02"),
		WarehouseID: warehouseID,
	}, nil
}
