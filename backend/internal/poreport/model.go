package poreport

type OptionItem struct {
	ID   int64  `json:"id"`
	Text string `json:"text"`
}

type ReportOptions struct {
	Vendors     []OptionItem `json:"vendors"`
	CostCenters []OptionItem `json:"cost_centers"`
	Buyers      []OptionItem `json:"buyers"`
}

type ReportSummary struct {
	TotalPODocs     int     `json:"total_po_docs"`
	TotalPOLines    int     `json:"total_po_lines"`
	TotalPOQty      float64 `json:"total_po_qty"`
	TotalReceiptQty float64 `json:"total_receipt_qty"`
	TotalInvoiceQty float64 `json:"total_invoice_qty"`
	TotalPOAmount   float64 `json:"total_po_amount"`
}

type ReportRow struct {
	POID              int64   `json:"po_id"`
	PODocumentNo      string  `json:"po_documentno"`
	PODate            string  `json:"po_date"`
	DatePromised      string  `json:"date_promised"`
	POStatus          string  `json:"po_status"`
	POStatusLabel     string  `json:"po_status_label"`
	VendorName        string  `json:"vendor_name"`
	CostCenter        string  `json:"cost_center"`
	BuyerName         string  `json:"buyer_name"`
	CurrencyCode      string  `json:"currency_code"`
	CurrencyPrecision int     `json:"currency_precision"`
	LineNo            int     `json:"line_no"`
	ProductCode       string  `json:"product_code"`
	ProductName       string  `json:"product_name"`
	UOMSymbol         string  `json:"uom_symbol"`
	UOMPrecision      int     `json:"uom_precision"`
	POQty             float64 `json:"po_qty"`
	PriceActual       float64 `json:"price_actual"`
	LineNetAmt        float64 `json:"line_net_amt"`
	ReceiptID         int64   `json:"receipt_id"`
	ReceiptDocumentNo string  `json:"receipt_documentno"`
	ReceiptDate       string  `json:"receipt_date"`
	ReceiptQty        float64 `json:"receipt_qty"`
	InvoiceID         int64   `json:"invoice_id"`
	InvoiceDocumentNo string  `json:"invoice_documentno"`
	InvoiceQty        float64 `json:"invoice_qty"`
}

type ReportResponse struct {
	Data       []ReportRow   `json:"data"`
	Total      int           `json:"total"`
	Page       int           `json:"page"`
	PerPage    int           `json:"per_page"`
	TotalPages int           `json:"total_pages"`
	Summary    ReportSummary `json:"summary"`
}
