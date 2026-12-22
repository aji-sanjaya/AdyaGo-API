package customershipment

type MasterOption struct {
	ID   int    `json:"id"`
	Text string `json:"text"`
	Code string `json:"code,omitempty"`
}

type StringOption struct {
	Value string `json:"value"`
	Label string `json:"label"`
}

type ShipmentListItem struct {
	MInOutID      int    `json:"m_inout_id"`
	DocumentNo    string `json:"documentno"`
	MovementDate  string `json:"movementdate"`
	Description   string `json:"description"`
	POReference   string `json:"poreference"`
	DOReference   string `json:"doreference"`
	DocStatus     string `json:"docstatus"`
	StatusLabel   string `json:"status_label"`
	CBPartnerID   int    `json:"c_bpartner_id"`
	CustomerName  string `json:"customer_name"`
	CustomerCode  string `json:"customer_code"`
	COrderID      int    `json:"c_order_id"`
	SODocumentNo  string `json:"so_documentno"`
	WarehouseName string `json:"warehouse_name"`
	CreatedByName string `json:"created_by_name"`
	Created       string `json:"created"`
}

type ShipmentStats struct {
	All        int `json:"all"`
	Draft      int `json:"draft"`
	InProgress int `json:"in_progress"`
	Completed  int `json:"completed"`
}

type ShipmentListResponse struct {
	Data       []ShipmentListItem `json:"data"`
	Total      int                `json:"total"`
	Page       int                `json:"page"`
	Limit      int                `json:"limit"`
	TotalPages int                `json:"total_pages"`
	Stats      ShipmentStats      `json:"stats"`
}

type ShipmentDetail struct {
	MInOutID            int    `json:"m_inout_id"`
	ADClientID          int    `json:"ad_client_id"`
	ClientName          string `json:"client_name"`
	ADOrgID             int    `json:"ad_org_id"`
	OrgName             string `json:"org_name"`
	DocumentNo          string `json:"documentno"`
	DocStatus           string `json:"docstatus"`
	StatusLabel         string `json:"status_label"`
	DocAction           string `json:"docaction"`
	IsReadOnly          bool   `json:"is_read_only"`
	IsLineEditable      bool   `json:"is_line_editable"`
	IsPrintable         bool   `json:"is_printable"`
	MovementDate        string `json:"movementdate"`
	MovementDateRev     string `json:"movementdaterev"`
	PlanTime            string `json:"plantime"`
	Description         string `json:"description"`
	POReference         string `json:"poreference"`
	DOReference         string `json:"doreference"`
	MWarehouseID        int    `json:"m_warehouse_id"`
	WarehouseName       string `json:"warehouse_name"`
	CBPartnerID         int    `json:"c_bpartner_id"`
	CustomerName        string `json:"customer_name"`
	CustomerCode        string `json:"customer_code"`
	CBPartnerLocationID int    `json:"c_bpartner_location_id"`
	LocationName        string `json:"location_name"`
	COrderID            int    `json:"c_order_id"`
	SODocumentNo        string `json:"so_documentno"`
	CDocTypeID          int    `json:"c_doctype_id"`
	DocTypeName         string `json:"doctype_name"`
	DeliveryViaRule     string `json:"deliveryviarule"`
	FreightCostRule     string `json:"freightcostrule"`
	MShipperID          int    `json:"m_shipper_id"`
	ShipperName         string `json:"shipper_name"`
	ADWTmsTnkbID        int    `json:"adw_tms_tnkb_id"`
	UnitName            string `json:"unit_name"`
	SalesRepID          int    `json:"salesrep_id"`
	SalesRepName        string `json:"salesrep_name"`
	CreatedBy           int    `json:"createdby"`
	CreatedByName       string `json:"created_by_name"`
	Created             string `json:"created"`
	LogoBase64          string `json:"logo_base64,omitempty"`
}

type ShipmentLine struct {
	MInOutLineID int     `json:"m_inoutline_id"`
	Line         int     `json:"line"`
	MProductID   int     `json:"m_product_id"`
	ProductCode  string  `json:"product_code"`
	ProductName  string  `json:"product_name"`
	CUOMID       int     `json:"c_uom_id"`
	UOMName      string  `json:"uom_name"`
	UOMPrecision int     `json:"uom_precision"`
	Qty          float64 `json:"qty"`
	Description  string  `json:"description"`
	MLocatorID   int     `json:"m_locator_id"`
	LocatorName  string  `json:"locator_name"`
	COrderLineID int     `json:"c_orderline_id"`
	SODocumentNo string  `json:"so_documentno"`
	OnHandQty    float64 `json:"onhand_qty"`
}

type ShipmentLinesResponse struct {
	Data       []ShipmentLine `json:"data"`
	Total      int            `json:"total"`
	Page       int            `json:"page"`
	PerPage    int            `json:"per_page"`
	TotalPages int            `json:"total_pages"`
}

