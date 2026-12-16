package agingap

import (
	"database/sql"
	"fmt"
	"math"
	"strings"
	"time"

	"factoryhub-go/internal/database"
)

type Service struct {
	db *database.DBInstance
}

func NewService(db *database.DBInstance) *Service {
	return &Service{db: db}
}

func (s *Service) sqlDB() *sql.DB {
	db, _ := s.db.DB.DB()
	return db
}

func (s *Service) GetOptions(clientID int64) (*ReportOptions, error) {
	opts := &ReportOptions{
		Vendors:    make([]OptionItem, 0),
		Currencies: make([]OptionItem, 0),
	}

	if rows, err := s.sqlDB().Query(`
		SELECT c_bpartner_id, name
		FROM c_bpartner
		WHERE ad_client_id = $1 AND isactive = 'Y' AND isvendor = 'Y'
		ORDER BY name
		LIMIT 1500
	`, clientID); err == nil {
		defer rows.Close()
		for rows.Next() {
			var it OptionItem
			if rows.Scan(&it.ID, &it.Text) == nil {
				opts.Vendors = append(opts.Vendors, it)
			}
		}
	}

	if rows, err := s.sqlDB().Query(`
		SELECT c_currency_id, iso_code
		FROM c_currency
		WHERE isactive = 'Y'
		ORDER BY iso_code
	`); err == nil {
		defer rows.Close()
		for rows.Next() {
			var it OptionItem
			if rows.Scan(&it.ID, &it.Text) == nil {
				opts.Currencies = append(opts.Currencies, it)
			}
		}
	}

	return opts, nil
}

