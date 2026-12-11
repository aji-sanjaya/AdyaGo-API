package apinvoice

import (
	"encoding/base64"
	"fmt"
	"math"
	"strings"

	"factoryhub-go/internal/database"
	"factoryhub-go/internal/idempiere"
)

type Service struct {
	db              *database.DBInstance
	idempiereClient *idempiere.Client
}

func NewService(db *database.DBInstance, idempiereClient *idempiere.Client) *Service {
	return &Service{
		db:              db,
		idempiereClient: idempiereClient,
	}
}

func (s *Service) GetInvoices(
	clientID, orgID int,
	search, status string,
	vendorID int,
	dateStart, dateEnd string,
	page, limit int,
	sortBy, sortDir string,
) (*InvoiceListResponse, error) {
	if page < 1 {
		page = 1
	}
	if limit < 1 || limit > 100 {
		limit = 10
	}
	offset := (page - 1) * limit

	resp := &InvoiceListResponse{
		Invoices: make([]InvoiceListItem, 0),
		Page:     page,
		Limit:    limit,
	}

	// Monthly KPI stats (current month only)
	statsSQL := `
		SELECT
			COUNT(1) AS total,
			COUNT(CASE WHEN inv.docstatus IN ('DR', 'IN') THEN 1 END) AS draft,
			COUNT(CASE WHEN inv.docstatus = 'IP' THEN 1 END) AS in_progress,
			COUNT(CASE WHEN inv.docstatus IN ('CO', 'CL') THEN 1 END) AS completed,
			COUNT(CASE WHEN inv.docstatus IN ('VO', 'RE') THEN 1 END) AS voided
		FROM c_invoice inv
		JOIN c_doctype dt ON dt.c_doctype_id = COALESCE(NULLIF(inv.c_doctype_id, 0), inv.c_doctypetarget_id)
		WHERE inv.isactive = 'Y'
		  AND inv.issotrx = 'N'
		  AND dt.docbasetype IN ('API', 'APC')
		  AND inv.dateinvoiced >= DATE_TRUNC('month', CURRENT_DATE)
		  AND inv.dateinvoiced < DATE_TRUNC('month', CURRENT_DATE) + INTERVAL '1 month'
	`
	var statsArgs []interface{}
	if clientID > 0 {
		statsSQL += " AND inv.ad_client_id = ?"
		statsArgs = append(statsArgs, clientID)
	}
	if orgID > 0 {
		statsSQL += " AND inv.ad_org_id = ?"
		statsArgs = append(statsArgs, orgID)
	}
	_ = s.db.DB.Raw(statsSQL, statsArgs...).Scan(&resp.Stats)

	baseFrom := `
		FROM c_invoice inv
		JOIN c_doctype dt ON dt.c_doctype_id = COALESCE(NULLIF(inv.c_doctype_id, 0), inv.c_doctypetarget_id)
		LEFT JOIN ad_org org ON org.ad_org_id = inv.ad_org_id
		LEFT JOIN c_bpartner bp ON bp.c_bpartner_id = inv.c_bpartner_id
		LEFT JOIN c_currency cur ON cur.c_currency_id = inv.c_currency_id
		LEFT JOIN ad_user u ON u.ad_user_id = inv.createdby
		WHERE inv.isactive = 'Y'
		  AND inv.issotrx = 'N'
		  AND dt.docbasetype IN ('API', 'APC')
	`

	var args []interface{}
	var conds []string
	if clientID > 0 {
		conds = append(conds, "inv.ad_client_id = ?")
		args = append(args, clientID)
	}
	if orgID > 0 {
		conds = append(conds, "inv.ad_org_id = ?")
		args = append(args, orgID)
	}
	if status != "" {
		st := strings.ToUpper(strings.TrimSpace(status))
		switch st {
		case "DR":
			conds = append(conds, "inv.docstatus IN ('DR', 'IN')")
		case "CO":
			conds = append(conds, "inv.docstatus IN ('CO', 'CL')")
		case "VO":
			conds = append(conds, "inv.docstatus IN ('VO', 'RE')")
		default:
			conds = append(conds, "inv.docstatus = ?")
			args = append(args, st)
		}
	}
	if vendorID > 0 {
		conds = append(conds, "inv.c_bpartner_id = ?")
		args = append(args, vendorID)
	}
	if dateStart != "" {
		conds = append(conds, "inv.dateinvoiced >= ?")
		args = append(args, dateStart)
	}
	if dateEnd != "" {
		conds = append(conds, "inv.dateinvoiced <= ?")
		args = append(args, dateEnd+" 23:59:59")
	}
	if strings.TrimSpace(search) != "" {
		like := "%" + strings.TrimSpace(search) + "%"
		conds = append(conds, "(inv.documentno ILIKE ? OR inv.description ILIKE ? OR inv.poreference ILIKE ? OR inv.bpinvoiceno ILIKE ? OR inv.vatno ILIKE ? OR bp.name ILIKE ? OR bp.value ILIKE ?)")
		args = append(args, like, like, like, like, like, like, like)
	}

	whereExtra := ""
	if len(conds) > 0 {
		whereExtra = " AND " + strings.Join(conds, " AND ")
	}

	_ = s.db.DB.Raw("SELECT COUNT(1) "+baseFrom+whereExtra, args...).Scan(&resp.Total)

	orderCol := "inv.dateinvoiced"
	switch strings.ToLower(strings.TrimSpace(sortBy)) {
	case "documentno":
		orderCol = "inv.documentno"
	case "dateinvoiced":
		orderCol = "inv.dateinvoiced"
	case "vendor":
		orderCol = "bp.name"
	case "bpinvoiceno":
		orderCol = "inv.bpinvoiceno"
	case "grandtotal":
		orderCol = "inv.grandtotal"
	case "docstatus":
		orderCol = "inv.docstatus"
	case "created":
		orderCol = "inv.created"
	}

	dir := "DESC"
	if strings.EqualFold(sortDir, "asc") {
		dir = "ASC"
	}

	listSQL := `
		SELECT
			inv.c_invoice_id,
			COALESCE(inv.documentno, '') AS documentno,
			COALESCE(inv.docstatus, 'DR') AS docstatus,
			COALESCE(NULLIF(inv.c_doctype_id, 0), inv.c_doctypetarget_id, 0) AS c_doctype_id,
			COALESCE(dt.name, '') AS doctype_name,
			COALESCE(TO_CHAR(inv.dateinvoiced, 'YYYY-MM-DD'), '') AS dateinvoiced,
			COALESCE(TO_CHAR(inv.dateacct, 'YYYY-MM-DD'), '') AS dateacct,
			COALESCE(TO_CHAR(inv.datereceived, 'YYYY-MM-DD'), '') AS datereceived,
			COALESCE(inv.ad_org_id, 0) AS ad_org_id,
			COALESCE(org.name, '') AS org_name,
			COALESCE(inv.c_bpartner_id, 0) AS c_bpartner_id,
			COALESCE(bp.value, '') AS vendor_code,
			COALESCE(bp.name, '') AS vendor_name,
			COALESCE(inv.poreference, '') AS poreference,
			COALESCE(inv.bpinvoiceno, '') AS bpinvoiceno,
			COALESCE(inv.vatno, '') AS vatno,
			COALESCE(inv.description, '') AS description,
			COALESCE(cur.iso_code, 'IDR') AS currency_code,
			COALESCE(inv.totallines, 0) AS totallines,
			COALESCE(inv.grandtotal, 0) AS grandtotal,
			COALESCE(inv.ispaid, 'N') AS ispaid,
			COALESCE(u.name, '') AS created_by_name,
			COALESCE(TO_CHAR(inv.created, 'YYYY-MM-DD HH24:MI'), '') AS created
	` + baseFrom + whereExtra + fmt.Sprintf(" ORDER BY %s %s, inv.c_invoice_id DESC LIMIT ? OFFSET ?", orderCol, dir)

	listArgs := append(append([]interface{}{}, args...), limit, offset)
	if err := s.db.DB.Raw(listSQL, listArgs...).Scan(&resp.Invoices).Error; err != nil {
		return nil, fmt.Errorf("failed to fetch AP invoices: %w", err)
	}

	for i := range resp.Invoices {
		resp.Invoices[i].DocStatusName = DocStatusLabel(resp.Invoices[i].DocStatus)
	}

	return resp, nil
}