type ShipmentMasterOptions struct {
	Organizations    []MasterOption `json:"organizations"`
	Warehouses       []MasterOption `json:"warehouses"`
	Customers        []MasterOption `json:"customers"`
	DocTypes         []MasterOption `json:"doc_types"`
	Shippers         []MasterOption `json:"shippers"`
	Units            []MasterOption `json:"units"`
	SalesReps        []MasterOption `json:"sales_reps"`
	DeliveryViaRules []StringOption `json:"delivery_via_rules"`
	FreightCostRules []StringOption `json:"freight_cost_rules"`
	StatusOptions    []StringOption `json:"status_options"`
	ClientName       string         `json:"client_name"`
}

type SourceSalesOrderOption struct {
	ID                  int    `json:"id"`
	Text                string `json:"text"`
	POReference         string `json:"poreference"`
	DOReference         string `json:"doreference"`
	CBPartnerLocationID int    `json:"c_bpartner_location_id"`
	LocationText        string `json:"location_text"`
}

type SourceSOLineItem struct {
	COrderLineID   int     `json:"c_orderline_id"`
	Line           int     `json:"line"`
	MProductID     int     `json:"m_product_id"`
	ProductCode    string  `json:"product_code"`
	ProductName    string  `json:"product_name"`
	CUOMID         int     `json:"c_uom_id"`
	UOMName        string  `json:"uom_name"`
	UOMPrecision   int     `json:"uom_precision"`
	QtyOrdered     float64 `json:"qty_ordered"`
	AlreadyShipped float64 `json:"already_shipped"`
	RemainingQty   float64 `json:"remaining_qty"`
	Description    string  `json:"description"`
}

type ProductOption struct {
	ID           int    `json:"id"`
	Code         string `json:"code"`
	Name         string `json:"name"`
	Text         string `json:"text"`
	CUOMID       int    `json:"c_uom_id"`
	UOMSymbol    string `json:"uom_symbol"`
	UOMPrecision int    `json:"uom_precision"`
}

type CreateShipmentRequest struct {
	ADOrgID             int    `json:"org_id" binding:"required"`
	MWarehouseID        int    `json:"warehouse_id" binding:"required"`
	MovementDate        string `json:"movement_date" binding:"required"`
	MovementDateRev     string `json:"movement_date_rev"`
	PlanTime            string `json:"plantime"`
	CBPartnerID         int    `json:"c_bpartner_id" binding:"required"`
	CBPartnerLocationID int    `json:"c_bpartner_location_id"`
	COrderID            int    `json:"c_order_id" binding:"required"`
	CDocTypeID          int    `json:"c_doctype_id"`
	POReference         string `json:"poreference"`
	DOReference         string `json:"doreference"`
	DeliveryViaRule     string `json:"deliveryviarule"`
	FreightCostRule     string `json:"freightcostrule"`
	MShipperID          int    `json:"m_shipper_id"`
	ADWTmsTnkbID        int    `json:"adw_tms_tnkb_id"`
	SalesRepID          int    `json:"salesrep_id"`
	Description         string `json:"description"`
}

type UpdateShipmentRequest struct {
	ADOrgID             *int    `json:"org_id"`
	MWarehouseID        *int    `json:"warehouse_id"`
	MovementDate        *string `json:"movement_date"`
	MovementDateRev     *string `json:"movement_date_rev"`
	PlanTime            *string `json:"plantime"`
	CBPartnerID         *int    `json:"c_bpartner_id"`
	CBPartnerLocationID *int    `json:"c_bpartner_location_id"`
	COrderID            *int    `json:"c_order_id"`
	CDocTypeID          *int    `json:"c_doctype_id"`
	POReference         *string `json:"poreference"`
	DOReference         *string `json:"doreference"`
	DeliveryViaRule     *string `json:"deliveryviarule"`
	FreightCostRule     *string `json:"freightcostrule"`
	MShipperID          *int    `json:"m_shipper_id"`
	ADWTmsTnkbID        *int    `json:"adw_tms_tnkb_id"`
	SalesRepID          *int    `json:"salesrep_id"`
	Description         *string `json:"description"`
}

type CreateShipmentLineRequest struct {
	MProductID   int     `json:"m_product_id" binding:"required"`
	Qty          float64 `json:"qty" binding:"required"`
	MLocatorID   int     `json:"m_locator_id"`
	COrderLineID int     `json:"c_orderline_id"`
	Description  string  `json:"description"`
}

type UpdateShipmentLineRequest struct {
	MProductID  int     `json:"m_product_id" binding:"required"`
	Qty         float64 `json:"qty" binding:"required"`
	MLocatorID  int     `json:"m_locator_id"`
	Description string  `json:"description"`
}

type ProcessShipmentRequest struct {
	DocAction string `json:"doc_action" binding:"required"`
}

type AttachmentItem struct {
	Name        string `json:"name"`
	ContentType string `json:"contentType,omitempty"`
	Length      int64  `json:"length,omitempty"`
}
