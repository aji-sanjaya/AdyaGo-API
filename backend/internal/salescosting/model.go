package salescosting

type CustomerOption struct {
	ID    int64  `json:"id"`
	Value string `json:"value"`
	Name  string `json:"name"`
	Label string `json:"label"`
}

type OptionsResponse struct {
	Customers []CustomerOption `json:"customers"`
}

type Stats struct {
	Total  int `json:"total"`
	Costed int `json:"costed"`
	None   int `json:"none"`
	Above  int `json:"above"`
	Draft  int `json:"draft"`
}

type CostingRow struct {
	CostingID        *int64   `json:"adw_sales_costing_id"`
	ProductID        int64    `json:"m_product_id"`
	ProductValue     string   `json:"product_value"`
	ProductName      string   `json:"product_name"`
	CustomerCode     string   `json:"customer_code"`
	CustomerName     string   `json:"customer_name"`
	ResinName        string   `json:"resin_name"`
	MaterialCost     *float64 `json:"materialcost"`
	InjectionCost    *float64 `json:"injectioncost"`
	TotalExpenseCost *float64 `json:"totalexpensecost"`
	Overhead         *float64 `json:"overhead"`
	Profit           *float64 `json:"profit"`
	TotalPrice       *float64 `json:"totalprice"`
	SellingPrice     *float64 `json:"selling_price"`
	Diff             *float64 `json:"diff"`
	DiffPct          *float64 `json:"diff_pct"`
	Version          *int     `json:"version"`
	DocStatus        string   `json:"docstatus"`
	Updated          string   `json:"updated"`
	Description      string   `json:"description"`
	PartWeight       *float64 `json:"partweight_gr"`
	RunnerWeight     *float64 `json:"runnerweight_gr"`
	CycleTime        *float64 `json:"cycletime"`
	Cavity           *float64 `json:"cavity"`
	MasterPartWeight float64  `json:"master_partweight"`
	MasterRunnerWt   float64  `json:"master_runnerweight"`
	MasterCycleTime  float64  `json:"master_cycletime"`
	MasterCavity     float64  `json:"master_cavity"`
}

type ListResponse struct {
	Stats      Stats        `json:"stats"`
	Data       []CostingRow `json:"data"`
	Total      int          `json:"total"`
	Page       int          `json:"page"`
	PerPage    int          `json:"per_page"`
	TotalPages int          `json:"total_pages"`
}
