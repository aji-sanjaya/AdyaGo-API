package arreceipt

import (
	"database/sql"
	"fmt"
	"math"
	"strings"

	"factoryhub-go/internal/database"
	"factoryhub-go/internal/idempiere"
)

const (
	CPaymentTableID       = 335
	CAllocationHdrTableID = 735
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

func (s *Service) sqlDB() *sql.DB {
	db, _ := s.db.DB.DB()
	return db
}

func getStatusLabel(code string) string {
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
	case "NA":
		return "Not Approved"
	case "IN":
		return "Invalid"
	case "AP":
		return "Approved"
	default:
		return code
	}
}

func isReadOnlyStatus(docStatus string) bool {
	switch docStatus {
	case "CO", "CL", "VO", "RE":
		return true
	default:
		return false
	}
}

func round2(v float64) float64 {
	return math.Round(v*100) / 100
}

func (s *Service) ensureEditable(clientID, paymentID int64) error {
	var docStatus string
	err := s.sqlDB().QueryRow(`
		SELECT COALESCE(docstatus, 'DR')
		FROM c_payment
		WHERE c_payment_id = $1 AND ad_client_id = $2 AND isreceipt = 'Y' AND isactive = 'Y'
	`, paymentID, clientID).Scan(&docStatus)
	if err != nil {
		return fmt.Errorf("AR Receipt not found or access denied")
	}
	if isReadOnlyStatus(docStatus) {
		return fmt.Errorf("Completed, closed, voided, or reversed AR Receipt cannot be modified")
	}
	return nil
}

func (s *Service) validateHeaderMasterReferences(clientID, orgID, customerID, docTypeID, currencyID, bankAccountID int64) error {
	var exists bool
	if err := s.sqlDB().QueryRow(`
		SELECT EXISTS(
			SELECT 1 FROM ad_org
			WHERE ad_org_id = $1 AND ad_org_id <> 0 AND ad_client_id = $2 AND isactive = 'Y'
		)
	`, orgID, clientID).Scan(&exists); err != nil || !exists {
		return fmt.Errorf("Organization is invalid, inactive, or does not belong to the active client")
	}

	if err := s.sqlDB().QueryRow(`
		SELECT EXISTS(SELECT 1 FROM c_currency WHERE c_currency_id = $1 AND isactive = 'Y')
	`, currencyID).Scan(&exists); err != nil || !exists {
		return fmt.Errorf("Currency is invalid or inactive")
	}

	if err := s.sqlDB().QueryRow(`
		SELECT EXISTS(
			SELECT 1 FROM c_bpartner
			WHERE c_bpartner_id = $1 AND ad_client_id = $2 AND isactive = 'Y'
		)
	`, customerID, clientID).Scan(&exists); err != nil || !exists {
		return fmt.Errorf("Customer is invalid, inactive, or does not belong to the active client")
	}

	if err := s.sqlDB().QueryRow(`
		SELECT EXISTS(
			SELECT 1 FROM c_doctype
			WHERE c_doctype_id = $1 AND ad_client_id = $2 AND docbasetype = 'ARR' AND isactive = 'Y'
		)
	`, docTypeID, clientID).Scan(&exists); err != nil || !exists {
		return fmt.Errorf("Document Type is invalid or not an AR Receipt (ARR) for the active client")
	}

	if bankAccountID > 0 {
		var baCurrencyID int64
		err := s.sqlDB().QueryRow(`
			SELECT COALESCE(c_currency_id, 0) FROM c_bankaccount
			WHERE c_bankaccount_id = $1 AND ad_client_id = $2 AND isactive = 'Y'
		`, bankAccountID, clientID).Scan(&baCurrencyID)
		if err != nil {
			return fmt.Errorf("Bank Account is invalid, inactive, or does not belong to the active client")
		}
		if baCurrencyID > 0 && baCurrencyID != currencyID {
			return fmt.Errorf("Bank Account currency does not match the selected AR Receipt currency")
		}
	}

	return nil
}

func (s *Service) validateInvoiceForReceipt(clientID, customerID, currencyID, invoiceID int64) error {
	var invClientID, invBPartnerID, invCurrencyID int64
	var isActive, isSOTrx string
	err := s.sqlDB().QueryRow(`
		SELECT ad_client_id, c_bpartner_id, c_currency_id, COALESCE(isactive, 'N'), COALESCE(issotrx, 'N')
		FROM c_invoice
		WHERE c_invoice_id = $1
	`, invoiceID).Scan(&invClientID, &invBPartnerID, &invCurrencyID, &isActive, &isSOTrx)
	if err != nil || invClientID != clientID {
		return fmt.Errorf("Invoice #%d not found or does not belong to the active client", invoiceID)
	}
	if isActive != "Y" {
		return fmt.Errorf("Invoice #%d is inactive", invoiceID)
	}
	if isSOTrx != "Y" {
		return fmt.Errorf("Invoice #%d is not an AR Invoice (Sales)", invoiceID)
	}
	if invBPartnerID != customerID {
		return fmt.Errorf("Invoice #%d does not belong to the Customer on this AR Receipt", invoiceID)
	}
	if invCurrencyID != currencyID {
		return fmt.Errorf("Invoice #%d currency does not match the AR Receipt currency", invoiceID)
	}
	return nil
}

func (s *Service) syncHeaderPayAmt(token string, paymentID int64) {
	if cfg, err := s.GetModuleConfig(); err == nil && cfg != nil && !cfg.AutoSyncPayAmt {
		return
	}
	var totalAllocated float64
	_ = s.sqlDB().QueryRow(`
		SELECT COALESCE(SUM(amount), 0)
		FROM c_paymentallocate
		WHERE c_payment_id = $1 AND isactive = 'Y'
	`, paymentID).Scan(&totalAllocated)

	_, _ = s.idempiereClient.PutModel(token, "c_payment", int(paymentID), map[string]interface{}{
		"PayAmt": round2(totalAllocated),
	})
}

