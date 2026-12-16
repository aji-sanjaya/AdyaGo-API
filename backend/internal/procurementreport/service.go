package procurementreport

import (
	"database/sql"
	"fmt"
	"math"
	"strings"

	"factoryhub-go/internal/database"
)

type Service struct {
	db *database.DBInstance
}

func NewService(db *database.DBInstance) *Service {
	return &Service{db: db}
}

func (s *Service) sqlDB() *sql.DB {
	db, _ := s.db.DB.DB()
	return db
}

func statusLabel(code string) string {
	switch code {
	case "DR":
		return "Draft"
	case "IP":
		return "In Progress"
	case "CO":
		return "Completed"
	case "CL":
		return "Closed"
	case "VO":
		return "Voided"
	case "RE":
		return "Reversed"
	case "AP":
		return "Approved"
	case "IN":
		return "Invalid"
	default:
		return code
	}
}

func (s *Service) GetOptions(clientID int64) (*ReportOptions, error) {
	opts := &ReportOptions{
		CostCenters: make([]OptionItem, 0),
		Vendors:     make([]OptionItem, 0),
		Requesters:  make([]OptionItem, 0),
	}

	if rows, err := s.sqlDB().Query(`
		SELECT c_costcenter_id, COALESCE(value, '') || ' - ' || COALESCE(name, '')
		FROM c_costcenter
		WHERE ad_client_id = $1 AND isactive = 'Y'
		ORDER BY value, name
	`, clientID); err == nil {
		defer rows.Close()
		for rows.Next() {
			var it OptionItem
			if rows.Scan(&it.ID, &it.Text) == nil {
				opts.CostCenters = append(opts.CostCenters, it)
			}
		}
	}

	if rows, err := s.sqlDB().Query(`
		SELECT c_bpartner_id, name
		FROM c_bpartner
		WHERE ad_client_id = $1 AND isactive = 'Y' AND isvendor = 'Y'
		ORDER BY name
		LIMIT 1500
	`, clientID); err == nil {
		defer rows.Close()
		for rows.Next() {
			var it OptionItem
			if rows.Scan(&it.ID, &it.Text) == nil {
				opts.Vendors = append(opts.Vendors, it)
			}
		}
	}

	if rows, err := s.sqlDB().Query(`
		SELECT DISTINCT u.ad_user_id, u.name
		FROM m_requisition r
		JOIN ad_user u ON u.ad_user_id = r.ad_user_id
		WHERE r.ad_client_id = $1 AND u.isactive = 'Y'
		ORDER BY u.name
	`, clientID); err == nil {
		defer rows.Close()
		for rows.Next() {
			var it OptionItem
			if rows.Scan(&it.ID, &it.Text) == nil {
				opts.Requesters = append(opts.Requesters, it)
			}
		}
	}

	return opts, nil
}

