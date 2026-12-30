package arinvoice

type MasterOption struct {
	ID      int     `json:"id"`
	Text    string  `json:"text"`
	Code    string  `json:"code,omitempty"`
	Rate    float64 `json:"rate,omitempty"`
	NetDays int     `json:"net_days,omitempty"`
}

type InvoiceListItem struct {
	CInvoiceID   int     `json:"c_invoice_id"`
	DocumentNo   string  `json:"documentno"`
	DateInvoiced string  `json:"dateinvoiced"`
	DateAcct     string  `json:"dateacct"`
	Description  string  `json:"description"`
	POReference  string  `json:"poreference"`
	VATNo        string  `json:"vatno"`
	DocStatus    string  `json:"docstatus"`
	StatusLabel  string  `json:"status_label"`
	IsPaid       bool    `json:"ispaid"`
	CBPartnerID  int     `json:"c_bpartner_id"`
	CustomerName string  `json:"customer_name"`
	CustomerCode string  `json:"customer_code"`
	CurrencyCode string  `json:"currency_code"`
	TotalLines   float64 `json:"totallines"`
	GrandTotal   float64 `json:"grandtotal"`
	DocTypeName  string  `json:"doctype_name"`
	CreatedBy    string  `json:"created_by_name"`
	Created      string  `json:"created"`
}

type InvoiceStats struct {
	All        int `json:"all"`
	Draft      int `json:"draft"`
	InProgress int `json:"in_progress"`
	Completed  int `json:"completed"`
}

type InvoiceListResponse struct {
	Data       []InvoiceListItem `json:"data"`
	Total      int               `json:"total"`
	Page       int               `json:"page"`
	Limit      int               `json:"limit"`
	TotalPages int               `json:"total_pages"`
	Stats      InvoiceStats      `json:"stats"`
}

type InvoiceDetail struct {
	CInvoiceID          int     `json:"c_invoice_id"`
	ADClientID          int     `json:"ad_client_id"`
	ClientName          string  `json:"client_name"`
	ADOrgID             int     `json:"ad_org_id"`
	OrgName             string  `json:"org_name"`
	DocumentNo          string  `json:"documentno"`
	DocStatus           string  `json:"docstatus"`
	StatusLabel         string  `json:"status_label"`
	DocAction           string  `json:"docaction"`
	IsPaid              bool    `json:"ispaid"`
	IsReadOnly          bool    `json:"is_read_only"`
	IsLineEditable      bool    `json:"is_line_editable"`
	IsPrintable         bool    `json:"is_printable"`
	DateInvoiced        string  `json:"dateinvoiced"`
	DateAcct            string  `json:"dateacct"`
	DateReceived        string  `json:"datereceived"`
	CDocTypeID          int     `json:"c_doctype_id"`
	DocTypeName         string  `json:"doctype_name"`
	CBPartnerID         int     `json:"c_bpartner_id"`
	CustomerName        string  `json:"customer_name"`
	CustomerCode        string  `json:"customer_code"`
	CBPartnerLocationID int     `json:"c_bpartner_location_id"`
	LocationName        string  `json:"location_name"`
	ADUserID            int     `json:"ad_user_id"`
	ContactName         string  `json:"contact_name"`
	CCurrencyID         int     `json:"c_currency_id"`
	CurrencyCode        string  `json:"currency_code"`
	CurrencyPrecision   int     `json:"currency_precision"`
	CPaymentTermID      int     `json:"c_paymentterm_id"`
	PaymentTermName     string  `json:"paymentterm_name"`
	MPriceListID        int     `json:"m_pricelist_id"`
	PriceListName       string  `json:"pricelist_name"`
	CTaxID              int     `json:"c_tax_id"`
	TaxName             string  `json:"tax_name"`
	TaxRate             float64 `json:"tax_rate"`
	CProjectID          int     `json:"c_project_id"`
	ProjectName         string  `json:"project_name"`
	POReference         string  `json:"poreference"`
	VATNo               string  `json:"vatno"`
	Description         string  `json:"description"`
	TotalLines          float64 `json:"totallines"`
	TaxTotal            float64 `json:"tax_total"`
	OtherTax            float64 `json:"other_tax"`
	GrandTotal          float64 `json:"grandtotal"`
	CreatedBy           int     `json:"createdby"`
	CreatedByName       string  `json:"created_by_name"`
	Created             string  `json:"created"`
	LogoBase64          string  `json:"logo_base64,omitempty"`
}

type InvoiceLine struct {
	CInvoiceLineID int     `json:"c_invoiceline_id"`
	Line           int     `json:"line"`
	MProductID     int     `json:"m_product_id"`
	ProductCode    string  `json:"product_code"`
	ProductName    string  `json:"product_name"`
	CChargeID      int     `json:"c_charge_id"`
	ChargeName     string  `json:"charge_name"`
	CUOMID            int     `json:"c_uom_id"`
	UOMName           string  `json:"uom_name"`
	UOMPrecision      int     `json:"uom_precision"`
	QtyEntered        float64 `json:"qtyentered"`
	QtyInvoiced    float64 `json:"qtyinvoiced"`
	PriceEntered   float64 `json:"priceentered"`
	PriceActual    float64 `json:"priceactual"`
	LineNetAmt     float64 `json:"linenetamt"`
	TaxAmt         float64 `json:"taxamt"`
	LineTotalAmt   float64 `json:"linetotalamt"`
	CTaxID            int     `json:"c_tax_id"`
	TaxName           string  `json:"tax_name"`
	TaxRate           float64 `json:"tax_rate"`
	IsWithholding     bool    `json:"is_withholding"`
	WithholdingRate   float64 `json:"withholding_rate"`
	WithholdingAmount float64 `json:"withholding_amount"`
	MInOutLineID      int     `json:"m_inoutline_id"`
	ShipmentDocNo  string  `json:"shipment_docno"`
	MaxShipmentQty float64 `json:"max_shipment_qty,omitempty"`
	COrderLineID   int     `json:"c_orderline_id"`
	OrderDocNo     string  `json:"order_docno"`
	Description    string  `json:"description"`
}