func (s *Service) ListReceipts(
	clientID int64,
	search, status string,
	customerID, orgID, bankAccountID int64,
	dateStart, dateEnd string,
	page, perPage int,
) (*ReceiptListResponse, error) {
	if page < 1 {
		page = 1
	}
	if perPage < 1 || perPage > 100 {
		perPage = 10
		if cfg, err := s.GetModuleConfig(); err == nil && cfg != nil && cfg.DefaultPageLimit > 0 && cfg.DefaultPageLimit <= 100 {
			perPage = cfg.DefaultPageLimit
		}
	}
	offset := (page - 1) * perPage

	baseFrom := `
		FROM c_payment p
		JOIN c_doctype dt ON dt.c_doctype_id = p.c_doctype_id
		LEFT JOIN ad_org o ON o.ad_org_id = p.ad_org_id
		LEFT JOIN c_bpartner bp ON bp.c_bpartner_id = p.c_bpartner_id
		LEFT JOIN c_bankaccount ba ON ba.c_bankaccount_id = p.c_bankaccount_id
		LEFT JOIN c_bank b ON b.c_bank_id = ba.c_bank_id
		LEFT JOIN c_currency c ON c.c_currency_id = p.c_currency_id
		LEFT JOIN ad_user u ON u.ad_user_id = p.createdby
		WHERE p.ad_client_id = $1
		  AND p.isreceipt = 'Y'
		  AND p.isactive = 'Y'
		  AND dt.docbasetype = 'ARR'
	`

	args := []interface{}{clientID}
	argIdx := 2
	whereExtra := ""

	if status != "" && strings.ToLower(status) != "all" {
		parts := strings.Split(status, ",")
		placeholders := make([]string, 0, len(parts))
		for _, part := range parts {
			trimmed := strings.TrimSpace(part)
			if trimmed != "" {
				placeholders = append(placeholders, fmt.Sprintf("$%d", argIdx))
				args = append(args, trimmed)
				argIdx++
			}
		}
		if len(placeholders) > 0 {
			whereExtra += fmt.Sprintf(" AND p.docstatus IN (%s)", strings.Join(placeholders, ","))
		}
	}

	if search != "" {
		whereExtra += fmt.Sprintf(" AND (p.documentno ILIKE $%d OR bp.name ILIKE $%d OR COALESCE(p.description, '') ILIKE $%d)", argIdx, argIdx, argIdx)
		args = append(args, "%"+search+"%")
		argIdx++
	}
	if customerID > 0 {
		whereExtra += fmt.Sprintf(" AND p.c_bpartner_id = $%d", argIdx)
		args = append(args, customerID)
		argIdx++
	}
	if orgID > 0 {
		whereExtra += fmt.Sprintf(" AND p.ad_org_id = $%d", argIdx)
		args = append(args, orgID)
		argIdx++
	}
	if bankAccountID > 0 {
		whereExtra += fmt.Sprintf(" AND p.c_bankaccount_id = $%d", argIdx)
		args = append(args, bankAccountID)
		argIdx++
	}
	if dateStart != "" {
		whereExtra += fmt.Sprintf(" AND p.datetrx::date >= $%d::date", argIdx)
		args = append(args, dateStart)
		argIdx++
	}
	if dateEnd != "" {
		whereExtra += fmt.Sprintf(" AND p.datetrx::date <= $%d::date", argIdx)
		args = append(args, dateEnd)
		argIdx++
	}

	var total int
	countSQL := "SELECT COUNT(*) " + baseFrom + whereExtra
	if err := s.sqlDB().QueryRow(countSQL, args...).Scan(&total); err != nil {
		return nil, fmt.Errorf("failed to count AR receipts: %w", err)
	}

	// Monthly KPI stats (current month)
	statsSQL := `
		SELECT
			COUNT(*) AS total,
			COUNT(*) FILTER (WHERE p.docstatus IN ('DR', 'IN')) AS draft,
			COUNT(*) FILTER (WHERE p.docstatus = 'IP') AS in_progress,
			COUNT(*) FILTER (WHERE p.docstatus IN ('CO', 'CL')) AS completed
		FROM c_payment p
		JOIN c_doctype dt ON dt.c_doctype_id = p.c_doctype_id
		WHERE p.ad_client_id = $1
		  AND p.isreceipt = 'Y'
		  AND p.isactive = 'Y'
		  AND dt.docbasetype = 'ARR'
		  AND p.datetrx >= date_trunc('month', CURRENT_DATE)
		  AND p.datetrx < date_trunc('month', CURRENT_DATE) + interval '1 month'
	`
	var stats ReceiptStats
	_ = s.sqlDB().QueryRow(statsSQL, clientID).Scan(&stats.Total, &stats.Draft, &stats.InProgress, &stats.Completed)

	listSQL := fmt.Sprintf(`
		SELECT
			p.c_payment_id,
			COALESCE(p.documentno, ''),
			COALESCE(TO_CHAR(p.datetrx, 'YYYY-MM-DD'), ''),
			COALESCE(TO_CHAR(p.dateacct, 'YYYY-MM-DD'), ''),
			COALESCE(p.docstatus, 'DR'),
			COALESCE(p.ad_org_id, 0),
			COALESCE(o.name, ''),
			COALESCE(p.c_doctype_id, 0),
			COALESCE(dt.name, ''),
			COALESCE(p.c_bpartner_id, 0),
			COALESCE(bp.name, ''),
			COALESCE(p.c_bankaccount_id, 0),
			COALESCE(ba.accountno, '') || CASE WHEN b.name IS NOT NULL AND b.name <> '' THEN ' - ' || b.name ELSE '' END,
			COALESCE(p.c_currency_id, 0),
			COALESCE(c.iso_code, 'IDR'),
			COALESCE(c.stdprecision, 2),
			COALESCE(p.tendertype, 'T'),
			COALESCE(p.payamt, 0),
			COALESCE(p.description, ''),
			(SELECT COUNT(*) FROM c_paymentallocate pa WHERE pa.c_payment_id = p.c_payment_id AND pa.isactive = 'Y'),
			COALESCE(TO_CHAR(p.created, 'YYYY-MM-DD HH24:MI'), ''),
			COALESCE(u.name, '')
		%s %s
		ORDER BY p.created DESC, p.c_payment_id DESC
		LIMIT $%d OFFSET $%d
	`, baseFrom, whereExtra, argIdx, argIdx+1)

	listArgs := append(args, perPage, offset)
	rows, err := s.sqlDB().Query(listSQL, listArgs...)
	if err != nil {
		return nil, fmt.Errorf("failed to list AR receipts: %w", err)
	}
	defer rows.Close()

	items := make([]ReceiptListItem, 0)
	for rows.Next() {
		var item ReceiptListItem
		if err := rows.Scan(
			&item.ID, &item.DocumentNo, &item.DateTrx, &item.DateAcct, &item.DocStatus,
			&item.OrgID, &item.OrgName, &item.DocTypeID, &item.DocTypeName,
			&item.CustomerID, &item.CustomerName, &item.BankAccountID, &item.BankAccountName,
			&item.CurrencyID, &item.CurrencyCode, &item.CurrencyPrecision,
			&item.TenderType, &item.PayAmt, &item.Description, &item.AllocationCount,
			&item.Created, &item.CreatedByName,
		); err != nil {
			continue
		}
		item.StatusLabel = getStatusLabel(item.DocStatus)
		items = append(items, item)
	}

	totalPages := int(math.Ceil(float64(total) / float64(perPage)))
	if totalPages < 1 {
		totalPages = 1
	}

	return &ReceiptListResponse{
		Data:       items,
		Total:      total,
		Page:       page,
		PerPage:    perPage,
		TotalPages: totalPages,
		Stats:      stats,
	}, nil
}

