package receipt

import "time"

type ReceiptListItem struct {
	ID            int        `json:"id" gorm:"column:id"`
	DocumentNo    string     `json:"documentno" gorm:"column:documentno"`
	MovementDate  *time.Time `json:"movementdate" gorm:"column:movementdate"`
	DateAcct      *time.Time `json:"dateacct" gorm:"column:dateacct"`
	DocStatus     string     `json:"docstatus" gorm:"column:docstatus"`
	StatusLabel   string     `json:"status_label" gorm:"column:status_label"`
	OrgID         int        `json:"ad_org_id" gorm:"column:ad_org_id"`
	OrgName       string     `json:"org_name" gorm:"column:org_name"`
	WarehouseID   int        `json:"m_warehouse_id" gorm:"column:m_warehouse_id"`
	WarehouseName string     `json:"warehouse_name" gorm:"column:warehouse_name"`
	BPartnerID    int        `json:"c_bpartner_id" gorm:"column:c_bpartner_id"`
	VendorName    string     `json:"vendor_name" gorm:"column:vendor_name"`
	OrderID       *int       `json:"c_order_id" gorm:"column:c_order_id"`
	OrderDocNo    string     `json:"order_docno" gorm:"column:order_docno"`
	POReference   string     `json:"poreference" gorm:"column:poreference"`
	Description   string     `json:"description" gorm:"column:description"`
	CreatedByName string     `json:"createdby" gorm:"column:createdby"`
	LineCount     int        `json:"line_count" gorm:"column:line_count"`
}

type ReceiptStats struct {
	Total      int64 `json:"total"`
	Draft      int64 `json:"draft"`
	InProgress int64 `json:"in_progress"`
	Completed  int64 `json:"completed"`
	Voided     int64 `json:"voided"`
}

type ReceiptListResponse struct {
	Receipts []ReceiptListItem `json:"receipts"`
	Stats    ReceiptStats      `json:"stats"`
	Total    int64             `json:"total"`
	Page     int               `json:"page"`
	Limit    int               `json:"limit"`
}

type ReceiptHeader struct {
	ID                 int        `json:"id" gorm:"column:id"`
	ClientID           int        `json:"ad_client_id" gorm:"column:ad_client_id"`
	ClientName         string     `json:"client_name" gorm:"column:client_name"`
	OrgID              int        `json:"ad_org_id" gorm:"column:ad_org_id"`
	OrgName            string     `json:"org_name" gorm:"column:org_name"`
	DocumentNo         string     `json:"documentno" gorm:"column:documentno"`
	MovementDate       *time.Time `json:"movementdate" gorm:"column:movementdate"`
	DateAcct           *time.Time `json:"dateacct" gorm:"column:dateacct"`
	DocStatus          string     `json:"docstatus" gorm:"column:docstatus"`
	StatusLabel        string     `json:"status_label" gorm:"column:status_label"`
	DocTypeID          int        `json:"c_doctype_id" gorm:"column:c_doctype_id"`
	DocTypeName        string     `json:"doctype_name" gorm:"column:doctype_name"`
	WarehouseID        int        `json:"m_warehouse_id" gorm:"column:m_warehouse_id"`
	WarehouseName      string     `json:"warehouse_name" gorm:"column:warehouse_name"`
	BPartnerID         int        `json:"c_bpartner_id" gorm:"column:c_bpartner_id"`
	VendorCode         string     `json:"vendor_code" gorm:"column:vendor_code"`
	VendorName         string     `json:"vendor_name" gorm:"column:vendor_name"`
	BPartnerLocationID *int       `json:"c_bpartner_location_id" gorm:"column:c_bpartner_location_id"`
	OrderID            *int       `json:"c_order_id" gorm:"column:c_order_id"`
	OrderDocNo         string     `json:"order_docno" gorm:"column:order_docno"`
	CostCenterID       *int       `json:"c_costcenter_id" gorm:"column:c_costcenter_id"`
	CostCenterName     string     `json:"cost_center_name" gorm:"column:cost_center_name"`
	ProjectID          *int       `json:"c_project_id" gorm:"column:c_project_id"`
	ProjectName        string     `json:"project_name" gorm:"column:project_name"`
	CheckedByID        *int       `json:"adw_ad_user_checked_id" gorm:"column:adw_ad_user_checked_id"`
	CheckedByName      string     `json:"checked_by_name" gorm:"column:checked_by_name"`
	ApprovedByID       *int       `json:"adw_ad_user_approved_id" gorm:"column:adw_ad_user_approved_id"`
	ApprovedByName     string     `json:"approved_by_name" gorm:"column:approved_by_name"`
	POReference        string     `json:"poreference" gorm:"column:poreference"`
	Description        string     `json:"description" gorm:"column:description"`
	CreatedByName      string     `json:"createdby" gorm:"column:createdby"`
	CreatedAt          *time.Time `json:"created_at" gorm:"column:created_at"`
	LineCount          int        `json:"line_count" gorm:"column:line_count"`
	TotalQty           float64    `json:"total_qty" gorm:"column:total_qty"`
	LogoBase64         string     `json:"logo_base64" gorm:"-"`
}

