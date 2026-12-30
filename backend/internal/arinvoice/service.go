package arinvoice

import (
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"math"
	"net/url"
	"strconv"
	"strings"
	"time"

	"factoryhub-go/internal/database"
	"factoryhub-go/internal/idempiere"
)

type Service struct {
	db              *sql.DB
	idempiereClient *idempiere.Client
}

func NewService(db *database.DBInstance, idempiereClient *idempiere.Client) *Service {
	var sqlDB *sql.DB
	if db != nil && db.DB != nil {
		sqlDB, _ = db.DB.DB()
	}
	return &Service{
		db:              sqlDB,
		idempiereClient: idempiereClient,
	}
}

func statusLabel(code string) string {
	switch strings.ToUpper(strings.TrimSpace(code)) {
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
	case "IN":
		return "Invalid"
	default:
		if code == "" {
			return "Draft"
		}
		return code
	}
}

func isReadOnlyStatus(code string) bool {
	switch strings.ToUpper(strings.TrimSpace(code)) {
	case "CO", "CL", "VO", "RE":
		return true
	default:
		return false
	}
}

func formatDateISO(t sql.NullTime) string {
	if !t.Valid {
		return ""
	}
	return t.Time.Format("2006-01-02")
}

func formatDateTimeISO(t sql.NullTime) string {
	if !t.Valid {
		return ""
	}
	return t.Time.Format("2006-01-02 15:04:05")
}

func extractID(resp map[string]interface{}) int {
	for _, k := range []string{"id", "C_Invoice_ID", "C_InvoiceLine_ID", "recordID"} {
		if v, ok := resp[k]; ok {
			switch n := v.(type) {
			case float64:
				return int(n)
			case int:
				return n
			case int64:
				return int(n)
			}
		}
	}
	return 0
}

func (s *Service) GetInvoices(
	clientID, orgID int,
	search, status string,
	bpartnerID int,
	dateStart, dateEnd, description string,
	sortCol, sortDir string,
	page, limit int,
) (*InvoiceListResponse, error) {
	if page < 1 {
		page = 1
	}
	if limit < 1 || limit > 100 {
		limit = 10
	}

	where := []string{"i.issotrx = 'Y'", "i.isactive = 'Y'"}
	args := []interface{}{}
	argIdx := 1

	if clientID > 0 {
		where = append(where, fmt.Sprintf("i.ad_client_id = $%d", argIdx))
		args = append(args, clientID)
		argIdx++
	}
	if orgID > 0 {
		where = append(where, fmt.Sprintf("i.ad_org_id = $%d", argIdx))
		args = append(args, orgID)
		argIdx++
	}
	if search != "" {
		like := "%" + strings.ToLower(strings.TrimSpace(search)) + "%"
		where = append(where, fmt.Sprintf(`(
			LOWER(COALESCE(i.documentno, '')) LIKE $%d OR
			LOWER(COALESCE(i.poreference, '')) LIKE $%d OR
			LOWER(COALESCE(i.vatno, '')) LIKE $%d OR
			LOWER(COALESCE(bp.name, '')) LIKE $%d OR
			LOWER(COALESCE(i.description, '')) LIKE $%d
		)`, argIdx, argIdx, argIdx, argIdx, argIdx))
		args = append(args, like)
		argIdx++
	}
	if bpartnerID > 0 {
		where = append(where, fmt.Sprintf("i.c_bpartner_id = $%d", argIdx))
		args = append(args, bpartnerID)
		argIdx++
	}
	if dateStart != "" {
		where = append(where, fmt.Sprintf("i.dateinvoiced >= $%d::date", argIdx))
		args = append(args, dateStart)
		argIdx++
	}
	if dateEnd != "" {
		where = append(where, fmt.Sprintf("i.dateinvoiced <= $%d::date", argIdx))
		args = append(args, dateEnd)
		argIdx++
	}
	if description != "" {
		where = append(where, fmt.Sprintf("LOWER(COALESCE(i.description, '')) LIKE $%d", argIdx))
		args = append(args, "%"+strings.ToLower(strings.TrimSpace(description))+"%")
		argIdx++
	}

	// Stats query (ignoring status filter so KPI cards show all counts)
	statsWhere := strings.Join(where, " AND ")
	var stats InvoiceStats
	_ = s.db.QueryRow(fmt.Sprintf(`
		SELECT
			COUNT(*) AS all_cnt,
			COUNT(*) FILTER (WHERE i.docstatus = 'DR') AS dr_cnt,
			COUNT(*) FILTER (WHERE i.docstatus = 'IP') AS ip_cnt,
			COUNT(*) FILTER (WHERE i.docstatus IN ('CO', 'CL')) AS co_cnt
		FROM c_invoice i
		LEFT JOIN c_bpartner bp ON bp.c_bpartner_id = i.c_bpartner_id
		WHERE %s
	`, statsWhere), args...).Scan(&stats.All, &stats.Draft, &stats.InProgress, &stats.Completed)

	// Apply status filter
	if status != "" && strings.ToLower(status) != "all" {
		where = append(where, fmt.Sprintf("i.docstatus = $%d", argIdx))
		args = append(args, strings.ToUpper(strings.TrimSpace(status)))
		argIdx++
	}

	fullWhere := strings.Join(where, " AND ")
	var total int
	if err := s.db.QueryRow(fmt.Sprintf(`
		SELECT COUNT(*)
		FROM c_invoice i
		LEFT JOIN c_bpartner bp ON bp.c_bpartner_id = i.c_bpartner_id
		WHERE %s
	`, fullWhere), args...).Scan(&total); err != nil {
		return nil, fmt.Errorf("failed to count AR invoices: %w", err)
	}

	sortMap := map[string]string{
		"documentno":    "i.documentno",
		"dateinvoiced":  "i.dateinvoiced",
		"customer_name": "bp.name",
		"grandtotal":    "i.grandtotal",
		"docstatus":     "i.docstatus",
	}
	orderCol := sortMap[strings.ToLower(sortCol)]
	if orderCol == "" {
		orderCol = "i.dateinvoiced"
	}
	dir := "DESC"
	if strings.EqualFold(sortDir, "asc") {
		dir = "ASC"
	}

	offset := (page - 1) * limit
	dataArgs := append(append([]interface{}{}, args...), limit, offset)
	rows, err := s.db.Query(fmt.Sprintf(`
		SELECT
			i.c_invoice_id,
			COALESCE(i.documentno, ''),
			i.dateinvoiced,
			i.dateacct,
			COALESCE(i.description, ''),
			COALESCE(i.poreference, ''),
			COALESCE(i.vatno, ''),
			COALESCE(i.docstatus, 'DR'),
			COALESCE(i.ispaid, 'N') = 'Y',
			COALESCE(i.c_bpartner_id, 0),
			COALESCE(bp.name, '-'),
			COALESCE(bp.value, ''),
			COALESCE(cur.iso_code, 'IDR'),
			COALESCE(i.totallines, 0),
			COALESCE(i.grandtotal, 0),
			COALESCE(dt.name, ''),
			COALESCE(u.name, '-'),
			i.created
		FROM c_invoice i
		LEFT JOIN c_bpartner bp ON bp.c_bpartner_id = i.c_bpartner_id
		LEFT JOIN c_currency cur ON cur.c_currency_id = i.c_currency_id
		LEFT JOIN c_doctype dt ON dt.c_doctype_id = COALESCE(NULLIF(i.c_doctype_id, 0), i.c_doctypetarget_id)
		LEFT JOIN ad_user u ON u.ad_user_id = i.createdby
		WHERE %s
		ORDER BY %s %s, i.c_invoice_id DESC
		LIMIT $%d OFFSET $%d
	`, fullWhere, orderCol, dir, argIdx, argIdx+1), dataArgs...)
	if err != nil {
		return nil, fmt.Errorf("failed to query AR invoices: %w", err)
	}
	defer rows.Close()

	list := make([]InvoiceListItem, 0)
	for rows.Next() {
		var item InvoiceListItem
		var dInv, dAcct, created sql.NullTime
		if scanErr := rows.Scan(
			&item.CInvoiceID, &item.DocumentNo, &dInv, &dAcct,
			&item.Description, &item.POReference, &item.VATNo,
			&item.DocStatus, &item.IsPaid, &item.CBPartnerID,
			&item.CustomerName, &item.CustomerCode, &item.CurrencyCode,
			&item.TotalLines, &item.GrandTotal, &item.DocTypeName,
			&item.CreatedBy, &created,
		); scanErr == nil {
			item.DateInvoiced = formatDateISO(dInv)
			item.DateAcct = formatDateISO(dAcct)
			item.Created = formatDateTimeISO(created)
			item.StatusLabel = statusLabel(item.DocStatus)
			list = append(list, item)
		}
	}

	totalPages := int(math.Ceil(float64(total) / float64(limit)))
	if totalPages < 1 {
		totalPages = 1
	}

	return &InvoiceListResponse{
		Data:       list,
		Total:      total,
		Page:       page,
		Limit:      limit,
		TotalPages: totalPages,
		Stats:      stats,
	}, nil
}