func (s *Service) QueryReport(
	clientID int64,
	search, prStatus, poFulfillment string,
	costCenterID, vendorID, requesterID int64,
	dateStart, dateEnd string,
	page, perPage int,
	exportAll bool,
) (*ReportResponse, error) {
	if page < 1 {
		page = 1
	}
	if perPage < 1 || perPage > 200 {
		perPage = 25
	}

	baseCTE := `
		WITH pr_po AS (
			SELECT
				r.m_requisition_id AS pr_id,
				COALESCE(r.documentno, '') AS pr_documentno,
				COALESCE(TO_CHAR(r.datedoc, 'YYYY-MM-DD'), '') AS pr_date,
				COALESCE(TO_CHAR(r.daterequired, 'YYYY-MM-DD'), '') AS date_required,
				COALESCE(r.docstatus, 'DR') AS pr_status,
				COALESCE(cc.name, '') AS cost_center,
				COALESCE(r.c_costcenter_id, 0) AS cost_center_id,
				COALESCE(u.name, '') AS requester_name,
				COALESCE(r.ad_user_id, 0) AS requester_id,
				COALESCE(rl.line, 0) AS line_no,
				COALESCE(p.value, '') AS product_code,
				COALESCE(p.name, ch.name, rl.description, '') AS product_name,
				COALESCE(rl.description, '') AS description,
				COALESCE(uom.uomsymbol, uom.name, 'EA') AS uom_symbol,
				COALESCE(uom.stdprecision, 0) AS uom_precision,
				COALESCE(rl.qty, 0)::double precision AS pr_qty,
				COALESCE(o.c_order_id, 0) AS po_id,
				COALESCE(o.documentno, '') AS po_documentno,
				COALESCE(TO_CHAR(o.dateordered, 'YYYY-MM-DD'), '') AS po_date,
				COALESCE(o.docstatus, '') AS po_status,
				COALESCE(bp.c_bpartner_id, 0) AS vendor_id,
				COALESCE(bp.name, '') AS vendor_name,
				COALESCE(ol.qtyordered, 0)::double precision AS po_qty,
				COALESCE(rcpt.receipt_id, 0) AS receipt_id,
				COALESCE(rcpt.receipt_documentno, '') AS receipt_documentno,
				COALESCE(rcpt.receipt_date, '') AS receipt_date,
				COALESCE(rcpt.receipt_qty, 0)::double precision AS receipt_qty,
				r.datedoc AS sort_date,
				rl.m_requisitionline_id AS sort_line_id
			FROM m_requisition r
			JOIN m_requisitionline rl ON rl.m_requisition_id = r.m_requisition_id AND rl.isactive = 'Y'
			LEFT JOIN c_costcenter cc ON cc.c_costcenter_id = r.c_costcenter_id
			LEFT JOIN ad_user u ON u.ad_user_id = r.ad_user_id
			LEFT JOIN m_product p ON p.m_product_id = rl.m_product_id
			LEFT JOIN c_charge ch ON ch.c_charge_id = rl.c_charge_id
			LEFT JOIN c_uom uom ON uom.c_uom_id = COALESCE(rl.c_uom_id, p.c_uom_id)
			LEFT JOIN c_orderline ol ON ol.c_orderline_id = rl.c_orderline_id AND ol.isactive = 'Y'
			LEFT JOIN c_order o ON o.c_order_id = ol.c_order_id AND o.isactive = 'Y' AND o.docstatus NOT IN ('VO', 'RE')
			LEFT JOIN c_bpartner bp ON bp.c_bpartner_id = COALESCE(o.c_bpartner_id, rl.c_bpartner_id)
			LEFT JOIN LATERAL (
				SELECT
					MAX(io.m_inout_id) AS receipt_id,
					STRING_AGG(DISTINCT io.documentno, ', ' ORDER BY io.documentno) AS receipt_documentno,
					MAX(TO_CHAR(io.movementdate, 'YYYY-MM-DD')) AS receipt_date,
					COALESCE(SUM(iol.movementqty), 0) AS receipt_qty
				FROM m_inoutline iol
				JOIN m_inout io ON io.m_inout_id = iol.m_inout_id
				WHERE iol.c_orderline_id = ol.c_orderline_id
				  AND iol.isactive = 'Y'
				  AND io.isactive = 'Y'
				  AND io.issotrx = 'N'
				  AND io.docstatus NOT IN ('VO', 'RE')
			) rcpt ON ol.c_orderline_id IS NOT NULL
			WHERE r.ad_client_id = $1
			  AND r.isactive = 'Y'
		)
	`

	args := []interface{}{clientID}
	argIdx := 2
	whereClauses := []string{"1=1"}

	if search != "" {
		whereClauses = append(whereClauses, fmt.Sprintf(
			"(pr_documentno ILIKE $%d OR po_documentno ILIKE $%d OR receipt_documentno ILIKE $%d OR product_code ILIKE $%d OR product_name ILIKE $%d OR vendor_name ILIKE $%d OR cost_center ILIKE $%d)",
			argIdx, argIdx, argIdx, argIdx, argIdx, argIdx, argIdx,
		))
		args = append(args, "%"+search+"%")
		argIdx++
	}
	if prStatus != "" && strings.ToLower(prStatus) != "all" {
		whereClauses = append(whereClauses, fmt.Sprintf("pr_status = $%d", argIdx))
		args = append(args, prStatus)
		argIdx++
	}
	if costCenterID > 0 {
		whereClauses = append(whereClauses, fmt.Sprintf("cost_center_id = $%d", argIdx))
		args = append(args, costCenterID)
		argIdx++
	}
	if vendorID > 0 {
		whereClauses = append(whereClauses, fmt.Sprintf("vendor_id = $%d", argIdx))
		args = append(args, vendorID)
		argIdx++
	}
	if requesterID > 0 {
		whereClauses = append(whereClauses, fmt.Sprintf("requester_id = $%d", argIdx))
		args = append(args, requesterID)
		argIdx++
	}
	if dateStart != "" {
		whereClauses = append(whereClauses, fmt.Sprintf("sort_date::date >= $%d::date", argIdx))
		args = append(args, dateStart)
		argIdx++
	}
	if dateEnd != "" {
		whereClauses = append(whereClauses, fmt.Sprintf("sort_date::date <= $%d::date", argIdx))
		args = append(args, dateEnd)
		argIdx++
	}
	switch poFulfillment {
	case "pending":
		whereClauses = append(whereClauses, "po_id = 0")
	case "partial":
		whereClauses = append(whereClauses, "po_id > 0 AND po_qty < pr_qty")
	case "ordered":
		whereClauses = append(whereClauses, "po_id > 0 AND po_qty >= pr_qty")
	}

	whereSQL := " WHERE " + strings.Join(whereClauses, " AND ")

	// Summary KPIs for current filter
	var summary ReportSummary
	summarySQL := baseCTE + `
		SELECT
			COUNT(DISTINCT pr_id),
			COUNT(*),
			COUNT(*) FILTER (WHERE po_id > 0),
			COUNT(*) FILTER (WHERE po_id = 0),
			COALESCE(SUM(pr_qty), 0),
			COALESCE(SUM(po_qty), 0)
		FROM pr_po
	` + whereSQL

	if err := s.sqlDB().QueryRow(summarySQL, args...).Scan(
		&summary.TotalPRDocs,
		&summary.TotalPRLines,
		&summary.OrderedLines,
		&summary.PendingPOLines,
		&summary.TotalPRQty,
		&summary.TotalPOQty,
	); err != nil {
		return nil, fmt.Errorf("failed to compute procurement report summary: %w", err)
	}
	if summary.TotalPRLines > 0 {
		summary.FulfillmentRate = math.Round((float64(summary.OrderedLines)/float64(summary.TotalPRLines))*1000) / 10
	}

	limitClause := ""
	queryArgs := append([]interface{}{}, args...)
	if !exportAll {
		offset := (page - 1) * perPage
		limitClause = fmt.Sprintf(" LIMIT $%d OFFSET $%d", argIdx, argIdx+1)
		queryArgs = append(queryArgs, perPage, offset)
	} else {
		limitClause = " LIMIT 10000"
	}

	dataSQL := baseCTE + `
		SELECT
			pr_id, pr_documentno, pr_date, date_required, pr_status,
			cost_center, requester_name, line_no, product_code, product_name,
			description, uom_symbol, uom_precision, pr_qty,
			po_id, po_documentno, po_date, po_status, vendor_name, po_qty,
			receipt_id, receipt_documentno, receipt_date, receipt_qty
		FROM pr_po
	` + whereSQL + ` ORDER BY sort_date DESC, pr_documentno DESC, line_no ASC` + limitClause

	rows, err := s.sqlDB().Query(dataSQL, queryArgs...)
	if err != nil {
		return nil, fmt.Errorf("failed to query procurement report: %w", err)
	}
	defer rows.Close()

	items := make([]ReportRow, 0)
	for rows.Next() {
		var r ReportRow
		if err := rows.Scan(
			&r.PRID, &r.PRDocumentNo, &r.PRDate, &r.DateRequired, &r.PRStatus,
			&r.CostCenter, &r.RequesterName, &r.LineNo, &r.ProductCode, &r.ProductName,
			&r.Description, &r.UOMSymbol, &r.UOMPrecision, &r.PRQty,
			&r.POID, &r.PODocumentNo, &r.PODate, &r.POStatus, &r.VendorName, &r.POQty,
			&r.ReceiptID, &r.ReceiptDocumentNo, &r.ReceiptDate, &r.ReceiptQty,
		); err != nil {
			continue
		}
		r.PRStatusLabel = statusLabel(r.PRStatus)
		if r.POStatus != "" {
			r.POStatusLabel = statusLabel(r.POStatus)
		}
		out := r.PRQty - r.POQty
		if out < 0 {
			out = 0
		}
		r.OutstandingQty = out
		if r.POID == 0 || r.POQty <= 0 {
			r.FulfillmentStatus = "Pending PO"
		} else if r.POQty < r.PRQty {
			r.FulfillmentStatus = "Partially Ordered"
		} else {
			r.FulfillmentStatus = "Ordered"
		}
		items = append(items, r)
	}

	totalPages := int(math.Ceil(float64(summary.TotalPRLines) / float64(perPage)))
	if totalPages < 1 {
		totalPages = 1
	}

	return &ReportResponse{
		Data:       items,
		Total:      summary.TotalPRLines,
		Page:       page,
		PerPage:    perPage,
		TotalPages: totalPages,
		Summary:    summary,
	}, nil
}
