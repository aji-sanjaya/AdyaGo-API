package deliveryschedule

// MasterOption represents a generic dropdown option.
type MasterOption struct {
	ID   int    `json:"id"`
	Text string `json:"text"`
	Code string `json:"code,omitempty"`
}

// StringOption represents a dropdown option with a string value (e.g., docstatus, priority).
type StringOption struct {
	Value string `json:"value"`
	Label string `json:"label"`
}

// SalesOrderListItem represents a row in the Sales Order listing table.
type SalesOrderListItem struct {
	COrderID         int     `json:"c_order_id"`
	DocumentNo       string  `json:"documentno"`
	DateOrdered      string  `json:"dateordered"`
	DatePromised     string  `json:"datepromised"`
	Description      string  `json:"description"`
	POReference      string  `json:"poreference"`
	DocStatus        string  `json:"docstatus"`
	StatusLabel      string  `json:"status_label"`
	CBPartnerID      int     `json:"c_bpartner_id"`
	CustomerName     string  `json:"customer_name"`
	CustomerCode     string  `json:"customer_code"`
	CPeriodID        int     `json:"c_period_id"`
	PeriodName       string  `json:"period_name"`
	CDocTypeTargetID int     `json:"c_doctypetarget_id"`
	DocTypeName      string  `json:"doctype_name"`
	GrandTotal       float64 `json:"grandtotal"`
	TotalLines       float64 `json:"totallines"`
	CurrencyCode     string  `json:"currency_code"`
	CreatedByName    string  `json:"created_by_name"`
	Created          string  `json:"created"`
}

// SalesOrderStats holds current-month KPI counts for Sales Orders.
type SalesOrderStats struct {
	All        int `json:"all"`
	Draft      int `json:"draft"`
	InProgress int `json:"in_progress"`
	Completed  int `json:"completed"`
}

// SalesOrderListResponse is the paginated response for listing Sales Orders.
type SalesOrderListResponse struct {
	Data       []SalesOrderListItem `json:"data"`
	Total      int                  `json:"total"`
	Page       int                  `json:"page"`
	Limit      int                  `json:"limit"`
	TotalPages int                  `json:"total_pages"`
	Stats      SalesOrderStats      `json:"stats"`
}

// SalesOrderDetail represents the full Sales Order header.
type SalesOrderDetail struct {
	COrderID            int     `json:"c_order_id"`
	ADClientID          int     `json:"ad_client_id"`
	ClientName          string  `json:"client_name"`
	ADOrgID             int     `json:"ad_org_id"`
	OrgName             string  `json:"org_name"`
	DocumentNo          string  `json:"documentno"`
	DocStatus           string  `json:"docstatus"`
	StatusLabel         string  `json:"status_label"`
	DocAction           string  `json:"docaction"`
	IsReadOnly          bool    `json:"is_read_only"`
	IsLineEditable      bool    `json:"is_line_editable"`
	IsPrintable         bool    `json:"is_printable"`
	DateOrdered         string  `json:"dateordered"`
	DatePromised        string  `json:"datepromised"`
	Description         string  `json:"description"`
	POReference         string  `json:"poreference"`
	MWarehouseID        int     `json:"m_warehouse_id"`
	WarehouseName       string  `json:"warehouse_name"`
	MPriceListID        int     `json:"m_pricelist_id"`
	PriceListName       string  `json:"pricelist_name"`
	PriceListPrecision  int     `json:"price_list_precision"`
	CurrencyCode        string  `json:"currency_code"`
	CBPartnerID         int     `json:"c_bpartner_id"`
	CustomerName        string  `json:"customer_name"`
	CustomerCode        string  `json:"customer_code"`
	CBPartnerLocationID int     `json:"c_bpartner_location_id"`
	LocationName        string  `json:"location_name"`
	BillBPartnerID      int     `json:"bill_bpartner_id"`
	BillBPartnerName    string  `json:"bill_bpartner_name"`
	BillLocationID      int     `json:"bill_location_id"`
	BillLocationName    string  `json:"bill_location_name"`
	CDocTypeTargetID    int     `json:"c_doctypetarget_id"`
	DocTypeName         string  `json:"doctype_name"`
	CTaxID              int     `json:"c_tax_id"`
	TaxName             string  `json:"tax_name"`
	CPeriodID           int     `json:"c_period_id"`
	PeriodName          string  `json:"period_name"`
	TotalLines          float64 `json:"totallines"`
	GrandTotal          float64 `json:"grandtotal"`
	WithholdingAmount   float64 `json:"withholding_amount"`
	CreatedBy           int     `json:"createdby"`
	CreatedByName       string  `json:"created_by_name"`
	Created             string  `json:"created"`
}

// SalesOrderLine represents a single line item on a Sales Order.
type SalesOrderLine struct {
	COrderLineID      int     `json:"c_orderline_id"`
	Line              int     `json:"line"`
	MProductID        int     `json:"m_product_id"`
	ProductCode       string  `json:"product_code"`
	ProductName       string  `json:"product_name"`
	CUOMID            int     `json:"c_uom_id"`
	UOMName           string  `json:"uom_name"`
	UOMPrecision      int     `json:"uom_precision"`
	Qty               float64 `json:"qty"`
	PriceActual       float64 `json:"priceactual"`
	LineNetAmt        float64 `json:"linenetamt"`
	Description       string  `json:"description"`
	QtyDelivered      float64 `json:"qtydelivered"`
	QtyInvoiced       float64 `json:"qtyinvoiced"`
	DatePromised      string  `json:"datepromised"`
	IsWithholding     string  `json:"is_withholding"`
	WithholdingRate   float64 `json:"withholding_rate"`
	WithholdingAmount float64 `json:"withholding_amount"`
}