func (s *Service) GetMasterOptions(clientID int) (*MasterOptionsResponse, error) {
	res := &MasterOptionsResponse{
		Organizations: []MasterOption{},
		DocTypes:      []MasterOption{},
		Customers:     []MasterOption{},
		Currencies:    []MasterOption{},
		PaymentTerms:  []MasterOption{},
		Taxes:         []MasterOption{},
		Projects:      []MasterOption{},
		Charges:       []MasterOption{},
	}

	loadSimple := func(query string, args ...interface{}) []MasterOption {
		out := []MasterOption{}
		rows, err := s.db.Query(query, args...)
		if err != nil {
			return out
		}
		defer rows.Close()
		for rows.Next() {
			var o MasterOption
			if err := rows.Scan(&o.ID, &o.Text); err == nil {
				out = append(out, o)
			}
		}
		return out
	}

	if clientID > 0 {
		res.Organizations = loadSimple(`SELECT ad_org_id, name FROM ad_org WHERE ad_client_id = $1 AND isactive = 'Y' AND issummary = 'N' ORDER BY name`, clientID)
		res.Customers = loadSimple(`SELECT c_bpartner_id, name FROM c_bpartner WHERE ad_client_id = $1 AND isactive = 'Y' AND iscustomer = 'Y' ORDER BY name LIMIT 300`, clientID)
		if rows, err := s.db.Query(`SELECT c_paymentterm_id, name, COALESCE(netdays, 0) FROM c_paymentterm WHERE ad_client_id = $1 AND isactive = 'Y' ORDER BY isdefault DESC, name`, clientID); err == nil {
			defer rows.Close()
			for rows.Next() {
				var o MasterOption
				if err := rows.Scan(&o.ID, &o.Text, &o.NetDays); err == nil {
					res.PaymentTerms = append(res.PaymentTerms, o)
				}
			}
		}
		res.Projects = loadSimple(`SELECT c_project_id, name FROM c_project WHERE ad_client_id = $1 AND isactive = 'Y' ORDER BY name LIMIT 200`, clientID)
		res.Charges = loadSimple(`SELECT c_charge_id, name FROM c_charge WHERE ad_client_id = $1 AND isactive = 'Y' ORDER BY name LIMIT 200`, clientID)

		if rows, err := s.db.Query(`SELECT c_tax_id, name, COALESCE(rate, 0) FROM c_tax WHERE ad_client_id = $1 AND isactive = 'Y' ORDER BY isdefault DESC, name`, clientID); err == nil {
			defer rows.Close()
			for rows.Next() {
				var o MasterOption
				if err := rows.Scan(&o.ID, &o.Text, &o.Rate); err == nil {
					res.Taxes = append(res.Taxes, o)
				}
			}
		}
	}
	cfg, _ := s.GetARModuleConfig()
	res.ModuleConfig = cfg

	// Allowed DocTypes from config CSV
	allowedDocIDs := []int{}
	if cfg != nil && strings.TrimSpace(cfg.AllowedDocTypeIDs) != "" {
		for _, part := range strings.Split(cfg.AllowedDocTypeIDs, ",") {
			if id, err := strconv.Atoi(strings.TrimSpace(part)); err == nil && id > 0 {
				allowedDocIDs = append(allowedDocIDs, id)
			}
		}
	}
	if len(allowedDocIDs) == 0 {
		allowedDocIDs = []int{1000002, 1000004, 1001019, 1000003}
	}
	dtPlaceholders := make([]string, len(allowedDocIDs))
	dtArgs := make([]interface{}, len(allowedDocIDs))
	dtOrderCases := make([]string, len(allowedDocIDs))
	for i, id := range allowedDocIDs {
		dtPlaceholders[i] = fmt.Sprintf("$%d", i+1)
		dtArgs[i] = id
		dtOrderCases[i] = fmt.Sprintf("WHEN %d THEN %d", id, i+1)
	}
	res.DocTypes = loadSimple(fmt.Sprintf(`
		SELECT c_doctype_id, name
		FROM c_doctype
		WHERE c_doctype_id IN (%s)
		ORDER BY CASE c_doctype_id %s ELSE 999 END
	`, strings.Join(dtPlaceholders, ","), strings.Join(dtOrderCases, " ")), dtArgs...)

	if cfg != nil && cfg.DefaultDocTypeID > 0 {
		res.DefaultDocTypeID = cfg.DefaultDocTypeID
	} else if len(res.DocTypes) > 0 {
		res.DefaultDocTypeID = res.DocTypes[0].ID
	}

	// Allowed Currencies from config CSV
	allowedCurr := []string{}
	if cfg != nil && strings.TrimSpace(cfg.AllowedCurrencies) != "" {
		for _, part := range strings.Split(cfg.AllowedCurrencies, ",") {
			code := strings.ToUpper(strings.TrimSpace(part))
			if code != "" {
				allowedCurr = append(allowedCurr, code)
			}
		}
	}
	if len(allowedCurr) == 0 {
		allowedCurr = []string{"IDR", "USD", "JPY", "EUR", "SGD"}
	}
	curPlaceholders := make([]string, len(allowedCurr))
	curArgs := make([]interface{}, len(allowedCurr))
	for i, code := range allowedCurr {
		curPlaceholders[i] = fmt.Sprintf("$%d", i+1)
		curArgs[i] = code
	}
	defaultCurrISO := "IDR"
	if cfg != nil && strings.TrimSpace(cfg.DefaultCurrencyISO) != "" {
		defaultCurrISO = strings.ToUpper(strings.TrimSpace(cfg.DefaultCurrencyISO))
	}
	if rows, err := s.db.Query(fmt.Sprintf(`
		SELECT c_currency_id, iso_code, iso_code || ' - ' || description
		FROM c_currency
		WHERE isactive = 'Y' AND iso_code IN (%s)
		ORDER BY iso_code
	`, strings.Join(curPlaceholders, ",")), curArgs...); err == nil {
		defer rows.Close()
		for rows.Next() {
			var id int
			var iso, label string
			if rows.Scan(&id, &iso, &label) == nil {
				res.Currencies = append(res.Currencies, MasterOption{ID: id, Text: label})
				if strings.EqualFold(iso, defaultCurrISO) {
					res.DefaultCurrencyID = id
				}
			}
		}
	}
	if res.DefaultCurrencyID == 0 && len(res.Currencies) > 0 {
		res.DefaultCurrencyID = res.Currencies[0].ID
	}
	return res, nil
}

