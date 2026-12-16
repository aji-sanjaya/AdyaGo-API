package appayment

type OptionItem struct {
	ID        int64  `json:"id"`
	Text      string `json:"text"`
	Code      string `json:"code,omitempty"`
	Extra     string `json:"extra,omitempty"`
	IsDefault bool   `json:"is_default,omitempty"`
	Precision int    `json:"precision,omitempty"`
}

type StringOptionItem struct {
	ID   string `json:"id"`
	Text string `json:"text"`
}

type CompanyBankAccountOption struct {
	ID         int64  `json:"id"`
	Text       string `json:"text"`
	AccountNo  string `json:"accountno"`
	BankName   string `json:"bank_name"`
	CurrencyID int64  `json:"c_currency_id"`
	IsDefault  bool   `json:"is_default"`
}

type PartnerBankAccountOption struct {
	ID        int64  `json:"id"`
	Text      string `json:"text"`
	AccountNo string `json:"accountno"`
	AccountNm string `json:"a_name"`
	BankID    int64  `json:"c_bank_id"`
	BankName  string `json:"bank_name"`
}

type BankInfoOptions struct {
	InstructionMode    []StringOptionItem `json:"instructionmode"`
	InstructionSession []StringOptionItem `json:"instructionsession"`
	ServiceCode        []StringOptionItem `json:"servicecode"`
	BankCharge         []StringOptionItem `json:"bankcharge"`
}

type PaymentOptions struct {
	ClientName          string                     `json:"client_name"`
	Organizations       []OptionItem               `json:"organizations"`
	Vendors             []OptionItem               `json:"vendors"`
	DocTypes            []OptionItem               `json:"doc_types"`
	Currencies          []OptionItem               `json:"currencies"`
	CompanyBankAccounts []CompanyBankAccountOption `json:"company_bank_accounts"`
	PaymentRules        []StringOptionItem         `json:"payment_rules"`
	BankInfoOptions     BankInfoOptions            `json:"bank_info_options"`
	DefaultDocTypeID    int64                      `json:"default_doc_type_id"`
	DefaultCurrencyID   int64                      `json:"default_currency_id"`
	DefaultBankAccID    int64                      `json:"default_bank_account_id"`
}

type PaymentStats struct {
	Total      int `json:"total"`
	Draft      int `json:"draft"`
	InProgress int `json:"in_progress"`
	Completed  int `json:"completed"`
}

type PaymentListItem struct {
	ID                int64   `json:"c_payment_id"`
	DocumentNo        string  `json:"documentno"`
	DateTrx           string  `json:"datetrx"`
	DateAcct          string  `json:"dateacct"`
	DocStatus         string  `json:"docstatus"`
	StatusLabel       string  `json:"status_label"`
	OrgID             int64   `json:"ad_org_id"`
	OrgName           string  `json:"org_name"`
	DocTypeID         int64   `json:"c_doctype_id"`
	DocTypeName       string  `json:"doctype_name"`
	VendorID          int64   `json:"c_bpartner_id"`
	VendorName        string  `json:"vendor_name"`
	BankAccountID     int64   `json:"c_bankaccount_id"`
	BankAccountName   string  `json:"bank_account_name"`
	CurrencyID        int64   `json:"c_currency_id"`
	CurrencyCode      string  `json:"currency_code"`
	CurrencyPrecision int     `json:"currency_precision"`
	TenderType        string  `json:"tendertype"`
	PayAmt            float64 `json:"payamt"`
	Description       string  `json:"description"`
	AllocationCount   int     `json:"allocation_count"`
	Created           string  `json:"created"`
	CreatedByName     string  `json:"created_by_name"`
}

type PaymentListResponse struct {
	Data       []PaymentListItem `json:"data"`
	Total      int               `json:"total"`
	Page       int               `json:"page"`
	PerPage    int               `json:"per_page"`
	TotalPages int               `json:"total_pages"`
	Stats      PaymentStats      `json:"stats"`
}

type PaymentAllocation struct {
	ID                int64   `json:"c_paymentallocate_id"`
	InvoiceID         int64   `json:"c_invoice_id"`
	InvoiceDocumentNo string  `json:"invoice_documentno"`
	BPInvoiceNo       string  `json:"bpinvoiceno"`
	VatNo             string  `json:"vatno"`
	DateInvoiced      string  `json:"dateinvoiced"`
	DateReceived      string  `json:"datereceived"`
	DueDate           string  `json:"duedate"`
	NetDays           int     `json:"netdays"`
	InvoiceTotalLines float64 `json:"invoice_totallines"`
	InvoiceGrandTotal float64 `json:"invoice_grandtotal"`
	InvoiceAmt        float64 `json:"invoice_amt"`
	Amount            float64 `json:"amount"`
	DiscountAmt       float64 `json:"discount_amt"`
	WriteOffAmt       float64 `json:"writeoff_amt"`
	OverUnderAmt      float64 `json:"overunder_amt"`
}