// SalesOrderLinesResponse is the paginated response for Sales Order lines.
type SalesOrderLinesResponse struct {
	Data       []SalesOrderLine `json:"data"`
	Total      int              `json:"total"`
	Page       int              `json:"page"`
	PerPage    int              `json:"per_page"`
	TotalPages int              `json:"total_pages"`
}

// SalesOrderMasterOptions bundles dropdown options for the Sales Order form and filters.
type SalesOrderMasterOptions struct {
	Organizations []MasterOption `json:"organizations"`
	Warehouses    []MasterOption `json:"warehouses"`
	PriceLists    []MasterOption `json:"pricelists"`
	Customers     []MasterOption `json:"customers"`
	Taxes         []MasterOption `json:"taxes"`
	Periods       []MasterOption `json:"periods"`
	DocTypes      []MasterOption `json:"doc_types"`
	StatusOptions []StringOption `json:"status_options"`
	Priorities    []StringOption `json:"priorities"`
	ClientName    string         `json:"client_name"`
}

// BPartnerLocationsResponse returns customer locations and default price list.
type BPartnerLocationsResponse struct {
	Locations    []MasterOption `json:"locations"`
	MPriceListID int            `json:"m_pricelist_id"`
}

// ProductOption represents a searchable sold product.
type ProductOption struct {
	ID           int    `json:"id"`
	Code         string `json:"code"`
	Name         string `json:"name"`
	Text         string `json:"text"`
	CUOMID       int    `json:"c_uom_id"`
	UOMSymbol    string `json:"uom_symbol"`
	UOMPrecision int    `json:"uom_precision"`
}

// ProductPriceResponse returns the price and precision from a price list.
type ProductPriceResponse struct {
	Price          float64 `json:"price"`
	PricePrecision int     `json:"price_precision"`
}

// CreateSalesOrderRequest is the payload to create a new Sales Order header.
type CreateSalesOrderRequest struct {
	ADOrgID             int    `json:"org_id" binding:"required"`
	MWarehouseID        int    `json:"warehouse_id" binding:"required"`
	DatePromised        string `json:"date_promised" binding:"required"`
	DateOrdered         string `json:"date_ordered"`
	Description         string `json:"description"`
	MPriceListID        int    `json:"pricelist_id" binding:"required"`
	CBPartnerID         int    `json:"c_bpartner_id" binding:"required"`
	CBPartnerLocationID int    `json:"c_bpartner_location_id"`
	BillBPartnerID      int    `json:"bill_bpartner_id"`
	BillLocationID      int    `json:"bill_location_id"`
	OrderReference      string `json:"order_reference"`
	CDocTypeTargetID    int    `json:"c_doctypetarget_id"`
	CTaxID              int    `json:"c_tax_id"`
	CPeriodID           int    `json:"c_period_id"`
}

// UpdateSalesOrderRequest is the payload to update an existing Sales Order header.
type UpdateSalesOrderRequest struct {
	ADOrgID             *int    `json:"org_id"`
	MWarehouseID        *int    `json:"warehouse_id"`
	DatePromised        *string `json:"date_promised"`
	DateOrdered         *string `json:"date_ordered"`
	Description         *string `json:"description"`
	MPriceListID        *int    `json:"pricelist_id"`
	CBPartnerID         *int    `json:"c_bpartner_id"`
	CBPartnerLocationID *int    `json:"c_bpartner_location_id"`
	BillBPartnerID      *int    `json:"bill_bpartner_id"`
	BillLocationID      *int    `json:"bill_location_id"`
	OrderReference      *string `json:"order_reference"`
	CDocTypeTargetID    *int    `json:"c_doctypetarget_id"`
	CTaxID              *int    `json:"c_tax_id"`
	CPeriodID           *int    `json:"c_period_id"`
}

// CreateSalesOrderLineRequest is the payload to add a line to a Sales Order.
type CreateSalesOrderLineRequest struct {
	MProductID      int     `json:"m_product_id" binding:"required"`
	Qty             float64 `json:"qty" binding:"required"`
	Price           float64 `json:"price"`
	Description     string  `json:"description"`
	DatePromised    string  `json:"date_promised"`
	CUOMID          int     `json:"c_uom_id"`
	IsWithholding   bool    `json:"is_withholding"`
	WithholdingRate float64 `json:"withholding_rate"`
}

// ImportSalesOrderLineRowRequest is the payload to import a single Excel row by Product Code.
type ImportSalesOrderLineRowRequest struct {
	ProductCode string  `json:"product_code" binding:"required"`
	Qty         float64 `json:"qty" binding:"required"`
	Price       float64 `json:"price"`
	Description string  `json:"description"`
}

// UpdateSalesOrderLineRequest is the payload to update an existing Sales Order line.
type UpdateSalesOrderLineRequest struct {
	Line            *int    `json:"line"`
	MProductID      int     `json:"m_product_id" binding:"required"`
	Qty             float64 `json:"qty" binding:"required"`
	Price           float64 `json:"price"`
	Description     string  `json:"description"`
	DatePromised    string  `json:"date_promised"`
	CUOMID          int     `json:"c_uom_id"`
	IsWithholding   bool    `json:"is_withholding"`
	WithholdingRate float64 `json:"withholding_rate"`
}

// ProcessSalesOrderRequest is the payload to trigger a workflow doc-action.
type ProcessSalesOrderRequest struct {
	DocAction string `json:"doc_action" binding:"required"`
}

// AttachmentItem represents an attachment on a Sales Order.
type AttachmentItem struct {
	Name        string `json:"name"`
	ContentType string `json:"contentType,omitempty"`
	Length      int64  `json:"length,omitempty"`
}