func (s *Service) GetBPartnerDetails(bpartnerID int) (map[string]interface{}, error) {
	locations := []MasterOption{}
	if rows, err := s.db.Query(`
		SELECT c_bpartner_location_id, name
		FROM c_bpartner_location
		WHERE c_bpartner_id = $1 AND isactive = 'Y'
		ORDER BY isbillto DESC, isshipto DESC, name
	`, bpartnerID); err == nil {
		defer rows.Close()
		for rows.Next() {
			var o MasterOption
			if err := rows.Scan(&o.ID, &o.Text); err == nil {
				locations = append(locations, o)
			}
		}
	}

	contacts := []MasterOption{}
	if rows, err := s.db.Query(`
		SELECT ad_user_id, name
		FROM ad_user
		WHERE c_bpartner_id = $1 AND isactive = 'Y'
		ORDER BY name
	`, bpartnerID); err == nil {
		defer rows.Close()
		for rows.Next() {
			var o MasterOption
			if err := rows.Scan(&o.ID, &o.Text); err == nil {
				contacts = append(contacts, o)
			}
		}
	}

	var payTermID sql.NullInt64
	_ = s.db.QueryRow(`SELECT c_paymentterm_id FROM c_bpartner WHERE c_bpartner_id = $1`, bpartnerID).Scan(&payTermID)

	return map[string]interface{}{
		"locations":        locations,
		"contacts":         contacts,
		"c_paymentterm_id": int(payTermID.Int64),
	}, nil
}

func (s *Service) GetProducts(clientID int, search string) ([]MasterOption, error) {
	out := []MasterOption{}
	like := "%" + strings.ToLower(strings.TrimSpace(search)) + "%"
	rows, err := s.db.Query(`
		SELECT m_product_id, value || ' - ' || name, value
		FROM m_product
		WHERE ad_client_id = $1 AND isactive = 'Y'
		  AND (LOWER(value) LIKE $2 OR LOWER(name) LIKE $2)
		ORDER BY value
		LIMIT 50
	`, clientID, like)
	if err != nil {
		return out, nil
	}
	defer rows.Close()
	for rows.Next() {
		var o MasterOption
		if err := rows.Scan(&o.ID, &o.Text, &o.Code); err == nil {
			out = append(out, o)
		}
	}
	return out, nil
}

