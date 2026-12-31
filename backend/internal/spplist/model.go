package spplist

type CustomerOption struct {
	ID    int64  `json:"id"`
	Value string `json:"value"`
	Name  string `json:"name"`
	Label string `json:"label"`
}

type OptionsResponse struct {
	Customers []CustomerOption `json:"customers"`
}

type SppRow struct {
	SppNo           string `json:"sppno"`
	TotalShipments  int    `json:"total_shipments"`
	MinMovementDate string `json:"min_movement_date"`
	MaxMovementDate string `json:"max_movement_date"`
	ShipmentNumbers string `json:"shipment_numbers"`
	CustomerValues  string `json:"customer_values"`
	CustomerNames   string `json:"customer_names"`
}

type Summary struct {
	TotalSpp       int `json:"total_spp"`
	TotalShipments int `json:"total_shipments"`
	ThisMonthSpp   int `json:"this_month_spp"`
}

type ListResponse struct {
	Summary    Summary  `json:"summary"`
	Data       []SppRow `json:"data"`
	Total      int      `json:"total"`
	Page       int      `json:"page"`
	PerPage    int      `json:"per_page"`
	TotalPages int      `json:"total_pages"`
}

type ShipmentItem struct {
	ID            int64  `json:"m_inout_id"`
	DocumentNo    string `json:"documentno"`
	MovementDate  string `json:"movementdate"`
	DocStatus     string `json:"docstatus"`
	Description   string `json:"description"`
	CustomerName  string `json:"customer_name"`
	WarehouseName string `json:"warehouse_name"`
}

type PrintLine struct {
	InOutLineID     int64   `json:"m_inoutline_id"`
	InOutID         int64   `json:"m_inout_id"`
	Line            int     `json:"line"`
	ProductID       int64   `json:"m_product_id"`
	ProductValue    string  `json:"product_value"`
	VendorProductNo string  `json:"vendorproductno"`
	ProductCode     string  `json:"product_code"`
	ProductName     string  `json:"product_name"`
	Qty             float64 `json:"qty"`
	UoMName         string  `json:"uom_name"`
	LineDescription string  `json:"line_description"`
	PORef           string  `json:"poref"`
	DNNo            string  `json:"dn_no"`
	DNDate          string  `json:"dn_date"`
	Price           float64 `json:"price"`
	Currency        string  `json:"currency"`
	Total           float64 `json:"total"`
}

type PrintSummaryLine struct {
	ProductCode string  `json:"product_code"`
	ProductName string  `json:"product_name"`
	PORef       string  `json:"poref"`
	Price       float64 `json:"price"`
	Qty         float64 `json:"qty"`
	Total       float64 `json:"total"`
}

type PrintDataResponse struct {
	SppNo               string             `json:"sppno"`
	CustomerName        string             `json:"customer_name"`
	CustomerAddress     string             `json:"customer_address"`
	CustomerCity        string             `json:"customer_city"`
	WarehouseName       string             `json:"warehouse_name"`
	InvoiceNo           string             `json:"invoice_no"`
	LastDNDateFormatted string             `json:"last_dn_date_formatted"`
	TotalShipments      int                `json:"total_shipments"`
	Lines               []PrintLine        `json:"lines"`
	SummaryLines        []PrintSummaryLine `json:"summary_lines"`
	TotalQty            float64            `json:"total_qty"`
	TotalAmount         float64            `json:"total_amount"`
	DPPNilaiLain        float64            `json:"dpp_nilai_lain"`
	PPN12               float64            `json:"ppn_12"`
	GrandTotal          float64            `json:"grand_total"`
}

type PricelistVersionOption struct {
	VersionID          int64  `json:"m_pricelist_version_id"`
	Name               string `json:"name"`
	ValidFrom          string `json:"validfrom"`
	ValidFromFormatted string `json:"validfrom_formatted"`
	IsLatest           bool   `json:"is_latest"`
}

type PricelistGroup struct {
	PriceListID       int64                    `json:"m_pricelist_id"`
	PriceListName     string                   `json:"pricelist_name"`
	SelectedVersionID int64                    `json:"selected_version_id"`
	Versions          []PricelistVersionOption `json:"versions"`
}

type SyncPriceItem struct {
	OrderLineID        int64   `json:"c_orderline_id"`
	OrderID            int64   `json:"c_order_id"`
	PriceListID        int64   `json:"m_pricelist_id"`
	PriceListVersionID int64   `json:"m_pricelist_version_id"`
	SONo               string  `json:"so_no"`
	LineNo             int     `json:"line_no"`
	PartNum            string  `json:"part_num"`
	ProductName        string  `json:"product_name"`
	SOPrice            float64 `json:"so_price"`
	PricelistPrice     float64 `json:"pricelist_price"`
	PriceListName      string  `json:"pricelist_name"`
	VersionName        string  `json:"version_name"`
	HasDiff            bool    `json:"has_diff"`
	Currency           string  `json:"currency"`
	Precision          int     `json:"precision"`
}

type SyncPricesResponse struct {
	SppNo      string           `json:"sppno"`
	Pricelists []PricelistGroup `json:"pricelists"`
	Items      []SyncPriceItem  `json:"items"`
	TotalItems int              `json:"total_items"`
	DiffCount  int              `json:"diff_count"`
}

type SyncPriceRequest struct {
	SppNo              string          `json:"sppno"`
	OrderLineID        int64           `json:"c_orderline_id"`
	OrderLineIDs       []int64         `json:"c_orderline_ids"`
	PriceListVersionID int64           `json:"m_pricelist_version_id"`
	Versions           map[int64]int64 `json:"versions"`
}