func (s *Service) GetOptions(clientID, roleID int64) (*ReceiptOptions, error) {
	opts := &ReceiptOptions{
		Organizations:       make([]OptionItem, 0),
		Customers:           make([]OptionItem, 0),
		DocTypes:            make([]OptionItem, 0),
		Currencies:          make([]OptionItem, 0),
		CompanyBankAccounts: make([]CompanyBankAccountOption, 0),
		PaymentRules: []StringOptionItem{
			{ID: "T", Text: "Account (Transfer)"},
			{ID: "X", Text: "Cash"},
			{ID: "K", Text: "Check"},
			{ID: "D", Text: "Direct Debit"},
			{ID: "C", Text: "Credit Card"},
			{ID: "A", Text: "Direct Deposit"},
		},
	}

	_ = s.sqlDB().QueryRow(`SELECT COALESCE(name, '') FROM ad_client WHERE ad_client_id = $1`, clientID).Scan(&opts.ClientName)

	// Organizations
	orgRows, err := s.sqlDB().Query(`
		SELECT o.ad_org_id, o.name
		FROM ad_org o
		JOIN ad_role_orgaccess roa ON roa.ad_org_id = o.ad_org_id
		WHERE o.isactive = 'Y' AND roa.isactive = 'Y' AND roa.ad_role_id = $1 AND o.ad_org_id <> 0
		ORDER BY o.name
	`, roleID)
	if err == nil {
		defer orgRows.Close()
		for orgRows.Next() {
			var it OptionItem
			if orgRows.Scan(&it.ID, &it.Text) == nil {
				opts.Organizations = append(opts.Organizations, it)
			}
		}
	}
	if len(opts.Organizations) == 0 {
		fallbackOrgRows, err2 := s.sqlDB().Query(`
			SELECT ad_org_id, name FROM ad_org
			WHERE ad_client_id = $1 AND isactive = 'Y' AND ad_org_id <> 0
			ORDER BY name
		`, clientID)
		if err2 == nil {
			defer fallbackOrgRows.Close()
			for fallbackOrgRows.Next() {
				var it OptionItem
				if fallbackOrgRows.Scan(&it.ID, &it.Text) == nil {
					opts.Organizations = append(opts.Organizations, it)
				}
			}
		}
	}

	// Customers
	custRows, err := s.sqlDB().Query(`
		SELECT c_bpartner_id, name, COALESCE(value, '')
		FROM c_bpartner
		WHERE ad_client_id = $1 AND isactive = 'Y' AND iscustomer = 'Y'
		ORDER BY name
		LIMIT 500
	`, clientID)
	if err == nil {
		defer custRows.Close()
		for custRows.Next() {
			var it OptionItem
			if custRows.Scan(&it.ID, &it.Text, &it.Code) == nil {
				opts.Customers = append(opts.Customers, it)
			}
		}
	}

	// Doc Types (ARR)
	dtRows, err := s.sqlDB().Query(`
		SELECT c_doctype_id, name, COALESCE(isdefault, 'N')
		FROM c_doctype
		WHERE ad_client_id = $1 AND isactive = 'Y' AND docbasetype = 'ARR'
		ORDER BY isdefault DESC, c_doctype_id ASC
	`, clientID)
	if err == nil {
		defer dtRows.Close()
		for dtRows.Next() {
			var it OptionItem
			var isDef string
			if dtRows.Scan(&it.ID, &it.Text, &isDef) == nil {
				it.IsDefault = isDef == "Y"
				opts.DocTypes = append(opts.DocTypes, it)
				if opts.DefaultDocTypeID == 0 || it.IsDefault {
					opts.DefaultDocTypeID = it.ID
				}
			}
		}
	}
	if cfg, cfgErr := s.GetModuleConfig(); cfgErr == nil && cfg != nil && cfg.DefaultDocTypeID > 0 {
		for _, dt := range opts.DocTypes {
			if dt.ID == cfg.DefaultDocTypeID {
				opts.DefaultDocTypeID = cfg.DefaultDocTypeID
				break
			}
		}
	}

	cfg, _ := s.GetModuleConfig()
	defaultCurrencyISO := "IDR"
	opts.DefaultPaymentRule = "T"
	opts.DefaultPageLimit = 10
	opts.MaxAttachmentSizeMB = 10
	opts.MaxChatImageSizeMB = 5
	opts.AutoSyncPayAmt = true
	if cfg != nil {
		if cfg.DefaultCurrencyISO != "" {
			defaultCurrencyISO = cfg.DefaultCurrencyISO
		}
		if cfg.DefaultPaymentRule != "" {
			opts.DefaultPaymentRule = cfg.DefaultPaymentRule
		}
		if cfg.DefaultPageLimit > 0 {
			opts.DefaultPageLimit = cfg.DefaultPageLimit
		}
		if cfg.MaxAttachmentSizeMB > 0 {
			opts.MaxAttachmentSizeMB = cfg.MaxAttachmentSizeMB
		}
		if cfg.MaxChatImageSizeMB > 0 {
			opts.MaxChatImageSizeMB = cfg.MaxChatImageSizeMB
		}
		opts.AutoSyncPayAmt = cfg.AutoSyncPayAmt
	}

	// Currencies
	currRows, err := s.sqlDB().Query(`
		SELECT c_currency_id, iso_code, COALESCE(stdprecision, 2)
		FROM c_currency
		WHERE isactive = 'Y'
		ORDER BY iso_code
	`)
	if err == nil {
		defer currRows.Close()
		for currRows.Next() {
			var it OptionItem
			if currRows.Scan(&it.ID, &it.Text, &it.Precision) == nil {
				opts.Currencies = append(opts.Currencies, it)
				if strings.EqualFold(it.Text, defaultCurrencyISO) {
					opts.DefaultCurrencyID = it.ID
				}
			}
		}
	}
	if opts.DefaultCurrencyID == 0 && len(opts.Currencies) > 0 {
		opts.DefaultCurrencyID = opts.Currencies[0].ID
	}

	// Company Bank Accounts
	baRows, err := s.sqlDB().Query(`
		SELECT ba.c_bankaccount_id,
		       COALESCE(b.name, '') || ' - ' || COALESCE(ba.accountno, ''),
		       COALESCE(ba.accountno, ''),
		       COALESCE(b.name, ''),
		       COALESCE(ba.c_currency_id, 0),
		       COALESCE(ba.isdefault, 'N')
		FROM c_bankaccount ba
		JOIN c_bank b ON b.c_bank_id = ba.c_bank_id
		WHERE ba.ad_client_id = $1 AND ba.isactive = 'Y'
		ORDER BY b.name, ba.accountno
	`, clientID)
	if err == nil {
		defer baRows.Close()
		for baRows.Next() {
			var it CompanyBankAccountOption
			var isDef string
			if baRows.Scan(&it.ID, &it.Text, &it.AccountNo, &it.BankName, &it.CurrencyID, &isDef) == nil {
				it.IsDefault = isDef == "Y"
				opts.CompanyBankAccounts = append(opts.CompanyBankAccounts, it)
				if it.IsDefault && opts.DefaultBankAccID == 0 {
					opts.DefaultBankAccID = it.ID
				}
			}
		}
	}

	return opts, nil
}