func (s *Service) GetMasterOptions(clientID int) (*MasterOptionsResponse, error) {
	res := &MasterOptionsResponse{
		Organizations: make([]OptionItem, 0),
		DocTypes:      make([]OptionItem, 0),
		Vendors:       make([]OptionItem, 0),
		Currencies:    make([]OptionItem, 0),
		PaymentTerms:  make([]OptionItem, 0),
		Taxes:         make([]OptionItem, 0),
		Projects:      make([]OptionItem, 0),
		Users:         make([]OptionItem, 0),
		Products:      make([]OptionItem, 0),
		Charges:       make([]OptionItem, 0),
	}

	clientFilter := ""
	var cArgs []interface{}
	if clientID > 0 {
		clientFilter = " AND ad_client_id = ?"
		cArgs = append(cArgs, clientID)
	}

	_ = s.db.DB.Raw(`
		SELECT ad_org_id AS id, COALESCE(value, '') AS code, name
		FROM ad_org
		WHERE isactive = 'Y' AND issummary = 'N' AND ad_org_id > 0`+clientFilter+`
		ORDER BY name ASC
	`, cArgs...).Scan(&res.Organizations)

	_ = s.db.DB.Raw(`
		SELECT c_doctype_id AS id, COALESCE(docbasetype, '') AS code, name
		FROM c_doctype
		WHERE isactive = 'Y' AND docbasetype IN ('API', 'APC')`+clientFilter+`
		ORDER BY isdefault DESC, name ASC
	`, cArgs...).Scan(&res.DocTypes)

	_ = s.db.DB.Raw(`
		SELECT c_bpartner_id AS id, COALESCE(value, '') AS code, name
		FROM c_bpartner
		WHERE isactive = 'Y' AND isvendor = 'Y'`+clientFilter+`
		ORDER BY name ASC
	`, cArgs...).Scan(&res.Vendors)

	_ = s.db.DB.Raw(`
		SELECT c_currency_id AS id, COALESCE(iso_code, '') AS code, COALESCE(iso_code || ' - ' || description, iso_code) AS name
		FROM c_currency
		WHERE isactive = 'Y'
		ORDER BY CASE WHEN iso_code = 'IDR' THEN 0 WHEN iso_code = 'USD' THEN 1 ELSE 2 END, iso_code ASC
	`).Scan(&res.Currencies)

	_ = s.db.DB.Raw(`
		SELECT c_paymentterm_id AS id, COALESCE(value, '') AS code, name
		FROM c_paymentterm
		WHERE isactive = 'Y'`+clientFilter+`
		ORDER BY isdefault DESC, name ASC
	`, cArgs...).Scan(&res.PaymentTerms)

	_ = s.db.DB.Raw(`
		SELECT c_tax_id AS id, name, COALESCE(rate, 0) AS rate
		FROM c_tax
		WHERE isactive = 'Y' AND issummary = 'N'`+clientFilter+`
		ORDER BY isdefault DESC, name ASC
	`, cArgs...).Scan(&res.Taxes)

	_ = s.db.DB.Raw(`
		SELECT c_project_id AS id, COALESCE(value, '') AS code, name
		FROM c_project
		WHERE isactive = 'Y' AND issummary = 'N'`+clientFilter+`
		ORDER BY name ASC
	`, cArgs...).Scan(&res.Projects)

	_ = s.db.DB.Raw(`
		SELECT ad_user_id AS id, name
		FROM ad_user
		WHERE isactive = 'Y'`+clientFilter+`
		ORDER BY name ASC
		LIMIT 300
	`, cArgs...).Scan(&res.Users)

	_ = s.db.DB.Raw(`
		SELECT m_product_id AS id, COALESCE(value, '') AS code, name, COALESCE(c_uom_id, 100) AS uom_id
		FROM m_product
		WHERE isactive = 'Y' AND ispurchased = 'Y'`+clientFilter+`
		ORDER BY name ASC
		LIMIT 500
	`, cArgs...).Scan(&res.Products)

	_ = s.db.DB.Raw(`
		SELECT c_charge_id AS id, name
		FROM c_charge
		WHERE isactive = 'Y'`+clientFilter+`
		ORDER BY name ASC
	`, cArgs...).Scan(&res.Charges)

	// Client Logo from ad_clientinfo -> ad_image (matching /purchase-orders)
	var logoBinary []byte
	logoSQL := `
		SELECT img.binarydata
		FROM ad_clientinfo ci
		JOIN ad_image img ON img.ad_image_id = COALESCE(ci.logo_id, ci.logoreport_id, ci.logoweb_id)
		WHERE (ci.ad_client_id = ? OR ? = 0)
		  AND img.binarydata IS NOT NULL
		ORDER BY CASE WHEN ci.ad_client_id = ? THEN 0 ELSE 1 END
		LIMIT 1
	`
	if err := s.db.DB.Raw(logoSQL, clientID, clientID, clientID).Row().Scan(&logoBinary); err == nil && len(logoBinary) > 0 {
		res.LogoBase64 = "data:image/png;base64," + base64.StdEncoding.EncodeToString(logoBinary)
	}

	return res, nil
}

