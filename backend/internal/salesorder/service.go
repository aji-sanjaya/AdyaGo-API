package salesorder

import (
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"math"
	"net/url"
	"strings"
	"time"

	"factoryhub-go/internal/database"
	"factoryhub-go/internal/idempiere"
)

const (
	DocTypeForecastBudgetYearly = 1000073
	DocTypeForecastOrderMonthly = 1000072
	DocTypeForecastPO           = 1000071
	DefaultTargetDocTypeID      = DocTypeForecastOrderMonthly
	DefaultLineIncrement        = 10
	DefaultPricePrecision       = 2
)

var allowedDocTypes = []int{
	DocTypeForecastBudgetYearly,
	DocTypeForecastOrderMonthly,
	DocTypeForecastPO,
}

type Service struct {
	db              *sql.DB
	idempiereClient *idempiere.Client
}

func NewService(db *database.DBInstance, idempiereClient *idempiere.Client) *Service {
	sqlDB, _ := db.DB.DB()
	return &Service{
		db:              sqlDB,
		idempiereClient: idempiereClient,
	}
}

func statusLabel(code string) string {
	switch strings.ToUpper(strings.TrimSpace(code)) {
	case "DR":
		return "Drafted"
	case "IN":
		return "Invalid"
	case "IP":
		return "In Progress"
	case "AP":
		return "Approved"
	case "CO":
		return "Completed"
	case "CL":
		return "Closed"
	case "VO":
		return "Voided"
	case "RE":
		return "Reversed"
	case "NA":
		return "Not Approved"
	default:
		return code
	}
}

func isReadOnlyStatus(code string) bool {
	switch strings.ToUpper(strings.TrimSpace(code)) {
	case "CO", "CL", "VO", "RE":
		return true
	default:
		return false
	}
}

func isLineEditableStatus(code string) bool {
	switch strings.ToUpper(strings.TrimSpace(code)) {
	case "DR", "IN", "IP":
		return true
	default:
		return false
	}
}

func isPrintableStatus(code string) bool {
	switch strings.ToUpper(strings.TrimSpace(code)) {
	case "IP", "CO":
		return true
	default:
		return false
	}
}

func formatDateISO(t sql.NullTime) string {
	if !t.Valid {
		return ""
	}
	return t.Time.Format("2006-01-02")
}

func formatDateTimeISO(t sql.NullTime) string {
	if !t.Valid {
		return ""
	}
	return t.Time.Format("2006-01-02 15:04:05")
}

func parseFlexibleDate(val string) string {
	val = strings.TrimSpace(val)
	if val == "" {
		return ""
	}
	for _, layout := range []string{"2006-01-02", "01-02-2006", "02-01-2006", time.RFC3339} {
		if parsed, err := time.Parse(layout, val); err == nil {
			return parsed.Format("2006-01-02")
		}
	}
	return val
}

