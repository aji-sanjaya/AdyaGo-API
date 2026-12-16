package receiptreport

type OptionItem struct {
	ID   int64  `json:"id"`
	Text string `json:"text"`
}

type ReportOptions struct {
	Vendors    []OptionItem `json:"vendors"`
	Warehouses []OptionItem `json:"warehouses"`
	Creators   []OptionItem `json:"creators"`
}

type ReportSummary struct {
	TotalReceiptDocs   int     `json:"total_receipt_docs"`
	TotalReceiptLines  int     `json:"total_receipt_lines"`
	InvoicedLines      int     `json:"invoiced_lines"`
	PendingInvLines    int     `json:"pending_inv_lines"`
	TotalReceiptQty    float64 `json:"total_receipt_qty"`
	TotalInvoicedQty   float64 `json:"total_invoiced_qty"`
}

type ReportRow struct {
	ReceiptID         int64   `json:"receipt_id"`
	ReceiptDocumentNo string  `json:"receipt_documentno"`
	MovementDate      string  `json:"movement_date"`
	ReceiptStatus     string  `json:"receipt_status"`
	ReceiptStatusLbl  string  `json:"receipt_status_label"`
	POReference       string  `json:"po_reference"`
	VendorName        string  `json:"vendor_name"`
	WarehouseName     string  `json:"warehouse_name"`
	CreatorName       string  `json:"creator_name"`
	LineNo            int     `json:"line_no"`
	ProductCode       string  `json:"product_code"`
	ProductName       string  `json:"product_name"`
	UOMSymbol         string  `json:"uom_symbol"`
	UOMPrecision      int     `json:"uom_precision"`
	ReceiptQty        float64 `json:"receipt_qty"`
	POID              int64   `json:"po_id"`
	PODocumentNo      string  `json:"po_documentno"`
	POQty             float64 `json:"po_qty"`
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