type PaymentDetail struct {
	ID                 int64               `json:"c_payment_id"`
	DocumentNo         string              `json:"documentno"`
	ClientID           int64               `json:"ad_client_id"`
	ClientName         string              `json:"client_name"`
	OrgID              int64               `json:"ad_org_id"`
	OrgName            string              `json:"org_name"`
	DocTypeID          int64               `json:"c_doctype_id"`
	DocTypeName        string              `json:"doctype_name"`
	DateTrx            string              `json:"datetrx"`
	DateAcct           string              `json:"dateacct"`
	DocStatus          string              `json:"docstatus"`
	StatusLabel        string              `json:"status_label"`
	Processed          string              `json:"processed"`
	IsReceipt          string              `json:"isreceipt"`
	VendorID           int64               `json:"c_bpartner_id"`
	VendorName         string              `json:"vendor_name"`
	CurrencyID         int64               `json:"c_currency_id"`
	CurrencyCode       string              `json:"currency_code"`
	CurrencyPrecision  int                 `json:"currency_precision"`
	BankAccountID      int64               `json:"c_bankaccount_id"`
	BankAccountName    string              `json:"bank_account_name"`
	BPBankAccountID    *int64              `json:"c_bp_bankaccount_id"`
	TenderType         string              `json:"tendertype"`
	PayAmt             float64             `json:"payamt"`
	Description        string              `json:"description"`
	InstructionDate    string              `json:"instructiondate"`
	InstructionMode    string              `json:"instructionmode"`
	InstructionSession string              `json:"instructionsession"`
	ServiceCode        string              `json:"servicecode"`
	BankCharge         string              `json:"bankcharge"`
	HasActiveWorkflow  bool                `json:"has_active_workflow"`
	Created            string              `json:"created"`
	CreatedByName      string              `json:"created_by_name"`
	Updated            string              `json:"updated"`
	LogoBase64         string              `json:"logo_base64"`
	Allocations        []PaymentAllocation `json:"allocations"`
}

type OpenInvoiceItem struct {
	InvoiceID              int64   `json:"c_invoice_id"`
	DocumentNo             string  `json:"documentno"`
	BPInvoiceNo            string  `json:"bpinvoiceno"`
	DateInvoiced           string  `json:"dateinvoiced"`
	GrandTotal             float64 `json:"grandtotal"`
	DocStatus              string  `json:"docstatus"`
	InvoiceOpenAmt         float64 `json:"invoice_open_amt"`
	AllocatedByThisPayment float64 `json:"allocated_by_this_payment"`
	OpenAmt                float64 `json:"open_amt"`
}

type OpenInvoiceListResponse struct {
	Data       []OpenInvoiceItem `json:"data"`
	Total      int               `json:"total"`
	Page       int               `json:"page"`
	PerPage    int               `json:"per_page"`
	TotalPages int               `json:"total_pages"`
}

type JournalItem struct {
	FactAcctID   int64   `json:"fact_acct_id"`
	AccountValue string  `json:"account_value"`
	AccountName  string  `json:"account_name"`
	Description  string  `json:"description"`
	AmtSourceDr  float64 `json:"amt_source_dr"`
	AmtSourceCr  float64 `json:"amt_source_cr"`
	AmtAcctDr    float64 `json:"amt_acct_dr"`
	AmtAcctCr    float64 `json:"amt_acct_cr"`
}

type CreatePaymentRequest struct {
	OrgID              int64   `json:"org_id" binding:"required"`
	DocTypeID          int64   `json:"doc_type_id" binding:"required"`
	VendorID           int64   `json:"c_bpartner_id" binding:"required"`
	PaymentDate        string  `json:"payment_date" binding:"required"`
	DateAcct           string  `json:"date_acct"`
	CurrencyID         int64   `json:"c_currency_id" binding:"required"`
	PaymentRule        string  `json:"payment_rule" binding:"required"`
	BankAccountID      int64   `json:"c_bankaccount_id"`
	BPBankAccountID    *int64  `json:"c_bp_bankaccount_id"`
	PayAmt             float64 `json:"pay_amt"`
	Description        string  `json:"description"`
	InstructionDate    string  `json:"instructiondate"`
	InstructionMode    string  `json:"instructionmode"`
	InstructionSession string  `json:"instructionsession"`
	ServiceCode        string  `json:"servicecode"`
	BankCharge         string  `json:"bankcharge"`
}

