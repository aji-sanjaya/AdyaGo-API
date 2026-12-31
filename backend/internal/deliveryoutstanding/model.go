package deliveryoutstanding

type FilterOption struct {
	ID    int64  `json:"id"`
	Value string `json:"value"`
	Name  string `json:"name"`
	Label string `json:"label"`
}

type OptionsResponse struct {
	Customers      []FilterOption `json:"customers"`
	MaxWorkingDays int            `json:"max_working_days"`
}

type OutstandingRow struct {
	BPartnerID     int64   `json:"c_bpartner_id"`
	CustomerValue  string  `json:"customer_value"`
	CustomerName   string  `json:"customer_name"`
	DocumentNo     string  `json:"documentno"`
	POReference    string  `json:"poreference"`
	DOReference    string  `json:"doreference"`
	DateOrdered    string  `json:"dateordered"`
	DatePromised   string  `json:"datepromised"`
	Line           int     `json:"line"`
	ProductID      string  `json:"product_id"`
	ProductName    string  `json:"product_name"`
	JONumber       string  `json:"jo_number"`
	QtyOrdered     float64 `json:"qtyordered"`
	QtyDelivered   float64 `json:"qtydelivered"`
	UoMSymbol      string  `json:"uomsymbol"`
	QtyToDeliver   float64 `json:"qtytodeliver2"`
	QtyUnconfirmed float64 `json:"qtyunconfirmed"`
	QtyInTransit   float64 `json:"qtyintransit"`
}

type Summary struct {
	TotalLines       int     `json:"total_lines"`
	TotalCustomers   int     `json:"total_customers"`
	TotalOrders      int     `json:"total_orders"`
	TotalQtyOrdered  float64 `json:"total_qty_ordered"`
	TotalQtyDelivered float64 `json:"total_qty_delivered"`
	TotalQtyMinus    float64 `json:"total_qty_minus"`
	TotalUnconfirmed float64 `json:"total_unconfirmed"`
	TotalInTransit   float64 `json:"total_in_transit"`
	WorkingDays      int     `json:"working_days"`
}

type ReportResponse struct {
	Summary    Summary          `json:"summary"`
	Data       []OutstandingRow `json:"data"`
	Total      int              `json:"total"`
	Page       int              `json:"page"`
	PerPage    int              `json:"per_page"`
	TotalPages int              `json:"total_pages"`
	StartDate  string           `json:"start_date"`
	EndDate    string           `json:"end_date"`
}