// GetSalesOrders returns paginated Sales Orders with current-month KPI stats.
func (s *Service) GetSalesOrders(
	clientID, orgID int,
	search, description, status string,
	bpartnerID, periodID, docTypeTargetID int,
	datePromisedStart, datePromisedEnd string,
	sortCol, sortDir string,
	page, limit int,
) (*SalesOrderListResponse, error) {
	cfg := s.loadStaticConfig()
	if page < 1 {
		page = 1
	}
	if limit < 1 || limit > 100 {
		limit = cfg.DefaultPageLimit
	}

	docTypeIDs := cfg.AllowedDocTypeInts()
	inPlaceholders := make([]string, len(docTypeIDs))
	for i, id := range docTypeIDs {
		inPlaceholders[i] = fmt.Sprintf("%d", id)
	}

	baseWhere := []string{
		fmt.Sprintf("o.issotrx = '%s'", cfg.IsSOTrx),
		fmt.Sprintf("COALESCE(NULLIF(o.c_doctypetarget_id, 0), o.c_doctype_id) IN (%s)", strings.Join(inPlaceholders, ",")),
	}
	baseArgs := []interface{}{}
	argIdx := 1

	if clientID > 0 {
		baseWhere = append(baseWhere, fmt.Sprintf("o.ad_client_id = $%d", argIdx))
		baseArgs = append(baseArgs, clientID)
		argIdx++
	}
	if orgID > 0 {
		baseWhere = append(baseWhere, fmt.Sprintf("o.ad_org_id = $%d", argIdx))
		baseArgs = append(baseArgs, orgID)
		argIdx++
	}

	// 1. Current-month KPI stats (based on dateordered)
	now := time.Now()
	startOfMonth := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, now.Location()).Format("2006-01-02")
	endOfMonth := time.Date(now.Year(), now.Month()+1, 0, 0, 0, 0, 0, now.Location()).Format("2006-01-02")

	statsWhere := append([]string{}, baseWhere...)
	statsArgs := append([]interface{}{}, baseArgs...)
	statsWhere = append(statsWhere, fmt.Sprintf("o.dateordered::date >= $%d AND o.dateordered::date <= $%d", argIdx, argIdx+1))
	statsArgs = append(statsArgs, startOfMonth, endOfMonth)

	statsQuery := fmt.Sprintf(`
		SELECT
			COUNT(*) AS all_count,
			COUNT(*) FILTER (WHERE o.docstatus IN ('DR', 'IN')) AS draft_count,
			COUNT(*) FILTER (WHERE o.docstatus = 'IP') AS ip_count,
			COUNT(*) FILTER (WHERE o.docstatus IN ('CO', 'CL')) AS completed_count
		FROM c_order o
		WHERE %s
	`, strings.Join(statsWhere, " AND "))

	var stats SalesOrderStats
	if err := s.db.QueryRow(statsQuery, statsArgs...).Scan(
		&stats.All, &stats.Draft, &stats.InProgress, &stats.Completed,
	); err != nil {
		return nil, fmt.Errorf("failed to fetch sales order stats: %w", err)
	}

	// 2. Apply user filters
	where := append([]string{}, baseWhere...)
	args := append([]interface{}{}, baseArgs...)

	if strings.TrimSpace(search) != "" {
		like := "%" + strings.TrimSpace(search) + "%"
		where = append(where, fmt.Sprintf("(o.documentno ILIKE $%d OR bp.name ILIKE $%d OR bp.value ILIKE $%d OR COALESCE(o.description,'') ILIKE $%d)", argIdx, argIdx, argIdx, argIdx))
		args = append(args, like)
		argIdx++
	}
	if strings.TrimSpace(description) != "" {
		where = append(where, fmt.Sprintf("COALESCE(o.description,'') ILIKE $%d", argIdx))
		args = append(args, "%"+strings.TrimSpace(description)+"%")
		argIdx++
	}
	if bpartnerID > 0 {
		where = append(where, fmt.Sprintf("o.c_bpartner_id = $%d", argIdx))
		args = append(args, bpartnerID)
		argIdx++
	}
	if strings.TrimSpace(datePromisedStart) != "" {
		where = append(where, fmt.Sprintf("o.datepromised::date >= $%d", argIdx))
		args = append(args, parseFlexibleDate(datePromisedStart))
		argIdx++
	}
	if strings.TrimSpace(datePromisedEnd) != "" {
		where = append(where, fmt.Sprintf("o.datepromised::date <= $%d", argIdx))
		args = append(args, parseFlexibleDate(datePromisedEnd))
		argIdx++
	}
	if strings.TrimSpace(status) != "" && strings.ToLower(status) != "all" {
		where = append(where, fmt.Sprintf("o.docstatus = $%d", argIdx))
		args = append(args, strings.ToUpper(strings.TrimSpace(status)))
		argIdx++
	}
	if periodID > 0 {
		where = append(where, fmt.Sprintf("o.c_period_id = $%d", argIdx))
		args = append(args, periodID)
		argIdx++
	}
	if docTypeTargetID > 0 {
		where = append(where, fmt.Sprintf("COALESCE(NULLIF(o.c_doctypetarget_id, 0), o.c_doctype_id) = $%d", argIdx))
		args = append(args, docTypeTargetID)
		argIdx++
	}

	whereClause := strings.Join(where, " AND ")

	// 3. Total count
	countQuery := fmt.Sprintf(`
		SELECT COUNT(*)
		FROM c_order o
		LEFT JOIN c_bpartner bp ON bp.c_bpartner_id = o.c_bpartner_id
		WHERE %s
	`, whereClause)

	var total int
	if err := s.db.QueryRow(countQuery, args...).Scan(&total); err != nil {
		return nil, fmt.Errorf("failed to count sales orders: %w", err)
	}

	// 4. Sorting
	dir := "DESC"
	if strings.EqualFold(sortDir, "asc") {
		dir = "ASC"
	}
	orderBy := "o.dateordered DESC, o.created DESC"
	switch sortCol {
	case "customer_name":
		orderBy = "bp.name " + dir
	case "documentno":
		orderBy = "o.documentno " + dir
	case "datepromised":
		orderBy = "o.datepromised " + dir
	case "dateordered":
		orderBy = "o.dateordered " + dir
	case "description":
		orderBy = "o.description " + dir
	case "period_name":
		orderBy = "prd.startdate " + dir
	case "grandtotal":
		orderBy = "o.grandtotal " + dir
	}

	offset := (page - 1) * limit
	listQuery := fmt.Sprintf(`
		SELECT
			o.c_order_id,
			COALESCE(o.documentno, ''),
			o.dateordered,
			o.datepromised,
			COALESCE(o.description, ''),
			COALESCE(o.poreference, ''),
			COALESCE(o.docstatus, 'DR'),
			COALESCE(o.c_bpartner_id, 0),
			COALESCE(bp.name, ''),
			COALESCE(bp.value, ''),
			COALESCE(o.c_period_id, 0),
			COALESCE(prd.name, ''),
			COALESCE(NULLIF(o.c_doctypetarget_id, 0), o.c_doctype_id, 0),
			COALESCE(dt.name, ''),
			COALESCE(o.grandtotal, 0),
			COALESCE(o.totallines, 0),
			COALESCE(cur.iso_code, 'IDR'),
			COALESCE(u.name, ''),
			o.created
		FROM c_order o
		LEFT JOIN c_bpartner bp ON bp.c_bpartner_id = o.c_bpartner_id
		LEFT JOIN c_period prd ON prd.c_period_id = o.c_period_id
		LEFT JOIN c_doctype dt ON dt.c_doctype_id = COALESCE(NULLIF(o.c_doctypetarget_id, 0), o.c_doctype_id)
		LEFT JOIN c_currency cur ON cur.c_currency_id = o.c_currency_id
		LEFT JOIN ad_user u ON u.ad_user_id = o.createdby
		WHERE %s
		ORDER BY %s
		LIMIT $%d OFFSET $%d
	`, whereClause, orderBy, argIdx, argIdx+1)

	listArgs := append(args, limit, offset)
	rows, err := s.db.Query(listQuery, listArgs...)
	if err != nil {
		return nil, fmt.Errorf("failed to query sales orders: %w", err)
	}
	defer rows.Close()

	items := make([]SalesOrderListItem, 0)
	for rows.Next() {
		var item SalesOrderListItem
		var dateOrdered, datePromised, created sql.NullTime
		if err := rows.Scan(
			&item.COrderID,
			&item.DocumentNo,
			&dateOrdered,
			&datePromised,
			&item.Description,
			&item.POReference,
			&item.DocStatus,
			&item.CBPartnerID,
			&item.CustomerName,
			&item.CustomerCode,
			&item.CPeriodID,
			&item.PeriodName,
			&item.CDocTypeTargetID,
			&item.DocTypeName,
			&item.GrandTotal,
			&item.TotalLines,
			&item.CurrencyCode,
			&item.CreatedByName,
			&created,
		); err != nil {
			return nil, fmt.Errorf("failed to scan sales order row: %w", err)
		}
		item.DateOrdered = formatDateISO(dateOrdered)
		item.DatePromised = formatDateISO(datePromised)
		item.Created = formatDateTimeISO(created)
		item.StatusLabel = statusLabel(item.DocStatus)
		items = append(items, item)
	}

	totalPages := int(math.Ceil(float64(total) / float64(limit)))
	if totalPages < 1 {
		totalPages = 1
	}

	return &SalesOrderListResponse{
		Data:       items,
		Total:      total,
		Page:       page,
		Limit:      limit,
		TotalPages: totalPages,
		Stats:      stats,
	}, nil
}

