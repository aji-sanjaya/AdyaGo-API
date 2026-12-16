package apinvoice

type InvoiceStats struct {
	Total      int64 `json:"total" gorm:"column:total"`
	Draft      int64 `json:"draft" gorm:"column:draft"`
	InProgress int64 `json:"in_progress" gorm:"column:in_progress"`
	Completed  int64 `json:"completed" gorm:"column:completed"`
	Voided     int64 `json:"voided" gorm:"column:voided"`
}

type InvoiceListItem struct {
	ID            int     `json:"id" gorm:"column:c_invoice_id"`
	DocumentNo    string  `json:"document_no" gorm:"column:documentno"`
	DocStatus     string  `json:"doc_status" gorm:"column:docstatus"`
	DocStatusName string  `json:"doc_status_name"`
	DocTypeID     int     `json:"doc_type_id" gorm:"column:c_doctype_id"`
	DocTypeName   string  `json:"doc_type_name" gorm:"column:doctype_name"`
	DateInvoiced  string  `json:"date_invoiced" gorm:"column:dateinvoiced"`
	DateAcct      string  `json:"date_acct" gorm:"column:dateacct"`
	DateReceived  string  `json:"date_received" gorm:"column:datereceived"`
	OrgID         int     `json:"org_id" gorm:"column:ad_org_id"`
	OrgName       string  `json:"org_name" gorm:"column:org_name"`
	VendorID      int     `json:"vendor_id" gorm:"column:c_bpartner_id"`
	VendorCode    string  `json:"vendor_code" gorm:"column:vendor_code"`
	VendorName    string  `json:"vendor_name" gorm:"column:vendor_name"`
	POReference   string  `json:"po_reference" gorm:"column:poreference"`
	BPInvoiceNo   string  `json:"bp_invoice_no" gorm:"column:bpinvoiceno"`
	VATNo         string  `json:"vat_no" gorm:"column:vatno"`
	Description   string  `json:"description" gorm:"column:description"`
	CurrencyCode  string  `json:"currency_code" gorm:"column:currency_code"`
	TotalLines    float64 `json:"total_lines" gorm:"column:totallines"`
	GrandTotal    float64 `json:"grand_total" gorm:"column:grandtotal"`
	IsPaid        string  `json:"is_paid" gorm:"column:ispaid"`
	CreatedByName string  `json:"created_by_name" gorm:"column:created_by_name"`
	Created       string  `json:"created" gorm:"column:created"`
}

type InvoiceListResponse struct {
	Invoices []InvoiceListItem `json:"invoices"`
	Stats    InvoiceStats      `json:"stats"`
	Total    int64             `json:"total"`
	Page     int               `json:"page"`
	Limit    int               `json:"limit"`
}

