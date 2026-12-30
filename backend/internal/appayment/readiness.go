package appayment

import (
	"fmt"
	"math"
	"strings"
)

type ReadinessSummary struct {
	TotalTables  int `json:"total_tables"`
	ReadyTables  int `json:"ready_tables"`
	TotalColumns int `json:"total_columns"`
	ReadyColumns int `json:"ready_columns"`
	TotalConfigs int `json:"total_configs"`
	ReadyConfigs int `json:"ready_configs"`
}

type ReadinessColumnCheck struct {
	ColumnName string `json:"column_name"`
	DataType   string `json:"data_type"`
	Exists     bool   `json:"exists"`
	Status     string `json:"status"`
	Required   bool   `json:"required"`
	IsPK       bool   `json:"is_pk"`
	FKTarget   string `json:"fk_target,omitempty"`
	IsCustom   bool   `json:"is_custom"`
	Note       string `json:"note"`
}

type ReadinessTableCheck struct {
	TableName    string                 `json:"table_name"`
	DisplayName  string                 `json:"display_name"`
	Category     string                 `json:"category"`
	Description  string                 `json:"description"`
	Exists       bool                   `json:"exists"`
	ExistsInDB   bool                   `json:"exists_in_db"`
	ExistsInDict bool                   `json:"exists_in_dict"`
	Status       string                 `json:"status"`
	IsCustom     bool                   `json:"is_custom"`
	Columns      []ReadinessColumnCheck `json:"columns"`
}

type ReadinessConfigCheck struct {
	Key    string `json:"key"`
	Label  string `json:"label"`
	Status string `json:"status"`
	Detail string `json:"detail"`
}

type ReadinessERDEdge struct {
	From        string `json:"from"`
	To          string `json:"to"`
	Label       string `json:"label"`
	Cardinality string `json:"cardinality"`
	IsCustom    bool   `json:"is_custom"`
}

type APPaymentReadinessReport struct {
	OverallStatus  string                 `json:"overall_status"`
	ReadinessScore float64                `json:"readiness_score"`
	Summary        ReadinessSummary       `json:"summary"`
	Tables         []ReadinessTableCheck  `json:"tables"`
	Configs        []ReadinessConfigCheck `json:"configs"`
	ERD            []ReadinessERDEdge     `json:"erd"`
}

type colSpec struct {
	name     string
	req      bool
	isPK     bool
	fkTarget string
	isCustom bool
	note     string
}

type tableSpec struct {
	table       string
	displayName string
	category    string
	desc        string
	isCustom    bool
	cols        []colSpec
}