func (s *Service) GetInvoiceDetail(id int) (*InvoiceDetailResponse, error) {
	var header InvoiceHeader
	hdrSQL := `
		SELECT
			inv.c_invoice_id,
			inv.ad_client_id,
			inv.ad_org_id,
			COALESCE(org.name, '') AS org_name,
			COALESCE(inv.documentno, '') AS documentno,
			COALESCE(inv.docstatus, 'DR') AS docstatus,
			COALESCE(inv.c_doctype_id, 0) AS c_doctype_id,
			COALESCE(inv.c_doctypetarget_id, 0) AS c_doctypetarget_id,
			COALESCE(dt.name, '') AS doctype_name,
			COALESCE(TO_CHAR(inv.dateinvoiced, 'YYYY-MM-DD'), '') AS dateinvoiced,
			COALESCE(TO_CHAR(inv.dateacct, 'YYYY-MM-DD'), '') AS dateacct,
			COALESCE(TO_CHAR(inv.datereceived, 'YYYY-MM-DD'), '') AS datereceived,
			COALESCE(inv.c_bpartner_id, 0) AS c_bpartner_id,
			COALESCE(bp.value, '') AS vendor_code,
			COALESCE(bp.name, '') AS vendor_name,
			COALESCE(inv.c_currency_id, 0) AS c_currency_id,
			COALESCE(cur.iso_code, 'IDR') AS currency_code,
			COALESCE(cur.stdprecision, 2) AS currency_precision,
			COALESCE(inv.c_paymentterm_id, 0) AS c_paymentterm_id,
			COALESCE(pt.name, '') AS payment_term_name,
			COALESCE(inv.m_pricelist_id, 0) AS m_pricelist_id,
			COALESCE(inv.c_tax_id, 0) AS c_tax_id,
			COALESCE(t.name, '') AS tax_name,
			COALESCE(inv.c_project_id, 0) AS c_project_id,
			COALESCE(pr.name, '') AS project_name,
			COALESCE(inv.ad_user_id, 0) AS ad_user_id,
			COALESCE(usr.name, '') AS user_name,
			COALESCE(inv.poreference, '') AS poreference,
			COALESCE(inv.bpinvoiceno, '') AS bpinvoiceno,
			COALESCE(inv.vatno, '') AS vatno,
			COALESCE(inv.description, '') AS description,
			COALESCE(inv.totallines, 0) AS totallines,
			COALESCE(inv.grandtotal, 0) AS grandtotal,
			COALESCE(inv.withholdingamount, 0) AS withholdingamount,
			COALESCE(inv.ispaid, 'N') AS ispaid,
			COALESCE(inv.posted, 'N') AS posted,
			COALESCE(cb.name, '') AS created_by_name,
			COALESCE(TO_CHAR(inv.created, 'YYYY-MM-DD HH24:MI'), '') AS created
		FROM c_invoice inv
		LEFT JOIN c_doctype dt ON dt.c_doctype_id = COALESCE(NULLIF(inv.c_doctype_id, 0), inv.c_doctypetarget_id)
		LEFT JOIN ad_org org ON org.ad_org_id = inv.ad_org_id
		LEFT JOIN c_bpartner bp ON bp.c_bpartner_id = inv.c_bpartner_id
		LEFT JOIN c_currency cur ON cur.c_currency_id = inv.c_currency_id
		LEFT JOIN c_paymentterm pt ON pt.c_paymentterm_id = inv.c_paymentterm_id
		LEFT JOIN c_tax t ON t.c_tax_id = inv.c_tax_id
		LEFT JOIN c_project pr ON pr.c_project_id = inv.c_project_id
		LEFT JOIN ad_user usr ON usr.ad_user_id = inv.ad_user_id
		LEFT JOIN ad_user cb ON cb.ad_user_id = inv.createdby
		WHERE inv.c_invoice_id = ?
	`
	if err := s.db.DB.Raw(hdrSQL, id).Scan(&header).Error; err != nil {
		return nil, fmt.Errorf("failed to fetch invoice header: %w", err)
	}
	if header.ID == 0 {
		return nil, fmt.Errorf("AP Invoice not found")
	}
	header.DocStatusName = DocStatusLabel(header.DocStatus)
	header.TaxAmt = header.GrandTotal - header.TotalLines

	// Client Logo from ad_clientinfo -> ad_image (matching /purchase-orders)
	var logoBinary []byte
	logoSQL := `
		SELECT img.binarydata
		FROM ad_clientinfo ci
		JOIN ad_image img ON img.ad_image_id = COALESCE(ci.logo_id, ci.logoreport_id, ci.logoweb_id)
		WHERE (ci.ad_client_id = ? OR ? = 0)
		  AND img.binarydata IS NOT NULL
		ORDER BY CASE WHEN ci.ad_client_id = ? THEN 0 ELSE 1 END
		LIMIT 1
	`
	if err := s.db.DB.Raw(logoSQL, header.ClientID, header.ClientID, header.ClientID).Row().Scan(&logoBinary); err == nil && len(logoBinary) > 0 {
		header.LogoBase64 = "data:image/png;base64," + base64.StdEncoding.EncodeToString(logoBinary)
	}

	lines := make([]InvoiceLineItem, 0)
	linesSQL := `
		SELECT
			il.c_invoiceline_id,
			il.c_invoice_id,
			COALESCE(il.line, 0) AS line,
			COALESCE(il.m_product_id, 0) AS m_product_id,
			COALESCE(p.value, '') AS product_code,
			COALESCE(p.name, '') AS product_name,
			COALESCE(il.c_charge_id, 0) AS c_charge_id,
			COALESCE(ch.name, '') AS charge_name,
			COALESCE(il.c_uom_id, 0) AS c_uom_id,
			COALESCE(u.uomsymbol, u.name, '') AS uom_symbol,
			COALESCE(u.stdprecision, 0) AS uom_precision,
			COALESCE(il.qtyentered, 0) AS qtyentered,
			COALESCE(il.qtyinvoiced, 0) AS qtyinvoiced,
			COALESCE(il.priceentered, 0) AS priceentered,
			COALESCE(il.priceactual, 0) AS priceactual,
			COALESCE(il.linenetamt, 0) AS linenetamt,
			COALESCE(il.c_tax_id, 0) AS c_tax_id,
			COALESCE(t.name, '') AS tax_name,
			COALESCE(t.rate, 0) AS tax_rate,
			COALESCE(il.taxamt, 0) AS taxamt,
			COALESCE(il.linetotalamt, il.linenetamt + COALESCE(il.taxamt, 0)) AS linetotalamt,
			COALESCE(il.description, '') AS description,
			COALESCE(il.c_orderline_id, 0) AS c_orderline_id,
			COALESCE(o.documentno, '') AS po_number,
			COALESCE(il.m_inoutline_id, 0) AS m_inoutline_id,
			COALESCE(io.documentno, '') AS receipt_number,
			COALESCE(il.iswithholding, 'N') AS iswithholding,
			COALESCE(il.withholdingrate, 0) AS withholdingrate,
			COALESCE(il.withholdingamount, 0) AS withholdingamount
		FROM c_invoiceline il
		LEFT JOIN m_product p ON p.m_product_id = il.m_product_id
		LEFT JOIN c_charge ch ON ch.c_charge_id = il.c_charge_id
		LEFT JOIN c_uom u ON u.c_uom_id = il.c_uom_id
		LEFT JOIN c_tax t ON t.c_tax_id = il.c_tax_id
		LEFT JOIN m_inoutline iol ON iol.m_inoutline_id = il.m_inoutline_id
		LEFT JOIN m_inout io ON io.m_inout_id = iol.m_inout_id
		LEFT JOIN c_orderline ol ON ol.c_orderline_id = COALESCE(il.c_orderline_id, iol.c_orderline_id)
		LEFT JOIN c_order o ON o.c_order_id = ol.c_order_id
		WHERE il.c_invoice_id = ? AND il.isactive = 'Y'
		ORDER BY il.line ASC, il.c_invoiceline_id ASC
	`
	if err := s.db.DB.Raw(linesSQL, id).Scan(&lines).Error; err != nil {
		return nil, fmt.Errorf("failed to fetch invoice lines: %w", err)
	}

	return &InvoiceDetailResponse{
		Header: header,
		Lines:  lines,
	}, nil
}