func (s *Service) GetInvoiceDetail(invoiceID int) (*InvoiceDetail, error) {
	var d InvoiceDetail
	var dInv, dAcct, dRecv, created sql.NullTime

	err := s.db.QueryRow(`
		SELECT
			i.c_invoice_id,
			i.ad_client_id,
			COALESCE(cl.name, ''),
			i.ad_org_id,
			COALESCE(org.name, ''),
			COALESCE(i.documentno, ''),
			COALESCE(i.docstatus, 'DR'),
			COALESCE(i.docaction, 'CO'),
			COALESCE(i.ispaid, 'N') = 'Y',
			i.dateinvoiced,
			i.dateacct,
			i.datereceived,
			COALESCE(NULLIF(i.c_doctype_id, 0), i.c_doctypetarget_id, 0),
			COALESCE(dt.name, ''),
			COALESCE(i.c_bpartner_id, 0),
			COALESCE(bp.name, '-'),
			COALESCE(bp.value, ''),
			COALESCE(i.c_bpartner_location_id, 0),
			COALESCE(bpl.name, ''),
			COALESCE(i.ad_user_id, 0),
			COALESCE(cnt.name, ''),
			COALESCE(i.c_currency_id, 0),
			COALESCE(cur.iso_code, 'IDR'),
			COALESCE(cur.stdprecision, 2),
			COALESCE(i.c_paymentterm_id, 0),
			COALESCE(pt.name, ''),
			COALESCE(i.m_pricelist_id, 0),
			COALESCE(pl.name, ''),
			COALESCE(i.c_tax_id, 0),
			COALESCE(tx.name, ''),
			COALESCE(tx.rate, 0),
			COALESCE(i.c_project_id, 0),
			COALESCE(prj.name, ''),
			COALESCE(i.poreference, ''),
			COALESCE(i.vatno, ''),
			COALESCE(i.description, ''),
			COALESCE(i.totallines, 0),
			CASE
				WHEN COALESCE(i.withholdingamount, 0) <> 0 THEN i.withholdingamount
				ELSE COALESCE((
					SELECT SUM(COALESCE(il.withholdingamount, 0))
					FROM c_invoiceline il
					WHERE il.c_invoice_id = i.c_invoice_id
					  AND il.isactive = 'Y'
					  AND il.iswithholding = 'Y'
				), 0)
			END,
			COALESCE(i.grandtotal, 0),
			COALESCE(i.createdby, 0),
			COALESCE(u.name, '-'),
			i.created
		FROM c_invoice i
		LEFT JOIN ad_client cl ON cl.ad_client_id = i.ad_client_id
		LEFT JOIN ad_org org ON org.ad_org_id = i.ad_org_id
		LEFT JOIN c_doctype dt ON dt.c_doctype_id = COALESCE(NULLIF(i.c_doctype_id, 0), i.c_doctypetarget_id)
		LEFT JOIN c_bpartner bp ON bp.c_bpartner_id = i.c_bpartner_id
		LEFT JOIN c_bpartner_location bpl ON bpl.c_bpartner_location_id = i.c_bpartner_location_id
		LEFT JOIN ad_user cnt ON cnt.ad_user_id = i.ad_user_id
		LEFT JOIN c_currency cur ON cur.c_currency_id = i.c_currency_id
		LEFT JOIN c_paymentterm pt ON pt.c_paymentterm_id = i.c_paymentterm_id
		LEFT JOIN m_pricelist pl ON pl.m_pricelist_id = i.m_pricelist_id
		LEFT JOIN c_tax tx ON tx.c_tax_id = i.c_tax_id
		LEFT JOIN c_project prj ON prj.c_project_id = i.c_project_id
		LEFT JOIN ad_user u ON u.ad_user_id = i.createdby
		WHERE i.c_invoice_id = $1 AND i.issotrx = 'Y'
	`, invoiceID).Scan(
		&d.CInvoiceID, &d.ADClientID, &d.ClientName, &d.ADOrgID, &d.OrgName,
		&d.DocumentNo, &d.DocStatus, &d.DocAction, &d.IsPaid,
		&dInv, &dAcct, &dRecv,
		&d.CDocTypeID, &d.DocTypeName,
		&d.CBPartnerID, &d.CustomerName, &d.CustomerCode,
		&d.CBPartnerLocationID, &d.LocationName,
		&d.ADUserID, &d.ContactName,
		&d.CCurrencyID, &d.CurrencyCode, &d.CurrencyPrecision,
		&d.CPaymentTermID, &d.PaymentTermName,
		&d.MPriceListID, &d.PriceListName,
		&d.CTaxID, &d.TaxName, &d.TaxRate,
		&d.CProjectID, &d.ProjectName,
		&d.POReference, &d.VATNo, &d.Description,
		&d.TotalLines, &d.OtherTax, &d.GrandTotal,
		&d.CreatedBy, &d.CreatedByName, &created,
	)
	if err == sql.ErrNoRows {
		return nil, fmt.Errorf("AR invoice not found")
	}
	if err != nil {
		return nil, fmt.Errorf("failed to load AR invoice detail: %w", err)
	}

	d.DateInvoiced = formatDateISO(dInv)
	d.DateAcct = formatDateISO(dAcct)
	d.DateReceived = formatDateISO(dRecv)
	d.Created = formatDateTimeISO(created)
	d.StatusLabel = statusLabel(d.DocStatus)
	d.IsReadOnly = isReadOnlyStatus(d.DocStatus)
	d.IsLineEditable = !d.IsReadOnly
	d.IsPrintable = true
	d.TaxTotal = d.GrandTotal - d.TotalLines
	d.LogoBase64 = s.getTenantLogoBase64(d.ADClientID)
	return &d, nil
}

func (s *Service) getTenantLogoBase64(clientID int) string {
	var logoBinary []byte
	if clientID > 0 {
		err := s.db.QueryRow(`
			SELECT img.binarydata
			FROM ad_clientinfo ci
			JOIN ad_image img ON img.ad_image_id = COALESCE(ci.logo_id, ci.logoreport_id, ci.logoweb_id)
			WHERE ci.ad_client_id = $1 AND img.binarydata IS NOT NULL
			LIMIT 1
		`, clientID).Scan(&logoBinary)
		if err == nil && len(logoBinary) > 0 {
			return "data:image/png;base64," + base64.StdEncoding.EncodeToString(logoBinary)
		}
	}
	err := s.db.QueryRow(`
		SELECT img.binarydata
		FROM ad_clientinfo ci
		JOIN ad_image img ON img.ad_image_id = COALESCE(ci.logo_id, ci.logoreport_id, ci.logoweb_id)
		WHERE img.binarydata IS NOT NULL
		LIMIT 1
	`).Scan(&logoBinary)
	if err == nil && len(logoBinary) > 0 {
		return "data:image/png;base64," + base64.StdEncoding.EncodeToString(logoBinary)
	}
	return ""
}