type InvoiceHeader struct {
	ID              int     `json:"id" gorm:"column:c_invoice_id"`
	ClientID        int     `json:"client_id" gorm:"column:ad_client_id"`
	OrgID           int     `json:"org_id" gorm:"column:ad_org_id"`
	OrgName         string  `json:"org_name" gorm:"column:org_name"`
	DocumentNo      string  `json:"document_no" gorm:"column:documentno"`
	DocStatus       string  `json:"doc_status" gorm:"column:docstatus"`
	DocStatusName   string  `json:"doc_status_name"`
	DocTypeID       int     `json:"doc_type_id" gorm:"column:c_doctype_id"`
	DocTypeTargetID int     `json:"doc_type_target_id" gorm:"column:c_doctypetarget_id"`
	DocTypeName     string  `json:"doc_type_name" gorm:"column:doctype_name"`
	DateInvoiced    string  `json:"date_invoiced" gorm:"column:dateinvoiced"`
	DateAcct        string  `json:"date_acct" gorm:"column:dateacct"`
	DateReceived    string  `json:"date_received" gorm:"column:datereceived"`
	VendorID        int     `json:"vendor_id" gorm:"column:c_bpartner_id"`
	VendorCode      string  `json:"vendor_code" gorm:"column:vendor_code"`
	VendorName      string  `json:"vendor_name" gorm:"column:vendor_name"`
	CurrencyID        int     `json:"currency_id" gorm:"column:c_currency_id"`
	CurrencyCode      string  `json:"currency_code" gorm:"column:currency_code"`
	CurrencyPrecision int     `json:"currency_precision" gorm:"column:currency_precision"`
	PaymentTermID   int     `json:"payment_term_id" gorm:"column:c_paymentterm_id"`
	PaymentTermName string  `json:"payment_term_name" gorm:"column:payment_term_name"`
	PriceListID     int     `json:"price_list_id" gorm:"column:m_pricelist_id"`
	TaxID           int     `json:"tax_id" gorm:"column:c_tax_id"`
	TaxName         string  `json:"tax_name" gorm:"column:tax_name"`
	ProjectID       int     `json:"project_id" gorm:"column:c_project_id"`
	ProjectName     string  `json:"project_name" gorm:"column:project_name"`
	UserID          int     `json:"user_id" gorm:"column:ad_user_id"`
	UserName        string  `json:"user_name" gorm:"column:user_name"`
	POReference     string  `json:"po_reference" gorm:"column:poreference"`
	BPInvoiceNo     string  `json:"bp_invoice_no" gorm:"column:bpinvoiceno"`
	VATNo           string  `json:"vat_no" gorm:"column:vatno"`
	Description     string  `json:"description" gorm:"column:description"`
	TotalLines      float64 `json:"total_lines" gorm:"column:totallines"`
	GrandTotal      float64 `json:"grand_total" gorm:"column:grandtotal"`
	TaxAmt          float64 `json:"tax_amt"`
	WithholdingAmt  float64 `json:"withholding_amt" gorm:"column:withholdingamount"`
	IsPaid          string  `json:"is_paid" gorm:"column:ispaid"`
	Posted          string  `json:"posted" gorm:"column:posted"`
	CreatedByName   string  `json:"created_by_name" gorm:"column:created_by_name"`
	Created         string  `json:"created" gorm:"column:created"`
	LogoBase64      string  `json:"logo_base64" gorm:"-"`
}

type InvoiceLineItem struct {
	ID              int     `json:"id" gorm:"column:c_invoiceline_id"`
	InvoiceID       int     `json:"invoice_id" gorm:"column:c_invoice_id"`
	LineNo          int     `json:"line_no" gorm:"column:line"`
	ProductID       int     `json:"product_id" gorm:"column:m_product_id"`
	ProductCode     string  `json:"product_code" gorm:"column:product_code"`
	ProductName     string  `json:"product_name" gorm:"column:product_name"`
	ChargeID        int     `json:"charge_id" gorm:"column:c_charge_id"`
	ChargeName      string  `json:"charge_name" gorm:"column:charge_name"`
	UomID           int     `json:"uom_id" gorm:"column:c_uom_id"`
	UomSymbol       string  `json:"uom_symbol" gorm:"column:uom_symbol"`
	UomPrecision    int     `json:"uom_precision" gorm:"column:uom_precision"`
	QtyEntered      float64 `json:"qty_entered" gorm:"column:qtyentered"`
	QtyInvoiced     float64 `json:"qty_invoiced" gorm:"column:qtyinvoiced"`
	PriceEntered    float64 `json:"price_entered" gorm:"column:priceentered"`
	PriceActual     float64 `json:"price_actual" gorm:"column:priceactual"`
	LineNetAmt      float64 `json:"line_net_amt" gorm:"column:linenetamt"`
	TaxID           int     `json:"tax_id" gorm:"column:c_tax_id"`
	TaxName         string  `json:"tax_name" gorm:"column:tax_name"`
	TaxRate         float64 `json:"tax_rate" gorm:"column:tax_rate"`
	TaxAmt          float64 `json:"tax_amt" gorm:"column:taxamt"`
	LineTotalAmt    float64 `json:"line_total_amt" gorm:"column:linetotalamt"`
	Description     string  `json:"description" gorm:"column:description"`
	OrderLineID     int     `json:"order_line_id" gorm:"column:c_orderline_id"`
	PONumber        string  `json:"po_number" gorm:"column:po_number"`
	InOutLineID     int     `json:"inout_line_id" gorm:"column:m_inoutline_id"`
	ReceiptNumber   string  `json:"receipt_number" gorm:"column:receipt_number"`
	IsWithholding   string  `json:"is_withholding" gorm:"column:iswithholding"`
	WithholdingRate float64 `json:"withholding_rate" gorm:"column:withholdingrate"`
	WithholdingAmt  float64 `json:"withholding_amt" gorm:"column:withholdingamount"`
}