func (s *Service) GetReceiptLines(clientID, vendorID, invoiceID int, search string) ([]ReceiptLineOption, error) {
	if vendorID <= 0 && invoiceID > 0 {
		_ = s.db.DB.Raw(`SELECT c_bpartner_id FROM c_invoice WHERE c_invoice_id = ?`, invoiceID).Scan(&vendorID)
	}
	if vendorID <= 0 {
		return []ReceiptLineOption{}, nil
	}

	sql := `
		WITH eligible AS (
			SELECT il.m_inoutline_id
			FROM m_inoutline il
			JOIN m_inout io ON io.m_inout_id = il.m_inout_id
			WHERE io.c_bpartner_id = ?
			  AND io.docstatus IN ('CO', 'CL')
			  AND io.movementtype = 'V+'
			  AND io.issotrx = 'N'
			  AND (? = 0 OR io.ad_client_id = ?)
		),
		invoiced AS (
			SELECT inl.m_inoutline_id, SUM(inl.qtyinvoiced) AS qty_invoiced
			FROM c_invoiceline inl
			JOIN c_invoice i ON i.c_invoice_id = inl.c_invoice_id
			JOIN eligible e ON e.m_inoutline_id = inl.m_inoutline_id
			WHERE i.docstatus IN ('CO', 'CL') OR (? > 0 AND i.c_invoice_id = ?)
			GROUP BY inl.m_inoutline_id
		)
		SELECT
			il.m_inoutline_id,
			COALESCE(il.line, 10) AS line,
			COALESCE(il.c_orderline_id, 0) AS c_orderline_id,
			COALESCE(io.documentno, '') AS receipt_no,
			COALESCE(o.documentno, io.poreference, '') AS po_no,
			COALESCE(io.poreference, '') AS poreference,
			COALESCE(TO_CHAR(io.movementdate, 'YYYY-MM-DD'), '') AS movementdate,
			COALESCE(il.m_product_id, 0) AS m_product_id,
			COALESCE(p.value, '') AS product_code,
			COALESCE(p.name, ch.name, '') AS product_name,
			COALESCE(il.c_charge_id, 0) AS c_charge_id,
			COALESCE(il.c_uom_id, 100) AS c_uom_id,
			COALESCE(u.uomsymbol, u.name, '') AS uom_symbol,
			COALESCE(u.stdprecision, 0) AS uom_precision,
			COALESCE(il.movementqty, 0) AS movementqty,
			(COALESCE(il.movementqty, 0) - COALESCE(inv.qty_invoiced, 0)) AS remaining_qty,
			COALESCE(NULLIF(ol.priceentered, 0), NULLIF(ol.priceactual, 0), ol.pricelist, 0) AS unit_price,
			COALESCE(ol.c_tax_id, 0) AS po_tax_id
		FROM m_inoutline il
		JOIN m_inout io ON io.m_inout_id = il.m_inout_id
		LEFT JOIN invoiced inv ON inv.m_inoutline_id = il.m_inoutline_id
		LEFT JOIN m_product p ON p.m_product_id = il.m_product_id
		LEFT JOIN c_charge ch ON ch.c_charge_id = il.c_charge_id
		LEFT JOIN c_uom u ON u.c_uom_id = il.c_uom_id
		LEFT JOIN c_orderline ol ON ol.c_orderline_id = il.c_orderline_id
		LEFT JOIN c_order o ON o.c_order_id = COALESCE(ol.c_order_id, io.c_order_id)
		WHERE io.c_bpartner_id = ?
		  AND io.docstatus IN ('CO', 'CL')
		  AND io.movementtype = 'V+'
		  AND io.issotrx = 'N'
		  AND (? = 0 OR io.ad_client_id = ?)
		  AND (p.m_product_id IS NOT NULL OR ch.c_charge_id IS NOT NULL)
		  AND (COALESCE(il.movementqty, 0) - COALESCE(inv.qty_invoiced, 0)) > 0
	`
	args := []interface{}{
		vendorID, clientID, clientID,
		invoiceID, invoiceID,
		vendorID, clientID, clientID,
	}

	if strings.TrimSpace(search) != "" {
		like := "%" + strings.TrimSpace(search) + "%"
		sql += " AND (io.documentno ILIKE ? OR p.name ILIKE ? OR ch.name ILIKE ? OR o.documentno ILIKE ? OR io.poreference ILIKE ? OR p.value ILIKE ?)"
		args = append(args, like, like, like, like, like, like)
	}

	sql += " ORDER BY io.movementdate DESC, il.m_inoutline_id DESC LIMIT 100"

	items := make([]ReceiptLineOption, 0)
	if err := s.db.DB.Raw(sql, args...).Scan(&items).Error; err != nil {
		return nil, fmt.Errorf("failed to fetch receipt lines: %w", err)
	}
	return items, nil
}