func (s *Service) GetInvoiceLines(invoiceID int, page, perPage int) (*InvoiceLinesResponse, error) {
	if page < 1 {
		page = 1
	}
	if perPage < 1 || perPage > 500 {
		perPage = 50
	}

	var total int
	_ = s.db.QueryRow(`SELECT COUNT(*) FROM c_invoiceline WHERE c_invoice_id = $1 AND isactive = 'Y'`, invoiceID).Scan(&total)

	offset := (page - 1) * perPage
	rows, err := s.db.Query(`
		SELECT
			il.c_invoiceline_id,
			COALESCE(il.line, 0),
			COALESCE(il.m_product_id, 0),
			COALESCE(p.value, ''),
			COALESCE(p.name, ''),
			COALESCE(il.c_charge_id, 0),
			COALESCE(ch.name, ''),
			COALESCE(il.c_uom_id, 0),
			COALESCE(u.name, 'Each'),
			COALESCE(u.stdprecision, 0),
			COALESCE(il.qtyentered, 0),
			COALESCE(il.qtyinvoiced, 0),
			COALESCE(il.priceentered, 0),
			COALESCE(il.priceactual, 0),
			COALESCE(il.linenetamt, 0),
			COALESCE(il.taxamt, 0),
			COALESCE(il.linetotalamt, 0),
			COALESCE(il.c_tax_id, 0),
			COALESCE(tx.name, ''),
			COALESCE(tx.rate, 0),
			COALESCE(il.iswithholding, 'N') = 'Y',
			COALESCE(il.withholdingrate, 0),
			COALESCE(il.withholdingamount, 0),
			COALESCE(il.m_inoutline_id, 0),
			COALESCE(io.documentno, ''),
			CASE
				WHEN COALESCE(il.m_inoutline_id, 0) > 0 THEN
					COALESCE(iol.movementqty, 0) - COALESCE((
						SELECT SUM(COALESCE(il2.qtyinvoiced, 0))
						FROM c_invoiceline il2
						JOIN c_invoice inv2 ON inv2.c_invoice_id = il2.c_invoice_id
						WHERE il2.m_inoutline_id = il.m_inoutline_id
						  AND il2.c_invoiceline_id <> il.c_invoiceline_id
						  AND il2.isactive = 'Y'
						  AND inv2.docstatus NOT IN ('VO', 'RE')
					), 0)
				ELSE 0
			END AS max_shipment_qty,
			COALESCE(il.c_orderline_id, 0),
			COALESCE(o.documentno, ''),
			COALESCE(il.description, '')
		FROM c_invoiceline il
		LEFT JOIN m_product p ON p.m_product_id = il.m_product_id
		LEFT JOIN c_charge ch ON ch.c_charge_id = il.c_charge_id
		LEFT JOIN c_uom u ON u.c_uom_id = il.c_uom_id
		LEFT JOIN c_tax tx ON tx.c_tax_id = il.c_tax_id
		LEFT JOIN m_inoutline iol ON iol.m_inoutline_id = il.m_inoutline_id
		LEFT JOIN m_inout io ON io.m_inout_id = iol.m_inout_id
		LEFT JOIN c_orderline ol ON ol.c_orderline_id = il.c_orderline_id
		LEFT JOIN c_order o ON o.c_order_id = ol.c_order_id
		WHERE il.c_invoice_id = $1 AND il.isactive = 'Y'
		ORDER BY il.line ASC, il.c_invoiceline_id ASC
		LIMIT $2 OFFSET $3
	`, invoiceID, perPage, offset)
	if err != nil {
		return nil, fmt.Errorf("failed to load AR invoice lines: %w", err)
	}
	defer rows.Close()

	list := make([]InvoiceLine, 0)
	for rows.Next() {
		var ln InvoiceLine
		if scanErr := rows.Scan(
			&ln.CInvoiceLineID, &ln.Line,
			&ln.MProductID, &ln.ProductCode, &ln.ProductName,
			&ln.CChargeID, &ln.ChargeName,
			&ln.CUOMID, &ln.UOMName, &ln.UOMPrecision,
			&ln.QtyEntered, &ln.QtyInvoiced,
			&ln.PriceEntered, &ln.PriceActual,
			&ln.LineNetAmt, &ln.TaxAmt, &ln.LineTotalAmt,
			&ln.CTaxID, &ln.TaxName, &ln.TaxRate,
			&ln.IsWithholding, &ln.WithholdingRate, &ln.WithholdingAmount,
			&ln.MInOutLineID, &ln.ShipmentDocNo, &ln.MaxShipmentQty,
			&ln.COrderLineID, &ln.OrderDocNo,
			&ln.Description,
		); scanErr == nil {
			list = append(list, ln)
		}
	}

	totalPages := int(math.Ceil(float64(total) / float64(perPage)))
	if totalPages < 1 {
		totalPages = 1
	}
	return &InvoiceLinesResponse{
		Data:       list,
		Total:      total,
		Page:       page,
		PerPage:    perPage,
		TotalPages: totalPages,
	}, nil
}