type InvoiceLinesResponse struct {
	Data       []InvoiceLine `json:"data"`
	Total      int           `json:"total"`
	Page       int           `json:"page"`
	PerPage    int           `json:"per_page"`
	TotalPages int           `json:"total_pages"`
}

type MasterOptionsResponse struct {
	Organizations     []MasterOption        `json:"organizations"`
	DocTypes          []MasterOption        `json:"doc_types"`
	Customers         []MasterOption        `json:"customers"`
	Currencies        []MasterOption        `json:"currencies"`
	PaymentTerms      []MasterOption        `json:"payment_terms"`
	Taxes             []MasterOption        `json:"taxes"`
	Projects          []MasterOption        `json:"projects"`
	Charges           []MasterOption        `json:"charges"`
	DefaultDocTypeID  int                   `json:"default_doc_type_id"`
	DefaultCurrencyID int                   `json:"default_currency_id"`
	ModuleConfig      *ARModuleStaticConfig `json:"module_config,omitempty"`
}

type ShipmentLineOption struct {
	MInOutLineID  int     `json:"m_inoutline_id"`
	MInOutID      int     `json:"m_inout_id"`
	ShipmentDocNo string  `json:"shipment_docno"`
	MovementDate  string  `json:"movementdate"`
	POReference   string  `json:"poreference"`
	DOReference   string  `json:"doreference"`
	COrderLineID  int     `json:"c_orderline_id"`
	OrderDocNo    string  `json:"order_docno"`
	MProductID    int     `json:"m_product_id"`
	ProductCode   string  `json:"product_code"`
	ProductName   string  `json:"product_name"`
	CUOMID        int     `json:"c_uom_id"`
	UOMName       string  `json:"uom_name"`
	UOMPrecision  int     `json:"uom_precision"`
	ShippedQty    float64 `json:"shipped_qty"`
	InvoicedQty   float64 `json:"invoiced_qty"`
	RemainingQty  float64 `json:"remaining_qty"`
	UnitPrice     float64 `json:"unit_price"`
	CTaxID        int     `json:"c_tax_id"`
}

type CreateInvoiceRequest struct {
	ADClientID          int    `json:"ad_client_id"`
	ADOrgID             int    `json:"ad_org_id" binding:"required"`
	CDocTypeID          int    `json:"c_doctype_id" binding:"required"`
	CBPartnerID         int    `json:"c_bpartner_id" binding:"required"`
	CBPartnerLocationID int    `json:"c_bpartner_location_id"`
	ADUserID            int    `json:"ad_user_id"`
	DateInvoiced        string `json:"dateinvoiced" binding:"required"`
	DateAcct            string `json:"dateacct"`
	DateReceived        string `json:"datereceived"`
	CCurrencyID         int    `json:"c_currency_id" binding:"required"`
	CPaymentTermID      int    `json:"c_paymentterm_id" binding:"required"`
	CTaxID              int    `json:"c_tax_id"`
	CProjectID          int    `json:"c_project_id"`
	POReference         string `json:"poreference"`
	VATNo               string `json:"vatno"`
	Description         string `json:"description"`
}

type UpdateInvoiceRequest struct {
	ADOrgID             int    `json:"ad_org_id"`
	CDocTypeID          int    `json:"c_doctype_id"`
	CBPartnerID         int    `json:"c_bpartner_id"`
	CBPartnerLocationID int    `json:"c_bpartner_location_id"`
	ADUserID            int    `json:"ad_user_id"`
	DateInvoiced        string `json:"dateinvoiced"`
	DateAcct            string `json:"dateacct"`
	DateReceived        string `json:"datereceived"`
	CCurrencyID         int    `json:"c_currency_id"`
	CPaymentTermID      int    `json:"c_paymentterm_id"`
	CTaxID              int    `json:"c_tax_id"`
	CProjectID          int    `json:"c_project_id"`
	POReference         string `json:"poreference"`
	VATNo               string `json:"vatno"`
	Description         string `json:"description"`
}

type UpsertLineRequest struct {
	MProductID   int     `json:"m_product_id"`
	CChargeID    int     `json:"c_charge_id"`
	CUOMID       int     `json:"c_uom_id"`
	Qty             float64 `json:"qty" binding:"required"`
	UnitPrice       float64 `json:"unit_price"`
	CTaxID          int     `json:"c_tax_id"`
	IsWithholding   bool    `json:"is_withholding"`
	WithholdingRate float64 `json:"withholding_rate"`
	MInOutLineID    int     `json:"m_inoutline_id"`
	COrderLineID int     `json:"c_orderline_id"`
	Description  string  `json:"description"`
}

type ProcessInvoiceRequest struct {
	DocAction string `json:"doc_action" binding:"required"`
}

type AttachmentItem struct {
	Name        string `json:"name"`
	ContentType string `json:"content_type,omitempty"`
}