type InvoiceDetailResponse struct {
	Header InvoiceHeader     `json:"header"`
	Lines  []InvoiceLineItem `json:"lines"`
}

type OptionItem struct {
	ID    int     `json:"id" gorm:"column:id"`
	Code  string  `json:"code,omitempty" gorm:"column:code"`
	Name  string  `json:"name" gorm:"column:name"`
	Rate  float64 `json:"rate,omitempty" gorm:"column:rate"`
	UomID int     `json:"uom_id,omitempty" gorm:"column:uom_id"`
}

type MasterOptionsResponse struct {
	Organizations []OptionItem `json:"organizations"`
	DocTypes      []OptionItem `json:"doc_types"`
	Vendors       []OptionItem `json:"vendors"`
	Currencies    []OptionItem `json:"currencies"`
	PaymentTerms  []OptionItem `json:"payment_terms"`
	Taxes         []OptionItem `json:"taxes"`
	Projects      []OptionItem `json:"projects"`
	Users         []OptionItem `json:"users"`
	Products      []OptionItem `json:"products"`
	Charges       []OptionItem `json:"charges"`
	LogoBase64    string       `json:"logo_base64,omitempty"`
}

type ReceiptLineOption struct {
	ID           int     `json:"id" gorm:"column:m_inoutline_id"`
	LineNo       int     `json:"line_no" gorm:"column:line"`
	OrderLineID  int     `json:"order_line_id" gorm:"column:c_orderline_id"`
	ReceiptNo    string  `json:"receipt_no" gorm:"column:receipt_no"`
	PONo         string  `json:"po_no" gorm:"column:po_no"`
	POReference  string  `json:"po_reference" gorm:"column:poreference"`
	MovementDate string  `json:"movement_date" gorm:"column:movementdate"`
	ProductID    int     `json:"product_id" gorm:"column:m_product_id"`
	ProductCode  string  `json:"product_code" gorm:"column:product_code"`
	ProductName  string  `json:"product_name" gorm:"column:product_name"`
	ChargeID     int     `json:"charge_id" gorm:"column:c_charge_id"`
	UomID        int     `json:"uom_id" gorm:"column:c_uom_id"`
	UomSymbol    string  `json:"uom_symbol" gorm:"column:uom_symbol"`
	UomPrecision int     `json:"uom_precision" gorm:"column:uom_precision"`
	Qty          float64 `json:"qty" gorm:"column:movementqty"`
	RemainingQty float64 `json:"remaining_qty" gorm:"column:remaining_qty"`
	UnitPrice    float64 `json:"unit_price" gorm:"column:unit_price"`
	POTaxID      int     `json:"po_tax_id" gorm:"column:po_tax_id"`
}

type CreateInvoiceRequest struct {
	ClientID      int    `json:"client_id"`
	OrgID         int    `json:"org_id" binding:"required"`
	DocTypeID     int    `json:"doc_type_id" binding:"required"`
	VendorID      int    `json:"vendor_id" binding:"required"`
	DateInvoiced  string `json:"date_invoiced" binding:"required"`
	DateAcct      string `json:"date_acct"`
	DateReceived  string `json:"date_received"`
	CurrencyID    int    `json:"currency_id" binding:"required"`
	PaymentTermID int    `json:"payment_term_id" binding:"required"`
	TaxID         int    `json:"tax_id"`
	ProjectID     int    `json:"project_id"`
	UserID        int    `json:"user_id"`
	POReference   string `json:"po_reference"`
	BPInvoiceNo   string `json:"bp_invoice_no"`
	VATNo         string `json:"vat_no"`
	Description   string `json:"description"`
}

