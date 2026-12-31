package approvalpr

type OptionItem struct {
	ID   int64  `json:"id"`
	Text string `json:"text"`
}

type OptionsResponse struct {
	Suppliers   []OptionItem `json:"suppliers"`
	CostCenters []OptionItem `json:"cost_centers"`
}

type Stats struct {
	Pending    int `json:"pending"`
	Approved   int `json:"approved"`
	Rejected   int `json:"rejected"`
	All        int `json:"all"`
	MyApproval int `json:"my_approval"`
}

type ApprovalPrRow struct {
	ID             int64   `json:"m_requisition_id"`
	DocumentNo     string  `json:"documentno"`
	DateDoc        string  `json:"datedoc"`
	DateRequired   string  `json:"daterequired"`
	DocStatus      string  `json:"docstatus"`
	Description    string  `json:"description"`
	TotalLines     float64 `json:"totallines"`
	CostCenterName string  `json:"cost_center_name"`
	WarehouseName  string  `json:"warehouse_name"`
	RequesterName  string  `json:"requester_name"`
	BPartnerName   string  `json:"bpartner_name"`
	IsMyApproval   bool    `json:"is_my_approval"`
}

type ListResponse struct {
	Stats      Stats           `json:"stats"`
	Data       []ApprovalPrRow `json:"data"`
	Total      int             `json:"total"`
	Page       int             `json:"page"`
	PerPage    int             `json:"per_page"`
	TotalPages int             `json:"total_pages"`
}

type PrLine struct {
	ID           int64   `json:"m_requisitionline_id"`
	Line         int     `json:"line"`
	ProductValue string  `json:"product_value"`
	ProductName  string  `json:"product_name"`
	Description  string  `json:"description"`
	SupplierName string  `json:"supplier_name"`
	Qty          float64 `json:"qty"`
	UoMName      string  `json:"uom_name"`
	PriceActual  float64 `json:"priceactual"`
	LineNetAmt   float64 `json:"linenetamt"`
}

type DetailResponse struct {
	Header ApprovalPrRow `json:"header"`
	Lines  []PrLine      `json:"lines"`
}

type ProcessRequest struct {
	Action  string `json:"action" binding:"required"`
	Comment string `json:"comment"`
}