func (s *Service) CreateInvoice(token string, clientID, userID int, req CreateInvoiceRequest) (map[string]interface{}, error) {
	if req.ClientID > 0 {
		clientID = req.ClientID
	}

	var bpartnerLocationID int
	_ = s.db.DB.Raw(`
		SELECT c_bpartner_location_id
		FROM c_bpartner_location
		WHERE c_bpartner_id = ? AND isactive = 'Y'
		ORDER BY isshipto DESC, c_bpartner_location_id ASC
		LIMIT 1
	`, req.VendorID).Scan(&bpartnerLocationID)

	var priceListID int
	_ = s.db.DB.Raw(`
		SELECT m_pricelist_id
		FROM m_pricelist
		WHERE isactive = 'Y' AND issopricelist = 'N' AND (? = 0 OR ad_client_id = ?)
		ORDER BY isdefault DESC, m_pricelist_id ASC
		LIMIT 1
	`, clientID, clientID).Scan(&priceListID)

	salesRepID := userID
	if salesRepID <= 0 {
		_ = s.db.DB.Raw(`
			SELECT ad_user_id FROM ad_user
			WHERE isactive = 'Y' AND (? = 0 OR ad_client_id = ?)
			ORDER BY ad_user_id ASC LIMIT 1
		`, clientID, clientID).Scan(&salesRepID)
	}

	dateAcct := req.DateAcct
	if dateAcct == "" {
		dateAcct = req.DateInvoiced
	}
	dateReceived := req.DateReceived
	if dateReceived == "" {
		dateReceived = req.DateInvoiced
	}

	payload := map[string]interface{}{
		"AD_Client_ID":       clientID,
		"AD_Org_ID":          req.OrgID,
		"C_DocTypeTarget_ID": req.DocTypeID,
		"C_DocType_ID":       req.DocTypeID,
		"DateInvoiced":       req.DateInvoiced,
		"DateAcct":           dateAcct,
		"DateReceived":       dateReceived,
		"IsSOTrx":            false,
		"C_BPartner_ID":      req.VendorID,
		"C_Currency_ID":      req.CurrencyID,
		"C_PaymentTerm_ID":   req.PaymentTermID,
		"Description":        req.Description,
		"POReference":        req.POReference,
		"BPInvoiceNo":        req.BPInvoiceNo,
		"VATNo":              strings.TrimSpace(req.VATNo),
	}
	if salesRepID > 0 {
		payload["SalesRep_ID"] = salesRepID
	}
	if bpartnerLocationID > 0 {
		payload["C_BPartner_Location_ID"] = bpartnerLocationID
	}
	if priceListID > 0 {
		payload["M_PriceList_ID"] = priceListID
	}
	if req.TaxID > 0 {
		payload["C_Tax_ID"] = req.TaxID
	}
	if req.ProjectID > 0 {
		payload["C_Project_ID"] = req.ProjectID
	}
	if req.UserID > 0 {
		payload["AD_User_ID"] = req.UserID
	}

	return s.idempiereClient.PostModel(token, "c_invoice", payload)
}