func (s *Service) GetReceiptDetail(clientID, paymentID int64) (*ReceiptDetail, error) {
	var d ReceiptDetail
	err := s.sqlDB().QueryRow(`
		SELECT
			p.c_payment_id,
			COALESCE(p.documentno, ''),
			COALESCE(p.ad_client_id, 0),
			COALESCE(cl.name, ''),
			COALESCE(p.ad_org_id, 0),
			COALESCE(o.name, ''),
			COALESCE(p.c_doctype_id, 0),
			COALESCE(dt.name, ''),
			COALESCE(TO_CHAR(p.datetrx, 'YYYY-MM-DD'), ''),
			COALESCE(TO_CHAR(p.dateacct, 'YYYY-MM-DD'), ''),
			COALESCE(p.docstatus, 'DR'),
			COALESCE(p.processed, 'N'),
			COALESCE(p.isreceipt, 'Y'),
			COALESCE(p.c_bpartner_id, 0),
			COALESCE(bp.name, ''),
			COALESCE(p.c_currency_id, 0),
			COALESCE(c.iso_code, 'IDR'),
			COALESCE(c.stdprecision, 2),
			COALESCE(p.c_bankaccount_id, 0),
			COALESCE(b.name, '') || CASE WHEN ba.accountno IS NOT NULL AND ba.accountno <> '' THEN ' - ' || ba.accountno ELSE '' END,
			COALESCE(p.tendertype, 'T'),
			COALESCE(p.payamt, 0),
			COALESCE(p.description, ''),
			COALESCE(TO_CHAR(p.created, 'YYYY-MM-DD HH24:MI'), ''),
			COALESCE(u.name, ''),
			COALESCE(TO_CHAR(p.updated, 'YYYY-MM-DD HH24:MI'), '')
		FROM c_payment p
		LEFT JOIN ad_client cl ON cl.ad_client_id = p.ad_client_id
		LEFT JOIN ad_org o ON o.ad_org_id = p.ad_org_id
		LEFT JOIN c_doctype dt ON dt.c_doctype_id = p.c_doctype_id
		LEFT JOIN c_bpartner bp ON bp.c_bpartner_id = p.c_bpartner_id
		LEFT JOIN c_currency c ON c.c_currency_id = p.c_currency_id
		LEFT JOIN c_bankaccount ba ON ba.c_bankaccount_id = p.c_bankaccount_id
		LEFT JOIN c_bank b ON b.c_bank_id = ba.c_bank_id
		LEFT JOIN ad_user u ON u.ad_user_id = p.createdby
		WHERE p.c_payment_id = $1 AND p.ad_client_id = $2 AND p.isreceipt = 'Y' AND p.isactive = 'Y'
	`, paymentID, clientID).Scan(
		&d.ID, &d.DocumentNo, &d.ClientID, &d.ClientName,
		&d.OrgID, &d.OrgName, &d.DocTypeID, &d.DocTypeName,
		&d.DateTrx, &d.DateAcct, &d.DocStatus, &d.Processed, &d.IsReceipt,
		&d.CustomerID, &d.CustomerName, &d.CurrencyID, &d.CurrencyCode, &d.CurrencyPrecision,
		&d.BankAccountID, &d.BankAccountName, &d.TenderType, &d.PayAmt, &d.Description,
		&d.Created, &d.CreatedByName, &d.Updated,
	)
	if err != nil {
		return nil, fmt.Errorf("AR Receipt not found")
	}

	d.StatusLabel = getStatusLabel(d.DocStatus)

	_ = s.sqlDB().QueryRow(`
		SELECT EXISTS(
			SELECT 1 FROM ad_wf_activity wfa
			JOIN ad_table t ON t.ad_table_id = wfa.ad_table_id
			WHERE t.tablename = 'C_Payment' AND wfa.record_id = $1 AND wfa.processed = 'N'
		)
	`, paymentID).Scan(&d.HasActiveWorkflow)

	allocs, _ := s.GetAllocations(paymentID)
	d.Allocations = allocs

	return &d, nil
}