func (s *Service) GetReadiness(clientID int64) (*APPaymentReadinessReport, error) {
	specs := []tableSpec{
		{
			table:       "c_payment",
			displayName: "C_Payment",
			category:    "Core Transaction",
			desc:        "AP Payment Header (Outgoing Payments)",
			cols: []colSpec{
				{"c_payment_id", true, true, "", false, "Primary Key"},
				{"documentno", true, false, "", false, "Payment Document Number"},
				{"datetrx", true, false, "", false, "Payment Transaction Date"},
				{"dateacct", true, false, "", false, "Accounting Date"},
				{"c_doctype_id", true, false, "c_doctype", false, "Document Type (APP)"},
				{"c_bpartner_id", true, false, "c_bpartner", false, "Vendor / Business Partner"},
				{"c_bankaccount_id", true, false, "c_bankaccount", false, "Company Bank Account"},
				{"c_bp_bankaccount_id", false, false, "c_bp_bankaccount", false, "Partner Bank Account"},
				{"c_currency_id", true, false, "c_currency", false, "Payment Currency"},
				{"tendertype", true, false, "", false, "Payment Rule / Tender Type"},
				{"payamt", true, false, "", false, "Payment Amount"},
				{"isreceipt", true, false, "", false, "Outgoing Flag ('N')"},
				{"docstatus", true, false, "", false, "Document Status"},
				{"instructiondate", false, false, "", true, "Bank Info: Instruction Date"},
				{"instructionmode", false, false, "", true, "Bank Info: Instruction Mode"},
				{"instructionsession", false, false, "", true, "Bank Info: Session"},
				{"servicecode", false, false, "", true, "Bank Info: Service Code"},
				{"bankcharge", false, false, "", true, "Bank Info: Bank Charge"},
			},
		},
		{
			table:       "c_paymentallocate",
			displayName: "C_PaymentAllocate",
			category:    "Core Transaction",
			desc:        "AP Payment to Invoice Allocations",
			cols: []colSpec{
				{"c_paymentallocate_id", true, true, "", false, "Primary Key"},
				{"c_payment_id", true, false, "c_payment", false, "FK to C_Payment"},
				{"c_invoice_id", true, false, "c_invoice", false, "FK to C_Invoice"},
				{"invoiceamt", true, false, "", false, "Invoice Open Amount"},
				{"amount", true, false, "", false, "Allocated Payment Amount"},
				{"discountamt", true, false, "", false, "Discount Amount"},
				{"writeoffamt", true, false, "", false, "Write-Off Amount"},
				{"overunderamt", true, false, "", false, "Over/Under Amount"},
			},
		},
		{
			table:       "c_bpartner",
			displayName: "C_BPartner",
			category:    "Standard Master",
			desc:        "Vendor / Business Partner Master",
			cols: []colSpec{
				{"c_bpartner_id", true, true, "", false, "Primary Key"},
				{"value", true, false, "", false, "Vendor Search Key"},
				{"name", true, false, "", false, "Vendor Name"},
				{"isvendor", true, false, "", false, "Vendor Flag"},
			},
		},
		{
			table:       "c_doctype",
			displayName: "C_DocType",
			category:    "Standard Master",
			desc:        "Document Type Master (APP)",
			cols: []colSpec{
				{"c_doctype_id", true, true, "", false, "Primary Key"},
				{"name", true, false, "", false, "Document Type Name"},
				{"docbasetype", true, false, "", false, "Base Type ('APP')"},
			},
		},
		{
			table:       "c_bankaccount",
			displayName: "C_BankAccount",
			category:    "Standard Master",
			desc:        "Company Bank Accounts",
			cols: []colSpec{
				{"c_bankaccount_id", true, true, "", false, "Primary Key"},
				{"c_bank_id", true, false, "c_bank", false, "FK to C_Bank"},
				{"accountno", true, false, "", false, "Account Number"},
				{"c_currency_id", true, false, "c_currency", false, "Account Currency"},
				{"isdefault", true, false, "", false, "Default Account Flag"},
			},
		},
		{
			table:       "c_bp_bankaccount",
			displayName: "C_BP_BankAccount",
			category:    "Standard Master",
			desc:        "Vendor / Partner Bank Accounts",
			cols: []colSpec{
				{"c_bp_bankaccount_id", true, true, "", false, "Primary Key"},
				{"c_bpartner_id", true, false, "c_bpartner", false, "FK to C_BPartner"},
				{"c_bank_id", true, false, "c_bank", false, "FK to C_Bank"},
				{"accountno", true, false, "", false, "Beneficiary Account No"},
				{"a_name", false, false, "", false, "Beneficiary Account Name"},
			},
		},
		{
			table:       "c_invoice",
			displayName: "C_Invoice",
			category:    "Linked Transaction",
			desc:        "AP Invoice Header (Open Vendor Invoices)",
			cols: []colSpec{
				{"c_invoice_id", true, true, "", false, "Primary Key"},
				{"documentno", true, false, "", false, "Invoice Document No"},
				{"c_bpartner_id", true, false, "c_bpartner", false, "Vendor"},
				{"grandtotal", true, false, "", false, "Grand Total"},
				{"ispaid", true, false, "", false, "Paid Flag"},
				{"bpinvoiceno", false, false, "", true, "Vendor Invoice No (Custom)"},
				{"vatno", false, false, "", true, "Tax / VAT Invoice No (Custom)"},
				{"datereceived", false, false, "", true, "Invoice Received Date (Custom)"},
			},
		},
		{
			table:       "fact_acct",
			displayName: "Fact_Acct",
			category:    "Accounting",
			desc:        "Posted Accounting Journals (AD_Table_ID = 335)",
			cols: []colSpec{
				{"fact_acct_id", true, true, "", false, "Primary Key"},
				{"ad_table_id", true, false, "", false, "Table ID (335 = C_Payment)"},
				{"record_id", true, false, "c_payment", false, "Payment ID"},
				{"account_id", true, false, "c_elementvalue", false, "FK to C_ElementValue"},
				{"amtacctdr", true, false, "", false, "Accounted Debit"},
				{"amtacctcr", true, false, "", false, "Accounted Credit"},
			},
		},
	}

	report := &APPaymentReadinessReport{
		Tables:  make([]ReadinessTableCheck, 0, len(specs)),
		Configs: make([]ReadinessConfigCheck, 0),
		ERD: []ReadinessERDEdge{
			{From: "c_payment", To: "c_bpartner", Label: "c_bpartner_id (Vendor)", Cardinality: "N:1"},
			{From: "c_payment", To: "c_doctype", Label: "c_doctype_id (APP)", Cardinality: "N:1"},
			{From: "c_payment", To: "c_bankaccount", Label: "c_bankaccount_id (Company Bank)", Cardinality: "N:1"},
			{From: "c_payment", To: "c_bp_bankaccount", Label: "c_bp_bankaccount_id (Partner Bank)", Cardinality: "N:1"},
			{From: "c_paymentallocate", To: "c_payment", Label: "c_payment_id (Allocations)", Cardinality: "N:1"},
			{From: "c_paymentallocate", To: "c_invoice", Label: "c_invoice_id (Open AP Invoices)", Cardinality: "N:1"},
			{From: "fact_acct", To: "c_payment", Label: "ad_table_id=335 & record_id", Cardinality: "N:1"},
		},
	}

	totalChecks := 0
	passedChecks := 0

	for _, sp := range specs {
		tc := ReadinessTableCheck{
			TableName:   sp.table,
			DisplayName: sp.displayName,
			Category:    sp.category,
			Description: sp.desc,
			IsCustom:    sp.isCustom,
			Columns:     make([]ReadinessColumnCheck, 0, len(sp.cols)),
		}

		var exists bool
		_ = s.sqlDB().QueryRow(`
			SELECT EXISTS (
				SELECT 1 FROM information_schema.tables
				WHERE table_schema = 'adempiere' AND table_name = $1
			)
		`, sp.table).Scan(&exists)
		if !exists {
			_ = s.sqlDB().QueryRow(`
				SELECT EXISTS (
					SELECT 1 FROM information_schema.tables
					WHERE table_name = $1
				)
			`, sp.table).Scan(&exists)
		}

		var inDict bool
		_ = s.sqlDB().QueryRow(`
			SELECT EXISTS (
				SELECT 1 FROM ad_table WHERE lower(tablename) = $1
			)
		`, sp.table).Scan(&inDict)

		tc.Exists = exists
		tc.ExistsInDB = exists
		tc.ExistsInDict = inDict
		report.Summary.TotalTables++
		totalChecks++
		if exists {
			report.Summary.ReadyTables++
			passedChecks++
		}

		colTypes := map[string]string{}
		if rows, err := s.sqlDB().Query(`
			SELECT lower(column_name), data_type
			FROM information_schema.columns
			WHERE table_name = $1
		`, sp.table); err == nil {
			for rows.Next() {
				var cn, dt string
				if rows.Scan(&cn, &dt) == nil {
					colTypes[cn] = dt
				}
			}
			rows.Close()
		}

		missingCols := 0
		for _, c := range sp.cols {
			dt, ok := colTypes[strings.ToLower(c.name)]
			colStatus := "READY"
			if !ok {
				colStatus = "MISSING"
				missingCols++
			}
			tc.Columns = append(tc.Columns, ReadinessColumnCheck{
				ColumnName: c.name,
				DataType:   dt,
				Exists:     ok,
				Status:     colStatus,
				Required:   c.req,
				IsPK:       c.isPK,
				FKTarget:   c.fkTarget,
				IsCustom:   c.isCustom,
				Note:       c.note,
			})
			report.Summary.TotalColumns++
			totalChecks++
			if ok {
				report.Summary.ReadyColumns++
				passedChecks++
			}
		}

		if !exists {
			tc.Status = "MISSING_TABLE"
		} else if missingCols > 0 {
			tc.Status = "MISSING_COLUMNS"
		} else {
			tc.Status = "READY"
		}

		report.Tables = append(report.Tables, tc)
	}

	// Config checks
	var appDocTypeCount int
	_ = s.sqlDB().QueryRow(`SELECT COUNT(*) FROM c_doctype WHERE ad_client_id = $1 AND docbasetype = 'APP' AND isactive = 'Y'`, clientID).Scan(&appDocTypeCount)
	report.Configs = append(report.Configs, ReadinessConfigCheck{
		Key:    "doctype_app",
		Label:  "AP Payment Document Types (APP)",
		Status: boolStatus(appDocTypeCount > 0),
		Detail: fmt.Sprintf("%d active APP document type(s) found", appDocTypeCount),
	})

	var bankAccCount int
	_ = s.sqlDB().QueryRow(`SELECT COUNT(*) FROM c_bankaccount WHERE ad_client_id = $1 AND isactive = 'Y'`, clientID).Scan(&bankAccCount)
	report.Configs = append(report.Configs, ReadinessConfigCheck{
		Key:    "company_bank_accounts",
		Label:  "Company Bank Accounts (C_BankAccount)",
		Status: boolStatus(bankAccCount > 0),
		Detail: fmt.Sprintf("%d active company bank account(s)", bankAccCount),
	})

	var refCount int
	_ = s.sqlDB().QueryRow(`SELECT COUNT(*) FROM ad_ref_list WHERE ad_reference_id IN ($1,$2,$3,$4) AND isactive = 'Y'`, RefInstructionMode, RefInstructionSession, RefServiceCode, RefBankCharge).Scan(&refCount)
	report.Configs = append(report.Configs, ReadinessConfigCheck{
		Key:    "bank_info_refs",
		Label:  "Bank Information Reference Lists (1000031–1000034)",
		Status: boolStatus(refCount > 0),
		Detail: fmt.Sprintf("%d reference list option(s) configured", refCount),
	})

	for _, cfg := range report.Configs {
		report.Summary.TotalConfigs++
		totalChecks++
		if cfg.Status == "READY" {
			report.Summary.ReadyConfigs++
			passedChecks++
		}
	}

	if totalChecks > 0 {
		report.ReadinessScore = math.Round((float64(passedChecks)/float64(totalChecks))*1000) / 10
	}
	if report.ReadinessScore >= 95 {
		report.OverallStatus = "READY"
	} else if report.ReadinessScore >= 75 {
		report.OverallStatus = "PARTIAL"
	} else {
		report.OverallStatus = "MISSING"
	}

	return report, nil
}

func boolStatus(ok bool) string {
	if ok {
		return "READY"
	}
	return "MISSING"
}