func (s *Service) UpdateInvoice(token string, id int, req UpdateInvoiceRequest) (map[string]interface{}, error) {
	payload := map[string]interface{}{
		"Description": req.Description,
		"POReference": req.POReference,
		"BPInvoiceNo": req.BPInvoiceNo,
		"VATNo":       strings.TrimSpace(req.VATNo),
	}
	if req.OrgID > 0 {
		payload["AD_Org_ID"] = req.OrgID
	}
	if req.DocTypeID > 0 {
		payload["C_DocTypeTarget_ID"] = req.DocTypeID
		payload["C_DocType_ID"] = req.DocTypeID
	}
	if req.VendorID > 0 {
		payload["C_BPartner_ID"] = req.VendorID
	}
	if req.DateInvoiced != "" {
		payload["DateInvoiced"] = req.DateInvoiced
	}
	if req.DateAcct != "" {
		payload["DateAcct"] = req.DateAcct
	}
	if req.DateReceived != "" {
		payload["DateReceived"] = req.DateReceived
	}
	if req.CurrencyID > 0 {
		payload["C_Currency_ID"] = req.CurrencyID
	}
	if req.PaymentTermID > 0 {
		payload["C_PaymentTerm_ID"] = req.PaymentTermID
	}
	if req.TaxID > 0 {
		payload["C_Tax_ID"] = req.TaxID
	}
	if req.ProjectID > 0 {
		payload["C_Project_ID"] = req.ProjectID
	}
	if req.UserID > 0 {
		payload["AD_User_ID"] = req.UserID
	}

	return s.idempiereClient.PutModel(token, "c_invoice", id, payload)
}