func (s *Service) GetAllocations(paymentID int64) ([]ReceiptAllocation, error) {
	items := make([]ReceiptAllocation, 0)
	rows, err := s.sqlDB().Query(`
		SELECT
			pa.c_paymentallocate_id,
			COALESCE(pa.c_invoice_id, 0),
			COALESCE(i.documentno, ''),
			COALESCE(TO_CHAR(i.dateinvoiced, 'YYYY-MM-DD'), ''),
			COALESCE(TO_CHAR(COALESCE(ips.duedate, paymenttermduedate(i.c_paymentterm_id, i.dateinvoiced)), 'YYYY-MM-DD'), ''),
			COALESCE(i.totallines, 0),
			COALESCE(i.grandtotal, 0),
			COALESCE(invoiceopen(i.c_invoice_id, 0), 0),
			COALESCE(pa.invoiceamt, 0),
			COALESCE(pa.amount, 0),
			COALESCE(pa.discountamt, 0),
			COALESCE(pa.writeoffamt, 0),
			COALESCE(pa.overunderamt, 0)
		FROM c_paymentallocate pa
		LEFT JOIN c_invoice i ON i.c_invoice_id = pa.c_invoice_id
		LEFT JOIN LATERAL (
			SELECT duedate FROM c_invoicepayschedule WHERE c_invoice_id = i.c_invoice_id ORDER BY duedate ASC LIMIT 1
		) ips ON true
		WHERE pa.c_payment_id = $1 AND pa.isactive = 'Y'
		ORDER BY pa.c_paymentallocate_id DESC
	`, paymentID)
	if err != nil {
		return items, err
	}
	defer rows.Close()
	for rows.Next() {
		var a ReceiptAllocation
		if rows.Scan(
			&a.ID, &a.InvoiceID, &a.InvoiceDocumentNo, &a.DateInvoiced, &a.DueDate,
			&a.InvoiceTotalLines, &a.InvoiceGrandTotal, &a.InvoiceOpenAmt,
			&a.InvoiceAmt, &a.Amount, &a.DiscountAmt, &a.WriteOffAmt, &a.OverUnderAmt,
		) == nil {
			items = append(items, a)
		}
	}
	return items, nil
}

func (s *Service) CreateReceipt(token string, clientID int64, req CreateReceiptRequest) (int64, error) {
	if err := s.validateHeaderMasterReferences(clientID, req.OrgID, req.CustomerID, req.DocTypeID, req.CurrencyID, req.BankAccountID); err != nil {
		return 0, err
	}

	dateAcct := req.DateAcct
	if dateAcct == "" {
		dateAcct = req.PaymentDate
	}

	payload := map[string]interface{}{
		"AD_Client_ID":  clientID,
		"AD_Org_ID":     req.OrgID,
		"C_DocType_ID":  req.DocTypeID,
		"DateTrx":       req.PaymentDate,
		"DateAcct":      dateAcct,
		"IsReceipt":     true,
		"C_BPartner_ID": req.CustomerID,
		"C_Currency_ID": req.CurrencyID,
		"TenderType":    req.PaymentRule,
		"PayAmt":        round2(req.PayAmt),
	}
	if req.Description != "" {
		payload["Description"] = req.Description
	}
	if req.BankAccountID > 0 {
		payload["C_BankAccount_ID"] = req.BankAccountID
	}

	parsed, err := s.idempiereClient.PostModel(token, "c_payment", payload)
	if err != nil {
		return 0, fmt.Errorf("failed to create AR Receipt: %w", err)
	}
	if idVal, ok := parsed["id"].(float64); ok && idVal > 0 {
		return int64(idVal), nil
	}
	if idVal, ok := parsed["C_Payment_ID"].(float64); ok && idVal > 0 {
		return int64(idVal), nil
	}
	return 0, fmt.Errorf("AR Receipt created but ID not returned")
}

func (s *Service) UpdateReceipt(token string, clientID, paymentID int64, req UpdateReceiptRequest) error {
	existing, err := s.GetReceiptDetail(clientID, paymentID)
	if err != nil {
		return err
	}
	if isReadOnlyStatus(existing.DocStatus) {
		return fmt.Errorf("Completed, closed, voided, or reversed AR Receipt cannot be modified")
	}

	hasLines := len(existing.Allocations) > 0
	if hasLines {
		if req.CustomerID != nil && *req.CustomerID > 0 && *req.CustomerID != existing.CustomerID {
			return fmt.Errorf("Customer cannot be changed because this AR Receipt already has invoice allocations")
		}
		if req.CurrencyID != nil && *req.CurrencyID > 0 && *req.CurrencyID != existing.CurrencyID {
			return fmt.Errorf("Currency cannot be changed because this AR Receipt already has invoice allocations")
		}
	}

	effectiveOrgID := existing.OrgID
	if req.OrgID != nil && *req.OrgID > 0 {
		effectiveOrgID = *req.OrgID
	}
	effectiveCustomerID := existing.CustomerID
	if req.CustomerID != nil && *req.CustomerID > 0 {
		effectiveCustomerID = *req.CustomerID
	}
	effectiveCurrencyID := existing.CurrencyID
	if req.CurrencyID != nil && *req.CurrencyID > 0 {
		effectiveCurrencyID = *req.CurrencyID
	}
	effectiveDocTypeID := existing.DocTypeID
	if req.DocTypeID != nil && *req.DocTypeID > 0 {
		effectiveDocTypeID = *req.DocTypeID
	}
	effectiveBankAccountID := existing.BankAccountID
	if req.BankAccountID != nil {
		effectiveBankAccountID = *req.BankAccountID
	}

	if err := s.validateHeaderMasterReferences(clientID, effectiveOrgID, effectiveCustomerID, effectiveDocTypeID, effectiveCurrencyID, effectiveBankAccountID); err != nil {
		return err
	}

	payload := map[string]interface{}{}
	if req.OrgID != nil && *req.OrgID > 0 {
		payload["AD_Org_ID"] = *req.OrgID
	}
	if req.CustomerID != nil && *req.CustomerID > 0 && !hasLines {
		payload["C_BPartner_ID"] = *req.CustomerID
	}
	if req.PaymentDate != "" {
		payload["DateTrx"] = req.PaymentDate
	}
	if req.DateAcct != "" {
		payload["DateAcct"] = req.DateAcct
	}
	if req.DocTypeID != nil && *req.DocTypeID > 0 {
		payload["C_DocType_ID"] = *req.DocTypeID
	}
	if req.CurrencyID != nil && *req.CurrencyID > 0 && !hasLines {
		payload["C_Currency_ID"] = *req.CurrencyID
	}
	if req.PaymentRule != "" {
		payload["TenderType"] = req.PaymentRule
	}
	if req.PayAmt != nil {
		payload["PayAmt"] = round2(*req.PayAmt)
	}
	if req.Description != nil {
		payload["Description"] = *req.Description
	}
	if req.BankAccountID != nil && *req.BankAccountID > 0 {
		payload["C_BankAccount_ID"] = *req.BankAccountID
	}

	_, err = s.idempiereClient.PutModel(token, "c_payment", int(paymentID), payload)
	if err != nil {
		return fmt.Errorf("failed to update AR Receipt: %w", err)
	}
	return nil
}

