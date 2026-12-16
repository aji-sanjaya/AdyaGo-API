package appayment

import (
	"database/sql"
	"encoding/base64"
	"fmt"
	"math"
	"strings"
	"time"

	"factoryhub-go/internal/database"
	"factoryhub-go/internal/idempiere"
)

const (
	CPaymentTableID       = 335
	DefaultAPDocTypeID    = 1000009
	RefInstructionMode    = 1000031
	RefInstructionSession = 1000032
	RefServiceCode        = 1000033
	RefBankCharge         = 1000034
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

func (s *Service) ListPayments(
	clientID int64,
	search, status string,
	vendorID, orgID, bankAccountID int64,
	dateStart, dateEnd string,
	page, perPage int,
) (*PaymentListResponse, error) {
	if page < 1 {
		page = 1
	}
	if perPage < 1 || perPage > 100 {
		perPage = 10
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
		  AND p.isreceipt = 'N'
		  AND p.isactive = 'Y'
		  AND dt.docbasetype = 'APP'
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
	if vendorID > 0 {
		whereExtra += fmt.Sprintf(" AND p.c_bpartner_id = $%d", argIdx)
		args = append(args, vendorID)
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
		return nil, fmt.Errorf("failed to count AP payments: %w", err)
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
		  AND p.isreceipt = 'N'
		  AND p.isactive = 'Y'
		  AND dt.docbasetype = 'APP'
		  AND p.datetrx >= date_trunc('month', CURRENT_DATE)
		  AND p.datetrx < date_trunc('month', CURRENT_DATE) + interval '1 month'
	`
	var stats PaymentStats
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
		return nil, fmt.Errorf("failed to list AP payments: %w", err)
	}
	defer rows.Close()

	items := make([]PaymentListItem, 0)
	for rows.Next() {
		var item PaymentListItem
		if err := rows.Scan(
			&item.ID, &item.DocumentNo, &item.DateTrx, &item.DateAcct, &item.DocStatus,
			&item.OrgID, &item.OrgName, &item.DocTypeID, &item.DocTypeName,
			&item.VendorID, &item.VendorName, &item.BankAccountID, &item.BankAccountName,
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

	return &PaymentListResponse{
		Data:       items,
		Total:      total,
		Page:       page,
		PerPage:    perPage,
		TotalPages: totalPages,
		Stats:      stats,
	}, nil
}

func (s *Service) GetOptions(clientID, roleID int64) (*PaymentOptions, error) {
	opts := &PaymentOptions{
		Organizations:       make([]OptionItem, 0),
		Vendors:             make([]OptionItem, 0),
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
		BankInfoOptions: BankInfoOptions{
			InstructionMode:    make([]StringOptionItem, 0),
			InstructionSession: make([]StringOptionItem, 0),
			ServiceCode:        make([]StringOptionItem, 0),
			BankCharge:         make([]StringOptionItem, 0),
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

	// Vendors
	vendorRows, err := s.sqlDB().Query(`
		SELECT c_bpartner_id, name, COALESCE(value, '')
		FROM c_bpartner
		WHERE isactive = 'Y' AND ad_client_id = $1 AND isvendor = 'Y'
		ORDER BY name
		LIMIT 1500
	`, clientID)
	if err == nil {
		defer vendorRows.Close()
		for vendorRows.Next() {
			var it OptionItem
			if vendorRows.Scan(&it.ID, &it.Text, &it.Code) == nil {
				opts.Vendors = append(opts.Vendors, it)
			}
		}
	}

	// Doc Types (APP)
	dtRows, err := s.sqlDB().Query(`
		SELECT c_doctype_id, name
		FROM c_doctype
		WHERE isactive = 'Y' AND docbasetype = 'APP' AND ad_client_id = $1
		ORDER BY c_doctype_id ASC
	`, clientID)
	if err == nil {
		defer dtRows.Close()
		for dtRows.Next() {
			var it OptionItem
			if dtRows.Scan(&it.ID, &it.Text) == nil {
				opts.DocTypes = append(opts.DocTypes, it)
				if opts.DefaultDocTypeID == 0 {
					opts.DefaultDocTypeID = it.ID
				}
				if it.ID == DefaultAPDocTypeID {
					opts.DefaultDocTypeID = it.ID
				}
			}
		}
	}

	// Currencies
	curRows, err := s.sqlDB().Query(`
		SELECT c_currency_id, iso_code, COALESCE(stdprecision, 2)
		FROM c_currency
		WHERE isactive = 'Y'
		ORDER BY iso_code
	`)
	if err == nil {
		defer curRows.Close()
		for curRows.Next() {
			var it OptionItem
			if curRows.Scan(&it.ID, &it.Text, &it.Precision) == nil {
				opts.Currencies = append(opts.Currencies, it)
				if it.Text == "IDR" {
					opts.DefaultCurrencyID = it.ID
				}
			}
		}
		if opts.DefaultCurrencyID == 0 && len(opts.Currencies) > 0 {
			opts.DefaultCurrencyID = opts.Currencies[0].ID
		}
	}

	// Company Bank Accounts
	baRows, err := s.sqlDB().Query(`
		SELECT ba.c_bankaccount_id, COALESCE(ba.accountno, ''), COALESCE(b.name, ''), COALESCE(ba.c_currency_id, 0), COALESCE(ba.isdefault, 'N')
		FROM c_bankaccount ba
		LEFT JOIN c_bank b ON b.c_bank_id = ba.c_bank_id
		WHERE ba.ad_client_id = $1 AND ba.isactive = 'Y'
		ORDER BY ba.accountno
	`, clientID)
	if err == nil {
		defer baRows.Close()
		for baRows.Next() {
			var it CompanyBankAccountOption
			var isDef string
			if baRows.Scan(&it.ID, &it.AccountNo, &it.BankName, &it.CurrencyID, &isDef) == nil {
				it.IsDefault = isDef == "Y"
				it.Text = it.AccountNo
				if it.BankName != "" {
					it.Text += " - " + it.BankName
				}
				if it.IsDefault && opts.DefaultBankAccID == 0 {
					opts.DefaultBankAccID = it.ID
				}
				opts.CompanyBankAccounts = append(opts.CompanyBankAccounts, it)
			}
		}
	}

	// Bank Information ref lists
	refRows, err := s.sqlDB().Query(`
		SELECT ad_reference_id, value, name
		FROM ad_ref_list
		WHERE ad_reference_id IN ($1, $2, $3, $4) AND isactive = 'Y'
		ORDER BY name
	`, RefInstructionMode, RefInstructionSession, RefServiceCode, RefBankCharge)
	if err == nil {
		defer refRows.Close()
		for refRows.Next() {
			var refID int64
			var it StringOptionItem
			if refRows.Scan(&refID, &it.ID, &it.Text) == nil {
				switch refID {
				case RefInstructionMode:
					opts.BankInfoOptions.InstructionMode = append(opts.BankInfoOptions.InstructionMode, it)
				case RefInstructionSession:
					opts.BankInfoOptions.InstructionSession = append(opts.BankInfoOptions.InstructionSession, it)
				case RefServiceCode:
					opts.BankInfoOptions.ServiceCode = append(opts.BankInfoOptions.ServiceCode, it)
				case RefBankCharge:
					opts.BankInfoOptions.BankCharge = append(opts.BankInfoOptions.BankCharge, it)
				}
			}
		}
	}

	return opts, nil
}

func (s *Service) GetPartnerBankAccounts(clientID, vendorID int64) ([]PartnerBankAccountOption, error) {
	items := make([]PartnerBankAccountOption, 0)
	if vendorID <= 0 {
		return items, nil
	}
	rows, err := s.sqlDB().Query(`
		SELECT ba.c_bp_bankaccount_id, COALESCE(ba.accountno, ''), COALESCE(ba.a_name, ''), COALESCE(ba.c_bank_id, 0), COALESCE(b.name, '')
		FROM c_bp_bankaccount ba
		LEFT JOIN c_bank b ON b.c_bank_id = ba.c_bank_id
		WHERE ba.c_bpartner_id = $1 AND ba.ad_client_id = $2 AND ba.isactive = 'Y'
		ORDER BY ba.accountno
	`, vendorID, clientID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var it PartnerBankAccountOption
		if rows.Scan(&it.ID, &it.AccountNo, &it.AccountNm, &it.BankID, &it.BankName) == nil {
			it.Text = it.AccountNo
			if it.BankName != "" {
				it.Text += " - " + it.BankName
			}
			items = append(items, it)
		}
	}
	return items, nil
}

func (s *Service) getClientLogoBase64(clientID int64) string {
	var binaryData []byte
	err := s.sqlDB().QueryRow(`
		SELECT img.binarydata
		FROM ad_clientinfo ci
		JOIN ad_image img ON img.ad_image_id = COALESCE(ci.logoreport_id, ci.logo_id)
		WHERE ci.ad_client_id = $1 AND img.binarydata IS NOT NULL
	`, clientID).Scan(&binaryData)
	if err != nil || len(binaryData) == 0 {
		return ""
	}
	mime := "image/png"
	if len(binaryData) > 2 && binaryData[0] == 0xFF && binaryData[1] == 0xD8 {
		mime = "image/jpeg"
	}
	return fmt.Sprintf("data:%s;base64,%s", mime, base64.StdEncoding.EncodeToString(binaryData))
}

func (s *Service) GetPaymentDetail(clientID, paymentID int64) (*PaymentDetail, error) {
	var d PaymentDetail
	var bpBankAcc sql.NullInt64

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
			COALESCE(p.isreceipt, 'N'),
			COALESCE(p.c_bpartner_id, 0),
			COALESCE(bp.name, ''),
			COALESCE(p.c_currency_id, 0),
			COALESCE(c.iso_code, 'IDR'),
			COALESCE(c.stdprecision, 2),
			COALESCE(p.c_bankaccount_id, 0),
			COALESCE(ba.accountno, '') || CASE WHEN b.name IS NOT NULL AND b.name <> '' THEN ' - ' || b.name ELSE '' END,
			p.c_bp_bankaccount_id,
			COALESCE(p.tendertype, 'T'),
			COALESCE(p.payamt, 0),
			COALESCE(p.description, ''),
			COALESCE(TO_CHAR(p.instructiondate, 'YYYY-MM-DD'), ''),
			COALESCE(p.instructionmode, ''),
			COALESCE(p.instructionsession, ''),
			COALESCE(p.servicecode, ''),
			COALESCE(p.bankcharge, ''),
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
		WHERE p.c_payment_id = $1 AND p.ad_client_id = $2
	`, paymentID, clientID).Scan(
		&d.ID, &d.DocumentNo, &d.ClientID, &d.ClientName,
		&d.OrgID, &d.OrgName, &d.DocTypeID, &d.DocTypeName,
		&d.DateTrx, &d.DateAcct, &d.DocStatus, &d.Processed, &d.IsReceipt,
		&d.VendorID, &d.VendorName, &d.CurrencyID, &d.CurrencyCode, &d.CurrencyPrecision,
		&d.BankAccountID, &d.BankAccountName, &bpBankAcc,
		&d.TenderType, &d.PayAmt, &d.Description,
		&d.InstructionDate, &d.InstructionMode, &d.InstructionSession,
		&d.ServiceCode, &d.BankCharge,
		&d.Created, &d.CreatedByName, &d.Updated,
	)
	if err != nil {
		return nil, fmt.Errorf("AP payment not found: %w", err)
	}
	if bpBankAcc.Valid {
		v := bpBankAcc.Int64
		d.BPBankAccountID = &v
	}
	d.StatusLabel = getStatusLabel(d.DocStatus)
	d.LogoBase64 = s.getClientLogoBase64(clientID)

	// Check active workflow
	var wfCount int
	_ = s.sqlDB().QueryRow(`
		SELECT COUNT(*)
		FROM ad_wf_activity a
		JOIN ad_table t ON t.ad_table_id = a.ad_table_id
		WHERE t.tablename = 'C_Payment' AND a.record_id = $1 AND a.processed = 'N'
	`, paymentID).Scan(&wfCount)
	d.HasActiveWorkflow = wfCount > 0

	// Fetch allocations
	allocs, _ := s.GetAllocations(paymentID)
	d.Allocations = allocs

	return &d, nil
}

func (s *Service) GetAllocations(paymentID int64) ([]PaymentAllocation, error) {
	items := make([]PaymentAllocation, 0)
	rows, err := s.sqlDB().Query(`
		SELECT
			pa.c_paymentallocate_id,
			COALESCE(pa.c_invoice_id, 0),
			COALESCE(i.documentno, ''),
			COALESCE(i.bpinvoiceno, ''),
			COALESCE(i.vatno, ''),
			COALESCE(TO_CHAR(i.dateinvoiced, 'YYYY-MM-DD'), ''),
			COALESCE(TO_CHAR(i.datereceived, 'YYYY-MM-DD'), ''),
			COALESCE(TO_CHAR(COALESCE(ips.duedate, paymenttermduedate(i.c_paymentterm_id, i.dateinvoiced)), 'YYYY-MM-DD'), ''),
			COALESCE(pt.netdays, 0),
			COALESCE(i.totallines, 0),
			COALESCE(i.grandtotal, 0),
			COALESCE(pa.invoiceamt, 0),
			COALESCE(pa.amount, 0),
			COALESCE(pa.discountamt, 0),
			COALESCE(pa.writeoffamt, 0),
			COALESCE(pa.overunderamt, 0)
		FROM c_paymentallocate pa
		LEFT JOIN c_invoice i ON i.c_invoice_id = pa.c_invoice_id
		LEFT JOIN c_paymentterm pt ON pt.c_paymentterm_id = i.c_paymentterm_id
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
		var a PaymentAllocation
		if rows.Scan(
			&a.ID, &a.InvoiceID, &a.InvoiceDocumentNo, &a.BPInvoiceNo, &a.VatNo,
			&a.DateInvoiced, &a.DateReceived, &a.DueDate, &a.NetDays,
			&a.InvoiceTotalLines, &a.InvoiceGrandTotal,
			&a.InvoiceAmt, &a.Amount, &a.DiscountAmt, &a.WriteOffAmt, &a.OverUnderAmt,
		) == nil {
			items = append(items, a)
		}
	}
	return items, nil
}

func validateBankInfo(docTypeID int64, processed string, instructionDate, instructionMode, instructionSession, serviceCode, bankCharge string) error {
	requiresMode := processed != "Y" && docTypeID == DefaultAPDocTypeID
	requiresSchedule := requiresMode && instructionMode != "1"

	if requiresMode && strings.TrimSpace(instructionMode) == "" {
		return fmt.Errorf("Instruction Mode is required for AP Payment")
	}
	if requiresSchedule && strings.TrimSpace(instructionDate) == "" {
		return fmt.Errorf("Instruction Date is required when Instruction Mode is not Immediate")
	}
	if requiresSchedule && strings.TrimSpace(instructionSession) == "" {
		return fmt.Errorf("Session is required when Instruction Mode is not Immediate")
	}
	if strings.TrimSpace(serviceCode) == "" {
		return fmt.Errorf("Service Code is required")
	}
	if strings.TrimSpace(bankCharge) == "" {
		return fmt.Errorf("Bank Charge is required")
	}
	return nil
}

func (s *Service) CreatePayment(token string, clientID int64, req CreatePaymentRequest) (int64, error) {
	serviceCode := req.ServiceCode
	if serviceCode == "" {
		serviceCode = "LBU"
	}
	bankCharge := req.BankCharge
	if bankCharge == "" {
		bankCharge = "BEN"
	}
	if err := validateBankInfo(req.DocTypeID, "N", req.InstructionDate, req.InstructionMode, req.InstructionSession, serviceCode, bankCharge); err != nil {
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
		"IsReceipt":     false,
		"C_BPartner_ID": req.VendorID,
		"C_Currency_ID": req.CurrencyID,
		"TenderType":    req.PaymentRule,
		"PayAmt":        req.PayAmt,
		"ServiceCode":   serviceCode,
		"BankCharge":    bankCharge,
	}
	if req.Description != "" {
		payload["Description"] = req.Description
	}
	if req.InstructionDate != "" {
		payload["InstructionDate"] = req.InstructionDate
	}
	if req.InstructionMode != "" {
		payload["InstructionMode"] = req.InstructionMode
	}
	if req.InstructionSession != "" {
		payload["InstructionSession"] = req.InstructionSession
	}
	if req.BPBankAccountID != nil && *req.BPBankAccountID > 0 {
		payload["C_BP_BankAccount_ID"] = *req.BPBankAccountID
	}

	bankAccountID := req.BankAccountID
	if bankAccountID <= 0 {
		_ = s.sqlDB().QueryRow(`
			SELECT c_bankaccount_id FROM c_bankaccount
			WHERE ad_client_id = $1 AND isactive = 'Y' AND isdefault = 'Y'
			LIMIT 1
		`, clientID).Scan(&bankAccountID)
	}
	if bankAccountID > 0 {
		payload["C_BankAccount_ID"] = bankAccountID
	}

	parsed, err := s.idempiereClient.PostModel(token, "c_payment", payload)
	if err != nil {
		return 0, fmt.Errorf("failed to create AP Payment: %w", err)
	}
	if idVal, ok := parsed["id"].(float64); ok && idVal > 0 {
		return int64(idVal), nil
	}
	if idVal, ok := parsed["C_Payment_ID"].(float64); ok && idVal > 0 {
		return int64(idVal), nil
	}
	return 0, fmt.Errorf("AP Payment created but ID not returned")
}

func (s *Service) UpdatePayment(token string, clientID, paymentID int64, req UpdatePaymentRequest) error {
	existing, err := s.GetPaymentDetail(clientID, paymentID)
	if err != nil {
		return err
	}

	docTypeID := existing.DocTypeID
	if req.DocTypeID != nil && *req.DocTypeID > 0 {
		docTypeID = *req.DocTypeID
	}
	instDate := existing.InstructionDate
	if req.InstructionDate != nil {
		instDate = *req.InstructionDate
	}
	instMode := existing.InstructionMode
	if req.InstructionMode != nil {
		instMode = *req.InstructionMode
	}
	instSession := existing.InstructionSession
	if req.InstructionSession != nil {
		instSession = *req.InstructionSession
	}
	serviceCode := existing.ServiceCode
	if req.ServiceCode != nil {
		serviceCode = *req.ServiceCode
	}
	bankCharge := existing.BankCharge
	if req.BankCharge != nil {
		bankCharge = *req.BankCharge
	}

	if err := validateBankInfo(docTypeID, existing.Processed, instDate, instMode, instSession, serviceCode, bankCharge); err != nil {
		return err
	}

	payload := map[string]interface{}{}
	if req.OrgID != nil && *req.OrgID > 0 {
		payload["AD_Org_ID"] = *req.OrgID
	}
	if req.VendorID != nil && *req.VendorID > 0 {
		payload["C_BPartner_ID"] = *req.VendorID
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
	if req.CurrencyID != nil && *req.CurrencyID > 0 {
		payload["C_Currency_ID"] = *req.CurrencyID
	}
	if req.PaymentRule != "" {
		payload["TenderType"] = req.PaymentRule
	}
	if req.PayAmt != nil {
		payload["PayAmt"] = *req.PayAmt
	}
	if req.Description != nil {
		payload["Description"] = *req.Description
	}
	if req.BankAccountID != nil && *req.BankAccountID > 0 {
		payload["C_BankAccount_ID"] = *req.BankAccountID
	}
	if req.HasBPBankAccount {
		if req.BPBankAccountID != nil && *req.BPBankAccountID > 0 {
			payload["C_BP_BankAccount_ID"] = *req.BPBankAccountID
		} else {
			payload["C_BP_BankAccount_ID"] = nil
		}
	}
	if req.InstructionDate != nil {
		if *req.InstructionDate == "" {
			payload["InstructionDate"] = nil
		} else {
			payload["InstructionDate"] = *req.InstructionDate
		}
	}
	if req.InstructionMode != nil {
		payload["InstructionMode"] = *req.InstructionMode
	}
	if req.InstructionSession != nil {
		payload["InstructionSession"] = *req.InstructionSession
	}
	if req.ServiceCode != nil {
		payload["ServiceCode"] = *req.ServiceCode
	}
	if req.BankCharge != nil {
		payload["BankCharge"] = *req.BankCharge
	}

	_, err = s.idempiereClient.PutModel(token, "c_payment", int(paymentID), payload)
	if err != nil {
		return fmt.Errorf("failed to update AP Payment: %w", err)
	}
	return nil
}

func (s *Service) DeletePayment(token string, clientID, paymentID int64) error {
	var docStatus string
	err := s.sqlDB().QueryRow(`SELECT docstatus FROM c_payment WHERE c_payment_id = $1 AND ad_client_id = $2`, paymentID, clientID).Scan(&docStatus)
	if err != nil {
		return fmt.Errorf("AP Payment not found")
	}
	if docStatus != "DR" {
		return fmt.Errorf("only Draft payments can be deleted")
	}
	if err := s.idempiereClient.DeleteModel(token, "c_payment", int(paymentID)); err != nil {
		return fmt.Errorf("failed to delete AP Payment: %w", err)
	}
	return nil
}

func (s *Service) ProcessPayment(token string, paymentID int64, docAction string) error {
	allowed := map[string]bool{"CO": true, "VO": true, "CL": true, "RC": true}
	if !allowed[docAction] {
		return fmt.Errorf("invalid document action: %s", docAction)
	}
	payload := map[string]interface{}{
		"doc-action": docAction,
	}
	_, err := s.idempiereClient.PutModel(token, "c_payment", int(paymentID), payload)
	if err != nil {
		return fmt.Errorf("failed to process AP Payment: %w", err)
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

	var vendorID, currencyID int64
	err := s.sqlDB().QueryRow(`SELECT c_bpartner_id, c_currency_id FROM c_payment WHERE c_payment_id = $1 AND ad_client_id = $2`, paymentID, clientID).Scan(&vendorID, &currencyID)
	if err != nil {
		return nil, fmt.Errorf("AP Payment not found")
	}
	if vendorID <= 0 {
		return &OpenInvoiceListResponse{Data: []OpenInvoiceItem{}, Total: 0, Page: page, PerPage: perPage, TotalPages: 1}, nil
	}

	args := []interface{}{paymentID, vendorID, currencyID}
	searchClause := ""
	if search != "" {
		searchClause = " AND (i.documentno ILIKE $4 OR COALESCE(i.bpinvoiceno, '') ILIKE $4)"
		args = append(args, "%"+search+"%")
	}

	baseQuery := fmt.Sprintf(`
		SELECT
			i.c_invoice_id,
			COALESCE(i.documentno, ''),
			COALESCE(i.bpinvoiceno, ''),
			COALESCE(TO_CHAR(i.dateinvoiced, 'YYYY-MM-DD'), ''),
			COALESCE(i.grandtotal, 0),
			COALESCE(i.docstatus, ''),
			COALESCE(invoiceopen(i.c_invoice_id, 0), 0) AS invoice_open_amt,
			COALESCE(SUM(CASE WHEN p.docstatus NOT IN ('VO', 'RE') THEN pa.amount + pa.discountamt + pa.writeoffamt ELSE 0 END), 0) AS allocated_by_this_payment,
			(COALESCE(invoiceopen(i.c_invoice_id, 0), 0) - COALESCE(SUM(CASE WHEN p.docstatus NOT IN ('VO', 'RE') THEN pa.amount + pa.discountamt + pa.writeoffamt ELSE 0 END), 0)) AS open_amt
		FROM c_invoice i
		LEFT JOIN c_paymentallocate pa ON pa.c_invoice_id = i.c_invoice_id AND pa.c_payment_id = $1 AND pa.isactive = 'Y'
		LEFT JOIN c_payment p ON p.c_payment_id = pa.c_payment_id
		WHERE i.c_bpartner_id = $2
		  AND i.c_currency_id = $3
		  AND i.issotrx = 'N'
		  AND i.docstatus IN ('CO', 'CL')
		  AND i.isactive = 'Y'
		  %s
		GROUP BY i.c_invoice_id, i.documentno, i.bpinvoiceno, i.dateinvoiced, i.grandtotal, i.docstatus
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
			&it.InvoiceID, &it.DocumentNo, &it.BPInvoiceNo, &it.DateInvoiced,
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

func (s *Service) StoreAllocation(token string, clientID, paymentID int64, req StoreAllocationRequest) error {
	var orgID int64
	if err := s.sqlDB().QueryRow(`SELECT ad_org_id FROM c_payment WHERE c_payment_id = $1 AND ad_client_id = $2`, paymentID, clientID).Scan(&orgID); err != nil {
		return fmt.Errorf("AP Payment not found")
	}

	payload := map[string]interface{}{
		"AD_Client_ID": clientID,
		"AD_Org_ID":    orgID,
		"C_Payment_ID": paymentID,
		"C_Invoice_ID": req.InvoiceID,
		"InvoiceAmt":   req.InvoiceAmt,
		"Amount":       req.Amount,
		"DiscountAmt":  req.DiscountAmt,
		"WriteOffAmt":  req.WriteOffAmt,
		"OverUnderAmt": req.OverUnderAmt,
	}
	_, err := s.idempiereClient.PostModel(token, "c_paymentallocate", payload)
	if err != nil {
		return fmt.Errorf("failed to create payment allocation: %w", err)
	}
	return nil
}

func (s *Service) UpdateAllocation(token string, clientID, paymentID, allocID int64, req StoreAllocationRequest) error {
	var orgID int64
	if err := s.sqlDB().QueryRow(`SELECT ad_org_id FROM c_payment WHERE c_payment_id = $1 AND ad_client_id = $2`, paymentID, clientID).Scan(&orgID); err != nil {
		return fmt.Errorf("AP Payment not found")
	}

	payload := map[string]interface{}{
		"AD_Client_ID": clientID,
		"AD_Org_ID":    orgID,
		"C_Payment_ID": paymentID,
		"C_Invoice_ID": req.InvoiceID,
		"InvoiceAmt":   req.InvoiceAmt,
		"Amount":       req.Amount,
		"DiscountAmt":  req.DiscountAmt,
		"WriteOffAmt":  req.WriteOffAmt,
		"OverUnderAmt": req.OverUnderAmt,
	}
	_, err := s.idempiereClient.PutModel(token, "c_paymentallocate", int(allocID), payload)
	if err != nil {
		return fmt.Errorf("failed to update payment allocation: %w", err)
	}
	return nil
}

func (s *Service) DeleteAllocations(token string, lineIDs []int64) error {
	var errs []string
	for _, id := range lineIDs {
		if err := s.idempiereClient.DeleteModel(token, "c_paymentallocate", int(id)); err != nil {
			errs = append(errs, fmt.Sprintf("#%d: %v", id, err))
		}
	}
	if len(errs) > 0 {
		return fmt.Errorf("some allocations failed to delete: %s", strings.Join(errs, "; "))
	}
	return nil
}

func (s *Service) GetJournals(paymentID int64) ([]JournalItem, error) {
	items := make([]JournalItem, 0)
	rows, err := s.sqlDB().Query(`
		SELECT
			fa.fact_acct_id,
			COALESCE(ev.value, ''),
			COALESCE(ev.name, ''),
			COALESCE(fa.description, ''),
			COALESCE(fa.amtsourcedr, 0),
			COALESCE(fa.amtsourcecr, 0),
			COALESCE(fa.amtacctdr, 0),
			COALESCE(fa.amtacctcr, 0)
		FROM fact_acct fa
		JOIN c_elementvalue ev ON ev.c_elementvalue_id = fa.account_id
		WHERE fa.ad_table_id = $1 AND fa.record_id = $2
		ORDER BY fa.fact_acct_id ASC
	`, CPaymentTableID, paymentID)
	if err != nil {
		return items, err
	}
	defer rows.Close()
	for rows.Next() {
		var j JournalItem
		if rows.Scan(&j.FactAcctID, &j.AccountValue, &j.AccountName, &j.Description, &j.AmtSourceDr, &j.AmtSourceCr, &j.AmtAcctDr, &j.AmtAcctCr) == nil {
			items = append(items, j)
		}
	}
	return items, nil
}

func (s *Service) RepostPayment(token string, clientID, paymentID int64) error {
	var dateAcct string
	if err := s.sqlDB().QueryRow(`SELECT COALESCE(TO_CHAR(dateacct, 'YYYY-MM-DD'), TO_CHAR(datetrx, 'YYYY-MM-DD'), '') FROM c_payment WHERE c_payment_id = $1 AND ad_client_id = $2`, paymentID, clientID).Scan(&dateAcct); err != nil {
		return fmt.Errorf("AP Payment not found")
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
		return fmt.Errorf("failed to re-post AP Payment: %w", err)
	}
	return nil
}

func (s *Service) GetPrintData(clientID, paymentID int64, printedBy string) (*PaymentPrintData, error) {
	detail, err := s.GetPaymentDetail(clientID, paymentID)
	if err != nil {
		return nil, err
	}

	// Beneficiary bank account
	var accNo, aName, bankName string
	if detail.BPBankAccountID != nil && *detail.BPBankAccountID > 0 {
		_ = s.sqlDB().QueryRow(`
			SELECT COALESCE(ba.accountno, ''), COALESCE(ba.a_name, ''), COALESCE(b.name, '')
			FROM c_bp_bankaccount ba
			LEFT JOIN c_bank b ON b.c_bank_id = ba.c_bank_id
			WHERE ba.c_bp_bankaccount_id = $1
		`, *detail.BPBankAccountID).Scan(&accNo, &aName, &bankName)
	}
	if accNo == "" && detail.VendorID > 0 {
		_ = s.sqlDB().QueryRow(`
			SELECT COALESCE(ba.accountno, ''), COALESCE(ba.a_name, ''), COALESCE(b.name, '')
			FROM c_bp_bankaccount ba
			LEFT JOIN c_bank b ON b.c_bank_id = ba.c_bank_id
			WHERE ba.c_bpartner_id = $1 AND ba.isactive = 'Y'
			ORDER BY ba.c_bp_bankaccount_id DESC
			LIMIT 1
		`, detail.VendorID).Scan(&accNo, &aName, &bankName)
	}
	beneficiaryName := aName
	if beneficiaryName == "" {
		beneficiaryName = detail.VendorName
	}
	beneficiary := accNo
	if accNo != "" && beneficiaryName != "" {
		beneficiary = accNo + " / " + beneficiaryName
	} else if beneficiary == "" {
		beneficiary = beneficiaryName
	}

	// Company Bank Account
	var compAccNo, compIso string
	if detail.BankAccountID > 0 {
		_ = s.sqlDB().QueryRow(`
			SELECT COALESCE(ba.accountno, ''), COALESCE(c.iso_code, '')
			FROM c_bankaccount ba
			LEFT JOIN c_currency c ON c.c_currency_id = ba.c_currency_id
			WHERE ba.c_bankaccount_id = $1
		`, detail.BankAccountID).Scan(&compAccNo, &compIso)
	}
	accDisplay := compAccNo
	if compIso != "" && !strings.Contains(accDisplay, "(") && accDisplay != "" {
		accDisplay += " (" + compIso + ")"
	}

	serviceCode := detail.ServiceCode
	if serviceCode == "" {
		serviceCode = "Internal"
	}
	bankCharge := detail.BankCharge
	if bankCharge == "" {
		bankCharge = "BEN"
	}

	var modeParts []string
	if detail.InstructionMode != "" {
		modeParts = append(modeParts, detail.InstructionMode)
	}
	if detail.InstructionDate != "" {
		if t, err := time.Parse("2006-01-02", detail.InstructionDate); err == nil {
			modeParts = append(modeParts, t.Format("02-Jan-06"))
		} else {
			modeParts = append(modeParts, detail.InstructionDate)
		}
	}
	if detail.InstructionSession != "" {
		modeParts = append(modeParts, detail.InstructionSession)
	}

	createdDate := detail.DateTrx
	if detail.Created != "" && len(detail.Created) >= 10 {
		if t, err := time.Parse("2006-01-02", detail.Created[:10]); err == nil {
			createdDate = t.Format("02-Jan-06")
		}
	}

	lines := make([]PaymentPrintLine, 0)
	var totalLinesSum, grandTotalSum float64
	for _, a := range detail.Allocations {
		lines = append(lines, PaymentPrintLine{
			InvoiceID:    a.InvoiceID,
			TTINo:        a.InvoiceDocumentNo,
			BPInvoiceNo:  a.BPInvoiceNo,
			VatNo:        a.VatNo,
			DateInvoiced: a.DateInvoiced,
			DateReceived: a.DateReceived,
			DueDate:      a.DueDate,
			NetDays:      a.NetDays,
			TotalLines:   a.InvoiceTotalLines,
			GrandTotal:   a.InvoiceGrandTotal,
		})
		totalLinesSum += a.InvoiceTotalLines
		grandTotalSum += a.InvoiceGrandTotal
	}

	return &PaymentPrintData{
		DocumentNo:        detail.DocumentNo,
		CreatedDate:       createdDate,
		VendorName:        detail.VendorName,
		Beneficiary:       beneficiary,
		BankName:          bankName,
		AccNo:             accDisplay,
		ServiceCode:       serviceCode,
		ModeDateSession:   strings.Join(modeParts, " / "),
		CurrencyCode:      detail.CurrencyCode,
		CurrencyPrecision: detail.CurrencyPrecision,
		BankCharge:        bankCharge,
		PayAmt:            detail.PayAmt,
		Lines:             lines,
		TotalLinesSum:     totalLinesSum,
		GrandTotalSum:     grandTotalSum,
		PrintedBy:         printedBy,
		PrintedAt:         time.Now().Format("02-Jan-06 15:04:05-0700"),
		LogoBase64:        detail.LogoBase64,
	}, nil
}