func (s *Service) GetShipmentLinesForImport(invoiceID int, search string) ([]ShipmentLineOption, error) {
	var bpartnerID, clientID int
	if err := s.db.QueryRow(`SELECT c_bpartner_id, ad_client_id FROM c_invoice WHERE c_invoice_id = $1`, invoiceID).Scan(&bpartnerID, &clientID); err != nil {
		return nil, fmt.Errorf("invoice not found")
	}

	like := "%" + strings.ToLower(strings.TrimSpace(search)) + "%"
	rows, err := s.db.Query(`
		WITH candidate_lines AS (
			SELECT
				iol.m_inoutline_id,
				io.m_inout_id,
				COALESCE(io.documentno, '') AS shipment_docno,
				io.movementdate,
				COALESCE(io.poreference, '') AS poreference,
				COALESCE(io.doreference, '') AS doreference,
				COALESCE(iol.c_orderline_id, 0) AS c_orderline_id,
				iol.m_product_id,
				COALESCE(iol.c_uom_id, 0) AS line_uom_id,
				COALESCE(iol.movementqty, 0) AS shipped_qty,
				iol.line
			FROM m_inout io
			JOIN m_inoutline iol ON iol.m_inout_id = io.m_inout_id AND iol.isactive = 'Y'
			JOIN m_product p ON p.m_product_id = iol.m_product_id
			WHERE io.ad_client_id = $1
			  AND io.c_bpartner_id = $2
			  AND io.issotrx = 'Y'
			  AND io.movementtype = 'C-'
			  AND io.docstatus = 'CO'
			  AND (
				$3 = '%%' OR
				LOWER(COALESCE(io.documentno, '')) LIKE $3 OR
				LOWER(COALESCE(io.poreference, '')) LIKE $3 OR
				LOWER(COALESCE(io.doreference, '')) LIKE $3 OR
				LOWER(COALESCE(p.value, '')) LIKE $3 OR
				LOWER(COALESCE(p.name, '')) LIKE $3
			  )
			ORDER BY io.movementdate DESC, io.m_inout_id DESC, iol.line ASC
			LIMIT 200
		),
		invoiced_agg AS (
			SELECT
				il.m_inoutline_id,
				SUM(COALESCE(il.qtyinvoiced, 0)) AS invoiced_qty
			FROM c_invoice inv
			JOIN c_invoiceline il ON il.c_invoice_id = inv.c_invoice_id AND il.isactive = 'Y'
			WHERE inv.ad_client_id = $1
			  AND inv.c_bpartner_id = $2
			  AND inv.issotrx = 'Y'
			  AND inv.docstatus NOT IN ('VO', 'RE')
			  AND il.m_inoutline_id IS NOT NULL
			GROUP BY il.m_inoutline_id
		)
		SELECT
			cl.m_inoutline_id,
			cl.m_inout_id,
			cl.shipment_docno,
			cl.movementdate,
			cl.poreference,
			cl.doreference,
			cl.c_orderline_id,
			COALESCE(o.documentno, ''),
			cl.m_product_id,
			COALESCE(p.value, ''),
			COALESCE(p.name, ''),
			COALESCE(NULLIF(cl.line_uom_id, 0), p.c_uom_id, 100),
			COALESCE(u.name, 'Each'),
			COALESCE(u.stdprecision, 0),
			cl.shipped_qty,
			COALESCE(ia.invoiced_qty, 0) AS invoiced_qty,
			COALESCE(ol.priceactual, 0) AS unit_price,
			COALESCE(ol.c_tax_id, 0) AS c_tax_id
		FROM candidate_lines cl
		JOIN m_product p ON p.m_product_id = cl.m_product_id
		LEFT JOIN c_uom u ON u.c_uom_id = COALESCE(NULLIF(cl.line_uom_id, 0), p.c_uom_id)
		LEFT JOIN c_orderline ol ON ol.c_orderline_id = cl.c_orderline_id
		LEFT JOIN c_order o ON o.c_order_id = ol.c_order_id
		LEFT JOIN invoiced_agg ia ON ia.m_inoutline_id = cl.m_inoutline_id
		WHERE cl.shipped_qty > COALESCE(ia.invoiced_qty, 0)
		ORDER BY cl.movementdate DESC, cl.shipment_docno DESC, cl.line ASC
		LIMIT 100
	`, clientID, bpartnerID, like)
	if err != nil {
		return nil, fmt.Errorf("failed to load shipment lines: %w", err)
	}
	defer rows.Close()

	out := make([]ShipmentLineOption, 0)
	for rows.Next() {
		var o ShipmentLineOption
		var mDate sql.NullTime
		if scanErr := rows.Scan(
			&o.MInOutLineID, &o.MInOutID, &o.ShipmentDocNo, &mDate,
			&o.POReference, &o.DOReference, &o.COrderLineID, &o.OrderDocNo,
			&o.MProductID, &o.ProductCode, &o.ProductName,
			&o.CUOMID, &o.UOMName, &o.UOMPrecision, &o.ShippedQty, &o.InvoicedQty,
			&o.UnitPrice, &o.CTaxID,
		); scanErr == nil {
			o.MovementDate = formatDateISO(mDate)
			o.RemainingQty = o.ShippedQty - o.InvoicedQty
			if o.RemainingQty > 0 {
				out = append(out, o)
			}
		}
	}
	return out, nil
}

func (s *Service) CreateInvoice(token string, req CreateInvoiceRequest) (int, error) {
	locID := req.CBPartnerLocationID
	if locID == 0 {
		_ = s.db.QueryRow(`
			SELECT c_bpartner_location_id FROM c_bpartner_location
			WHERE c_bpartner_id = $1 AND isactive = 'Y'
			ORDER BY isbillto DESC, isshipto DESC LIMIT 1
		`, req.CBPartnerID).Scan(&locID)
	}

	var priceListID int
	_ = s.db.QueryRow(`
		SELECT m_pricelist_id FROM m_pricelist
		WHERE ad_client_id = $1 AND isactive = 'Y' AND issopricelist = 'Y'
		ORDER BY isdefault DESC, m_pricelist_id ASC LIMIT 1
	`, req.ADClientID).Scan(&priceListID)

	dateAcct := req.DateAcct
	if dateAcct == "" {
		dateAcct = req.DateInvoiced
	}

	payload := map[string]interface{}{
		"AD_Client_ID":       req.ADClientID,
		"AD_Org_ID":          req.ADOrgID,
		"C_DocTypeTarget_ID": req.CDocTypeID,
		"C_DocType_ID":       req.CDocTypeID,
		"DateInvoiced":       req.DateInvoiced,
		"DateAcct":           dateAcct,
		"IsSOTrx":            true,
		"C_BPartner_ID":      req.CBPartnerID,
		"C_Currency_ID":      req.CCurrencyID,
		"C_PaymentTerm_ID":   req.CPaymentTermID,
	}
	if locID > 0 {
		payload["C_BPartner_Location_ID"] = locID
	}
	if priceListID > 0 {
		payload["M_PriceList_ID"] = priceListID
	}
	if req.ADUserID > 0 {
		payload["AD_User_ID"] = req.ADUserID
	}
	if req.DateReceived != "" {
		payload["DateReceived"] = req.DateReceived
	}
	if req.CTaxID > 0 {
		payload["C_Tax_ID"] = req.CTaxID
	}
	if req.CProjectID > 0 {
		payload["C_Project_ID"] = req.CProjectID
	}
	if req.POReference != "" {
		payload["POReference"] = req.POReference
	}
	if req.VATNo != "" {
		payload["VATNo"] = strings.TrimSpace(req.VATNo)
	}
	if req.Description != "" {
		payload["Description"] = req.Description
	}

	resp, err := s.idempiereClient.PostModel(token, "c_invoice", payload)
	if err != nil {
		return 0, fmt.Errorf("failed to create AR invoice: %w", err)
	}
	id := extractID(resp)
	if id == 0 {
		return 0, fmt.Errorf("AR invoice created but no ID returned from iDempiere")
	}
	return id, nil
}