func (s *Service) DeleteReceipt(token string, clientID, paymentID int64) error {
	var docStatus string
	err := s.sqlDB().QueryRow(`
		SELECT docstatus FROM c_payment
		WHERE c_payment_id = $1 AND ad_client_id = $2 AND isreceipt = 'Y' AND isactive = 'Y'
	`, paymentID, clientID).Scan(&docStatus)
	if err != nil {
		return fmt.Errorf("AR Receipt not found")
	}
	if docStatus != "DR" {
		return fmt.Errorf("only Draft receipts can be deleted")
	}
	if err := s.idempiereClient.DeleteModel(token, "c_payment", int(paymentID)); err != nil {
		return fmt.Errorf("failed to delete AR Receipt: %w", err)
	}
	return nil
}

func (s *Service) ProcessReceipt(token string, clientID, paymentID int64, docAction string) error {
	var docStatus string
	err := s.sqlDB().QueryRow(`
		SELECT COALESCE(docstatus, 'DR') FROM c_payment
		WHERE c_payment_id = $1 AND ad_client_id = $2 AND isreceipt = 'Y' AND isactive = 'Y'
	`, paymentID, clientID).Scan(&docStatus)
	if err != nil {
		return fmt.Errorf("AR Receipt not found")
	}

	validTransitions := map[string][]string{
		"CO": {"DR", "IP"},
		"VO": {"DR"},
		"RC": {"CO"},
		"CL": {"CO"},
	}
	allowedFrom, ok := validTransitions[docAction]
	if !ok {
		return fmt.Errorf("invalid document action: %s", docAction)
	}
	allowed := false
	for _, st := range allowedFrom {
		if docStatus == st {
			allowed = true
			break
		}
	}
	if !allowed {
		return fmt.Errorf("action %s is not allowed for current document status (%s)", docAction, docStatus)
	}

	payload := map[string]interface{}{
		"doc-action": docAction,
	}
	_, err = s.idempiereClient.PutModel(token, "c_payment", int(paymentID), payload)
	if err != nil {
		return fmt.Errorf("failed to process AR Receipt: %w", err)
	}
	return nil
}

func (s *Service) GetOpenInvoices(clientID, paymentID int64, search string, page, perPage int) (*OpenInvoiceListResponse, error) {
	if page < 1 {
		page = 1
	}
	if perPage < 1 || perPage > 100 {
		perPage = 20
	}
	offset := (page - 1) * perPage

	var customerID, currencyID int64
	err := s.sqlDB().QueryRow(`
		SELECT c_bpartner_id, c_currency_id FROM c_payment
		WHERE c_payment_id = $1 AND ad_client_id = $2 AND isreceipt = 'Y' AND isactive = 'Y'
	`, paymentID, clientID).Scan(&customerID, &currencyID)
	if err != nil {
		return nil, fmt.Errorf("AR Receipt not found")
	}
	if customerID <= 0 {
		return &OpenInvoiceListResponse{Data: []OpenInvoiceItem{}, Total: 0, Page: page, PerPage: perPage, TotalPages: 1}, nil
	}

	args := []interface{}{paymentID, clientID, customerID, currencyID}
	searchClause := ""
	if search != "" {
		searchClause = " AND i.documentno ILIKE $5"
		args = append(args, "%"+search+"%")
	}

	baseQuery := fmt.Sprintf(`
		SELECT
			i.c_invoice_id,
			COALESCE(i.documentno, ''),
			COALESCE(TO_CHAR(i.dateinvoiced, 'YYYY-MM-DD'), ''),
			COALESCE(i.grandtotal, 0),
			COALESCE(i.docstatus, ''),
			COALESCE(invoiceopen(i.c_invoice_id, 0), 0) AS invoice_open_amt,
			COALESCE(SUM(CASE WHEN p.docstatus NOT IN ('VO', 'RE') THEN pa.amount + pa.discountamt + pa.writeoffamt ELSE 0 END), 0) AS allocated_by_this_payment,
			(COALESCE(invoiceopen(i.c_invoice_id, 0), 0) - COALESCE(SUM(CASE WHEN p.docstatus NOT IN ('VO', 'RE') THEN pa.amount + pa.discountamt + pa.writeoffamt ELSE 0 END), 0)) AS open_amt
		FROM c_invoice i
		LEFT JOIN c_paymentallocate pa ON pa.c_invoice_id = i.c_invoice_id AND pa.c_payment_id = $1 AND pa.isactive = 'Y'
		LEFT JOIN c_payment p ON p.c_payment_id = pa.c_payment_id
		WHERE i.ad_client_id = $2
		  AND i.c_bpartner_id = $3
		  AND i.c_currency_id = $4
		  AND i.issotrx = 'Y'
		  AND i.docstatus IN ('CO', 'CL')
		  AND i.isactive = 'Y'
		  %s
		GROUP BY i.c_invoice_id, i.documentno, i.dateinvoiced, i.grandtotal, i.docstatus
		HAVING (COALESCE(invoiceopen(i.c_invoice_id, 0), 0) - COALESCE(SUM(CASE WHEN p.docstatus NOT IN ('VO', 'RE') THEN pa.amount + pa.discountamt + pa.writeoffamt ELSE 0 END), 0)) > 0
	`, searchClause)

	var total int
	_ = s.sqlDB().QueryRow("SELECT COUNT(*) FROM ("+baseQuery+") sub", args...).Scan(&total)

	nextArg := len(args) + 1
	finalSQL := fmt.Sprintf("%s ORDER BY i.dateinvoiced ASC LIMIT $%d OFFSET $%d", baseQuery, nextArg, nextArg+1)
	rows, err := s.sqlDB().Query(finalSQL, append(args, perPage, offset)...)
	if err != nil {
		return nil, fmt.Errorf("failed to fetch open invoices: %w", err)
	}
	defer rows.Close()

	items := make([]OpenInvoiceItem, 0)
	for rows.Next() {
		var it OpenInvoiceItem
		if rows.Scan(
			&it.InvoiceID, &it.DocumentNo, &it.DateInvoiced,
			&it.GrandTotal, &it.DocStatus, &it.InvoiceOpenAmt,
			&it.AllocatedByThisPayment, &it.OpenAmt,
		) == nil {
			items = append(items, it)
		}
	}

	totalPages := int(math.Ceil(float64(total) / float64(perPage)))
	if totalPages < 1 {
		totalPages = 1
	}
	return &OpenInvoiceListResponse{
		Data:       items,
		Total:      total,
		Page:       page,
		PerPage:    perPage,
		TotalPages: totalPages,
	}, nil
}