type ReceiptLine struct {
	ID           int     `json:"id" gorm:"column:id"`
	InOutID      int     `json:"m_inout_id" gorm:"column:m_inout_id"`
	Line         int     `json:"line" gorm:"column:line"`
	ProductID    *int    `json:"m_product_id" gorm:"column:m_product_id"`
	ProductCode  string  `json:"product_code" gorm:"column:product_code"`
	ProductName  string  `json:"product_name" gorm:"column:product_name"`
	UomID        *int    `json:"c_uom_id" gorm:"column:c_uom_id"`
	UomName      string  `json:"uom_name" gorm:"column:uom_name"`
	UomPrecision int     `json:"uom_precision" gorm:"column:uom_precision"`
	LocatorID    *int    `json:"m_locator_id" gorm:"column:m_locator_id"`
	LocatorName  string  `json:"locator_name" gorm:"column:locator_name"`
	OrderLineID  *int    `json:"c_orderline_id" gorm:"column:c_orderline_id"`
	OrderDocNo   string  `json:"po_documentno" gorm:"column:po_documentno"`
	QtyOrdered   float64 `json:"qtyordered" gorm:"column:qtyordered"`
	QtyEntered   float64 `json:"qtyentered" gorm:"column:qtyentered"`
	MovementQty  float64 `json:"movementqty" gorm:"column:movementqty"`
	Description  string  `json:"description" gorm:"column:description"`
}

type ReceiptDetail struct {
	Header ReceiptHeader `json:"header"`
	Lines  []ReceiptLine `json:"lines"`
}

type SelectOption struct {
	ID           int    `json:"id" gorm:"column:id"`
	Text         string `json:"text" gorm:"column:text"`
	ExtraID      int    `json:"extra_id,omitempty" gorm:"column:extra_id"`
	WarehouseID  int    `json:"m_warehouse_id,omitempty" gorm:"column:m_warehouse_id"`
	CostCenterID int    `json:"c_costcenter_id,omitempty" gorm:"column:c_costcenter_id"`
	ExtraText    string `json:"extra_text,omitempty" gorm:"column:extra_text"`
}

type ReceiptMasterOptions struct {
	ClientName  string         `json:"client_name"`
	Orgs        []SelectOption `json:"orgs"`
	DocTypes    []SelectOption `json:"doc_types"`
	Warehouses  []SelectOption `json:"warehouses"`
	Locators    []SelectOption `json:"locators"`
	Vendors     []SelectOption `json:"vendors"`
	CostCenters []SelectOption `json:"cost_centers"`
	Projects    []SelectOption `json:"projects"`
	Users       []SelectOption `json:"users"`
	OpenOrders  []SelectOption `json:"open_orders"`
}