type UpdatePaymentRequest struct {
	OrgID              *int64   `json:"org_id"`
	DocTypeID          *int64   `json:"doc_type_id"`
	VendorID           *int64   `json:"c_bpartner_id"`
	PaymentDate        string   `json:"payment_date"`
	DateAcct           string   `json:"date_acct"`
	CurrencyID         *int64   `json:"c_currency_id"`
	PaymentRule        string   `json:"payment_rule"`
	BankAccountID      *int64   `json:"c_bankaccount_id"`
	BPBankAccountID    *int64   `json:"c_bp_bankaccount_id"`
	HasBPBankAccount   bool     `json:"has_bp_bankaccount"`
	PayAmt             *float64 `json:"pay_amt"`
	Description        *string  `json:"description"`
	InstructionDate    *string  `json:"instructiondate"`
	InstructionMode    *string  `json:"instructionmode"`
	InstructionSession *string  `json:"instructionsession"`
	ServiceCode        *string  `json:"servicecode"`
	BankCharge         *string  `json:"bankcharge"`
}

type ProcessPaymentRequest struct {
	DocAction string `json:"doc_action" binding:"required"`
}

type StoreAllocationRequest struct {
	InvoiceID    int64   `json:"c_invoice_id" binding:"required"`
	InvoiceAmt   float64 `json:"invoice_amt"`
	Amount       float64 `json:"amount"`
	DiscountAmt  float64 `json:"discount_amt"`
	WriteOffAmt  float64 `json:"writeoff_amt"`
	OverUnderAmt float64 `json:"overunder_amt"`
}

type DeleteAllocationsRequest struct {
	LineIDs []int64 `json:"line_ids" binding:"required,min=1"`
}

type AttachmentItem struct {
	Name        string `json:"name"`
	ContentType string `json:"contentType"`
	Size        int64  `json:"size"`
}

type ChatAttachment struct {
	Name        string `json:"name"`
	ContentType string `json:"contentType"`
}

type ChatEntry struct {
	ID              int64            `json:"cm_chatentry_id"`
	Created         string           `json:"created"`
	CreatedBy       int64            `json:"createdby"`
	UserName        string           `json:"user_name"`
	UserDescription string           `json:"user_description"`
	CharacterData   string           `json:"characterdata"`
	Attachments     []ChatAttachment `json:"attachments"`
}

type AuditLogItem struct {
	ID         int64  `json:"ad_changelog_id"`
	ColumnName string `json:"column_name"`
	OldValue   string `json:"old_value"`
	NewValue   string `json:"new_value"`
	EventType  string `json:"event_type"`
	Created    string `json:"created"`
	UserName   string `json:"user_name"`
}

type PaymentCounts struct {
	Allocations int `json:"allocations"`
	Journals    int `json:"journals"`
	Attachments int `json:"attachments"`
	Chat        int `json:"chat"`
	AuditLogs   int `json:"audit_logs"`
}

type PaymentPrintLine struct {
	InvoiceID    int64   `json:"c_invoice_id"`
	TTINo        string  `json:"tti_no"`
	BPInvoiceNo  string  `json:"bpinvoiceno"`
	VatNo        string  `json:"vatno"`
	DateInvoiced string  `json:"dateinvoiced"`
	DateReceived string  `json:"datereceived"`
	DueDate      string  `json:"duedate"`
	NetDays      int     `json:"netdays"`
	TotalLines   float64 `json:"totallines"`
	GrandTotal   float64 `json:"grandtotal"`
}

type PaymentPrintData struct {
	DocumentNo        string             `json:"documentno"`
	CreatedDate       string             `json:"created_date"`
	VendorName        string             `json:"vendor_name"`
	Beneficiary       string             `json:"beneficiary"`
	BankName          string             `json:"bank_name"`
	AccNo             string             `json:"acc_no"`
	ServiceCode       string             `json:"service_code"`
	ModeDateSession   string             `json:"mode_date_session"`
	CurrencyCode      string             `json:"currency_code"`
	CurrencyPrecision int                `json:"currency_precision"`
	BankCharge        string             `json:"bank_charge"`
	PayAmt            float64            `json:"payamt"`
	Lines             []PaymentPrintLine `json:"lines"`
	TotalLinesSum     float64            `json:"total_lines_sum"`
	GrandTotalSum     float64            `json:"grand_total_sum"`
	PrintedBy         string             `json:"printed_by"`
	PrintedAt         string             `json:"printed_at"`
	LogoBase64        string             `json:"logo_base64"`
}
