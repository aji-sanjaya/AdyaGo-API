package procurementreport

type OptionItem struct {
	ID   int64  `json:"id"`
	Text string `json:"text"`
}

type ReportOptions struct {
	CostCenters []OptionItem `json:"cost_centers"`
	Vendors     []OptionItem `json:"vendors"`
	Requesters  []OptionItem `json:"requesters"`
}

type ReportSummary struct {
	TotalPRDocs       int     `json:"total_pr_docs"`
	TotalPRLines      int     `json:"total_pr_lines"`
	OrderedLines      int     `json:"ordered_lines"`
	PendingPOLines    int     `json:"pending_po_lines"`
	TotalPRQty        float64 `json:"total_pr_qty"`
	TotalPOQty        float64 `json:"total_po_qty"`
	FulfillmentRate   float64 `json:"fulfillment_rate"`
}

type ReportRow struct {
	PRID              int64   `json:"pr_id"`
	PRDocumentNo      string  `json:"pr_documentno"`
	PRDate            string  `json:"pr_date"`
	DateRequired      string  `json:"date_required"`
	PRStatus          string  `json:"pr_status"`
	PRStatusLabel     string  `json:"pr_status_label"`
	CostCenter        string  `json:"cost_center"`
	RequesterName     string  `json:"requester_name"`
	LineNo            int     `json:"line_no"`
	ProductCode       string  `json:"product_code"`
	ProductName       string  `json:"product_name"`
	Description       string  `json:"description"`
	UOMSymbol         string  `json:"uom_symbol"`
	UOMPrecision      int     `json:"uom_precision"`
	PRQty             float64 `json:"pr_qty"`
	POID              int64   `json:"po_id"`
	PODocumentNo      string  `json:"po_documentno"`
	PODate            string  `json:"po_date"`
	POStatus          string  `json:"po_status"`
	POStatusLabel     string  `json:"po_status_label"`
	VendorName        string  `json:"vendor_name"`
	POQty             float64 `json:"po_qty"`
	ReceiptID         int64   `json:"receipt_id"`
	ReceiptDocumentNo string  `json:"receipt_documentno"`
	ReceiptDate       string  `json:"receipt_date"`
	ReceiptQty        float64 `json:"receipt_qty"`
	OutstandingQty    float64 `json:"outstanding_qty"`
	FulfillmentStatus string  `json:"fulfillment_status"`
}

type ReportResponse struct {
	Data       []ReportRow   `json:"data"`
	Total      int           `json:"total"`
	Page       int           `json:"page"`
	PerPage    int           `json:"per_page"`
	TotalPages int           `json:"total_pages"`
	Summary    ReportSummary `json:"summary"`
}