type UpdateInvoiceRequest struct {
	OrgID         int    `json:"org_id"`
	DocTypeID     int    `json:"doc_type_id"`
	VendorID      int    `json:"vendor_id"`
	DateInvoiced  string `json:"date_invoiced"`
	DateAcct      string `json:"date_acct"`
	DateReceived  string `json:"date_received"`
	CurrencyID    int    `json:"currency_id"`
	PaymentTermID int    `json:"payment_term_id"`
	TaxID         int    `json:"tax_id"`
	ProjectID     int    `json:"project_id"`
	UserID        int    `json:"user_id"`
	POReference   string `json:"po_reference"`
	BPInvoiceNo   string `json:"bp_invoice_no"`
	VATNo         string `json:"vat_no"`
	Description   string `json:"description"`
}

type CreateInvoiceLineRequest struct {
	ProductID       int     `json:"product_id"`
	ChargeID        int     `json:"charge_id"`
	Qty             float64 `json:"qty" binding:"required"`
	UnitPrice       float64 `json:"unit_price"`
	TaxID           int     `json:"tax_id"`
	Description     string  `json:"description"`
	OrderLineID     int     `json:"order_line_id"`
	InOutLineID     int     `json:"inout_line_id"`
	IsWithholding   bool    `json:"is_withholding"`
	WithholdingRate float64 `json:"withholding_rate"`
}

type ImportReceiptLineItem struct {
	InOutLineID int     `json:"inout_line_id" binding:"required"`
	OrderLineID int     `json:"order_line_id"`
	ProductID   int     `json:"product_id"`
	ChargeID    int     `json:"charge_id"`
	Qty         float64 `json:"qty" binding:"required"`
	UnitPrice   float64 `json:"unit_price"`
	TaxID       int     `json:"tax_id"`
	Description string  `json:"description"`
}

type ImportFromReceiptRequest struct {
	Lines []ImportReceiptLineItem `json:"lines" binding:"required,min=1"`
}

type ProcessInvoiceRequest struct {
	DocAction string `json:"doc_action" binding:"required"`
}

type AttachmentItem struct {
	AttachmentID int    `json:"attachment_id"`
	RecordID     int    `json:"record_id"`
	FileName     string `json:"file_name"`
	FileSize     int64  `json:"file_size"`
	MimeType     string `json:"mime_type"`
	IsPDF        bool   `json:"is_pdf"`
	IsImage      bool   `json:"is_image"`
	CreatedAt    string `json:"created_at"`
}

type InvoiceCounts struct {
	Lines       int `json:"lines"`
	Orders      int `json:"orders"`
	Receipts    int `json:"receipts"`
	Journals    int `json:"journals"`
	Attachments int `json:"attachments"`
	Chats       int `json:"chats"`
	ChangeLogs  int `json:"changelogs"`
}

type JournalItem struct {
	FactAcctID   int64   `json:"fact_acct_id" gorm:"column:fact_acct_id"`
	AccountValue string  `json:"account_value" gorm:"column:account_value"`
	AccountName  string  `json:"account_name" gorm:"column:account_name"`
	Description  string  `json:"description" gorm:"column:description"`
	AmtSourceDr  float64 `json:"amt_source_dr" gorm:"column:amt_source_dr"`
	AmtSourceCr  float64 `json:"amt_source_cr" gorm:"column:amt_source_cr"`
	AmtAcctDr    float64 `json:"amt_acct_dr" gorm:"column:amt_acct_dr"`
	AmtAcctCr    float64 `json:"amt_acct_cr" gorm:"column:amt_acct_cr"`
}

type LinkedReceiptLineItem struct {
	InOutLineID  int     `json:"inout_line_id" gorm:"column:m_inoutline_id"`
	LineNo       int     `json:"line_no" gorm:"column:line"`
	ProductCode  string  `json:"product_code" gorm:"column:product_code"`
	ProductName  string  `json:"product_name" gorm:"column:product_name"`
	UomName      string  `json:"uom_name" gorm:"column:uom_name"`
	UomPrecision int     `json:"uom_precision" gorm:"column:uom_precision"`
	MovementQty  float64 `json:"movement_qty" gorm:"column:movementqty"`
	InvoicedHere float64 `json:"invoiced_in_this_ap" gorm:"column:invoiced_in_this_ap"`
}