func validateAllocationAmounts(req StoreAllocationRequest) error {
	invoiceAmt := round2(req.InvoiceAmt)
	lineTotal := round2(req.Amount + req.DiscountAmt + req.WriteOffAmt + req.OverUnderAmt)
	if math.Abs(invoiceAmt-lineTotal) > 0.01 {
		return fmt.Errorf(
			"allocation total (%.2f) must equal Invoice Amount (%.2f); difference: %.2f",
			lineTotal, invoiceAmt, round2(invoiceAmt-lineTotal),
		)
	}
	return nil
}

func (s *Service) StoreAllocation(token string, clientID, paymentID int64, req StoreAllocationRequest) error {
	var orgID, customerID, currencyID int64
	var docStatus string
	if err := s.sqlDB().QueryRow(`
		SELECT ad_org_id, c_bpartner_id, c_currency_id, COALESCE(docstatus, 'DR')
		FROM c_payment
		WHERE c_payment_id = $1 AND ad_client_id = $2 AND isreceipt = 'Y' AND isactive = 'Y'
	`, paymentID, clientID).Scan(&orgID, &customerID, &currencyID, &docStatus); err != nil {
		return fmt.Errorf("AR Receipt not found")
	}
	if isReadOnlyStatus(docStatus) {
		return fmt.Errorf("Completed, closed, voided, or reversed AR Receipt cannot be modified")
	}
	if err := s.validateInvoiceForReceipt(clientID, customerID, currencyID, req.InvoiceID); err != nil {
		return err
	}
	if err := validateAllocationAmounts(req); err != nil {
		return err
	}

	payload := map[string]interface{}{
		"AD_Client_ID": clientID,
		"AD_Org_ID":    orgID,
		"C_Payment_ID": paymentID,
		"C_Invoice_ID": req.InvoiceID,
		"InvoiceAmt":   round2(req.InvoiceAmt),
		"Amount":       round2(req.Amount),
		"DiscountAmt":  round2(req.DiscountAmt),
		"WriteOffAmt":  round2(req.WriteOffAmt),
		"OverUnderAmt": round2(req.OverUnderAmt),
	}
	_, err := s.idempiereClient.PostModel(token, "c_paymentallocate", payload)
	if err != nil {
		return fmt.Errorf("failed to create payment allocation: %w", err)
	}

	s.syncHeaderPayAmt(token, paymentID)
	return nil
}

func (s *Service) StoreBatchAllocation(token string, clientID, paymentID int64, invoices []StoreAllocationRequest) (int, error) {
	var orgID, customerID, currencyID int64
	var docStatus string
	if err := s.sqlDB().QueryRow(`
		SELECT ad_org_id, c_bpartner_id, c_currency_id, COALESCE(docstatus, 'DR')
		FROM c_payment
		WHERE c_payment_id = $1 AND ad_client_id = $2 AND isreceipt = 'Y' AND isactive = 'Y'
	`, paymentID, clientID).Scan(&orgID, &customerID, &currencyID, &docStatus); err != nil {
		return 0, fmt.Errorf("AR Receipt not found")
	}
	if isReadOnlyStatus(docStatus) {
		return 0, fmt.Errorf("Completed, closed, voided, or reversed AR Receipt cannot be modified")
	}

	for _, inv := range invoices {
		if err := s.validateInvoiceForReceipt(clientID, customerID, currencyID, inv.InvoiceID); err != nil {
			return 0, err
		}
		if err := validateAllocationAmounts(inv); err != nil {
			return 0, err
		}
	}

	successCount := 0
	var errs []string
	for _, inv := range invoices {
		payload := map[string]interface{}{
			"AD_Client_ID": clientID,
			"AD_Org_ID":    orgID,
			"C_Payment_ID": paymentID,
			"C_Invoice_ID": inv.InvoiceID,
			"InvoiceAmt":   round2(inv.InvoiceAmt),
			"Amount":       round2(inv.Amount),
			"DiscountAmt":  round2(inv.DiscountAmt),
			"WriteOffAmt":  round2(inv.WriteOffAmt),
			"OverUnderAmt": round2(inv.OverUnderAmt),
		}
		if _, err := s.idempiereClient.PostModel(token, "c_paymentallocate", payload); err != nil {
			errs = append(errs, fmt.Sprintf("Invoice #%d: %v", inv.InvoiceID, err))
		} else {
			successCount++
		}
	}

	if successCount > 0 {
		s.syncHeaderPayAmt(token, paymentID)
	}
	if successCount == 0 {
		return 0, fmt.Errorf("failed to allocate invoices: %s", strings.Join(errs, "; "))
	}
	return successCount, nil
}

