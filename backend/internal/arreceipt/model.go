package arreceipt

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

type ReceiptOptions struct {
	ClientName          string                     `json:"client_name"`
	Organizations       []OptionItem               `json:"organizations"`
	Customers           []OptionItem               `json:"customers"`
	DocTypes            []OptionItem               `json:"doc_types"`
	Currencies          []OptionItem               `json:"currencies"`
	CompanyBankAccounts []CompanyBankAccountOption `json:"company_bank_accounts"`
	PaymentRules        []StringOptionItem         `json:"payment_rules"`
	DefaultDocTypeID    int64                      `json:"default_doc_type_id"`
	DefaultCurrencyID   int64                      `json:"default_currency_id"`
	DefaultBankAccID    int64                      `json:"default_bank_account_id"`
	DefaultPaymentRule  string                     `json:"default_payment_rule"`
	DefaultPageLimit    int                        `json:"default_page_limit"`
	MaxAttachmentSizeMB int                        `json:"max_attachment_size_mb"`
	MaxChatImageSizeMB  int                        `json:"max_chat_image_size_mb"`
	AutoSyncPayAmt      bool                       `json:"auto_sync_pay_amt"`
}

type ReceiptStats struct {
	Total      int `json:"total"`
	Draft      int `json:"draft"`
	InProgress int `json:"in_progress"`
	Completed  int `json:"completed"`
}

type ReceiptListItem struct {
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
	CustomerID        int64   `json:"c_bpartner_id"`
	CustomerName      string  `json:"customer_name"`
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

type ReceiptListResponse struct {
	Data       []ReceiptListItem `json:"data"`
	Total      int               `json:"total"`
	Page       int               `json:"page"`
	PerPage    int               `json:"per_page"`
	TotalPages int               `json:"total_pages"`
	Stats      ReceiptStats      `json:"stats"`
}

type ReceiptAllocation struct {
	ID                int64   `json:"c_paymentallocate_id"`
	InvoiceID         int64   `json:"c_invoice_id"`
	InvoiceDocumentNo string  `json:"invoice_documentno"`
	DateInvoiced      string  `json:"dateinvoiced"`
	DueDate           string  `json:"duedate"`
	InvoiceTotalLines float64 `json:"invoice_totallines"`
	InvoiceGrandTotal float64 `json:"invoice_grandtotal"`
	InvoiceOpenAmt    float64 `json:"invoice_open_amt"`
	InvoiceAmt        float64 `json:"invoice_amt"`
	Amount            float64 `json:"amount"`
	DiscountAmt       float64 `json:"discount_amt"`
	WriteOffAmt       float64 `json:"writeoff_amt"`
	OverUnderAmt      float64 `json:"overunder_amt"`
}

type ReceiptDetail struct {
	ID                int64               `json:"c_payment_id"`
	DocumentNo        string              `json:"documentno"`
	ClientID          int64               `json:"ad_client_id"`
	ClientName        string              `json:"client_name"`
	OrgID             int64               `json:"ad_org_id"`
	OrgName           string              `json:"org_name"`
	DocTypeID         int64               `json:"c_doctype_id"`
	DocTypeName       string              `json:"doctype_name"`
	DateTrx           string              `json:"datetrx"`
	DateAcct          string              `json:"dateacct"`
	DocStatus         string              `json:"docstatus"`
	StatusLabel       string              `json:"status_label"`
	Processed         string              `json:"processed"`
	IsReceipt         string              `json:"isreceipt"`
	CustomerID        int64               `json:"c_bpartner_id"`
	CustomerName      string              `json:"customer_name"`
	CurrencyID        int64               `json:"c_currency_id"`
	CurrencyCode      string              `json:"currency_code"`
	CurrencyPrecision int                 `json:"currency_precision"`
	BankAccountID     int64               `json:"c_bankaccount_id"`
	BankAccountName   string              `json:"bank_account_name"`
	TenderType        string              `json:"tendertype"`
	PayAmt            float64             `json:"payamt"`
	Description       string              `json:"description"`
	HasActiveWorkflow bool                `json:"has_active_workflow"`
	Created           string              `json:"created"`
	CreatedByName     string              `json:"created_by_name"`
	Updated           string              `json:"updated"`
	Allocations       []ReceiptAllocation `json:"allocations"`
}

type OpenInvoiceItem struct {
	InvoiceID              int64   `json:"c_invoice_id"`
	DocumentNo             string  `json:"documentno"`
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
	SourceLabel  string  `json:"source_label"`
	DocNo        string  `json:"doc_no"`
	AccountValue string  `json:"account_value"`
	AccountName  string  `json:"account_name"`
	Description  string  `json:"description"`
	AmtSourceDr  float64 `json:"amt_source_dr"`
	AmtSourceCr  float64 `json:"amt_source_cr"`
	AmtAcctDr    float64 `json:"amt_acct_dr"`
	AmtAcctCr    float64 `json:"amt_acct_cr"`
}

type CreateReceiptRequest struct {
	OrgID         int64   `json:"org_id" binding:"required"`
	DocTypeID     int64   `json:"doc_type_id" binding:"required"`
	CustomerID    int64   `json:"c_bpartner_id" binding:"required"`
	PaymentDate   string  `json:"payment_date" binding:"required"`
	DateAcct      string  `json:"date_acct"`
	CurrencyID    int64   `json:"c_currency_id" binding:"required"`
	PaymentRule   string  `json:"payment_rule" binding:"required"`
	BankAccountID int64   `json:"c_bankaccount_id"`
	PayAmt        float64 `json:"pay_amt"`
	Description   string  `json:"description"`
}

type UpdateReceiptRequest struct {
	OrgID         *int64   `json:"org_id"`
	DocTypeID     *int64   `json:"doc_type_id"`
	CustomerID    *int64   `json:"c_bpartner_id"`
	PaymentDate   string   `json:"payment_date"`
	DateAcct      string   `json:"date_acct"`
	CurrencyID    *int64   `json:"c_currency_id"`
	PaymentRule   string   `json:"payment_rule"`
	BankAccountID *int64   `json:"c_bankaccount_id"`
	PayAmt        *float64 `json:"pay_amt"`
	Description   *string  `json:"description"`
}

type ProcessReceiptRequest struct {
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

type BatchAllocationRequest struct {
	Invoices []StoreAllocationRequest `json:"invoices" binding:"required,min=1"`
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

type ReceiptCounts struct {
	Allocations int `json:"allocations"`
	Journals    int `json:"journals"`
	Attachments int `json:"attachments"`
	Chat        int `json:"chat"`
	AuditLogs   int `json:"audit_logs"`
}