// GetMasterOptions returns dropdown options for the Sales Order form and filter modal.
func (s *Service) GetMasterOptions(clientID, roleID, orgID int) (*SalesOrderMasterOptions, error) {
	opts := &SalesOrderMasterOptions{
		Organizations: []MasterOption{},
		Warehouses:    []MasterOption{},
		PriceLists:    []MasterOption{},
		Customers:     []MasterOption{},
		Taxes:         []MasterOption{},
		Periods:       []MasterOption{},
		DocTypes: []MasterOption{
			{ID: DocTypeForecastBudgetYearly, Text: "Forecast Budget (Yearly)"},
			{ID: DocTypeForecastOrderMonthly, Text: "Forecast Order (Monthly)"},
			{ID: DocTypeForecastPO, Text: "Forecast PO"},
		},
		StatusOptions: []StringOption{
			{Value: "DR", Label: "Drafted"},
			{Value: "CO", Label: "Completed"},
			{Value: "IP", Label: "In Progress"},
			{Value: "CL", Label: "Closed"},
			{Value: "IN", Label: "Invalid"},
		},
		Priorities: []StringOption{},
	}

	// Client name
	if clientID > 0 {
		_ = s.db.QueryRow(`SELECT COALESCE(name, '') FROM ad_client WHERE ad_client_id = $1`, clientID).Scan(&opts.ClientName)
	}

	// Organizations (role-based with client fallback)
	if roleID > 0 {
		rows, err := s.db.Query(`
			SELECT o.ad_org_id, o.name
			FROM ad_org o
			JOIN ad_role_orgaccess roa ON roa.ad_org_id = o.ad_org_id
			WHERE o.isactive = 'Y' AND roa.isactive = 'Y' AND roa.ad_role_id = $1 AND o.ad_org_id <> 0
			ORDER BY o.name
		`, roleID)
		if err == nil {
			for rows.Next() {
				var o MasterOption
				if rows.Scan(&o.ID, &o.Text) == nil {
					opts.Organizations = append(opts.Organizations, o)
				}
			}
			rows.Close()
		}
	}
	if len(opts.Organizations) == 0 && clientID > 0 {
		rows, err := s.db.Query(`
			SELECT ad_org_id, name
			FROM ad_org
			WHERE ad_client_id = $1 AND isactive = 'Y' AND ad_org_id <> 0
			ORDER BY name
		`, clientID)
		if err == nil {
			for rows.Next() {
				var o MasterOption
				if rows.Scan(&o.ID, &o.Text) == nil {
					opts.Organizations = append(opts.Organizations, o)
				}
			}
			rows.Close()
		}
	}

	// Warehouses for selected or first org
	targetOrgID := orgID
	if targetOrgID == 0 && len(opts.Organizations) > 0 {
		targetOrgID = opts.Organizations[0].ID
	}
	if targetOrgID > 0 {
		whs, err := s.GetWarehouses(targetOrgID)
		if err == nil {
			opts.Warehouses = whs
		}
	}

	// Sales Price Lists
	cfg := s.loadStaticConfig()
	if clientID > 0 {
		rows, err := s.db.Query(`
			SELECT m_pricelist_id, name
			FROM m_pricelist
			WHERE isactive = 'Y' AND ad_client_id = $1 AND issopricelist = $2
			ORDER BY name
		`, clientID, cfg.IsSalesPriceList)
		if err == nil {
			for rows.Next() {
				var p MasterOption
				if rows.Scan(&p.ID, &p.Text) == nil {
					opts.PriceLists = append(opts.PriceLists, p)
				}
			}
			rows.Close()
		}
	}

	// Customers (iscustomer = 'Y' AND isemployee = 'N')
	if clientID > 0 {
		rows, err := s.db.Query(`
			SELECT c_bpartner_id, COALESCE(value || ' - ' || name, name), COALESCE(value, '')
			FROM c_bpartner
			WHERE isactive = 'Y' AND ad_client_id = $1 AND iscustomer = 'Y' AND isemployee = 'N'
			ORDER BY name
			LIMIT 200
		`, clientID)
		if err == nil {
			for rows.Next() {
				var c MasterOption
				if rows.Scan(&c.ID, &c.Text, &c.Code) == nil {
					opts.Customers = append(opts.Customers, c)
				}
			}
			rows.Close()
		}
	}

	// Taxes
	if clientID > 0 {
		rows, err := s.db.Query(`
			SELECT c_tax_id, name
			FROM c_tax
			WHERE isactive = 'Y' AND ad_client_id = $1
			ORDER BY name
		`, clientID)
		if err == nil {
			for rows.Next() {
				var t MasterOption
				if rows.Scan(&t.ID, &t.Text) == nil {
					opts.Taxes = append(opts.Taxes, t)
				}
			}
			rows.Close()
		}
	}

	// Periods
	if clientID > 0 {
		rows, err := s.db.Query(`
			SELECT c_period_id, name
			FROM c_period
			WHERE ad_client_id = $1 AND isactive = 'Y'
			ORDER BY startdate DESC
		`, clientID)
		if err == nil {
			for rows.Next() {
				var p MasterOption
				if rows.Scan(&p.ID, &p.Text) == nil {
					opts.Periods = append(opts.Periods, p)
				}
			}
			rows.Close()
		}
	}

	// Priorities
	rows, err := s.db.Query(`
		SELECT rl.value, rl.name
		FROM ad_ref_list rl
		JOIN ad_reference r ON r.ad_reference_id = rl.ad_reference_id
		WHERE r.name = '_PriorityRule' AND rl.isactive = 'Y'
		ORDER BY rl.value
	`)
	if err == nil {
		for rows.Next() {
			var pr StringOption
			if rows.Scan(&pr.Value, &pr.Label) == nil {
				opts.Priorities = append(opts.Priorities, pr)
			}
		}
		rows.Close()
	}

	return opts, nil
}