func (s *Service) QueryAging(
	clientID int64,
	asOfDate, search, bucket string,
	vendorID, currencyID int64,
	page, perPage int,
	exportAll bool,
) (*AgingResponse, error) {
	if asOfDate == "" {
		asOfDate = time.Now().Format("2006-01-02")
	}
	if page < 1 {
		page = 1
	}
	if perPage < 1 || perPage > 200 {
		perPage = 25
	}

	baseCTE := `
		WITH open_ap AS (
			SELECT
				i.c_invoice_id,
				COALESCE(i.documentno, '') AS documentno,
				COALESCE(i.bpinvoiceno, '') AS bpinvoiceno,
				COALESCE(i.c_bpartner_id, 0) AS c_bpartner_id,
				COALESCE(bp.name, '') AS vendor_name,
				COALESCE(TO_CHAR(i.dateinvoiced, 'YYYY-MM-DD'), '') AS dateinvoiced,
				COALESCE(ips.duedate, paymenttermduedate(i.c_paymentterm_id, i.dateinvoiced), i.dateinvoiced + (COALESCE(pt.netdays, 0) || ' days')::interval)::date AS due_date_val,
				COALESCE(pt.name, '') AS payment_term,
				COALESCE(i.c_currency_id, 0) AS c_currency_id,
				COALESCE(c.iso_code, 'IDR') AS currency_code,
				COALESCE(c.stdprecision, 2) AS currency_precision,
				COALESCE(i.grandtotal, 0)::double precision AS grand_total,
				COALESCE(invoiceopen(i.c_invoice_id, 0), 0)::double precision AS open_amt
			FROM c_invoice i
			LEFT JOIN c_bpartner bp ON bp.c_bpartner_id = i.c_bpartner_id
			LEFT JOIN c_paymentterm pt ON pt.c_paymentterm_id = i.c_paymentterm_id
			LEFT JOIN c_currency c ON c.c_currency_id = i.c_currency_id
			LEFT JOIN LATERAL (
				SELECT duedate FROM c_invoicepayschedule WHERE c_invoice_id = i.c_invoice_id ORDER BY duedate ASC LIMIT 1
			) ips ON true
			WHERE i.ad_client_id = $1
			  AND i.issotrx = 'N'
			  AND i.isactive = 'Y'
			  AND i.docstatus IN ('CO', 'CL')
			  AND i.ispaid = 'N'
			  AND COALESCE(invoiceopen(i.c_invoice_id, 0), 0) > 0
		),
		aged AS (
			SELECT
				*,
				COALESCE(TO_CHAR(due_date_val, 'YYYY-MM-DD'), '') AS due_date,
				($2::date - due_date_val)::int AS days_overdue
			FROM open_ap
		)
	`

	args := []interface{}{clientID, asOfDate}
	argIdx := 3
	whereClauses := []string{"1=1"}

	if search != "" {
		whereClauses = append(whereClauses, fmt.Sprintf(
			"(documentno ILIKE $%d OR bpinvoiceno ILIKE $%d OR vendor_name ILIKE $%d)",
			argIdx, argIdx, argIdx,
		))
		args = append(args, "%"+search+"%")
		argIdx++
	}
	if vendorID > 0 {
		whereClauses = append(whereClauses, fmt.Sprintf("c_bpartner_id = $%d", argIdx))
		args = append(args, vendorID)
		argIdx++
	}
	if currencyID > 0 {
		whereClauses = append(whereClauses, fmt.Sprintf("c_currency_id = $%d", argIdx))
		args = append(args, currencyID)
		argIdx++
	}
	switch bucket {
	case "current":
		whereClauses = append(whereClauses, "days_overdue <= 0")
	case "1_30":
		whereClauses = append(whereClauses, "days_overdue BETWEEN 1 AND 30")
	case "31_60":
		whereClauses = append(whereClauses, "days_overdue BETWEEN 31 AND 60")
	case "61_90":
		whereClauses = append(whereClauses, "days_overdue BETWEEN 61 AND 90")
	case "over_90":
		whereClauses = append(whereClauses, "days_overdue > 90")
	}

	whereSQL := " WHERE " + strings.Join(whereClauses, " AND ")

	var summary AgingSummary
	summarySQL := baseCTE + `
		SELECT
			COUNT(*),
			COALESCE(SUM(open_amt), 0),
			COALESCE(SUM(CASE WHEN days_overdue <= 0 THEN open_amt ELSE 0 END), 0),
			COALESCE(SUM(CASE WHEN days_overdue BETWEEN 1 AND 30 THEN open_amt ELSE 0 END), 0),
			COALESCE(SUM(CASE WHEN days_overdue BETWEEN 31 AND 60 THEN open_amt ELSE 0 END), 0),
			COALESCE(SUM(CASE WHEN days_overdue BETWEEN 61 AND 90 THEN open_amt ELSE 0 END), 0),
			COALESCE(SUM(CASE WHEN days_overdue > 90 THEN open_amt ELSE 0 END), 0)
		FROM aged
	` + whereSQL

	if err := s.sqlDB().QueryRow(summarySQL, args...).Scan(
		&summary.TotalInvoices,
		&summary.TotalOpenAmt,
		&summary.NotDueAmt,
		&summary.Days1To30Amt,
		&summary.Days31To60Amt,
		&summary.Days61To90Amt,
		&summary.Over90Amt,
	); err != nil {
		return nil, fmt.Errorf("failed to compute aging AP summary: %w", err)
	}

	limitClause := ""
	queryArgs := append([]interface{}{}, args...)
	if !exportAll {
		offset := (page - 1) * perPage
		limitClause = fmt.Sprintf(" LIMIT $%d OFFSET $%d", argIdx, argIdx+1)
		queryArgs = append(queryArgs, perPage, offset)
	} else {
		limitClause = " LIMIT 10000"
	}

	dataSQL := baseCTE + `
		SELECT
			c_invoice_id, documentno, bpinvoiceno, c_bpartner_id, vendor_name,
			dateinvoiced, due_date, payment_term, currency_code, currency_precision,
			grand_total, open_amt, days_overdue
		FROM aged
	` + whereSQL + ` ORDER BY days_overdue DESC, due_date_val ASC, documentno ASC` + limitClause

	rows, err := s.sqlDB().Query(dataSQL, queryArgs...)
	if err != nil {
		return nil, fmt.Errorf("failed to query aging AP report: %w", err)
	}
	defer rows.Close()

	items := make([]AgingRow, 0)
	for rows.Next() {
		var r AgingRow
		if err := rows.Scan(
			&r.InvoiceID, &r.DocumentNo, &r.BPInvoiceNo, &r.VendorID, &r.VendorName,
			&r.DateInvoiced, &r.DueDate, &r.PaymentTerm, &r.CurrencyCode, &r.CurrencyPrecision,
			&r.GrandTotal, &r.OpenAmt, &r.DaysOverdue,
		); err != nil {
			continue
		}
		switch {
		case r.DaysOverdue <= 0:
			r.BucketLabel = "Not Due"
			r.NotDueAmt = r.OpenAmt
		case r.DaysOverdue <= 30:
			r.BucketLabel = "1-30 Days"
			r.Days1To30Amt = r.OpenAmt
		case r.DaysOverdue <= 60:
			r.BucketLabel = "31-60 Days"
			r.Days31To60Amt = r.OpenAmt
		case r.DaysOverdue <= 90:
			r.BucketLabel = "61-90 Days"
			r.Days61To90Amt = r.OpenAmt
		default:
			r.BucketLabel = "> 90 Days"
			r.Over90Amt = r.OpenAmt
		}
		items = append(items, r)
	}

	totalPages := int(math.Ceil(float64(summary.TotalInvoices) / float64(perPage)))
	if totalPages < 1 {
		totalPages = 1
	}

	return &AgingResponse{
		AsOfDate:   asOfDate,
		Data:       items,
		Total:      summary.TotalInvoices,
		Page:       page,
		PerPage:    perPage,
		TotalPages: totalPages,
		Summary:    summary,
	}, nil
}