type OpenPOLineItem struct {
	OrderLineID  int     `json:"c_orderline_id" gorm:"column:c_orderline_id"`
	OrderDocNo   string  `json:"po_documentno" gorm:"column:po_documentno"`
	Line         int     `json:"line" gorm:"column:line"`
	ProductID    int     `json:"m_product_id" gorm:"column:m_product_id"`
	ProductCode  string  `json:"product_code" gorm:"column:product_code"`
	ProductName  string  `json:"product_name" gorm:"column:product_name"`
	UomID        int     `json:"c_uom_id" gorm:"column:c_uom_id"`
	UomName      string  `json:"uom_name" gorm:"column:uom_name"`
	UomPrecision int     `json:"uom_precision" gorm:"column:uom_precision"`
	QtyOrdered   float64 `json:"qtyordered" gorm:"column:qtyordered"`
	QtyDelivered float64 `json:"qtydelivered" gorm:"column:qtydelivered"`
	QtyRemaining float64 `json:"qty_remaining" gorm:"column:qty_remaining"`
	Description  string  `json:"description" gorm:"column:description"`
}

type ReceiptCounts struct {
	Lines       int `json:"lines"`
	Orders      int `json:"orders"`
	Journals    int `json:"journals"`
	Attachments int `json:"attachments"`
	Chats       int `json:"chats"`
	ChangeLogs  int `json:"change_logs"`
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

type LinkedOrderLineItem struct {
	OrderLineID      int     `json:"c_orderline_id" gorm:"column:c_orderline_id"`
	Line             int     `json:"line" gorm:"column:line"`
	ProductCode      string  `json:"product_code" gorm:"column:product_code"`
	ProductName      string  `json:"product_name" gorm:"column:product_name"`
	Description      string  `json:"description" gorm:"column:description"`
	UomName          string  `json:"uom_name" gorm:"column:uom_name"`
	UomPrecision     int     `json:"uom_precision" gorm:"column:uom_precision"`
	QtyOrdered       float64 `json:"qtyordered" gorm:"column:qtyordered"`
	QtyDelivered     float64 `json:"qtydelivered" gorm:"column:qtydelivered"`
	QtyRemaining     float64 `json:"qty_remaining" gorm:"column:qty_remaining"`
	ReceivedInThisGR float64 `json:"received_in_this_gr" gorm:"column:received_in_this_gr"`
	ReceiptLineNo    *int    `json:"receipt_line_no" gorm:"column:receipt_line_no"`
	PriceActual      float64 `json:"priceactual" gorm:"column:priceactual"`
	LineNetAmt       float64 `json:"linenetamt" gorm:"column:linenetamt"`
}

type LinkedOrderItem struct {
	OrderID        int                   `json:"c_order_id" gorm:"column:c_order_id"`
	DocumentNo     string                `json:"documentno" gorm:"column:documentno"`
	DateOrdered    *time.Time            `json:"dateordered" gorm:"column:dateordered"`
	DatePromised   *time.Time            `json:"datepromised" gorm:"column:datepromised"`
	DocStatus      string                `json:"docstatus" gorm:"column:docstatus"`
	OrgName        string                `json:"org_name" gorm:"column:org_name"`
	DocTypeName    string                `json:"doctype_name" gorm:"column:doctype_name"`
	VendorName     string                `json:"vendor_name" gorm:"column:vendor_name"`
	WarehouseName  string                `json:"warehouse_name" gorm:"column:warehouse_name"`
	CostCenterName string                `json:"cost_center_name" gorm:"column:cost_center_name"`
	CurrencyCode   string                `json:"currency_code" gorm:"column:currency_code"`
	POReference    string                `json:"poreference" gorm:"column:poreference"`
	Description    string                `json:"description" gorm:"column:description"`
	TotalLines     float64               `json:"totallines" gorm:"column:totallines"`
	GrandTotal     float64               `json:"grandtotal" gorm:"column:grandtotal"`
	MatchedLines   int                   `json:"matched_lines" gorm:"column:matched_lines"`
	Lines          []LinkedOrderLineItem `json:"lines" gorm:"-"`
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

type ChatAttachmentItem struct {
	Name     string `json:"name"`
	Size     int64  `json:"size"`
	MimeType string `json:"mime_type"`
	URL      string `json:"url"`
}

type ChatEntryItem struct {
	ID              int                  `json:"cm_chatentry_id" gorm:"column:cm_chatentry_id"`
	ChatID          int                  `json:"cm_chat_id" gorm:"column:cm_chat_id"`
	Created         string               `json:"created" gorm:"column:created"`
	CreatedBy       int                  `json:"createdby" gorm:"column:createdby"`
	CharacterData   string               `json:"characterdata" gorm:"column:characterdata"`
	UserName        string               `json:"user_name" gorm:"column:user_name"`
	UserDescription string               `json:"user_description" gorm:"column:user_description"`
	Attachments     []ChatAttachmentItem `json:"attachments" gorm:"-"`
}

type CreateReceiptRequest struct {
	OrgID        int    `json:"ad_org_id"`
	DocTypeID    int    `json:"c_doctype_id"`
	WarehouseID  int    `json:"m_warehouse_id"`
	BPartnerID   int    `json:"c_bpartner_id"`
	OrderID      *int   `json:"c_order_id"`
	CostCenterID *int   `json:"c_costcenter_id"`
	ProjectID    *int   `json:"c_project_id"`
	CheckedByID  *int   `json:"adw_ad_user_checked_id"`
	ApprovedByID *int   `json:"adw_ad_user_approved_id"`
	MovementDate string `json:"movementdate"`
	DateAcct     string `json:"dateacct"`
	POReference  string `json:"poreference"`
	Description  string `json:"description"`
}

type UpdateReceiptRequest struct {
	OrgID        int    `json:"ad_org_id"`
	DocTypeID    int    `json:"c_doctype_id"`
	WarehouseID  int    `json:"m_warehouse_id"`
	BPartnerID   int    `json:"c_bpartner_id"`
	OrderID      *int   `json:"c_order_id"`
	CostCenterID *int   `json:"c_costcenter_id"`
	ProjectID    *int   `json:"c_project_id"`
	CheckedByID  *int   `json:"adw_ad_user_checked_id"`
	ApprovedByID *int   `json:"adw_ad_user_approved_id"`
	MovementDate string `json:"movementdate"`
	DateAcct     string `json:"dateacct"`
	POReference  string `json:"poreference"`
	Description  string `json:"description"`
}

type CreateReceiptLineRequest struct {
	ProductID   int     `json:"m_product_id"`
	UomID       int     `json:"c_uom_id"`
	LocatorID   int     `json:"m_locator_id"`
	OrderLineID *int    `json:"c_orderline_id"`
	QtyEntered  float64 `json:"qtyentered"`
	Description string  `json:"description"`
}

type UpdateReceiptLineRequest struct {
	ProductID   int     `json:"m_product_id"`
	UomID       int     `json:"c_uom_id"`
	LocatorID   int     `json:"m_locator_id"`
	OrderLineID *int    `json:"c_orderline_id"`
	QtyEntered  float64 `json:"qtyentered"`
	Description string  `json:"description"`
}

type ProcessReceiptRequest struct {
	DocAction string `json:"doc_action"` // CO, VO, RE, RA, CL
}

type SelectedPOLineImport struct {
	OrderLineID int     `json:"c_orderline_id"`
	QtyEntered  float64 `json:"qty_entered"`
}

type CopyFromPORequest struct {
	OrderID       int                    `json:"c_order_id"`
	LocatorID     int                    `json:"m_locator_id"`
	OrderLineIDs  []int                  `json:"order_line_ids"`
	SelectedLines []SelectedPOLineImport `json:"selected_lines"`
}

type ReceiptAuthorizerStatus struct {
	ID               int64      `json:"id"`
	InOutID          int64      `json:"m_inout_id"`
	Sequence         float64    `json:"sequence"`
	Name             string     `json:"name"`
	NodeDescription  string     `json:"node_description"`
	DocStatus        string     `json:"doc_status"`
	StatusLabel      string     `json:"status_label"`
	ApprovalDecision string     `json:"approval_decision"`
	ApprovedDecision string     `json:"approved_decision"`
	Description      string     `json:"description"`
	UserName         string     `json:"user_name"`
	UserDescription  string     `json:"user_description"`
	ResponsibleRole  string     `json:"responsible_role"`
	ApplicableUsers  string     `json:"applicable_users"`
	ActionBy         string     `json:"action_by"`
	ActualApprover   string     `json:"actual_approver"`
	Updated          *time.Time `json:"updated"`
}