func (s *Service) DeleteInvoice(token string, id int) error {
	return s.idempiereClient.DeleteModel(token, "c_invoice", id)
}

func (s *Service) ProcessInvoice(token string, id int, docAction string) (map[string]interface{}, error) {
	action := strings.ToUpper(strings.TrimSpace(docAction))
	if action == "" {
		return nil, fmt.Errorf("doc_action is required")
	}

	// Execute Generate Withholding process before Complete (CO)
	if action == "CO" {
		res, err := s.idempiereClient.PostProcess(token, "lco_generatewithholding", map[string]interface{}{
			"record-id": id,
			"record_id": id,
		})
		if err != nil {
			return nil, fmt.Errorf("Generate Withholding failed: %w", err)
		}
		if isErr, ok := res["isError"].(bool); ok && isErr {
			summary, _ := res["summary"].(string)
			return nil, fmt.Errorf("Generate Withholding failed: %s", summary)
		}
	}

	return s.idempiereClient.PutModel(token, "c_invoice", id, map[string]interface{}{
		"doc-action": action,
	})
}

func (s *Service) CreateInvoiceLine(token string, invoiceID int, req CreateInvoiceLineRequest) (map[string]interface{}, error) {
	var invMeta struct {
		ClientID int `gorm:"column:ad_client_id"`
		OrgID    int `gorm:"column:ad_org_id"`
		TaxID    int `gorm:"column:c_tax_id"`
	}
	if err := s.db.DB.Raw(`SELECT ad_client_id, ad_org_id, COALESCE(c_tax_id, 0) AS c_tax_id FROM c_invoice WHERE c_invoice_id = ?`, invoiceID).Scan(&invMeta).Error; err != nil || invMeta.ClientID == 0 {
		return nil, fmt.Errorf("AP Invoice not found")
	}

	taxID := req.TaxID
	if taxID <= 0 {
		taxID = invMeta.TaxID
	}
	var taxRate float64
	if taxID > 0 {
		_ = s.db.DB.Raw(`SELECT COALESCE(rate, 0) FROM c_tax WHERE c_tax_id = ?`, taxID).Scan(&taxRate)
	}

	orderLineID := req.OrderLineID
	if orderLineID <= 0 && req.InOutLineID > 0 {
		_ = s.db.DB.Raw(`SELECT COALESCE(c_orderline_id, 0) FROM m_inoutline WHERE m_inoutline_id = ?`, req.InOutLineID).Scan(&orderLineID)
	}

	unitPrice := req.UnitPrice
	if unitPrice == 0 && orderLineID > 0 {
		_ = s.db.DB.Raw(`
			SELECT COALESCE(NULLIF(priceentered, 0), NULLIF(priceactual, 0), pricelist, 0)
			FROM c_orderline WHERE c_orderline_id = ?
		`, orderLineID).Scan(&unitPrice)
	}

	netAmt := math.Round(req.Qty*unitPrice*100) / 100
	taxAmt := math.Round(netAmt*(taxRate/100)*100) / 100
	lineTotal := math.Round((netAmt+taxAmt)*100) / 100

	withholdingAmt := 0.0
	isWithholding := "N"
	if req.IsWithholding {
		isWithholding = "Y"
		withholdingAmt = math.Round(netAmt*(req.WithholdingRate/100)*100) / 100
	}

	var uomID int
	if req.InOutLineID > 0 {
		_ = s.db.DB.Raw(`SELECT COALESCE(c_uom_id, 0) FROM m_inoutline WHERE m_inoutline_id = ?`, req.InOutLineID).Scan(&uomID)
	}
	if uomID <= 0 && req.ProductID > 0 {
		_ = s.db.DB.Raw(`SELECT COALESCE(c_uom_id, 100) FROM m_product WHERE m_product_id = ?`, req.ProductID).Scan(&uomID)
	} else if uomID <= 0 && req.ChargeID > 0 {
		uomID = 100
	}

	payload := map[string]interface{}{
		"AD_Client_ID":      invMeta.ClientID,
		"AD_Org_ID":         invMeta.OrgID,
		"C_Invoice_ID":      invoiceID,
		"QtyEntered":        req.Qty,
		"QtyInvoiced":       req.Qty,
		"PriceEntered":      unitPrice,
		"PriceActual":       unitPrice,
		"LineNetAmt":        netAmt,
		"TaxAmt":            taxAmt,
		"LineTotalAmt":      lineTotal,
		"Description":       req.Description,
		"IsWithholding":     isWithholding,
		"WithholdingRate":   req.WithholdingRate,
		"WithholdingAmount": withholdingAmt,
	}
	if req.ProductID > 0 {
		payload["M_Product_ID"] = req.ProductID
	} else if req.ChargeID > 0 {
		payload["C_Charge_ID"] = req.ChargeID
	}
	if uomID > 0 {
		payload["C_UOM_ID"] = uomID
	}
	if taxID > 0 {
		payload["C_Tax_ID"] = taxID
	}
	if orderLineID > 0 {
		payload["C_OrderLine_ID"] = orderLineID
	}
	if req.InOutLineID > 0 {
		payload["M_InOutLine_ID"] = req.InOutLineID
	}

	return s.idempiereClient.PostModel(token, "c_invoiceline", payload)
}