func (s *Service) UpdateAllocation(token string, clientID, paymentID, allocID int64, req StoreAllocationRequest) error {
	var orgID, customerID, currencyID int64
	var docStatus string
	if err := s.sqlDB().QueryRow(`
		SELECT ad_org_id, c_bpartner_id, c_currency_id, COALESCE(docstatus, 'DR')
		FROM c_payment
		WHERE c_payment_id = $1 AND ad_client_id = $2 AND isreceipt = 'Y' AND isactive = 'Y'
	`, paymentID, clientID).Scan(&orgID, &customerID, &currencyID, &docStatus); err != nil {
		return fmt.Errorf("AR Receipt not found")
	}
	if isReadOnlyStatus(docStatus) {
		return fmt.Errorf("Completed, closed, voided, or reversed AR Receipt cannot be modified")
	}

	var existingInvoiceID int64
	if err := s.sqlDB().QueryRow(`
		SELECT c_invoice_id FROM c_paymentallocate
		WHERE c_paymentallocate_id = $1 AND c_payment_id = $2 AND isactive = 'Y'
	`, allocID, paymentID).Scan(&existingInvoiceID); err != nil {
		return fmt.Errorf("Allocation line not found on this AR Receipt")
	}
	if req.InvoiceID != existingInvoiceID {
		return fmt.Errorf("Invoice on an existing allocation line cannot be changed; delete the line and add a new one")
	}
	if err := s.validateInvoiceForReceipt(clientID, customerID, currencyID, req.InvoiceID); err != nil {
		return err
	}
	if err := validateAllocationAmounts(req); err != nil {
		return err
	}

	payload := map[string]interface{}{
		"AD_Client_ID": clientID,
		"AD_Org_ID":    orgID,
		"C_Payment_ID": paymentID,
		"C_Invoice_ID": req.InvoiceID,
		"InvoiceAmt":   round2(req.InvoiceAmt),
		"Amount":       round2(req.Amount),
		"DiscountAmt":  round2(req.DiscountAmt),
		"WriteOffAmt":  round2(req.WriteOffAmt),
		"OverUnderAmt": round2(req.OverUnderAmt),
	}
	_, err := s.idempiereClient.PutModel(token, "c_paymentallocate", int(allocID), payload)
	if err != nil {
		return fmt.Errorf("failed to update payment allocation: %w", err)
	}

	s.syncHeaderPayAmt(token, paymentID)
	return nil
}

func (s *Service) DeleteAllocations(token string, clientID, paymentID int64, lineIDs []int64) error {
	if err := s.ensureEditable(clientID, paymentID); err != nil {
		return err
	}
	deleted := 0
	var errs []string
	for _, id := range lineIDs {
		if err := s.idempiereClient.DeleteModel(token, "c_paymentallocate", int(id)); err != nil {
			errs = append(errs, fmt.Sprintf("#%d: %v", id, err))
		} else {
			deleted++
		}
	}
	if deleted > 0 {
		s.syncHeaderPayAmt(token, paymentID)
	}
	if len(errs) > 0 {
		return fmt.Errorf("some allocations failed to delete: %s", strings.Join(errs, "; "))
	}
	return nil
}

func (s *Service) GetJournals(paymentID int64) ([]JournalItem, error) {
	items := make([]JournalItem, 0)

	// Consolidated journals: C_Payment + linked C_AllocationHdr
	rows, err := s.sqlDB().Query(`
		WITH target_docs AS (
			SELECT $1::int AS ad_table_id, p.c_payment_id AS record_id, 'AR Receipt'::text AS source_label, COALESCE(p.documentno, '#' || p.c_payment_id::text) AS doc_no
			FROM c_payment p
			WHERE p.c_payment_id = $2
			UNION
			SELECT DISTINCT $3::int AS ad_table_id, ah.c_allocationhdr_id AS record_id, 'Allocation AR Receipt'::text AS source_label, COALESCE(ah.documentno, 'Alloc #' || ah.c_allocationhdr_id::text) AS doc_no
			FROM c_allocationline al
			JOIN c_allocationhdr ah ON ah.c_allocationhdr_id = al.c_allocationhdr_id
			WHERE al.c_payment_id = $2 AND al.isactive = 'Y'
		)
		SELECT
			fa.fact_acct_id,
			td.source_label,
			td.doc_no,
			COALESCE(ev.value, ''),
			COALESCE(ev.name, ''),
			COALESCE(fa.description, ''),
			COALESCE(fa.amtsourcedr, 0),
			COALESCE(fa.amtsourcecr, 0),
			COALESCE(fa.amtacctdr, 0),
			COALESCE(fa.amtacctcr, 0)
		FROM fact_acct fa
		JOIN target_docs td ON td.ad_table_id = fa.ad_table_id AND td.record_id = fa.record_id
		JOIN c_elementvalue ev ON ev.c_elementvalue_id = fa.account_id
		ORDER BY fa.fact_acct_id ASC
	`, CPaymentTableID, paymentID, CAllocationHdrTableID)
	if err != nil {
		return items, err
	}
	defer rows.Close()
	for rows.Next() {
		var j JournalItem
		if rows.Scan(&j.FactAcctID, &j.SourceLabel, &j.DocNo, &j.AccountValue, &j.AccountName, &j.Description, &j.AmtSourceDr, &j.AmtSourceCr, &j.AmtAcctDr, &j.AmtAcctCr) == nil {
			items = append(items, j)
		}
	}
	return items, nil
}

func (s *Service) RepostReceipt(token string, clientID, paymentID int64) error {
	var dateAcct string
	if err := s.sqlDB().QueryRow(`
		SELECT COALESCE(TO_CHAR(dateacct, 'YYYY-MM-DD'), TO_CHAR(datetrx, 'YYYY-MM-DD'), '')
		FROM c_payment
		WHERE c_payment_id = $1 AND ad_client_id = $2 AND isreceipt = 'Y'
	`, paymentID, clientID).Scan(&dateAcct); err != nil {
		return fmt.Errorf("AR Receipt not found")
	}

	payload := map[string]interface{}{
		"AD_Client_ID":  clientID,
		"AD_Table_ID":   CPaymentTableID,
		"DeletePosting": true,
	}
	if dateAcct != "" {
		payload["DateAcct"] = dateAcct
		payload["DateAcct_To"] = dateAcct
	}

	_, err := s.idempiereClient.PostProcess(token, "fact_acct_reset", payload)
	if err != nil {
		return fmt.Errorf("failed to re-post AR Receipt: %w", err)
	}
	return nil
}
