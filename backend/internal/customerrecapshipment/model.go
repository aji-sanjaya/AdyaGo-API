package customerrecapshipment

type FilterOption struct {
	ID    int64  `json:"id"`
	Value string `json:"value,omitempty"`
	Name  string `json:"name,omitempty"`
	Label string `json:"label"`
}

type StatusOption struct {
	ID    string `json:"id"`
	Label string `json:"label"`
}

type OptionsResponse struct {
	Warehouses         []FilterOption `json:"warehouses"`
	DefaultWarehouseID int64          `json:"default_warehouse_id"`
	Customers          []FilterOption `json:"customers"`
	DocStatuses        []StatusOption `json:"doc_statuses"`
	DefaultDocStatus   string         `json:"default_doc_status"`
}

type ShipmentDetailRow struct {
	DocumentNo      string  `json:"documentno"`
	Line            int     `json:"line"`
	MovementDate    string  `json:"movementdate"`
	DocStatus       string  `json:"docstatus"`
	MovementType    string  `json:"movementtype"`
	OrderNo         string  `json:"order_no"`
	POReference     string  `json:"po_reference"`
	DOReference     string  `json:"do_reference"`
	WarehouseName   string  `json:"warehouse_name"`
	CustomerValue   string  `json:"customer_value"`
	CustomerName    string  `json:"customer_name"`
	ProductCode     string  `json:"product_code"`
	ProductName     string  `json:"product_name"`
	LineDescription string  `json:"line_description"`
	MovementQty     float64 `json:"movementqty"`
	PriceActual     float64 `json:"priceactual"`
	UoMSymbol       string  `json:"uomsymbol"`
	LocatorValue    string  `json:"locatorvalue"`
}

type Summary struct {
	TotalLines     int     `json:"total_lines"`
	TotalShipments int     `json:"total_shipments"`
	TotalCustomers int     `json:"total_customers"`
	TotalQty       float64 `json:"total_qty"`
	TotalAmount    float64 `json:"total_amount"`
}

type ReportResponse struct {
	Summary     Summary             `json:"summary"`
	Data        []ShipmentDetailRow `json:"data"`
	Total       int                 `json:"total"`
	Page        int                 `json:"page"`
	PerPage     int                 `json:"per_page"`
	TotalPages  int                 `json:"total_pages"`
	StartDate   string              `json:"start_date"`
	EndDate     string              `json:"end_date"`
	WarehouseID int64               `json:"m_warehouse_id"`
}