type LinkedReceiptItem struct {
	InOutID       int                     `json:"inout_id" gorm:"column:m_inout_id"`
	DocumentNo    string                  `json:"document_no" gorm:"column:documentno"`
	MovementDate  string                  `json:"movement_date" gorm:"column:movementdate"`
	DocStatus     string                  `json:"doc_status" gorm:"column:docstatus"`
	WarehouseName string                  `json:"warehouse_name" gorm:"column:warehouse_name"`
	VendorName    string                  `json:"vendor_name" gorm:"column:vendor_name"`
	POReference   string                  `json:"po_reference" gorm:"column:poreference"`
	Description   string                  `json:"description" gorm:"column:description"`
	MatchedLines  int                     `json:"matched_lines" gorm:"column:matched_lines"`
	Lines         []LinkedReceiptLineItem `json:"lines" gorm:"-"`
}

type LinkedOrderLineItem struct {
	OrderLineID   int     `json:"order_line_id" gorm:"column:c_orderline_id"`
	LineNo        int     `json:"line_no" gorm:"column:line"`
	ProductCode   string  `json:"product_code" gorm:"column:product_code"`
	ProductName   string  `json:"product_name" gorm:"column:product_name"`
	Description   string  `json:"description" gorm:"column:description"`
	UomName       string  `json:"uom_name" gorm:"column:uom_name"`
	QtyOrdered    float64 `json:"qty_ordered" gorm:"column:qtyordered"`
	QtyInvoiced   float64 `json:"qty_invoiced" gorm:"column:qtyinvoiced"`
	InvoicedHere  float64 `json:"invoiced_in_this_ap" gorm:"column:invoiced_in_this_ap"`
	PriceActual   float64 `json:"price_actual" gorm:"column:priceactual"`
	LineNetAmt    float64 `json:"line_net_amt" gorm:"column:linenetamt"`
}

type LinkedOrderItem struct {
	OrderID        int                   `json:"order_id" gorm:"column:c_order_id"`
	DocumentNo     string                `json:"document_no" gorm:"column:documentno"`
	DateOrdered    string                `json:"date_ordered" gorm:"column:dateordered"`
	DocStatus      string                `json:"doc_status" gorm:"column:docstatus"`
	OrgName        string                `json:"org_name" gorm:"column:org_name"`
	DocTypeName    string                `json:"doc_type_name" gorm:"column:doctype_name"`
	VendorName     string                `json:"vendor_name" gorm:"column:vendor_name"`
	WarehouseName  string                `json:"warehouse_name" gorm:"column:warehouse_name"`
	CurrencyCode   string                `json:"currency_code" gorm:"column:currency_code"`
	POReference    string                `json:"po_reference" gorm:"column:poreference"`
	Description    string                `json:"description" gorm:"column:description"`
	TotalLines     float64               `json:"total_lines" gorm:"column:totallines"`
	GrandTotal     float64               `json:"grand_total" gorm:"column:grandtotal"`
	MatchedLines   int                   `json:"matched_lines" gorm:"column:matched_lines"`
	Lines          []LinkedOrderLineItem `json:"lines" gorm:"-"`
}

type ChatAttachmentItem struct {
	Name     string `json:"name"`
	Size     int64  `json:"size"`
	MimeType string `json:"mime_type"`
	URL      string `json:"url"`
}

type ChatEntryItem struct {
	ID              int                  `json:"id" gorm:"column:cm_chatentry_id"`
	ChatID          int                  `json:"chat_id" gorm:"column:cm_chat_id"`
	Created         string               `json:"created" gorm:"column:created"`
	CreatedBy       int                  `json:"created_by" gorm:"column:createdby"`
	Message         string               `json:"message" gorm:"column:characterdata"`
	UserName        string               `json:"user_name" gorm:"column:user_name"`
	UserDescription string               `json:"user_description" gorm:"column:user_description"`
	Attachments     []ChatAttachmentItem `json:"attachments" gorm:"-"`
}

func DocStatusLabel(status string) string {
	switch status {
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
		return status
	}
}