func (s *Service) UpdateInvoiceLine(token string, invoiceID, lineID int, req CreateInvoiceLineRequest) (map[string]interface{}, error) {
	taxID := req.TaxID
	if taxID <= 0 {
		_ = s.db.DB.Raw(`SELECT COALESCE(c_tax_id, 0) FROM c_invoice WHERE c_invoice_id = ?`, invoiceID).Scan(&taxID)
	}
	var taxRate float64
	if taxID > 0 {
		_ = s.db.DB.Raw(`SELECT COALESCE(rate, 0) FROM c_tax WHERE c_tax_id = ?`, taxID).Scan(&taxRate)
	}

	netAmt := math.Round(req.Qty*req.UnitPrice*100) / 100
	taxAmt := math.Round(netAmt*(taxRate/100)*100) / 100
	lineTotal := math.Round((netAmt+taxAmt)*100) / 100

	withholdingAmt := 0.0
	isWithholding := "N"
	if req.IsWithholding {
		isWithholding = "Y"
		withholdingAmt = math.Round(netAmt*(req.WithholdingRate/100)*100) / 100
	}

	payload := map[string]interface{}{
		"QtyEntered":        req.Qty,
		"QtyInvoiced":       req.Qty,
		"PriceEntered":      req.UnitPrice,
		"PriceActual":       req.UnitPrice,
		"LineNetAmt":        netAmt,
		"TaxAmt":            taxAmt,
		"LineTotalAmt":      lineTotal,
		"Description":       req.Description,
		"IsWithholding":     isWithholding,
		"WithholdingRate":   req.WithholdingRate,
		"WithholdingAmount": withholdingAmt,
	}
	if req.ProductID > 0 {
		payload["M_Product_ID"] = req.ProductID
	} else if req.ChargeID > 0 {
		payload["C_Charge_ID"] = req.ChargeID
	}
	if taxID > 0 {
		payload["C_Tax_ID"] = taxID
	}

	return s.idempiereClient.PutModel(token, "c_invoiceline", lineID, payload)
}

func (s *Service) DeleteInvoiceLine(token string, lineID int) error {
	return s.idempiereClient.DeleteModel(token, "c_invoiceline", lineID)
}

func (s *Service) ImportFromReceipt(token string, invoiceID int, req ImportFromReceiptRequest) (int, error) {
	created := 0
	for _, item := range req.Lines {
		_, err := s.CreateInvoiceLine(token, invoiceID, CreateInvoiceLineRequest{
			ProductID:   item.ProductID,
			ChargeID:    item.ChargeID,
			Qty:         item.Qty,
			UnitPrice:   item.UnitPrice,
			TaxID:       item.TaxID,
			Description: item.Description,
			OrderLineID: item.OrderLineID,
			InOutLineID: item.InOutLineID,
		})
		if err != nil {
			return created, err
		}
		created++
	}
	return created, nil
}