// GetWarehouses returns active warehouses for an organization.
func (s *Service) GetWarehouses(orgID int) ([]MasterOption, error) {
	if orgID <= 0 {
		return []MasterOption{}, nil
	}
	rows, err := s.db.Query(`
		SELECT DISTINCT w.m_warehouse_id, w.name
		FROM m_warehouse w
		WHERE w.isactive = 'Y' AND w.ad_org_id = $1
		ORDER BY w.name
	`, orgID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	res := []MasterOption{}
	for rows.Next() {
		var w MasterOption
		if rows.Scan(&w.ID, &w.Text) == nil {
			res = append(res, w)
		}
	}
	return res, nil
}

// GetCustomers searches active customers (iscustomer = 'Y').
func (s *Service) GetCustomers(clientID int, search string, limit int) ([]MasterOption, error) {
	if limit <= 0 || limit > 100 {
		limit = 30
	}
	where := []string{"isactive = 'Y'", "iscustomer = 'Y'", "isemployee = 'N'"}
	args := []interface{}{}
	argIdx := 1

	if clientID > 0 {
		where = append(where, fmt.Sprintf("ad_client_id = $%d", argIdx))
		args = append(args, clientID)
		argIdx++
	}
	if strings.TrimSpace(search) != "" {
		like := "%" + strings.TrimSpace(search) + "%"
		where = append(where, fmt.Sprintf("(name ILIKE $%d OR value ILIKE $%d)", argIdx, argIdx))
		args = append(args, like)
		argIdx++
	}

	query := fmt.Sprintf(`
		SELECT c_bpartner_id, COALESCE(value || ' - ' || name, name), COALESCE(value, '')
		FROM c_bpartner
		WHERE %s
		ORDER BY name
		LIMIT $%d
	`, strings.Join(where, " AND "), argIdx)
	args = append(args, limit)

	rows, err := s.db.Query(query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	res := []MasterOption{}
	for rows.Next() {
		var c MasterOption
		if rows.Scan(&c.ID, &c.Text, &c.Code) == nil {
			res = append(res, c)
		}
	}
	return res, nil
}

// GetBPartnerLocations returns active locations and default sales price list for a customer.
func (s *Service) GetBPartnerLocations(bpartnerID int) (*BPartnerLocationsResponse, error) {
	res := &BPartnerLocationsResponse{
		Locations: []MasterOption{},
	}
	if bpartnerID <= 0 {
		return res, nil
	}

	rows, err := s.db.Query(`
		SELECT DISTINCT ON (name) c_bpartner_location_id, name
		FROM c_bpartner_location
		WHERE c_bpartner_id = $1 AND isactive = 'Y'
		ORDER BY name, c_bpartner_location_id
	`, bpartnerID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	for rows.Next() {
		var loc MasterOption
		if rows.Scan(&loc.ID, &loc.Text) == nil {
			res.Locations = append(res.Locations, loc)
		}
	}

	var plID sql.NullInt64
	_ = s.db.QueryRow(`SELECT m_pricelist_id FROM c_bpartner WHERE c_bpartner_id = $1`, bpartnerID).Scan(&plID)
	if plID.Valid {
		res.MPriceListID = int(plID.Int64)
	}

	return res, nil
}

// GetProducts searches active sold products in allowed categories.
func (s *Service) GetProducts(clientID int, search string, page, perPage int) ([]ProductOption, bool, error) {
	cfg := s.loadStaticConfig()
	if page < 1 {
		page = 1
	}
	if perPage < 1 || perPage > 100 {
		perPage = 25
	}

	cats := cfg.AllowedCategoryList()
	catPlaceholders := make([]string, len(cats))
	args := []interface{}{}
	argIdx := 1
	for i, c := range cats {
		catPlaceholders[i] = fmt.Sprintf("$%d", argIdx)
		args = append(args, c)
		argIdx++
	}

	where := []string{
		fmt.Sprintf("mpc.value IN (%s)", strings.Join(catPlaceholders, ",")),
		"p.isactive = 'Y'",
		"p.issummary = 'N'",
		"p.issold = 'Y'",
	}

	if clientID > 0 {
		where = append(where, fmt.Sprintf("p.ad_client_id = $%d", argIdx))
		args = append(args, clientID)
		argIdx++
	}
	if strings.TrimSpace(search) != "" {
		like := "%" + strings.TrimSpace(search) + "%"
		where = append(where, fmt.Sprintf("(p.name ILIKE $%d OR p.value ILIKE $%d)", argIdx, argIdx))
		args = append(args, like)
		argIdx++
	}

	offset := (page - 1) * perPage
	query := fmt.Sprintf(`
		SELECT
			p.m_product_id,
			COALESCE(p.value, ''),
			COALESCE(p.name, ''),
			COALESCE(p.value || ' - ' || p.name, p.name),
			COALESCE(p.c_uom_id, 0),
			COALESCE(u.uomsymbol, ''),
			COALESCE(u.stdprecision, 2)
		FROM m_product p
		JOIN m_product_category mpc ON p.m_product_category_id = mpc.m_product_category_id
		LEFT JOIN c_uom u ON p.c_uom_id = u.c_uom_id
		WHERE %s
		ORDER BY p.name
		LIMIT $%d OFFSET $%d
	`, strings.Join(where, " AND "), argIdx, argIdx+1)
	args = append(args, perPage+1, offset)

	rows, err := s.db.Query(query, args...)
	if err != nil {
		return nil, false, err
	}
	defer rows.Close()

	items := []ProductOption{}
	for rows.Next() {
		var p ProductOption
		if err := rows.Scan(&p.ID, &p.Code, &p.Name, &p.Text, &p.CUOMID, &p.UOMSymbol, &p.UOMPrecision); err != nil {
			return nil, false, err
		}
		items = append(items, p)
	}

	hasMore := len(items) > perPage
	if hasMore {
		items = items[:perPage]
	}

	return items, hasMore, nil
}

// GetProductPrice fetches the latest active price for a product in a price list.
func (s *Service) GetProductPrice(productID, priceListID int) (*ProductPriceResponse, error) {
	res := &ProductPriceResponse{
		Price:          0,
		PricePrecision: DefaultPricePrecision,
	}
	if productID <= 0 || priceListID <= 0 {
		return res, nil
	}

	var price sql.NullFloat64
	_ = s.db.QueryRow(`
		SELECT pp.pricestd
		FROM m_productprice pp
		WHERE pp.m_product_id = $1
		  AND pp.isactive = 'Y'
		  AND pp.m_pricelist_version_id = (
		      SELECT plv.m_pricelist_version_id
		      FROM m_pricelist_version plv
		      WHERE plv.m_pricelist_id = $2 AND plv.isactive = 'Y'
		      ORDER BY plv.validfrom DESC
		      LIMIT 1
		  )
		LIMIT 1
	`, productID, priceListID).Scan(&price)
	if price.Valid {
		res.Price = price.Float64
	}

	var precision sql.NullInt64
	_ = s.db.QueryRow(`SELECT priceprecision FROM m_pricelist WHERE m_pricelist_id = $1`, priceListID).Scan(&precision)
	if precision.Valid {
		res.PricePrecision = int(precision.Int64)
	}

	return res, nil
}

// GetSalesOrderDetail fetches a single Sales Order header by ID.
func (s *Service) GetSalesOrderDetail(orderID int) (*SalesOrderDetail, error) {
	query := `
		SELECT
			o.c_order_id,
			COALESCE(o.ad_client_id, 0),
			COALESCE(cl.name, ''),
			COALESCE(o.ad_org_id, 0),
			COALESCE(org.name, ''),
			COALESCE(o.documentno, ''),
			COALESCE(o.docstatus, 'DR'),
			COALESCE(o.docaction, 'CO'),
			o.dateordered,
			o.datepromised,
			COALESCE(o.description, ''),
			COALESCE(o.poreference, ''),
			COALESCE(o.m_warehouse_id, 0),
			COALESCE(wh.name, ''),
			COALESCE(o.m_pricelist_id, 0),
			COALESCE(pl.name, ''),
			COALESCE(pl.priceprecision, 2),
			COALESCE(cur.iso_code, 'IDR'),
			COALESCE(o.c_bpartner_id, 0),
			COALESCE(bp.name, ''),
			COALESCE(bp.value, ''),
			COALESCE(o.c_bpartner_location_id, 0),
			COALESCE(bpl.name, ''),
			COALESCE(o.bill_bpartner_id, 0),
			COALESCE(bbp.name, ''),
			COALESCE(o.bill_location_id, 0),
			COALESCE(bl.name, ''),
			COALESCE(NULLIF(o.c_doctypetarget_id, 0), o.c_doctype_id, 0),
			COALESCE(dt.name, ''),
			COALESCE(o.c_tax_id, 0),
			COALESCE(tx.name, ''),
			COALESCE(o.c_period_id, 0),
			COALESCE(prd.name, ''),
			COALESCE(o.totallines, 0),
			COALESCE(o.grandtotal, 0),
			COALESCE(o.adw_withholdingamount, o.withholdingamount, 0),
			COALESCE(o.createdby, 0),
			COALESCE(u.description, u.name, ''),
			o.created
		FROM c_order o
		LEFT JOIN ad_client cl ON cl.ad_client_id = o.ad_client_id
		LEFT JOIN ad_org org ON org.ad_org_id = o.ad_org_id
		LEFT JOIN m_warehouse wh ON wh.m_warehouse_id = o.m_warehouse_id
		LEFT JOIN m_pricelist pl ON pl.m_pricelist_id = o.m_pricelist_id
		LEFT JOIN c_currency cur ON cur.c_currency_id = o.c_currency_id
		LEFT JOIN c_bpartner bp ON bp.c_bpartner_id = o.c_bpartner_id
		LEFT JOIN c_bpartner_location bpl ON bpl.c_bpartner_location_id = o.c_bpartner_location_id
		LEFT JOIN c_bpartner bbp ON bbp.c_bpartner_id = o.bill_bpartner_id
		LEFT JOIN c_bpartner_location bl ON bl.c_bpartner_location_id = o.bill_location_id
		LEFT JOIN c_doctype dt ON dt.c_doctype_id = COALESCE(NULLIF(o.c_doctypetarget_id, 0), o.c_doctype_id)
		LEFT JOIN c_tax tx ON tx.c_tax_id = o.c_tax_id
		LEFT JOIN c_period prd ON prd.c_period_id = o.c_period_id
		LEFT JOIN ad_user u ON u.ad_user_id = o.createdby
		WHERE o.c_order_id = $1 AND o.issotrx = 'Y'
	`

	var d SalesOrderDetail
	var dateOrdered, datePromised, created sql.NullTime
	err := s.db.QueryRow(query, orderID).Scan(
		&d.COrderID,
		&d.ADClientID,
		&d.ClientName,
		&d.ADOrgID,
		&d.OrgName,
		&d.DocumentNo,
		&d.DocStatus,
		&d.DocAction,
		&dateOrdered,
		&datePromised,
		&d.Description,
		&d.POReference,
		&d.MWarehouseID,
		&d.WarehouseName,
		&d.MPriceListID,
		&d.PriceListName,
		&d.PriceListPrecision,
		&d.CurrencyCode,
		&d.CBPartnerID,
		&d.CustomerName,
		&d.CustomerCode,
		&d.CBPartnerLocationID,
		&d.LocationName,
		&d.BillBPartnerID,
		&d.BillBPartnerName,
		&d.BillLocationID,
		&d.BillLocationName,
		&d.CDocTypeTargetID,
		&d.DocTypeName,
		&d.CTaxID,
		&d.TaxName,
		&d.CPeriodID,
		&d.PeriodName,
		&d.TotalLines,
		&d.GrandTotal,
		&d.WithholdingAmount,
		&d.CreatedBy,
		&d.CreatedByName,
		&created,
	)
	if err == sql.ErrNoRows {
		return nil, fmt.Errorf("sales order not found")
	}
	if err != nil {
		return nil, fmt.Errorf("failed to fetch sales order detail: %w", err)
	}

	d.DateOrdered = formatDateISO(dateOrdered)
	d.DatePromised = formatDateISO(datePromised)
	d.Created = formatDateTimeISO(created)
	d.StatusLabel = statusLabel(d.DocStatus)
	d.IsReadOnly = isReadOnlyStatus(d.DocStatus)
	d.IsLineEditable = isLineEditableStatus(d.DocStatus)
	d.IsPrintable = isPrintableStatus(d.DocStatus)

	return &d, nil
}

// GetSalesOrderLines returns paginated lines for a Sales Order.
func (s *Service) GetSalesOrderLines(orderID int, search string, page, perPage int) (*SalesOrderLinesResponse, error) {
	if page < 1 {
		page = 1
	}
	if perPage < 1 || perPage > 200 {
		perPage = 10
	}

	where := []string{"ol.c_order_id = $1", "ol.isactive = 'Y'"}
	args := []interface{}{orderID}
	argIdx := 2

	if strings.TrimSpace(search) != "" {
		like := "%" + strings.TrimSpace(search) + "%"
		where = append(where, fmt.Sprintf("(p.name ILIKE $%d OR p.value ILIKE $%d OR COALESCE(ol.description,'') ILIKE $%d)", argIdx, argIdx, argIdx))
		args = append(args, like)
		argIdx++
	}

	whereClause := strings.Join(where, " AND ")

	var total int
	countQuery := fmt.Sprintf(`
		SELECT COUNT(*)
		FROM c_orderline ol
		LEFT JOIN m_product p ON p.m_product_id = ol.m_product_id
		WHERE %s
	`, whereClause)
	if err := s.db.QueryRow(countQuery, args...).Scan(&total); err != nil {
		return nil, fmt.Errorf("failed to count sales order lines: %w", err)
	}

	offset := (page - 1) * perPage
	query := fmt.Sprintf(`
		SELECT
			ol.c_orderline_id,
			COALESCE(ol.line, 0),
			COALESCE(ol.m_product_id, 0),
			COALESCE(p.value, ''),
			COALESCE(p.name, ''),
			COALESCE(ol.c_uom_id, p.c_uom_id, 0),
			COALESCE(uom.uomsymbol, ''),
			COALESCE(uom.stdprecision, 2),
			COALESCE(ol.qtyentered, 0),
			COALESCE(ol.priceactual, 0),
			COALESCE(ol.linenetamt, 0),
			COALESCE(ol.description, ''),
			COALESCE(ol.qtydelivered, 0),
			COALESCE(ol.qtyinvoiced, 0),
			ol.datepromised,
			COALESCE(ol.adw_iswithholding, ol.iswithholding, 'N'),
			COALESCE(ol.adw_withholdingrate, ol.withholdingrate, 0),
			COALESCE(ol.adw_withholdingamount, ol.withholdingamount, 0)
		FROM c_orderline ol
		LEFT JOIN m_product p ON p.m_product_id = ol.m_product_id
		LEFT JOIN c_uom uom ON uom.c_uom_id = COALESCE(ol.c_uom_id, p.c_uom_id)
		WHERE %s
		ORDER BY ol.line ASC, ol.c_orderline_id ASC
		LIMIT $%d OFFSET $%d
	`, whereClause, argIdx, argIdx+1)
	args = append(args, perPage, offset)

	rows, err := s.db.Query(query, args...)
	if err != nil {
		return nil, fmt.Errorf("failed to fetch sales order lines: %w", err)
	}
	defer rows.Close()

	lines := []SalesOrderLine{}
	for rows.Next() {
		var l SalesOrderLine
		var dp sql.NullTime
		if err := rows.Scan(
			&l.COrderLineID,
			&l.Line,
			&l.MProductID,
			&l.ProductCode,
			&l.ProductName,
			&l.CUOMID,
			&l.UOMName,
			&l.UOMPrecision,
			&l.Qty,
			&l.PriceActual,
			&l.LineNetAmt,
			&l.Description,
			&l.QtyDelivered,
			&l.QtyInvoiced,
			&dp,
			&l.IsWithholding,
			&l.WithholdingRate,
			&l.WithholdingAmount,
		); err != nil {
			return nil, fmt.Errorf("failed to scan sales order line: %w", err)
		}
		l.DatePromised = formatDateISO(dp)
		lines = append(lines, l)
	}

	totalPages := int(math.Ceil(float64(total) / float64(perPage)))
	if totalPages < 1 {
		totalPages = 1
	}

	return &SalesOrderLinesResponse{
		Data:       lines,
		Total:      total,
		Page:       page,
		PerPage:    perPage,
		TotalPages: totalPages,
	}, nil
}

// CreateSalesOrder creates a new Sales Order header via iDempiere REST API.
func (s *Service) CreateSalesOrder(token string, clientID, userID int, req CreateSalesOrderRequest) (int, error) {
	datePromised := parseFlexibleDate(req.DatePromised)
	dateOrdered := parseFlexibleDate(req.DateOrdered)
	if dateOrdered == "" {
		dateOrdered = time.Now().Format("2006-01-02")
	}

	cfg := s.loadStaticConfig()
	docTypeTargetID := req.CDocTypeTargetID
	if docTypeTargetID == 0 {
		docTypeTargetID = cfg.DefaultTargetDocTypeID
	}

	payload := map[string]interface{}{
		"AD_Client_ID":       clientID,
		"AD_Org_ID":          req.ADOrgID,
		"M_Warehouse_ID":     req.MWarehouseID,
		"M_PriceList_ID":     req.MPriceListID,
		"DatePromised":       datePromised,
		"DateOrdered":        dateOrdered,
		"AD_User_ID":         userID,
		"C_BPartner_ID":      req.CBPartnerID,
		"IsSOTrx":            true,
		"IsActive":           true,
		"C_DocTypeTarget_ID": docTypeTargetID,
	}

	if strings.TrimSpace(req.Description) != "" {
		payload["Description"] = strings.TrimSpace(req.Description)
	}
	if strings.TrimSpace(req.OrderReference) != "" {
		payload["POReference"] = strings.TrimSpace(req.OrderReference)
	}
	if req.CTaxID > 0 {
		payload["C_Tax_ID"] = req.CTaxID
	}
	if req.CPeriodID > 0 {
		payload["C_Period_ID"] = req.CPeriodID
	}

	// Resolve BPartner Location if not provided
	bpLocID := req.CBPartnerLocationID
	if bpLocID == 0 {
		_ = s.db.QueryRow(`
			SELECT c_bpartner_location_id
			FROM c_bpartner_location
			WHERE c_bpartner_id = $1 AND isactive = 'Y'
			ORDER BY c_bpartner_location_id ASC
			LIMIT 1
		`, req.CBPartnerID).Scan(&bpLocID)
	}
	if bpLocID > 0 {
		payload["C_BPartner_Location_ID"] = bpLocID
	}

	if req.BillBPartnerID > 0 {
		payload["Bill_BPartner_ID"] = req.BillBPartnerID
	}
	if req.BillLocationID > 0 {
		payload["Bill_Location_ID"] = req.BillLocationID
	}

	res, err := s.idempiereClient.PostModel(token, "c_order", payload)
	if err != nil {
		return 0, fmt.Errorf("failed to create sales order: %w", err)
	}

	id := extractID(res)
	if id == 0 {
		return 0, fmt.Errorf("sales order created but no ID returned from iDempiere")
	}
	return id, nil
}

// UpdateSalesOrder updates an existing Sales Order header via iDempiere REST API.
func (s *Service) UpdateSalesOrder(token string, orderID int, req UpdateSalesOrderRequest) error {
	payload := map[string]interface{}{}
	if req.ADOrgID != nil && *req.ADOrgID > 0 {
		payload["AD_Org_ID"] = *req.ADOrgID
	}
	if req.MWarehouseID != nil && *req.MWarehouseID > 0 {
		payload["M_Warehouse_ID"] = *req.MWarehouseID
	}
	if req.Description != nil {
		payload["Description"] = *req.Description
	}
	if req.MPriceListID != nil && *req.MPriceListID > 0 {
		payload["M_PriceList_ID"] = *req.MPriceListID
	}
	if req.CBPartnerID != nil && *req.CBPartnerID > 0 {
		payload["C_BPartner_ID"] = *req.CBPartnerID
	}
	if req.CBPartnerLocationID != nil && *req.CBPartnerLocationID > 0 {
		payload["C_BPartner_Location_ID"] = *req.CBPartnerLocationID
	}
	if req.BillBPartnerID != nil && *req.BillBPartnerID > 0 {
		payload["Bill_BPartner_ID"] = *req.BillBPartnerID
	}
	if req.BillLocationID != nil && *req.BillLocationID > 0 {
		payload["Bill_Location_ID"] = *req.BillLocationID
	}
	if req.OrderReference != nil {
		payload["POReference"] = *req.OrderReference
	}
	if req.CDocTypeTargetID != nil && *req.CDocTypeTargetID > 0 {
		payload["C_DocTypeTarget_ID"] = *req.CDocTypeTargetID
	}
	if req.CTaxID != nil && *req.CTaxID > 0 {
		payload["C_Tax_ID"] = *req.CTaxID
	}
	if req.DatePromised != nil && strings.TrimSpace(*req.DatePromised) != "" {
		payload["DatePromised"] = parseFlexibleDate(*req.DatePromised)
	}
	if req.DateOrdered != nil && strings.TrimSpace(*req.DateOrdered) != "" {
		payload["DateOrdered"] = parseFlexibleDate(*req.DateOrdered)
	}

	if _, err := s.idempiereClient.PutModel(token, "c_order", orderID, payload); err != nil {
		return fmt.Errorf("failed to update sales order: %w", err)
	}
	return nil
}

// DeleteSalesOrder deletes a Sales Order via iDempiere REST API.
func (s *Service) DeleteSalesOrder(token string, orderID int) error {
	if err := s.idempiereClient.DeleteModel(token, "c_order", orderID); err != nil {
		return fmt.Errorf("failed to delete sales order: %w", err)
	}
	return nil
}

// CreateSalesOrderLine adds a line to a Sales Order via iDempiere REST API.
func (s *Service) CreateSalesOrderLine(token string, orderID int, req CreateSalesOrderLineRequest) error {
	var orgID int
	var taxID sql.NullInt64
	if err := s.db.QueryRow(`SELECT ad_org_id, c_tax_id FROM c_order WHERE c_order_id = $1`, orderID).Scan(&orgID, &taxID); err != nil {
		return fmt.Errorf("sales order not found: %w", err)
	}

	uomID := req.CUOMID
	if uomID == 0 {
		var prodUOM sql.NullInt64
		_ = s.db.QueryRow(`SELECT c_uom_id FROM m_product WHERE m_product_id = $1`, req.MProductID).Scan(&prodUOM)
		if prodUOM.Valid {
			uomID = int(prodUOM.Int64)
		}
	}

	cfg := s.loadStaticConfig()
	var maxLine sql.NullInt64
	_ = s.db.QueryRow(`SELECT COALESCE(MAX(line), 0) FROM c_orderline WHERE c_order_id = $1`, orderID).Scan(&maxLine)
	nextLine := int(maxLine.Int64) + cfg.DefaultLineIncrement

	lineItem := map[string]interface{}{
		"AD_Org_ID":    orgID,
		"M_Product_ID": req.MProductID,
		"QtyEntered":   req.Qty,
		"QtyOrdered":   req.Qty,
		"PriceEntered": req.Price,
		"PriceActual":  req.Price,
		"PriceList":    req.Price,
		"Description":  req.Description,
		"Line":         nextLine,
	}
	if taxID.Valid && taxID.Int64 > 0 {
		lineItem["C_Tax_ID"] = int(taxID.Int64)
	}
	if strings.TrimSpace(req.DatePromised) != "" {
		lineItem["DatePromised"] = parseFlexibleDate(req.DatePromised)
	}
	if uomID > 0 {
		lineItem["C_UOM_ID"] = uomID
	}

	payload := map[string]interface{}{
		"C_OrderLine": []map[string]interface{}{lineItem},
	}

	if _, err := s.idempiereClient.PutModel(token, "c_order", orderID, payload); err != nil {
		return fmt.Errorf("failed to create sales order line: %w", err)
	}
	return nil
}

// UpdateSalesOrderLine updates an existing Sales Order line via iDempiere REST API.
func (s *Service) UpdateSalesOrderLine(token string, orderID, lineID int, req UpdateSalesOrderLineRequest) error {
	var existingOrderID int
	var qtyDelivered float64
	err := s.db.QueryRow(`
		SELECT c_order_id, COALESCE(qtydelivered, 0)
		FROM c_orderline
		WHERE c_orderline_id = $1
	`, lineID).Scan(&existingOrderID, &qtyDelivered)
	if err == sql.ErrNoRows {
		return fmt.Errorf("order line not found")
	}
	if err != nil {
		return fmt.Errorf("failed to verify order line: %w", err)
	}
	if qtyDelivered > 0 && req.Qty < qtyDelivered {
		return fmt.Errorf("quantity cannot be less than delivered quantity (%.2f)", qtyDelivered)
	}

	uomID := req.CUOMID
	if uomID == 0 {
		var prodUOM sql.NullInt64
		_ = s.db.QueryRow(`SELECT c_uom_id FROM m_product WHERE m_product_id = $1`, req.MProductID).Scan(&prodUOM)
		if prodUOM.Valid {
			uomID = int(prodUOM.Int64)
		}
	}

	var taxID sql.NullInt64
	_ = s.db.QueryRow(`SELECT c_tax_id FROM c_order WHERE c_order_id = $1`, existingOrderID).Scan(&taxID)

	payload := map[string]interface{}{
		"M_Product_ID": req.MProductID,
		"PriceEntered": req.Price,
		"PriceActual":  req.Price,
		"PriceList":    req.Price,
		"QtyEntered":   req.Qty,
		"QtyOrdered":   req.Qty,
		"Description":  req.Description,
	}
	if req.Line != nil && *req.Line >= 0 {
		payload["Line"] = *req.Line
	}
	if taxID.Valid && taxID.Int64 > 0 {
		payload["C_Tax_ID"] = int(taxID.Int64)
	}
	if strings.TrimSpace(req.DatePromised) != "" {
		payload["DatePromised"] = parseFlexibleDate(req.DatePromised)
	}
	if uomID > 0 {
		payload["C_UOM_ID"] = uomID
	}

	if _, err := s.idempiereClient.PutModel(token, "c_orderline", lineID, payload); err != nil {
		return fmt.Errorf("failed to update sales order line: %w", err)
	}
	return nil
}

// DeleteSalesOrderLine deletes a Sales Order line via iDempiere REST API.
func (s *Service) DeleteSalesOrderLine(token string, lineID int) error {
	if err := s.idempiereClient.DeleteModel(token, "c_orderline", lineID); err != nil {
		return fmt.Errorf("failed to delete sales order line: %w", err)
	}
	return nil
}

// ImportSalesOrderLineRow resolves a product by code, falls back to price list if price <= 0, and creates the line.
func (s *Service) ImportSalesOrderLineRow(token string, orderID int, req ImportSalesOrderLineRowRequest) error {
	code := strings.TrimSpace(req.ProductCode)
	if code == "" {
		return fmt.Errorf("product code is required")
	}
	if req.Qty <= 0 {
		return fmt.Errorf("quantity must be greater than 0")
	}

	var clientID, priceListID int
	var datePromised sql.NullTime
	if err := s.db.QueryRow(`
		SELECT ad_client_id, COALESCE(m_pricelist_id, 0), datepromised
		FROM c_order
		WHERE c_order_id = $1
	`, orderID).Scan(&clientID, &priceListID, &datePromised); err != nil {
		return fmt.Errorf("sales order not found")
	}

	var productID int
	var uomID sql.NullInt64
	err := s.db.QueryRow(`
		SELECT m_product_id, c_uom_id
		FROM m_product
		WHERE UPPER(TRIM(value)) = UPPER($1)
		  AND isactive = 'Y'
		  AND ad_client_id = $2
		LIMIT 1
	`, code, clientID).Scan(&productID, &uomID)
	if err == sql.ErrNoRows {
		return fmt.Errorf("product '%s' not found", code)
	}
	if err != nil {
		return fmt.Errorf("failed to look up product '%s': %w", code, err)
	}

	finalPrice := req.Price
	if finalPrice <= 0 && priceListID > 0 {
		if pp, err := s.GetProductPrice(productID, priceListID); err == nil && pp != nil {
			finalPrice = pp.Price
		}
	}

	lineReq := CreateSalesOrderLineRequest{
		MProductID:   productID,
		Qty:          req.Qty,
		Price:        finalPrice,
		Description:  strings.TrimSpace(req.Description),
		DatePromised: formatDateISO(datePromised),
	}
	if uomID.Valid {
		lineReq.CUOMID = int(uomID.Int64)
	}

	return s.CreateSalesOrderLine(token, orderID, lineReq)
}

// ProcessSalesOrder executes a workflow doc-action (CO, PR, VO, CL, RE) via iDempiere REST API.
func (s *Service) ProcessSalesOrder(token string, orderID int, docAction string) (map[string]interface{}, error) {
	action := strings.ToUpper(strings.TrimSpace(docAction))
	switch action {
	case "CO", "PR", "VO", "CL", "RE":
	default:
		return nil, fmt.Errorf("invalid document action: %s", docAction)
	}

	if action == "RE" {
		cfg := s.loadStaticConfig()
		if !cfg.AllowReactivateCompleted {
			return nil, fmt.Errorf("re-activating completed sales orders is disabled in module configuration")
		}
		var currentStatus string
		if err := s.db.QueryRow(`SELECT COALESCE(docstatus, '') FROM c_order WHERE c_order_id = $1`, orderID).Scan(&currentStatus); err != nil {
			return nil, fmt.Errorf("sales order not found")
		}
		if currentStatus != "CO" {
			return nil, fmt.Errorf("document cannot be re-activated from its current status (%s)", currentStatus)
		}
	}

	payload := map[string]interface{}{
		"doc-action": action,
	}
	res, err := s.idempiereClient.PutModel(token, "c_order", orderID, payload)
	if err != nil {
		return nil, fmt.Errorf("failed to process sales order: %w", err)
	}

	return res, nil
}

// CopySalesOrder duplicates a Sales Order header and all its active lines via iDempiere REST API.
func (s *Service) CopySalesOrder(token string, clientID, userID, sourceOrderID int) (int, int, error) {
	source, err := s.GetSalesOrderDetail(sourceOrderID)
	if err != nil {
		return 0, 0, err
	}

	docTypeTargetID := source.CDocTypeTargetID
	if docTypeTargetID == 0 {
		docTypeTargetID = DefaultTargetDocTypeID
	}

	createReq := CreateSalesOrderRequest{
		ADOrgID:             source.ADOrgID,
		MWarehouseID:        source.MWarehouseID,
		DatePromised:        source.DatePromised,
		DateOrdered:         time.Now().Format("2006-01-02"),
		Description:         source.Description,
		MPriceListID:        source.MPriceListID,
		CBPartnerID:         source.CBPartnerID,
		CBPartnerLocationID: source.CBPartnerLocationID,
		BillBPartnerID:      source.BillBPartnerID,
		BillLocationID:      source.BillLocationID,
		OrderReference:      source.POReference,
		CDocTypeTargetID:    docTypeTargetID,
		CTaxID:              source.CTaxID,
		CPeriodID:           source.CPeriodID,
	}
	if createReq.DatePromised == "" {
		createReq.DatePromised = time.Now().Format("2006-01-02")
	}

	newOrderID, err := s.CreateSalesOrder(token, clientID, userID, createReq)
	if err != nil {
		return 0, 0, fmt.Errorf("failed to create copied sales order header: %w", err)
	}

	linesResp, err := s.GetSalesOrderLines(sourceOrderID, "", 1, 200)
	if err != nil {
		return newOrderID, 0, nil
	}

	copiedCount := 0
	for _, line := range linesResp.Data {
		dp := line.DatePromised
		if dp == "" {
			dp = source.DatePromised
		}
		lineReq := CreateSalesOrderLineRequest{
			MProductID:   line.MProductID,
			Qty:          line.Qty,
			Price:        line.PriceActual,
			Description:  line.Description,
			DatePromised: dp,
			CUOMID:       line.CUOMID,
		}
		if err := s.CreateSalesOrderLine(token, newOrderID, lineReq); err == nil {
			copiedCount++
		}
	}

	return newOrderID, copiedCount, nil
}

// GetAttachments lists attachments for a Sales Order from iDempiere REST API.
func (s *Service) GetAttachments(token string, orderID int) ([]AttachmentItem, error) {
	raw, _, err := s.idempiereClient.GetRawEndpoint(token, fmt.Sprintf("models/c_order/%d/attachments", orderID))
	if err != nil {
		if strings.Contains(err.Error(), "404") {
			return []AttachmentItem{}, nil
		}
		return nil, err
	}

	var wrapper struct {
		Attachments []AttachmentItem `json:"attachments"`
		Records     []AttachmentItem `json:"records"`
	}
	if err := json.Unmarshal(raw, &wrapper); err == nil {
		if len(wrapper.Attachments) > 0 {
			return wrapper.Attachments, nil
		}
		if len(wrapper.Records) > 0 {
			return wrapper.Records, nil
		}
	}

	var list []AttachmentItem
	if err := json.Unmarshal(raw, &list); err == nil {
		return list, nil
	}

	return []AttachmentItem{}, nil
}

// UploadAttachment uploads an attachment to a Sales Order via iDempiere REST API.
func (s *Service) UploadAttachment(token string, orderID int, fileName string, fileBytes []byte) error {
	payload := map[string]interface{}{
		"name": fileName,
		"data": base64.StdEncoding.EncodeToString(fileBytes),
	}
	endpoint := fmt.Sprintf("c_order/%d/attachments", orderID)
	if _, err := s.idempiereClient.PostModel(token, endpoint, payload); err != nil {
		return fmt.Errorf("failed to upload attachment: %w", err)
	}
	return nil
}

// DownloadAttachment downloads an attachment from iDempiere REST API.
func (s *Service) DownloadAttachment(token string, orderID int, fileName string) ([]byte, string, error) {
	encodedName := url.PathEscape(fileName)
	endpoint := fmt.Sprintf("models/c_order/%d/attachments/%s", orderID, encodedName)
	return s.idempiereClient.GetRawEndpoint(token, endpoint)
}

// DeleteAttachment deletes an attachment via iDempiere REST API.
func (s *Service) DeleteAttachment(token string, orderID int, fileName string) error {
	encodedName := url.PathEscape(fileName)
	endpoint := fmt.Sprintf("models/c_order/%d/attachments/%s", orderID, encodedName)
	return s.idempiereClient.DeleteEndpoint(token, endpoint)
}

func extractID(res map[string]interface{}) int {
	for _, key := range []string{"id", "C_Order_ID", "recordID"} {
		if v, ok := res[key]; ok {
			switch val := v.(type) {
			case float64:
				return int(val)
			case int:
				return val
			}
		}
	}
	return 0
}
