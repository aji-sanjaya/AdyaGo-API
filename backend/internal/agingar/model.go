package agingar

type OptionItem struct {
	ID   int64  `json:"id"`
	Text string `json:"text"`
}

type ReportOptions struct {
	Customers  []OptionItem `json:"customers"`
	Currencies []OptionItem `json:"currencies"`
}

type AgingSummary struct {
	TotalInvoices int     `json:"total_invoices"`
	TotalOpenAmt  float64 `json:"total_open_amt"`
	NotDueAmt     float64 `json:"not_due_amt"`
	Days1To30Amt  float64 `json:"days_1_30_amt"`
	Days31To60Amt float64 `json:"days_31_60_amt"`
	Days61To90Amt float64 `json:"days_61_90_amt"`
	Over90Amt     float64 `json:"over_90_amt"`
}

type AgingRow struct {
	InvoiceID         int64   `json:"c_invoice_id"`
	DocumentNo        string  `json:"documentno"`
	POReference       string  `json:"poreference"`
	VATNo             string  `json:"vatno"`
	CustomerID        int64   `json:"c_bpartner_id"`
	CustomerValue     string  `json:"customer_value"`
	CustomerName      string  `json:"customer_name"`
	DateInvoiced      string  `json:"dateinvoiced"`
	DueDate           string  `json:"due_date"`
	PaymentTerm       string  `json:"payment_term"`
	CurrencyCode      string  `json:"currency_code"`
	CurrencyPrecision int     `json:"currency_precision"`
	GrandTotal        float64 `json:"grand_total"`
	OpenAmt           float64 `json:"open_amt"`
	DaysOverdue       int     `json:"days_overdue"`
	BucketLabel       string  `json:"bucket_label"`
	NotDueAmt         float64 `json:"not_due_amt"`
	Days1To30Amt      float64 `json:"days_1_30_amt"`
	Days31To60Amt     float64 `json:"days_31_60_amt"`
	Days61To90Amt     float64 `json:"days_61_90_amt"`
	Over90Amt         float64 `json:"over_90_amt"`
}

type AgingResponse struct {
	AsOfDate   string       `json:"as_of_date"`
	Data       []AgingRow   `json:"data"`
	Total      int          `json:"total"`
	Page       int          `json:"page"`
	PerPage    int          `json:"per_page"`
	TotalPages int          `json:"total_pages"`
	Summary    AgingSummary `json:"summary"`
}
