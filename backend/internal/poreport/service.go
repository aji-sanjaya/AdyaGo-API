package poreport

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
		Vendors:     make([]OptionItem, 0),
		CostCenters: make([]OptionItem, 0),
		Buyers:      make([]OptionItem, 0),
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
		SELECT DISTINCT u.ad_user_id, u.name
		FROM c_order o
		JOIN ad_user u ON u.ad_user_id = o.createdby
		WHERE o.ad_client_id = $1 AND o.issotrx = 'N' AND u.isactive = 'Y'
		ORDER BY u.name
	`, clientID); err == nil {
		defer rows.Close()
		for rows.Next() {
			var it OptionItem
			if rows.Scan(&it.ID, &it.Text) == nil {
				opts.Buyers = append(opts.Buyers, it)
			}
		}
	}

	return opts, nil
}

func (s *Service) QueryReport(
	clientID int64,
	search, poStatus string,
	vendorID, costCenterID, buyerID int64,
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
		WITH po_data AS (
			SELECT
				o.c_order_id AS po_id,
				COALESCE(o.documentno, '') AS po_documentno,
				COALESCE(TO_CHAR(o.dateordered, 'YYYY-MM-DD'), '') AS po_date,
				COALESCE(TO_CHAR(o.datepromised, 'YYYY-MM-DD'), '') AS date_promised,
				COALESCE(o.docstatus, 'DR') AS po_status,
				COALESCE(o.c_bpartner_id, 0) AS vendor_id,
				COALESCE(bp.name, '') AS vendor_name,
				COALESCE(o.c_costcenter_id, 0) AS cost_center_id,
				COALESCE(cc.name, '') AS cost_center,
				COALESCE(o.createdby, 0) AS buyer_id,
				COALESCE(u.name, '') AS buyer_name,
				COALESCE(c.iso_code, 'IDR') AS currency_code,
				COALESCE(c.stdprecision, 2) AS currency_precision,
				COALESCE(ol.line, 0) AS line_no,
				COALESCE(p.value, '') AS product_code,
				COALESCE(p.name, ch.name, ol.description, '') AS product_name,
				COALESCE(uom.uomsymbol, uom.name, 'EA') AS uom_symbol,
				COALESCE(uom.stdprecision, 0) AS uom_precision,
				COALESCE(ol.qtyordered, 0)::double precision AS po_qty,
				COALESCE(ol.priceactual, 0)::double precision AS price_actual,
				COALESCE(ol.linenetamt, 0)::double precision AS line_net_amt,
				COALESCE(rcpt.receipt_id, 0) AS receipt_id,
				COALESCE(rcpt.receipt_documentno, '') AS receipt_documentno,
				COALESCE(rcpt.receipt_date, '') AS receipt_date,
				COALESCE(rcpt.receipt_qty, 0)::double precision AS receipt_qty,
				COALESCE(inv.invoice_id, 0) AS invoice_id,
				COALESCE(inv.invoice_documentno, '') AS invoice_documentno,
				COALESCE(inv.invoice_qty, 0)::double precision AS invoice_qty,
				o.dateordered AS sort_date
			FROM c_order o
			JOIN c_orderline ol ON ol.c_order_id = o.c_order_id AND ol.isactive = 'Y'
			LEFT JOIN c_bpartner bp ON bp.c_bpartner_id = o.c_bpartner_id
			LEFT JOIN c_costcenter cc ON cc.c_costcenter_id = o.c_costcenter_id
			LEFT JOIN ad_user u ON u.ad_user_id = o.createdby
			LEFT JOIN c_currency c ON c.c_currency_id = o.c_currency_id
			LEFT JOIN m_product p ON p.m_product_id = ol.m_product_id
			LEFT JOIN c_charge ch ON ch.c_charge_id = ol.c_charge_id
			LEFT JOIN c_uom uom ON uom.c_uom_id = COALESCE(ol.c_uom_id, p.c_uom_id)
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
			) rcpt ON true
			LEFT JOIN LATERAL (
				SELECT
					MAX(i.c_invoice_id) AS invoice_id,
					STRING_AGG(DISTINCT i.documentno, ', ' ORDER BY i.documentno) AS invoice_documentno,
					COALESCE(SUM(il.qtyinvoiced), 0) AS invoice_qty
				FROM c_invoiceline il
				JOIN c_invoice i ON i.c_invoice_id = il.c_invoice_id
				WHERE il.c_orderline_id = ol.c_orderline_id
				  AND il.isactive = 'Y'
				  AND i.isactive = 'Y'
				  AND i.issotrx = 'N'
				  AND i.docstatus NOT IN ('VO', 'RE')
			) inv ON true
			WHERE o.ad_client_id = $1
			  AND o.issotrx = 'N'
			  AND o.isactive = 'Y'
		)
	`

	args := []interface{}{clientID}
	argIdx := 2
	whereClauses := []string{"1=1"}

	if search != "" {
		whereClauses = append(whereClauses, fmt.Sprintf(
			"(po_documentno ILIKE $%d OR receipt_documentno ILIKE $%d OR invoice_documentno ILIKE $%d OR product_code ILIKE $%d OR product_name ILIKE $%d OR vendor_name ILIKE $%d)",
			argIdx, argIdx, argIdx, argIdx, argIdx, argIdx,
		))
		args = append(args, "%"+search+"%")
		argIdx++
	}
	if poStatus != "" && strings.ToLower(poStatus) != "all" {
		whereClauses = append(whereClauses, fmt.Sprintf("po_status = $%d", argIdx))
		args = append(args, poStatus)
		argIdx++
	}
	if vendorID > 0 {
		whereClauses = append(whereClauses, fmt.Sprintf("vendor_id = $%d", argIdx))
		args = append(args, vendorID)
		argIdx++
	}
	if costCenterID > 0 {
		whereClauses = append(whereClauses, fmt.Sprintf("cost_center_id = $%d", argIdx))
		args = append(args, costCenterID)
		argIdx++
	}
	if buyerID > 0 {
		whereClauses = append(whereClauses, fmt.Sprintf("buyer_id = $%d", argIdx))
		args = append(args, buyerID)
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
			COUNT(DISTINCT po_id),
			COUNT(*),
			COALESCE(SUM(po_qty), 0),
			COALESCE(SUM(receipt_qty), 0),
			COALESCE(SUM(invoice_qty), 0),
			COALESCE(SUM(line_net_amt), 0)
		FROM po_data
	` + whereSQL

	if err := s.sqlDB().QueryRow(summarySQL, args...).Scan(
		&summary.TotalPODocs,
		&summary.TotalPOLines,
		&summary.TotalPOQty,
		&summary.TotalReceiptQty,
		&summary.TotalInvoiceQty,
		&summary.TotalPOAmount,
	); err != nil {
		return nil, fmt.Errorf("failed to compute purchase order report summary: %w", err)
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
			po_id, po_documentno, po_date, date_promised, po_status,
			vendor_name, cost_center, buyer_name, currency_code, currency_precision,
			line_no, product_code, product_name, uom_symbol, uom_precision,
			po_qty, price_actual, line_net_amt,
			receipt_id, receipt_documentno, receipt_date, receipt_qty,
			invoice_id, invoice_documentno, invoice_qty
		FROM po_data
	` + whereSQL + ` ORDER BY sort_date DESC, po_documentno DESC, line_no ASC` + limitClause

	rows, err := s.sqlDB().Query(dataSQL, queryArgs...)
	if err != nil {
		return nil, fmt.Errorf("failed to query purchase order report: %w", err)
	}
	defer rows.Close()

	items := make([]ReportRow, 0)
	for rows.Next() {
		var r ReportRow
		if err := rows.Scan(
			&r.POID, &r.PODocumentNo, &r.PODate, &r.DatePromised, &r.POStatus,
			&r.VendorName, &r.CostCenter, &r.BuyerName, &r.CurrencyCode, &r.CurrencyPrecision,
			&r.LineNo, &r.ProductCode, &r.ProductName, &r.UOMSymbol, &r.UOMPrecision,
			&r.POQty, &r.PriceActual, &r.LineNetAmt,
			&r.ReceiptID, &r.ReceiptDocumentNo, &r.ReceiptDate, &r.ReceiptQty,
			&r.InvoiceID, &r.InvoiceDocumentNo, &r.InvoiceQty,
		); err != nil {
			continue
		}
		r.POStatusLabel = statusLabel(r.POStatus)
		items = append(items, r)
	}

	totalPages := int(math.Ceil(float64(summary.TotalPOLines) / float64(perPage)))
	if totalPages < 1 {
		totalPages = 1
	}

	return &ReportResponse{
		Data:       items,
		Total:      summary.TotalPOLines,
		Page:       page,
		PerPage:    perPage,
		TotalPages: totalPages,
		Summary:    summary,
	}, nil
}