func (s *Service) UpdateInvoice(token string, invoiceID int, req UpdateInvoiceRequest) error {
	payload := map[string]interface{}{}
	if req.ADOrgID > 0 {
		payload["AD_Org_ID"] = req.ADOrgID
	}
	if req.CDocTypeID > 0 {
		payload["C_DocTypeTarget_ID"] = req.CDocTypeID
		payload["C_DocType_ID"] = req.CDocTypeID
	}
	if req.CBPartnerID > 0 {
		payload["C_BPartner_ID"] = req.CBPartnerID
	}
	if req.CBPartnerLocationID > 0 {
		payload["C_BPartner_Location_ID"] = req.CBPartnerLocationID
	}
	if req.ADUserID > 0 {
		payload["AD_User_ID"] = req.ADUserID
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
	if req.CCurrencyID > 0 {
		payload["C_Currency_ID"] = req.CCurrencyID
	}
	if req.CPaymentTermID > 0 {
		payload["C_PaymentTerm_ID"] = req.CPaymentTermID
	}
	if req.CTaxID > 0 {
		payload["C_Tax_ID"] = req.CTaxID
	}
	if req.CProjectID > 0 {
		payload["C_Project_ID"] = req.CProjectID
	}
	payload["POReference"] = req.POReference
	payload["VATNo"] = strings.TrimSpace(req.VATNo)
	payload["Description"] = req.Description

	if _, err := s.idempiereClient.PutModel(token, "c_invoice", invoiceID, payload); err != nil {
		return fmt.Errorf("failed to update AR invoice: %w", err)
	}
	return nil
}

func (s *Service) DeleteInvoice(token string, invoiceID int) error {
	return s.idempiereClient.DeleteModel(token, "c_invoice", invoiceID)
}

func (s *Service) CreateInvoiceLine(token string, invoiceID int, req UpsertLineRequest) (int, error) {
	var clientID, orgID, headerTaxID int
	if err := s.db.QueryRow(`SELECT ad_client_id, ad_org_id, COALESCE(c_tax_id, 0) FROM c_invoice WHERE c_invoice_id = $1`, invoiceID).Scan(&clientID, &orgID, &headerTaxID); err != nil {
		return 0, fmt.Errorf("AR invoice not found")
	}

	// Guard: qty cannot exceed remaining un-invoiced shipment line qty
	if req.MInOutLineID > 0 {
		var shippedQty, invoicedQty float64
		if err := s.db.QueryRow(`
			SELECT
				COALESCE(iol.movementqty, 0),
				COALESCE((
					SELECT SUM(COALESCE(il.qtyinvoiced, 0))
					FROM c_invoiceline il
					JOIN c_invoice inv ON inv.c_invoice_id = il.c_invoice_id
					WHERE il.m_inoutline_id = iol.m_inoutline_id
					  AND il.isactive = 'Y'
					  AND inv.docstatus NOT IN ('VO', 'RE')
				), 0)
			FROM m_inoutline iol
			WHERE iol.m_inoutline_id = $1
		`, req.MInOutLineID).Scan(&shippedQty, &invoicedQty); err == nil {
			remaining := shippedQty - invoicedQty
			if req.Qty > remaining+1e-6 {
				return 0, fmt.Errorf("quantity (%.2f) cannot exceed remaining shipment line quantity (%.2f)", req.Qty, remaining)
			}
		}
	}

	taxID := req.CTaxID
	if taxID == 0 {
		taxID = headerTaxID
	}
	uomID := req.CUOMID
	if uomID == 0 && req.MProductID > 0 {
		_ = s.db.QueryRow(`SELECT COALESCE(c_uom_id, 100) FROM m_product WHERE m_product_id = $1`, req.MProductID).Scan(&uomID)
	}
	if uomID == 0 {
		uomID = 100
	}

	var maxLine int
	_ = s.db.QueryRow(`SELECT COALESCE(MAX(line), 0) FROM c_invoiceline WHERE c_invoice_id = $1`, invoiceID).Scan(&maxLine)

	payload := map[string]interface{}{
		"AD_Client_ID": clientID,
		"AD_Org_ID":    orgID,
		"C_Invoice_ID": invoiceID,
		"Line":         maxLine + 10,
		"C_UOM_ID":     uomID,
		"QtyEntered":   req.Qty,
		"QtyInvoiced":  req.Qty,
		"PriceEntered": req.UnitPrice,
		"PriceActual":  req.UnitPrice,
		"IsActive":     true,
	}
	if req.MProductID > 0 {
		payload["M_Product_ID"] = req.MProductID
	} else if req.CChargeID > 0 {
		payload["C_Charge_ID"] = req.CChargeID
	}
	if taxID > 0 {
		payload["C_Tax_ID"] = taxID
	}
	if req.IsWithholding {
		whtAmt := math.Round(req.Qty*req.UnitPrice*(req.WithholdingRate/100)*100) / 100
		payload["IsWithholding"] = true
		payload["WithholdingRate"] = req.WithholdingRate
		payload["WithholdingAmount"] = whtAmt
	} else {
		payload["IsWithholding"] = false
		payload["WithholdingRate"] = 0
		payload["WithholdingAmount"] = 0
	}
	if req.MInOutLineID > 0 {
		payload["M_InOutLine_ID"] = req.MInOutLineID
	}
	if req.COrderLineID > 0 {
		payload["C_OrderLine_ID"] = req.COrderLineID
	}
	if req.Description != "" {
		payload["Description"] = req.Description
	}

	resp, err := s.idempiereClient.PostModel(token, "c_invoiceline", payload)
	if err != nil {
		return 0, fmt.Errorf("failed to create AR invoice line: %w", err)
	}
	return extractID(resp), nil
}

func (s *Service) UpdateInvoiceLine(token string, lineID int, req UpsertLineRequest) error {
	// Guard: if linked to a shipment line, qty cannot exceed remaining shipment qty (excluding this line)
	var mInOutLineID int
	_ = s.db.QueryRow(`SELECT COALESCE(m_inoutline_id, 0) FROM c_invoiceline WHERE c_invoiceline_id = $1`, lineID).Scan(&mInOutLineID)
	if mInOutLineID > 0 {
		var shippedQty, otherInvoicedQty float64
		if err := s.db.QueryRow(`
			SELECT
				COALESCE(iol.movementqty, 0),
				COALESCE((
					SELECT SUM(COALESCE(il2.qtyinvoiced, 0))
					FROM c_invoiceline il2
					JOIN c_invoice inv2 ON inv2.c_invoice_id = il2.c_invoice_id
					WHERE il2.m_inoutline_id = iol.m_inoutline_id
					  AND il2.c_invoiceline_id <> $2
					  AND il2.isactive = 'Y'
					  AND inv2.docstatus NOT IN ('VO', 'RE')
				), 0)
			FROM m_inoutline iol
			WHERE iol.m_inoutline_id = $1
		`, mInOutLineID, lineID).Scan(&shippedQty, &otherInvoicedQty); err == nil {
			maxAllowed := shippedQty - otherInvoicedQty
			if req.Qty > maxAllowed+1e-6 {
				return fmt.Errorf("quantity (%.2f) cannot exceed remaining shipment line quantity (%.2f)", req.Qty, maxAllowed)
			}
		}
	}

	payload := map[string]interface{}{
		"QtyEntered":   req.Qty,
		"QtyInvoiced":  req.Qty,
		"PriceEntered": req.UnitPrice,
		"PriceActual":  req.UnitPrice,
		"Description":  req.Description,
	}
	if req.CTaxID > 0 {
		payload["C_Tax_ID"] = req.CTaxID
	}
	if req.IsWithholding {
		whtAmt := math.Round(req.Qty*req.UnitPrice*(req.WithholdingRate/100)*100) / 100
		payload["IsWithholding"] = true
		payload["WithholdingRate"] = req.WithholdingRate
		payload["WithholdingAmount"] = whtAmt
	} else {
		payload["IsWithholding"] = false
		payload["WithholdingRate"] = 0
		payload["WithholdingAmount"] = 0
	}
	if _, err := s.idempiereClient.PutModel(token, "c_invoiceline", lineID, payload); err != nil {
		return fmt.Errorf("failed to update AR invoice line: %w", err)
	}
	return nil
}

func (s *Service) DeleteInvoiceLine(token string, lineID int) error {
	return s.idempiereClient.DeleteModel(token, "c_invoiceline", lineID)
}

func (s *Service) ProcessInvoice(token string, invoiceID int, docAction string) (map[string]interface{}, error) {
	act := strings.ToUpper(strings.TrimSpace(docAction))
	switch act {
	case "CO", "VO", "RC", "RA", "CL":
	default:
		return nil, fmt.Errorf("invalid document action: %s", docAction)
	}
	return s.idempiereClient.PutModel(token, "c_invoice", invoiceID, map[string]interface{}{
		"doc-action": act,
	})
}

func (s *Service) GetAttachments(token string, invoiceID int) ([]AttachmentItem, error) {
	raw, _, err := s.idempiereClient.GetRawEndpoint(token, fmt.Sprintf("models/c_invoice/%d/attachments", invoiceID))
	if err != nil {
		if strings.Contains(err.Error(), "404") {
			return []AttachmentItem{}, nil
		}
		return nil, err
	}
	var parsed struct {
		Attachments []struct {
			Name        string `json:"name"`
			ContentType string `json:"contentType"`
		} `json:"attachments"`
	}
	_ = json.Unmarshal(raw, &parsed)
	out := make([]AttachmentItem, 0, len(parsed.Attachments))
	for _, a := range parsed.Attachments {
		out = append(out, AttachmentItem{Name: a.Name, ContentType: a.ContentType})
	}
	return out, nil
}

func (s *Service) UploadAttachment(token string, invoiceID int, filename string, data []byte) error {
	payload := map[string]interface{}{
		"name": filename,
		"data": base64.StdEncoding.EncodeToString(data),
	}
	_, err := s.idempiereClient.PostModel(token, fmt.Sprintf("c_invoice/%d/attachments", invoiceID), payload)
	return err
}

func (s *Service) DownloadAttachment(token string, invoiceID int, filename string) ([]byte, string, error) {
	ep := fmt.Sprintf("models/c_invoice/%d/attachments/%s", invoiceID, url.PathEscape(filename))
	return s.idempiereClient.GetRawEndpoint(token, ep)
}

func (s *Service) DeleteAttachment(token string, invoiceID int, filename string) error {
	ep := fmt.Sprintf("models/c_invoice/%d/attachments/%s", invoiceID, url.PathEscape(filename))
	return s.idempiereClient.DeleteEndpoint(token, ep)
}

type AuditLogItem struct {
	ID         int64  `json:"ad_changelog_id"`
	TableName  string `json:"table_name"`
	RecordID   int64  `json:"record_id"`
	ColumnName string `json:"column_name"`
	OldValue   string `json:"old_value"`
	NewValue   string `json:"new_value"`
	EventType  string `json:"event_type"`
	Created    string `json:"created"`
	UserName   string `json:"user_name"`
}

func (s *Service) GetAuditLogs(invoiceID int) ([]AuditLogItem, error) {
	items := make([]AuditLogItem, 0)
	rows, err := s.db.Query(`
		SELECT
			cl.ad_changelog_id,
			COALESCE(t.tablename, ''),
			COALESCE(cl.record_id, 0),
			COALESCE(col.name, col.columnname, ''),
			COALESCE(cl.oldvalue, ''),
			COALESCE(cl.newvalue, ''),
			COALESCE(cl.eventchangelog, ''),
			COALESCE(TO_CHAR(cl.created, 'YYYY-MM-DD HH24:MI:SS'), ''),
			COALESCE(u.name, 'System')
		FROM ad_changelog cl
		LEFT JOIN ad_table t ON t.ad_table_id = cl.ad_table_id
		LEFT JOIN ad_column col ON col.ad_column_id = cl.ad_column_id
		LEFT JOIN ad_user u ON u.ad_user_id = cl.createdby
		WHERE (cl.ad_table_id = 318 AND cl.record_id = $1)
		   OR (cl.ad_table_id = 333 AND cl.record_id IN (
				SELECT c_invoiceline_id FROM c_invoiceline WHERE c_invoice_id = $1
		   ))
		ORDER BY cl.created DESC, cl.ad_changelog_id DESC
		LIMIT 200
	`, invoiceID)
	if err != nil {
		return items, err
	}
	defer rows.Close()

	for rows.Next() {
		var it AuditLogItem
		if rows.Scan(&it.ID, &it.TableName, &it.RecordID, &it.ColumnName, &it.OldValue, &it.NewValue, &it.EventType, &it.Created, &it.UserName) == nil {
			items = append(items, it)
		}
	}
	return items, nil
}

var _ = time.Now
