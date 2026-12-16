package receiptreport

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
		Vendors:    make([]OptionItem, 0),
		Warehouses: make([]OptionItem, 0),
		Creators:   make([]OptionItem, 0),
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
		SELECT m_warehouse_id, name
		FROM m_warehouse
		WHERE ad_client_id = $1 AND isactive = 'Y'
		ORDER BY name
	`, clientID); err == nil {
		defer rows.Close()
		for rows.Next() {
			var it OptionItem
			if rows.Scan(&it.ID, &it.Text) == nil {
				opts.Warehouses = append(opts.Warehouses, it)
			}
		}
	}

	if rows, err := s.sqlDB().Query(`
		SELECT DISTINCT u.ad_user_id, u.name
		FROM m_inout io
		JOIN ad_user u ON u.ad_user_id = io.createdby
		WHERE io.ad_client_id = $1 AND io.issotrx = 'N' AND u.isactive = 'Y'
		ORDER BY u.name
	`, clientID); err == nil {
		defer rows.Close()
		for rows.Next() {
			var it OptionItem
			if rows.Scan(&it.ID, &it.Text) == nil {
				opts.Creators = append(opts.Creators, it)
			}
		}
	}

	return opts, nil
}

func (s *Service) QueryReport(
	clientID int64,
	search, receiptStatus string,
	vendorID, warehouseID, creatorID int64,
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
		WITH gr_data AS (
			SELECT
				io.m_inout_id AS receipt_id,
				COALESCE(io.documentno, '') AS receipt_documentno,
				COALESCE(TO_CHAR(io.movementdate, 'YYYY-MM-DD'), '') AS movement_date,
				COALESCE(io.docstatus, 'DR') AS receipt_status,
				COALESCE(io.poreference, '') AS po_reference,
				COALESCE(io.c_bpartner_id, 0) AS vendor_id,
				COALESCE(bp.name, '') AS vendor_name,
				COALESCE(io.m_warehouse_id, 0) AS warehouse_id,
				COALESCE(w.name, '') AS warehouse_name,
				COALESCE(io.createdby, 0) AS creator_id,
				COALESCE(u.name, '') AS creator_name,
				COALESCE(iol.line, 0) AS line_no,
				COALESCE(p.value, '') AS product_code,
				COALESCE(p.name, ch.name, iol.description, '') AS product_name,
				COALESCE(uom.uomsymbol, uom.name, 'EA') AS uom_symbol,
				COALESCE(uom.stdprecision, 0) AS uom_precision,
				COALESCE(iol.movementqty, 0)::double precision AS receipt_qty,
				COALESCE(o.c_order_id, 0) AS po_id,
				COALESCE(o.documentno, '') AS po_documentno,
				COALESCE(ol.qtyordered, 0)::double precision AS po_qty,
				COALESCE(inv.invoice_id, 0) AS invoice_id,
				COALESCE(inv.invoice_documentno, '') AS invoice_documentno,
				COALESCE(inv.invoice_qty, 0)::double precision AS invoice_qty,
				io.movementdate AS sort_date
			FROM m_inout io
			JOIN m_inoutline iol ON iol.m_inout_id = io.m_inout_id AND iol.isactive = 'Y'
			LEFT JOIN c_bpartner bp ON bp.c_bpartner_id = io.c_bpartner_id
			LEFT JOIN m_warehouse w ON w.m_warehouse_id = io.m_warehouse_id
			LEFT JOIN ad_user u ON u.ad_user_id = io.createdby
			LEFT JOIN m_product p ON p.m_product_id = iol.m_product_id
			LEFT JOIN c_charge ch ON ch.c_charge_id = iol.c_charge_id
			LEFT JOIN c_uom uom ON uom.c_uom_id = COALESCE(iol.c_uom_id, p.c_uom_id)
			LEFT JOIN c_orderline ol ON ol.c_orderline_id = iol.c_orderline_id AND ol.isactive = 'Y'
			LEFT JOIN c_order o ON o.c_order_id = COALESCE(ol.c_order_id, io.c_order_id) AND o.isactive = 'Y'
			LEFT JOIN LATERAL (
				SELECT
					MAX(i.c_invoice_id) AS invoice_id,
					STRING_AGG(DISTINCT i.documentno, ', ' ORDER BY i.documentno) AS invoice_documentno,
					COALESCE(SUM(il.qtyinvoiced), 0) AS invoice_qty
				FROM c_invoiceline il
				JOIN c_invoice i ON i.c_invoice_id = il.c_invoice_id
				WHERE il.m_inoutline_id = iol.m_inoutline_id
				  AND il.isactive = 'Y'
				  AND i.isactive = 'Y'
				  AND i.issotrx = 'N'
				  AND i.docstatus NOT IN ('VO', 'RE')
			) inv ON true
			WHERE io.ad_client_id = $1
			  AND io.issotrx = 'N'
			  AND io.isactive = 'Y'
		)
	`

	args := []interface{}{clientID}
	argIdx := 2
	whereClauses := []string{"1=1"}

	if search != "" {
		whereClauses = append(whereClauses, fmt.Sprintf(
			"(receipt_documentno ILIKE $%d OR po_documentno ILIKE $%d OR invoice_documentno ILIKE $%d OR po_reference ILIKE $%d OR product_code ILIKE $%d OR product_name ILIKE $%d OR vendor_name ILIKE $%d)",
			argIdx, argIdx, argIdx, argIdx, argIdx, argIdx, argIdx,
		))
		args = append(args, "%"+search+"%")
		argIdx++
	}
	if receiptStatus != "" && strings.ToLower(receiptStatus) != "all" {
		whereClauses = append(whereClauses, fmt.Sprintf("receipt_status = $%d", argIdx))
		args = append(args, receiptStatus)
		argIdx++
	}
	if vendorID > 0 {
		whereClauses = append(whereClauses, fmt.Sprintf("vendor_id = $%d", argIdx))
		args = append(args, vendorID)
		argIdx++
	}
	if warehouseID > 0 {
		whereClauses = append(whereClauses, fmt.Sprintf("warehouse_id = $%d", argIdx))
		args = append(args, warehouseID)
		argIdx++
	}
	if creatorID > 0 {
		whereClauses = append(whereClauses, fmt.Sprintf("creator_id = $%d", argIdx))
		args = append(args, creatorID)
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

	whereSQL := " WHERE " + strings.Join(whereClauses, " AND ")

	var summary ReportSummary
	summarySQL := baseCTE + `
		SELECT
			COUNT(DISTINCT receipt_id),
			COUNT(*),
			COUNT(*) FILTER (WHERE invoice_id > 0),
			COUNT(*) FILTER (WHERE invoice_id = 0),
			COALESCE(SUM(receipt_qty), 0),
			COALESCE(SUM(invoice_qty), 0)
		FROM gr_data
	` + whereSQL

	if err := s.sqlDB().QueryRow(summarySQL, args...).Scan(
		&summary.TotalReceiptDocs,
		&summary.TotalReceiptLines,
		&summary.InvoicedLines,
		&summary.PendingInvLines,
		&summary.TotalReceiptQty,
		&summary.TotalInvoicedQty,
	); err != nil {
		return nil, fmt.Errorf("failed to compute material receipt report summary: %w", err)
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
			receipt_id, receipt_documentno, movement_date, receipt_status, po_reference,
			vendor_name, warehouse_name, creator_name, line_no, product_code, product_name,
			uom_symbol, uom_precision, receipt_qty,
			po_id, po_documentno, po_qty,
			invoice_id, invoice_documentno, invoice_qty
		FROM gr_data
	` + whereSQL + ` ORDER BY sort_date DESC, receipt_documentno DESC, line_no ASC` + limitClause

	rows, err := s.sqlDB().Query(dataSQL, queryArgs...)
	if err != nil {
		return nil, fmt.Errorf("failed to query material receipt report: %w", err)
	}
	defer rows.Close()

	items := make([]ReportRow, 0)
	for rows.Next() {
		var r ReportRow
		if err := rows.Scan(
			&r.ReceiptID, &r.ReceiptDocumentNo, &r.MovementDate, &r.ReceiptStatus, &r.POReference,
			&r.VendorName, &r.WarehouseName, &r.CreatorName, &r.LineNo, &r.ProductCode, &r.ProductName,
			&r.UOMSymbol, &r.UOMPrecision, &r.ReceiptQty,
			&r.POID, &r.PODocumentNo, &r.POQty,
			&r.InvoiceID, &r.InvoiceDocumentNo, &r.InvoiceQty,
		); err != nil {
			continue
		}
		r.ReceiptStatusLbl = statusLabel(r.ReceiptStatus)
		items = append(items, r)
	}

	totalPages := int(math.Ceil(float64(summary.TotalReceiptLines) / float64(perPage)))
	if totalPages < 1 {
		totalPages = 1
	}

	return &ReportResponse{
		Data:       items,
		Total:      summary.TotalReceiptLines,
		Page:       page,
		PerPage:    perPage,
		TotalPages: totalPages,
		Summary:    summary,
	}, nil
}
