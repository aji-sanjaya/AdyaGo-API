package customershipment

import (
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"log"
	"math"
	"net/url"
	"strings"
	"time"

	"factoryhub-go/internal/database"
	"factoryhub-go/internal/idempiere"
)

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
	case "CO":
		return "Completed"
	case "CL":
		return "Closed"
	case "VO":
		return "Voided"
	case "RE":
		return "Reversed"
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

func (s *Service) GetShipments(
	clientID, orgID int,
	search, description, status string,
	bpartnerID, warehouseID int,
	dateStart, dateEnd string,
	sortCol, sortDir string,
	page, limit int,
) (*ShipmentListResponse, error) {
	cfg := s.loadStaticConfig()
	if page < 1 {
		page = 1
	}
	if limit < 1 || limit > 100 {
		limit = cfg.DefaultPageLimit
	}

	baseWhere := []string{
		fmt.Sprintf("io.issotrx = '%s'", cfg.IsSOTrx),
	}
	baseArgs := []interface{}{}
	argIdx := 1

	if clientID > 0 {
		baseWhere = append(baseWhere, fmt.Sprintf("io.ad_client_id = $%d", argIdx))
		baseArgs = append(baseArgs, clientID)
		argIdx++
	}
	if orgID > 0 {
		baseWhere = append(baseWhere, fmt.Sprintf("io.ad_org_id = $%d", argIdx))
		baseArgs = append(baseArgs, orgID)
		argIdx++
	}

	// Current-month KPI stats (based on movementdate)
	now := time.Now()
	startOfMonth := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, now.Location()).Format("2006-01-02")
	endOfMonth := time.Date(now.Year(), now.Month()+1, 0, 0, 0, 0, 0, now.Location()).Format("2006-01-02")

	statsWhere := append([]string{}, baseWhere...)
	statsArgs := append([]interface{}{}, baseArgs...)
	statsWhere = append(statsWhere, fmt.Sprintf("io.movementdate::date >= $%d AND io.movementdate::date <= $%d", argIdx, argIdx+1))
	statsArgs = append(statsArgs, startOfMonth, endOfMonth)

	statsQuery := fmt.Sprintf(`
		SELECT
			COUNT(*) AS all_count,
			COUNT(*) FILTER (WHERE io.docstatus IN ('DR', 'IN')) AS draft_count,
			COUNT(*) FILTER (WHERE io.docstatus = 'IP') AS ip_count,
			COUNT(*) FILTER (WHERE io.docstatus IN ('CO', 'CL')) AS completed_count
		FROM m_inout io
		WHERE %s
	`, strings.Join(statsWhere, " AND "))

	var stats ShipmentStats
	if err := s.db.QueryRow(statsQuery, statsArgs...).Scan(
		&stats.All, &stats.Draft, &stats.InProgress, &stats.Completed,
	); err != nil {
		return nil, fmt.Errorf("failed to fetch shipment stats: %w", err)
	}

	where := append([]string{}, baseWhere...)
	args := append([]interface{}{}, baseArgs...)

	if strings.TrimSpace(search) != "" {
		like := "%" + strings.TrimSpace(search) + "%"
		where = append(where, fmt.Sprintf("(io.documentno ILIKE $%d OR bp.name ILIKE $%d OR bp.value ILIKE $%d OR COALESCE(o.documentno,'') ILIKE $%d OR COALESCE(io.description,'') ILIKE $%d)", argIdx, argIdx, argIdx, argIdx, argIdx))
		args = append(args, like)
		argIdx++
	}
	if strings.TrimSpace(description) != "" {
		where = append(where, fmt.Sprintf("COALESCE(io.description,'') ILIKE $%d", argIdx))
		args = append(args, "%"+strings.TrimSpace(description)+"%")
		argIdx++
	}
	if bpartnerID > 0 {
		where = append(where, fmt.Sprintf("io.c_bpartner_id = $%d", argIdx))
		args = append(args, bpartnerID)
		argIdx++
	}
	if warehouseID > 0 {
		where = append(where, fmt.Sprintf("io.m_warehouse_id = $%d", argIdx))
		args = append(args, warehouseID)
		argIdx++
	}
	if strings.TrimSpace(dateStart) != "" {
		where = append(where, fmt.Sprintf("io.movementdate::date >= $%d", argIdx))
		args = append(args, parseFlexibleDate(dateStart))
		argIdx++
	}
	if strings.TrimSpace(dateEnd) != "" {
		where = append(where, fmt.Sprintf("io.movementdate::date <= $%d", argIdx))
		args = append(args, parseFlexibleDate(dateEnd))
		argIdx++
	}
	if strings.TrimSpace(status) != "" && strings.ToLower(status) != "all" {
		where = append(where, fmt.Sprintf("io.docstatus = $%d", argIdx))
		args = append(args, strings.ToUpper(strings.TrimSpace(status)))
		argIdx++
	}

	whereClause := strings.Join(where, " AND ")

	var total int
	countQuery := fmt.Sprintf(`
		SELECT COUNT(*)
		FROM m_inout io
		LEFT JOIN c_bpartner bp ON bp.c_bpartner_id = io.c_bpartner_id
		LEFT JOIN c_order o ON o.c_order_id = io.c_order_id
		WHERE %s
	`, whereClause)
	if err := s.db.QueryRow(countQuery, args...).Scan(&total); err != nil {
		return nil, fmt.Errorf("failed to count customer shipments: %w", err)
	}

	dir := "DESC"
	if strings.EqualFold(sortDir, "asc") {
		dir = "ASC"
	}
	orderBy := "io.movementdate DESC, io.created DESC"
	switch sortCol {
	case "documentno":
		orderBy = "io.documentno " + dir
	case "movementdate":
		orderBy = "io.movementdate " + dir
	case "customer_name":
		orderBy = "bp.name " + dir
	case "so_documentno":
		orderBy = "o.documentno " + dir
	}

	offset := (page - 1) * limit
	listQuery := fmt.Sprintf(`
		SELECT
			io.m_inout_id,
			COALESCE(io.documentno, ''),
			io.movementdate,
			COALESCE(io.description, ''),
			COALESCE(io.poreference, ''),
			COALESCE(io.doreference, ''),
			COALESCE(io.docstatus, 'DR'),
			COALESCE(io.c_bpartner_id, 0),
			COALESCE(bp.name, ''),
			COALESCE(bp.value, ''),
			COALESCE(io.c_order_id, 0),
			COALESCE(o.documentno, ''),
			COALESCE(wh.name, ''),
			COALESCE(u.name, ''),
			io.created
		FROM m_inout io
		LEFT JOIN c_bpartner bp ON bp.c_bpartner_id = io.c_bpartner_id
		LEFT JOIN c_order o ON o.c_order_id = io.c_order_id
		LEFT JOIN m_warehouse wh ON wh.m_warehouse_id = io.m_warehouse_id
		LEFT JOIN ad_user u ON u.ad_user_id = io.createdby
		WHERE %s
		ORDER BY %s
		LIMIT $%d OFFSET $%d
	`, whereClause, orderBy, argIdx, argIdx+1)

	rows, err := s.db.Query(listQuery, append(args, limit, offset)...)
	if err != nil {
		return nil, fmt.Errorf("failed to query customer shipments: %w", err)
	}
	defer rows.Close()

	items := make([]ShipmentListItem, 0)
	for rows.Next() {
		var item ShipmentListItem
		var moveDate, created sql.NullTime
		if err := rows.Scan(
			&item.MInOutID,
			&item.DocumentNo,
			&moveDate,
			&item.Description,
			&item.POReference,
			&item.DOReference,
			&item.DocStatus,
			&item.CBPartnerID,
			&item.CustomerName,
			&item.CustomerCode,
			&item.COrderID,
			&item.SODocumentNo,
			&item.WarehouseName,
			&item.CreatedByName,
			&created,
		); err != nil {
			return nil, fmt.Errorf("failed to scan shipment row: %w", err)
		}
		item.MovementDate = formatDateISO(moveDate)
		item.Created = formatDateTimeISO(created)
		item.StatusLabel = statusLabel(item.DocStatus)
		items = append(items, item)
	}

	totalPages := int(math.Ceil(float64(total) / float64(limit)))
	if totalPages < 1 {
		totalPages = 1
	}

	return &ShipmentListResponse{
		Data:       items,
		Total:      total,
		Page:       page,
		Limit:      limit,
		TotalPages: totalPages,
		Stats:      stats,
	}, nil
}

func (s *Service) GetMasterOptions(clientID, roleID, orgID int) (*ShipmentMasterOptions, error) {
	opts := &ShipmentMasterOptions{
		Organizations:    []MasterOption{},
		Warehouses:       []MasterOption{},
		Customers:        []MasterOption{},
		DocTypes:         []MasterOption{},
		Shippers:         []MasterOption{},
		Units:            []MasterOption{},
		SalesReps:        []MasterOption{},
		DeliveryViaRules: []StringOption{},
		FreightCostRules: []StringOption{},
		StatusOptions: []StringOption{
			{Value: "DR", Label: "Drafted"},
			{Value: "IP", Label: "In Progress"},
			{Value: "CO", Label: "Completed"},
			{Value: "CL", Label: "Closed"},
			{Value: "RE", Label: "Reversed"},
			{Value: "VO", Label: "Voided"},
		},
	}

	if clientID > 0 {
		_ = s.db.QueryRow(`SELECT COALESCE(name, '') FROM ad_client WHERE ad_client_id = $1`, clientID).Scan(&opts.ClientName)
	}

	// Organizations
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
			SELECT ad_org_id, name FROM ad_org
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

	targetOrgID := orgID
	if targetOrgID == 0 && len(opts.Organizations) > 0 {
		targetOrgID = opts.Organizations[0].ID
	}
	if targetOrgID > 0 {
		if whs, err := s.GetWarehouses(targetOrgID); err == nil {
			opts.Warehouses = whs
		}
	}

	// Customers
	if clientID > 0 {
		rows, err := s.db.Query(`
			SELECT c_bpartner_id, COALESCE(value || ' - ' || name, name), COALESCE(value, '')
			FROM c_bpartner
			WHERE isactive = 'Y' AND ad_client_id = $1 AND iscustomer = 'Y'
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

	// Shipment Document Types (MMS)
	if clientID > 0 {
		rows, err := s.db.Query(`
			SELECT c_doctype_id, name
			FROM c_doctype
			WHERE ad_client_id = $1 AND isactive = 'Y' AND docbasetype = 'MMS'
			ORDER BY name
		`, clientID)
		if err == nil {
			for rows.Next() {
				var d MasterOption
				if rows.Scan(&d.ID, &d.Text) == nil {
					opts.DocTypes = append(opts.DocTypes, d)
				}
			}
			rows.Close()
		}
	}

	// Shippers
	if clientID > 0 {
		rows, err := s.db.Query(`SELECT m_shipper_id, name FROM m_shipper WHERE ad_client_id = $1 AND isactive = 'Y' ORDER BY name`, clientID)
		if err == nil {
			for rows.Next() {
				var sh MasterOption
				if rows.Scan(&sh.ID, &sh.Text) == nil {
					opts.Shippers = append(opts.Shippers, sh)
				}
			}
			rows.Close()
		}
	}

	// Units (adw_tms_tnkb)
	{
		rows, err := s.db.Query(`
			SELECT adw_tms_tnkb_id, COALESCE(NULLIF(name, ''), value, '')
			FROM adw_tms_tnkb
			WHERE isactive = 'Y' AND (ad_client_id = $1 OR ad_client_id = 0)
			ORDER BY COALESCE(NULLIF(name, ''), value, '')
		`, clientID)
		if err == nil {
			for rows.Next() {
				var u MasterOption
				if rows.Scan(&u.ID, &u.Text) == nil {
					opts.Units = append(opts.Units, u)
				}
			}
			rows.Close()
		}
	}

	// Sales Reps / Drivers
	if clientID > 0 {
		rows, err := s.db.Query(`
			SELECT DISTINCT u.ad_user_id, u.name
			FROM ad_user u
			JOIN ad_user_roles ur ON ur.ad_user_id = u.ad_user_id
			WHERE u.isactive = 'Y' AND u.ad_client_id = $1
			ORDER BY u.name
		`, clientID)
		if err == nil {
			for rows.Next() {
				var u MasterOption
				if rows.Scan(&u.ID, &u.Text) == nil {
					opts.SalesReps = append(opts.SalesReps, u)
				}
			}
			rows.Close()
		}
	}

	// DeliveryViaRule (AD_Reference_ID = 152)
	rows, err := s.db.Query(`SELECT value, name FROM ad_ref_list WHERE ad_reference_id = 152 AND isactive = 'Y' ORDER BY name`)
	if err == nil {
		for rows.Next() {
			var o StringOption
			if rows.Scan(&o.Value, &o.Label) == nil {
				opts.DeliveryViaRules = append(opts.DeliveryViaRules, o)
			}
		}
		rows.Close()
	}

	// FreightCostRule (AD_Reference_ID = 153)
	rows, err = s.db.Query(`SELECT value, name FROM ad_ref_list WHERE ad_reference_id = 153 AND isactive = 'Y' ORDER BY name`)
	if err == nil {
		for rows.Next() {
			var o StringOption
			if rows.Scan(&o.Value, &o.Label) == nil {
				opts.FreightCostRules = append(opts.FreightCostRules, o)
			}
		}
		rows.Close()
	}

	return opts, nil
}

func (s *Service) GetWarehouses(orgID int) ([]MasterOption, error) {
	if orgID <= 0 {
		return []MasterOption{}, nil
	}
	rows, err := s.db.Query(`
		SELECT DISTINCT m_warehouse_id, name
		FROM m_warehouse
		WHERE isactive = 'Y' AND ad_org_id = $1
		ORDER BY name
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

func (s *Service) GetLocators(warehouseID int) ([]MasterOption, error) {
	if warehouseID <= 0 {
		return []MasterOption{}, nil
	}
	rows, err := s.db.Query(`
		SELECT m_locator_id, value
		FROM m_locator
		WHERE m_warehouse_id = $1 AND isactive = 'Y'
		ORDER BY isdefault DESC, value ASC
	`, warehouseID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	res := []MasterOption{}
	for rows.Next() {
		var l MasterOption
		if rows.Scan(&l.ID, &l.Text) == nil {
			res = append(res, l)
		}
	}
	return res, nil
}

func (s *Service) GetLocatorOnhand(productID, locatorID int) (float64, error) {
	if productID <= 0 || locatorID <= 0 {
		return 0, nil
	}
	var qty sql.NullFloat64
	_ = s.db.QueryRow(`
		SELECT COALESCE(SUM(qtyonhand), 0)
		FROM m_storageonhand
		WHERE m_product_id = $1 AND m_locator_id = $2
	`, productID, locatorID).Scan(&qty)
	return qty.Float64, nil
}

func (s *Service) GetBPartnerLocations(bpartnerID int) ([]MasterOption, error) {
	if bpartnerID <= 0 {
		return []MasterOption{}, nil
	}
	rows, err := s.db.Query(`
		SELECT bpl.c_bpartner_location_id,
		       COALESCE(NULLIF(TRIM(bpl.name), '') || COALESCE(' - ' || NULLIF(TRIM(l.address1), ''), ''), bpl.name)
		FROM c_bpartner_location bpl
		LEFT JOIN c_location l ON l.c_location_id = bpl.c_location_id
		WHERE bpl.c_bpartner_id = $1 AND bpl.isactive = 'Y'
		ORDER BY bpl.name
	`, bpartnerID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	res := []MasterOption{}
	for rows.Next() {
		var loc MasterOption
		if rows.Scan(&loc.ID, &loc.Text) == nil {
			res = append(res, loc)
		}
	}
	return res, nil
}

func (s *Service) GetSourceSalesOrders(bpartnerID int, search string, page, limit int) ([]SourceSalesOrderOption, bool, error) {
	if bpartnerID <= 0 {
		return []SourceSalesOrderOption{}, false, nil
	}
	if page < 1 {
		page = 1
	}
	if limit <= 0 || limit > 100 {
		limit = 25
	}
	offset := (page - 1) * limit

	cfg := s.loadStaticConfig()
	where := []string{
		"o.c_bpartner_id = $1",
		"o.c_doctype_id = $2",
		"o.issotrx = 'Y'",
		"o.isactive = 'Y'",
		"o.docstatus = 'CO'",
	}
	args := []interface{}{bpartnerID, cfg.SourceSODocTypeID}
	argIdx := 3
	if strings.TrimSpace(search) != "" {
		where = append(where, fmt.Sprintf("(o.documentno ILIKE $%d OR COALESCE(o.poreference,'') ILIKE $%d OR COALESCE(o.description,'') ILIKE $%d)", argIdx, argIdx, argIdx))
		args = append(args, "%"+strings.TrimSpace(search)+"%")
		argIdx++
	}

	query := fmt.Sprintf(`
		SELECT
			o.c_order_id,
			o.documentno,
			COALESCE(o.poreference, ''),
			COALESCE(o.doreference, ''),
			COALESCE(o.c_bpartner_location_id, 0),
			COALESCE(bpl.name, '')
		FROM c_order o
		LEFT JOIN c_bpartner_location bpl ON bpl.c_bpartner_location_id = o.c_bpartner_location_id
		WHERE %s
		ORDER BY o.dateordered DESC, o.c_order_id DESC
		LIMIT $%d OFFSET $%d
	`, strings.Join(where, " AND "), argIdx, argIdx+1)
	args = append(args, limit+1, offset)

	rows, err := s.db.Query(query, args...)
	if err != nil {
		return nil, false, err
	}
	defer rows.Close()

	res := []SourceSalesOrderOption{}
	for rows.Next() {
		var item SourceSalesOrderOption
		if rows.Scan(&item.ID, &item.Text, &item.POReference, &item.DOReference, &item.CBPartnerLocationID, &item.LocationText) == nil {
			res = append(res, item)
		}
	}
	hasMore := false
	if len(res) > limit {
		hasMore = true
		res = res[:limit]
	}
	return res, hasMore, nil
}

func (s *Service) GetSourceSOLines(orderID int) ([]SourceSOLineItem, error) {
	if orderID <= 0 {
		return []SourceSOLineItem{}, nil
	}
	rows, err := s.db.Query(`
		SELECT
			ol.c_orderline_id,
			COALESCE(ol.line, 0),
			COALESCE(ol.m_product_id, 0),
			COALESCE(p.value, ''),
			COALESCE(p.name, ''),
			COALESCE(ol.c_uom_id, p.c_uom_id, 0),
			COALESCE(u.uomsymbol, ''),
			COALESCE(u.stdprecision, 0),
			COALESCE(ol.qtyordered, 0),
			COALESCE((
				SELECT SUM(iol.movementqty)
				FROM m_inoutline iol
				JOIN m_inout io ON io.m_inout_id = iol.m_inout_id
				WHERE iol.c_orderline_id = ol.c_orderline_id
				  AND io.docstatus IN ('DR', 'IP', 'CO', 'IN')
			), 0) AS already_shipped,
			COALESCE(ol.description, '')
		FROM c_orderline ol
		LEFT JOIN m_product p ON p.m_product_id = ol.m_product_id
		LEFT JOIN c_uom u ON u.c_uom_id = COALESCE(ol.c_uom_id, p.c_uom_id)
		WHERE ol.c_order_id = $1 AND ol.isactive = 'Y'
		ORDER BY ol.line ASC
	`, orderID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	res := []SourceSOLineItem{}
	for rows.Next() {
		var item SourceSOLineItem
		if rows.Scan(
			&item.COrderLineID,
			&item.Line,
			&item.MProductID,
			&item.ProductCode,
			&item.ProductName,
			&item.CUOMID,
			&item.UOMName,
			&item.UOMPrecision,
			&item.QtyOrdered,
			&item.AlreadyShipped,
			&item.Description,
		) == nil {
			item.RemainingQty = item.QtyOrdered - item.AlreadyShipped
			if item.RemainingQty < 0 {
				item.RemainingQty = 0
			}
			res = append(res, item)
		}
	}
	return res, nil
}

func (s *Service) GetProducts(clientID int, search string) ([]ProductOption, error) {
	where := []string{"p.isactive = 'Y'", "p.issummary = 'N'", "p.issold = 'Y'"}
	args := []interface{}{}
	argIdx := 1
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
	query := fmt.Sprintf(`
		SELECT p.m_product_id, COALESCE(p.value,''), COALESCE(p.name,''),
		       COALESCE(p.value || ' - ' || p.name, p.name),
		       COALESCE(p.c_uom_id, 0), COALESCE(u.uomsymbol, ''), COALESCE(u.stdprecision, 0)
		FROM m_product p
		LEFT JOIN c_uom u ON u.c_uom_id = p.c_uom_id
		WHERE %s
		ORDER BY p.name
		LIMIT 30
	`, strings.Join(where, " AND "))

	rows, err := s.db.Query(query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	res := []ProductOption{}
	for rows.Next() {
		var p ProductOption
		if rows.Scan(&p.ID, &p.Code, &p.Name, &p.Text, &p.CUOMID, &p.UOMSymbol, &p.UOMPrecision) == nil {
			res = append(res, p)
		}
	}
	return res, nil
}

func (s *Service) GetShipmentDetail(shipmentID int) (*ShipmentDetail, error) {
	query := `
		SELECT
			io.m_inout_id,
			COALESCE(io.ad_client_id, 0),
			COALESCE(cl.name, ''),
			COALESCE(io.ad_org_id, 0),
			COALESCE(org.name, ''),
			COALESCE(io.documentno, ''),
			COALESCE(io.docstatus, 'DR'),
			COALESCE(io.docaction, 'CO'),
			io.movementdate,
			io.movementdaterev,
			io.plantime,
			COALESCE(io.description, ''),
			COALESCE(io.poreference, ''),
			COALESCE(io.doreference, ''),
			COALESCE(io.m_warehouse_id, 0),
			COALESCE(wh.name, ''),
			COALESCE(io.c_bpartner_id, 0),
			COALESCE(bp.name, ''),
			COALESCE(bp.value, ''),
			COALESCE(io.c_bpartner_location_id, 0),
			COALESCE(bpl.name, ''),
			COALESCE(io.c_order_id, 0),
			COALESCE(o.documentno, ''),
			COALESCE(io.c_doctype_id, 0),
			COALESCE(dt.name, ''),
			COALESCE(io.deliveryviarule, 'D'),
			COALESCE(io.freightcostrule, 'I'),
			COALESCE(io.m_shipper_id, 0),
			COALESCE(sh.name, ''),
			COALESCE(io.adw_tms_tnkb_id, 0),
			COALESCE(tnkb.name, ''),
			COALESCE(io.salesrep_id, 0),
			COALESCE(sr.name, ''),
			COALESCE(io.createdby, 0),
			COALESCE(u.description, u.name, ''),
			io.created
		FROM m_inout io
		LEFT JOIN ad_client cl ON cl.ad_client_id = io.ad_client_id
		LEFT JOIN ad_org org ON org.ad_org_id = io.ad_org_id
		LEFT JOIN m_warehouse wh ON wh.m_warehouse_id = io.m_warehouse_id
		LEFT JOIN c_bpartner bp ON bp.c_bpartner_id = io.c_bpartner_id
		LEFT JOIN c_bpartner_location bpl ON bpl.c_bpartner_location_id = io.c_bpartner_location_id
		LEFT JOIN c_order o ON o.c_order_id = io.c_order_id
		LEFT JOIN c_doctype dt ON dt.c_doctype_id = io.c_doctype_id
		LEFT JOIN m_shipper sh ON sh.m_shipper_id = io.m_shipper_id
		LEFT JOIN adw_tms_tnkb tnkb ON tnkb.adw_tms_tnkb_id = io.adw_tms_tnkb_id
		LEFT JOIN ad_user sr ON sr.ad_user_id = io.salesrep_id
		LEFT JOIN ad_user u ON u.ad_user_id = io.createdby
		WHERE io.m_inout_id = $1 AND io.issotrx = 'Y'
	`

	var d ShipmentDetail
	var moveDate, moveDateRev, planTime, created sql.NullTime
	err := s.db.QueryRow(query, shipmentID).Scan(
		&d.MInOutID,
		&d.ADClientID,
		&d.ClientName,
		&d.ADOrgID,
		&d.OrgName,
		&d.DocumentNo,
		&d.DocStatus,
		&d.DocAction,
		&moveDate,
		&moveDateRev,
		&planTime,
		&d.Description,
		&d.POReference,
		&d.DOReference,
		&d.MWarehouseID,
		&d.WarehouseName,
		&d.CBPartnerID,
		&d.CustomerName,
		&d.CustomerCode,
		&d.CBPartnerLocationID,
		&d.LocationName,
		&d.COrderID,
		&d.SODocumentNo,
		&d.CDocTypeID,
		&d.DocTypeName,
		&d.DeliveryViaRule,
		&d.FreightCostRule,
		&d.MShipperID,
		&d.ShipperName,
		&d.ADWTmsTnkbID,
		&d.UnitName,
		&d.SalesRepID,
		&d.SalesRepName,
		&d.CreatedBy,
		&d.CreatedByName,
		&created,
	)
	if err == sql.ErrNoRows {
		return nil, fmt.Errorf("customer shipment not found")
	}
	if err != nil {
		return nil, fmt.Errorf("failed to fetch shipment detail: %w", err)
	}

	d.MovementDate = formatDateISO(moveDate)
	d.MovementDateRev = formatDateISO(moveDateRev)
	if planTime.Valid {
		d.PlanTime = planTime.Time.Format("15:04")
	}
	d.Created = formatDateTimeISO(created)
	d.StatusLabel = statusLabel(d.DocStatus)
	d.IsReadOnly = isReadOnlyStatus(d.DocStatus)
	d.IsLineEditable = isLineEditableStatus(d.DocStatus)
	d.IsPrintable = true
	d.LogoBase64 = s.getTenantLogoBase64(shipmentID)
	return &d, nil
}

// getTenantLogoBase64 fetches the tenant logo from iDempiere ad_clientinfo -> ad_image
// (same read-only query pattern as Material Receipt / Purchase Order services).
func (s *Service) getTenantLogoBase64(shipmentID int) string {
	var logoBinary []byte
	if shipmentID > 0 {
		logoSQL := `
			SELECT img.binarydata
			FROM m_inout io
			JOIN ad_clientinfo ci ON ci.ad_client_id = io.ad_client_id
			JOIN ad_image img ON img.ad_image_id = COALESCE(ci.logo_id, ci.logoreport_id, ci.logoweb_id)
			WHERE io.m_inout_id = $1
			  AND img.binarydata IS NOT NULL
			LIMIT 1
		`
		if err := s.db.QueryRow(logoSQL, shipmentID).Scan(&logoBinary); err == nil && len(logoBinary) > 0 {
			return "data:image/png;base64," + base64.StdEncoding.EncodeToString(logoBinary)
		}
	}

	fallbackSQL := `
		SELECT img.binarydata
		FROM ad_clientinfo ci
		JOIN ad_image img ON img.ad_image_id = COALESCE(ci.logo_id, ci.logoreport_id, ci.logoweb_id)
		WHERE img.binarydata IS NOT NULL
		LIMIT 1
	`
	if err := s.db.QueryRow(fallbackSQL).Scan(&logoBinary); err == nil && len(logoBinary) > 0 {
		return "data:image/png;base64," + base64.StdEncoding.EncodeToString(logoBinary)
	}
	return ""
}

func (s *Service) GetShipmentLines(shipmentID int, search string, page, perPage int) (*ShipmentLinesResponse, error) {
	if page < 1 {
		page = 1
	}
	if perPage < 1 || perPage > 200 {
		perPage = 10
	}

	where := []string{"iol.m_inout_id = $1", "iol.isactive = 'Y'"}
	args := []interface{}{shipmentID}
	argIdx := 2
	if strings.TrimSpace(search) != "" {
		like := "%" + strings.TrimSpace(search) + "%"
		where = append(where, fmt.Sprintf("(p.name ILIKE $%d OR p.value ILIKE $%d OR COALESCE(iol.description,'') ILIKE $%d)", argIdx, argIdx, argIdx))
		args = append(args, like)
		argIdx++
	}
	whereClause := strings.Join(where, " AND ")

	var total int
	if err := s.db.QueryRow(fmt.Sprintf(`
		SELECT COUNT(*) FROM m_inoutline iol
		LEFT JOIN m_product p ON p.m_product_id = iol.m_product_id
		WHERE %s
	`, whereClause), args...).Scan(&total); err != nil {
		return nil, err
	}

	offset := (page - 1) * perPage
	query := fmt.Sprintf(`
		SELECT
			iol.m_inoutline_id,
			COALESCE(iol.line, 0),
			COALESCE(iol.m_product_id, 0),
			COALESCE(p.value, ''),
			COALESCE(p.name, ''),
			COALESCE(iol.c_uom_id, p.c_uom_id, 0),
			COALESCE(uom.uomsymbol, ''),
			COALESCE(uom.stdprecision, 0),
			COALESCE(iol.movementqty, 0),
			COALESCE(iol.description, ''),
			COALESCE(iol.m_locator_id, 0),
			COALESCE(loc.value, ''),
			COALESCE(iol.c_orderline_id, 0),
			COALESCE(o.documentno, ''),
			COALESCE((SELECT SUM(soh.qtyonhand) FROM m_storageonhand soh WHERE soh.m_locator_id = iol.m_locator_id AND soh.m_product_id = iol.m_product_id), 0)
		FROM m_inoutline iol
		LEFT JOIN m_product p ON p.m_product_id = iol.m_product_id
		LEFT JOIN c_uom uom ON uom.c_uom_id = COALESCE(iol.c_uom_id, p.c_uom_id)
		LEFT JOIN m_locator loc ON loc.m_locator_id = iol.m_locator_id
		LEFT JOIN c_orderline ol ON ol.c_orderline_id = iol.c_orderline_id
		LEFT JOIN c_order o ON o.c_order_id = ol.c_order_id
		WHERE %s
		ORDER BY iol.line ASC, iol.m_inoutline_id ASC
		LIMIT $%d OFFSET $%d
	`, whereClause, argIdx, argIdx+1)

	rows, err := s.db.Query(query, append(args, perPage, offset)...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	lines := []ShipmentLine{}
	for rows.Next() {
		var l ShipmentLine
		if err := rows.Scan(
			&l.MInOutLineID,
			&l.Line,
			&l.MProductID,
			&l.ProductCode,
			&l.ProductName,
			&l.CUOMID,
			&l.UOMName,
			&l.UOMPrecision,
			&l.Qty,
			&l.Description,
			&l.MLocatorID,
			&l.LocatorName,
			&l.COrderLineID,
			&l.SODocumentNo,
			&l.OnHandQty,
		); err != nil {
			return nil, err
		}
		lines = append(lines, l)
	}

	totalPages := int(math.Ceil(float64(total) / float64(perPage)))
	if totalPages < 1 {
		totalPages = 1
	}

	return &ShipmentLinesResponse{
		Data:       lines,
		Total:      total,
		Page:       page,
		PerPage:    perPage,
		TotalPages: totalPages,
	}, nil
}

func (s *Service) CreateShipment(token string, clientID, userID int, req CreateShipmentRequest) (int, error) {
	cfg := s.loadStaticConfig()
	docTypeID := req.CDocTypeID
	if docTypeID == 0 {
		docTypeID = cfg.DefaultDocTypeID
	}
	deliveryVia := req.DeliveryViaRule
	if deliveryVia == "" {
		deliveryVia = cfg.DefaultDeliveryViaRule
	}
	freightRule := req.FreightCostRule
	if freightRule == "" {
		freightRule = cfg.DefaultFreightCostRule
	}

	bpLocID := req.CBPartnerLocationID
	if bpLocID == 0 && req.COrderID > 0 {
		_ = s.db.QueryRow(`SELECT COALESCE(c_bpartner_location_id, 0) FROM c_order WHERE c_order_id = $1`, req.COrderID).Scan(&bpLocID)
	}
	if bpLocID == 0 {
		_ = s.db.QueryRow(`SELECT c_bpartner_location_id FROM c_bpartner_location WHERE c_bpartner_id = $1 AND isactive = 'Y' LIMIT 1`, req.CBPartnerID).Scan(&bpLocID)
	}

	payload := map[string]interface{}{
		"AD_Client_ID":    clientID,
		"AD_Org_ID":       req.ADOrgID,
		"M_Warehouse_ID":  req.MWarehouseID,
		"MovementDate":    parseFlexibleDate(req.MovementDate),
		"AD_User_ID":      userID,
		"C_BPartner_ID":   req.CBPartnerID,
		"C_Order_ID":      req.COrderID,
		"C_DocType_ID":    docTypeID,
		"IsSOTrx":         cfg.IsSOTrx == "Y",
		"MovementType":    cfg.MovementType,
		"IsActive":        true,
		"DeliveryViaRule": deliveryVia,
		"FreightCostRule": freightRule,
	}
	if bpLocID > 0 {
		payload["C_BPartner_Location_ID"] = bpLocID
	}
	if strings.TrimSpace(req.Description) != "" {
		payload["Description"] = strings.TrimSpace(req.Description)
	}
	if strings.TrimSpace(req.POReference) != "" {
		payload["POReference"] = strings.TrimSpace(req.POReference)
	}
	if strings.TrimSpace(req.DOReference) != "" {
		payload["DOReference"] = strings.TrimSpace(req.DOReference)
	}
	if req.MShipperID > 0 && deliveryVia == "S" {
		payload["M_Shipper_ID"] = req.MShipperID
	}
	if req.ADWTmsTnkbID > 0 {
		payload["ADW_TMS_TNKB_ID"] = req.ADWTmsTnkbID
	}
	if req.SalesRepID > 0 {
		payload["SalesRep_ID"] = req.SalesRepID
	}
	if strings.TrimSpace(req.MovementDateRev) != "" {
		payload["movementdaterev"] = parseFlexibleDate(req.MovementDateRev)
	}
	if strings.TrimSpace(req.PlanTime) != "" {
		pt := strings.TrimSuffix(strings.TrimSpace(req.PlanTime), "Z")
		if len(pt) == 5 {
			pt = pt + ":00"
		}
		payload["PlanTime"] = pt + "Z"
	}

	res, err := s.idempiereClient.PostModel(token, "m_inout", payload)
	if err != nil {
		return 0, fmt.Errorf("failed to create customer shipment: %w", err)
	}
	id := extractID(res)
	if id == 0 {
		return 0, fmt.Errorf("customer shipment created but no ID returned from iDempiere")
	}
	return id, nil
}

func (s *Service) UpdateShipment(token string, shipmentID int, req UpdateShipmentRequest) error {
	payload := map[string]interface{}{}
	if req.ADOrgID != nil && *req.ADOrgID > 0 {
		payload["AD_Org_ID"] = *req.ADOrgID
	}
	if req.MWarehouseID != nil && *req.MWarehouseID > 0 {
		payload["M_Warehouse_ID"] = *req.MWarehouseID
	}
	if req.MovementDate != nil && strings.TrimSpace(*req.MovementDate) != "" {
		payload["MovementDate"] = parseFlexibleDate(*req.MovementDate)
	}
	if req.MovementDateRev != nil && strings.TrimSpace(*req.MovementDateRev) != "" {
		payload["movementdaterev"] = parseFlexibleDate(*req.MovementDateRev)
	}
	if req.PlanTime != nil && strings.TrimSpace(*req.PlanTime) != "" {
		pt := strings.TrimSuffix(strings.TrimSpace(*req.PlanTime), "Z")
		if len(pt) == 5 {
			pt = pt + ":00"
		}
		payload["PlanTime"] = pt + "Z"
	}
	if req.CBPartnerID != nil && *req.CBPartnerID > 0 {
		payload["C_BPartner_ID"] = *req.CBPartnerID
	}
	if req.CBPartnerLocationID != nil && *req.CBPartnerLocationID > 0 {
		payload["C_BPartner_Location_ID"] = *req.CBPartnerLocationID
	}
	if req.COrderID != nil && *req.COrderID > 0 {
		payload["C_Order_ID"] = *req.COrderID
	}
	if req.CDocTypeID != nil && *req.CDocTypeID > 0 {
		payload["C_DocType_ID"] = *req.CDocTypeID
	}
	if req.POReference != nil {
		payload["POReference"] = *req.POReference
	}
	if req.DOReference != nil {
		payload["DOReference"] = *req.DOReference
	}
	if req.DeliveryViaRule != nil && *req.DeliveryViaRule != "" {
		payload["DeliveryViaRule"] = *req.DeliveryViaRule
	}
	if req.FreightCostRule != nil && *req.FreightCostRule != "" {
		payload["FreightCostRule"] = *req.FreightCostRule
	}
	if req.MShipperID != nil && *req.MShipperID > 0 {
		payload["M_Shipper_ID"] = *req.MShipperID
	}
	if req.ADWTmsTnkbID != nil && *req.ADWTmsTnkbID > 0 {
		payload["ADW_TMS_TNKB_ID"] = *req.ADWTmsTnkbID
	}
	if req.SalesRepID != nil && *req.SalesRepID > 0 {
		payload["SalesRep_ID"] = *req.SalesRepID
	}
	if req.Description != nil {
		payload["Description"] = *req.Description
	}

	if _, err := s.idempiereClient.PutModel(token, "m_inout", shipmentID, payload); err != nil {
		return fmt.Errorf("failed to update customer shipment: %w", err)
	}
	return nil
}

func (s *Service) DeleteShipment(token string, shipmentID int) error {
	return s.idempiereClient.DeleteModel(token, "m_inout", shipmentID)
}

func (s *Service) validateSOLineQty(cOrderLineID int, newQty float64, excludeLineID int) error {
	if cOrderLineID <= 0 {
		return nil
	}
	var qtyOrdered float64
	var prodName string
	err := s.db.QueryRow(`
		SELECT COALESCE(ol.qtyordered, 0), COALESCE(p.name, 'Product')
		FROM c_orderline ol
		LEFT JOIN m_product p ON p.m_product_id = ol.m_product_id
		WHERE ol.c_orderline_id = $1
	`, cOrderLineID).Scan(&qtyOrdered, &prodName)
	if err != nil {
		return nil
	}

	var totalShipped float64
	if excludeLineID > 0 {
		_ = s.db.QueryRow(`
			SELECT COALESCE(SUM(iol.movementqty), 0)
			FROM m_inoutline iol
			JOIN m_inout io ON io.m_inout_id = iol.m_inout_id
			WHERE iol.c_orderline_id = $1
			  AND io.docstatus IN ('DR', 'IP', 'CO', 'IN')
			  AND iol.m_inoutline_id <> $2
		`, cOrderLineID, excludeLineID).Scan(&totalShipped)
	} else {
		_ = s.db.QueryRow(`
			SELECT COALESCE(SUM(iol.movementqty), 0)
			FROM m_inoutline iol
			JOIN m_inout io ON io.m_inout_id = iol.m_inout_id
			WHERE iol.c_orderline_id = $1
			  AND io.docstatus IN ('DR', 'IP', 'CO', 'IN')
		`, cOrderLineID).Scan(&totalShipped)
	}

	remaining := qtyOrdered - totalShipped
	if newQty > remaining+0.0001 {
		return fmt.Errorf("qty %.2f exceeds remaining SO qty for %s (Ordered: %.2f, Shipped: %.2f, Remaining: %.2f)", newQty, prodName, qtyOrdered, totalShipped, remaining)
	}
	return nil
}

func (s *Service) CreateShipmentLine(token string, shipmentID int, req CreateShipmentLineRequest) error {
	cfg := s.loadStaticConfig()
	if err := s.validateSOLineQty(req.COrderLineID, req.Qty, 0); err != nil {
		return err
	}

	var orgID, warehouseID int
	if err := s.db.QueryRow(`SELECT ad_org_id, m_warehouse_id FROM m_inout WHERE m_inout_id = $1`, shipmentID).Scan(&orgID, &warehouseID); err != nil {
		return fmt.Errorf("customer shipment not found")
	}

	locatorID := req.MLocatorID
	if locatorID == 0 && warehouseID > 0 {
		_ = s.db.QueryRow(`
			SELECT m_locator_id FROM m_locator
			WHERE m_warehouse_id = $1 AND isactive = 'Y'
			ORDER BY isdefault DESC, m_locator_id ASC
			LIMIT 1
		`, warehouseID).Scan(&locatorID)
	}
	if locatorID == 0 {
		return fmt.Errorf("no active locator found for warehouse")
	}

	var maxLine sql.NullInt64
	_ = s.db.QueryRow(`SELECT COALESCE(MAX(line), 0) FROM m_inoutline WHERE m_inout_id = $1`, shipmentID).Scan(&maxLine)
	nextLine := int(maxLine.Int64) + cfg.DefaultLineIncrement

	lineItem := map[string]interface{}{
		"AD_Org_ID":    orgID,
		"M_Product_ID": req.MProductID,
		"MovementQty":  req.Qty,
		"QtyEntered":   req.Qty,
		"M_Locator_ID": locatorID,
		"Line":         nextLine,
		"Description":  req.Description,
	}
	if req.COrderLineID > 0 {
		lineItem["C_OrderLine_ID"] = req.COrderLineID
	}

	payload := map[string]interface{}{
		"M_InOutLine": []map[string]interface{}{lineItem},
	}
	if _, err := s.idempiereClient.PutModel(token, "m_inout", shipmentID, payload); err != nil {
		return fmt.Errorf("failed to create shipment line: %w", err)
	}
	return nil
}

func (s *Service) UpdateShipmentLine(token string, lineID int, req UpdateShipmentLineRequest) error {
	var cOrderLineID sql.NullInt64
	_ = s.db.QueryRow(`SELECT c_orderline_id FROM m_inoutline WHERE m_inoutline_id = $1`, lineID).Scan(&cOrderLineID)
	if cOrderLineID.Valid && cOrderLineID.Int64 > 0 {
		if err := s.validateSOLineQty(int(cOrderLineID.Int64), req.Qty, lineID); err != nil {
			return err
		}
	}

	payload := map[string]interface{}{
		"M_Product_ID": req.MProductID,
		"MovementQty":  req.Qty,
		"QtyEntered":   req.Qty,
		"Description":  req.Description,
	}
	if req.MLocatorID > 0 {
		payload["M_Locator_ID"] = req.MLocatorID
	}
	if _, err := s.idempiereClient.PutModel(token, "m_inoutline", lineID, payload); err != nil {
		return fmt.Errorf("failed to update shipment line: %w", err)
	}
	return nil
}

func (s *Service) DeleteShipmentLine(token string, lineID int) error {
	return s.idempiereClient.DeleteModel(token, "m_inoutline", lineID)
}

func (s *Service) ProcessShipment(token string, shipmentID int, docAction string) (map[string]interface{}, error) {
	action := strings.ToUpper(strings.TrimSpace(docAction))
	switch action {
	case "CO", "VO", "RC", "CL", "RE":
	default:
		return nil, fmt.Errorf("invalid document action: %s", docAction)
	}
	if action == "RE" {
		return s.reverseShipment(token, shipmentID)
	}
	return s.idempiereClient.PutModel(token, "m_inout", shipmentID, map[string]interface{}{
		"doc-action": action,
	})
}

// reverseShipment implements the custom Reverse / Re-Activate workflow:
// 1. Void the original completed shipment via iDempiere REST (reversing stock)
// 2. Copy header + lines into a new Draft shipment
// 3. Swap DocumentNo so the new draft keeps the original number
func (s *Service) reverseShipment(token string, id int) (map[string]interface{}, error) {
	var (
		origID              int
		documentNo          string
		docStatus           string
		adClientID          int
		adOrgID             int
		mWarehouseID        int
		cDocTypeID          int
		movementDate        sql.NullTime
		dateAcct            sql.NullTime
		movementType        sql.NullString
		isSOTrx             sql.NullString
		cBPartnerID         int
		cBPartnerLocationID int
		description         sql.NullString
		salesRepID          sql.NullInt64
		poReference         sql.NullString
		doReference         sql.NullString
		cOrderID            sql.NullInt64
		deliveryViaRule     sql.NullString
		freightCostRule     sql.NullString
		mShipperID          sql.NullInt64
		adwTmsTnkbID        sql.NullInt64
		movementDateRev     sql.NullTime
		planTime            sql.NullTime
	)

	err := s.db.QueryRow(`
		SELECT
			m_inout_id, COALESCE(documentno, ''), COALESCE(docstatus, ''),
			ad_client_id, ad_org_id, m_warehouse_id, c_doctype_id,
			movementdate, dateacct, movementtype, issotrx,
			c_bpartner_id, c_bpartner_location_id,
			description, salesrep_id, poreference, doreference,
			c_order_id, deliveryviarule, freightcostrule,
			m_shipper_id, adw_tms_tnkb_id, movementdaterev, plantime
		FROM m_inout
		WHERE m_inout_id = $1
	`, id).Scan(
		&origID, &documentNo, &docStatus,
		&adClientID, &adOrgID, &mWarehouseID, &cDocTypeID,
		&movementDate, &dateAcct, &movementType, &isSOTrx,
		&cBPartnerID, &cBPartnerLocationID,
		&description, &salesRepID, &poReference, &doReference,
		&cOrderID, &deliveryViaRule, &freightCostRule,
		&mShipperID, &adwTmsTnkbID, &movementDateRev, &planTime,
	)
	if err == sql.ErrNoRows || origID == 0 {
		return nil, fmt.Errorf("customer shipment not found")
	}
	if err != nil {
		return nil, fmt.Errorf("failed to load customer shipment: %w", err)
	}
	if docStatus != "CO" {
		return nil, fmt.Errorf("reverse / re-activate can only be performed on a Completed document (current status: %s)", docStatus)
	}

	// Guard: reject if a live (non-voided) AR invoice already links to this shipment
	var invoiceCount int
	_ = s.db.QueryRow(`
		SELECT COUNT(*) FROM c_invoiceline il
		JOIN c_invoice i ON i.c_invoice_id = il.c_invoice_id
		WHERE il.m_inoutline_id IN (
			SELECT m_inoutline_id FROM m_inoutline WHERE m_inout_id = $1
		)
		AND i.docstatus NOT IN ('VO','RE')
	`, id).Scan(&invoiceCount)
	if invoiceCount > 0 {
		return nil, fmt.Errorf("cannot reverse: linked invoices already exist for this customer shipment")
	}

	// STEP 1: Void original via iDempiere REST so inventory/stock reversal is handled properly
	_, _ = s.idempiereClient.PutModel(token, "m_inout", id, map[string]interface{}{
		"doc-action": "VO",
	})

	var voidedStatus string
	_ = s.db.QueryRow(`SELECT COALESCE(docstatus, '') FROM m_inout WHERE m_inout_id = $1`, id).Scan(&voidedStatus)
	if voidedStatus != "VO" && voidedStatus != "RE" {
		return nil, fmt.Errorf("void did not complete: document status is still '%s'", voidedStatus)
	}

	// Delete iDempiere auto-reversal document if created
	var autoReversalID sql.NullInt64
	_ = s.db.QueryRow(`SELECT reversal_id FROM m_inout WHERE m_inout_id = $1`, id).Scan(&autoReversalID)
	if autoReversalID.Valid && autoReversalID.Int64 > 0 {
		log.Printf("[reverseShipment] deleting iDempiere auto-reversal document %d", autoReversalID.Int64)
		if delErr := s.idempiereClient.DeleteModel(token, "m_inout", int(autoReversalID.Int64)); delErr != nil {
			log.Printf("[reverseShipment] warning: could not delete auto-reversal %d: %v", autoReversalID.Int64, delErr)
		}
	}

	// STEP 2: Load active lines from original
	type lineRow struct {
		ADClientID   int
		ADOrgID      int
		Line         int
		MLocatorID   int
		MProductID   int
		CUOMID       int
		MovementQty  float64
		QtyEntered   float64
		Description  string
		COrderLineID int
	}
	rows, err := s.db.Query(`
		SELECT
			ad_client_id, ad_org_id, line, COALESCE(m_locator_id, 0), COALESCE(m_product_id, 0),
			COALESCE(c_uom_id, 0), COALESCE(movementqty, 0), COALESCE(qtyentered, 0),
			COALESCE(description, ''), COALESCE(c_orderline_id, 0)
		FROM m_inoutline
		WHERE m_inout_id = $1 AND isactive = 'Y'
		ORDER BY line
	`, id)
	if err != nil {
		return nil, fmt.Errorf("failed to read original shipment lines: %w", err)
	}
	defer rows.Close()

	var lines []lineRow
	for rows.Next() {
		var ln lineRow
		if scanErr := rows.Scan(
			&ln.ADClientID, &ln.ADOrgID, &ln.Line, &ln.MLocatorID, &ln.MProductID,
			&ln.CUOMID, &ln.MovementQty, &ln.QtyEntered, &ln.Description, &ln.COrderLineID,
		); scanErr == nil {
			lines = append(lines, ln)
		}
	}

	// STEP 2a: Create new Draft header copy
	hdr := map[string]interface{}{
		"AD_Client_ID":           adClientID,
		"AD_Org_ID":              adOrgID,
		"M_Warehouse_ID":         mWarehouseID,
		"C_DocType_ID":           cDocTypeID,
		"MovementDate":           formatDateISO(movementDate),
		"MovementType":           "C-",
		"IsSOTrx":                true,
		"C_BPartner_ID":          cBPartnerID,
		"C_BPartner_Location_ID": cBPartnerLocationID,
	}
	if movementType.Valid && movementType.String != "" {
		hdr["MovementType"] = movementType.String
	}
	if isSOTrx.Valid {
		hdr["IsSOTrx"] = isSOTrx.String == "Y"
	}
	if dateAcct.Valid {
		hdr["DateAcct"] = formatDateISO(dateAcct)
	}
	if description.Valid && description.String != "" {
		hdr["Description"] = description.String
	}
	if poReference.Valid && poReference.String != "" {
		hdr["POReference"] = poReference.String
	}
	if doReference.Valid && doReference.String != "" {
		hdr["DOReference"] = doReference.String
	}
	if salesRepID.Valid && salesRepID.Int64 > 0 {
		hdr["SalesRep_ID"] = salesRepID.Int64
	}
	if cOrderID.Valid && cOrderID.Int64 > 0 {
		hdr["C_Order_ID"] = cOrderID.Int64
	}
	if deliveryViaRule.Valid && deliveryViaRule.String != "" {
		hdr["DeliveryViaRule"] = deliveryViaRule.String
	}
	if freightCostRule.Valid && freightCostRule.String != "" {
		hdr["FreightCostRule"] = freightCostRule.String
	}
	if mShipperID.Valid && mShipperID.Int64 > 0 {
		hdr["M_Shipper_ID"] = mShipperID.Int64
	}
	if adwTmsTnkbID.Valid && adwTmsTnkbID.Int64 > 0 {
		hdr["ADW_TMS_TNKB_ID"] = adwTmsTnkbID.Int64
	}
	if movementDateRev.Valid {
		hdr["MovementDateRev"] = formatDateISO(movementDateRev)
	}
	if planTime.Valid {
		hdr["PlanTime"] = planTime.Time.Format("15:04:05Z")
	}

	newDocResp, err := s.idempiereClient.PostModel(token, "m_inout", hdr)
	if err != nil {
		return nil, fmt.Errorf("failed to create copy of customer shipment: %w", err)
	}
	newID := extractID(newDocResp)
	if newID == 0 {
		return nil, fmt.Errorf("failed to create copy of customer shipment: no ID returned from iDempiere")
	}

	// STEP 2b: Copy lines to new draft
	for _, ln := range lines {
		lp := map[string]interface{}{
			"AD_Client_ID": ln.ADClientID,
			"AD_Org_ID":    ln.ADOrgID,
			"M_InOut_ID":   newID,
			"Line":         ln.Line,
			"M_Locator_ID": ln.MLocatorID,
			"M_Product_ID": ln.MProductID,
			"C_UOM_ID":     ln.CUOMID,
			"MovementQty":  ln.MovementQty,
			"QtyEntered":   ln.QtyEntered,
			"IsActive":     true,
		}
		if ln.Description != "" {
			lp["Description"] = ln.Description
		}
		if ln.COrderLineID > 0 {
			lp["C_OrderLine_ID"] = ln.COrderLineID
		}
		if _, lerr := s.idempiereClient.PostModel(token, "m_inoutline", lp); lerr != nil {
			_ = s.idempiereClient.DeleteModel(token, "m_inout", newID)
			return nil, fmt.Errorf("failed to copy shipment lines: %w", lerr)
		}
	}

	// STEP 3: Swap DocumentNo so the new draft keeps the original number
	var newDocNo string
	_ = s.db.QueryRow(`SELECT COALESCE(documentno, '') FROM m_inout WHERE m_inout_id = $1`, newID).Scan(&newDocNo)
	if documentNo != "" && newDocNo != "" && newDocNo != documentNo {
		_, _ = s.db.Exec(`UPDATE m_inout SET documentno = $1 WHERE m_inout_id = $2`, newDocNo, id)
		_, _ = s.db.Exec(`UPDATE m_inout SET documentno = $1 WHERE m_inout_id = $2`, documentNo, newID)
	}

	return map[string]interface{}{
		"new_id":  newID,
		"message": "Customer Shipment reversed successfully. A new draft document has been created.",
	}, nil
}

func (s *Service) GetAttachments(token string, shipmentID int) ([]AttachmentItem, error) {
	raw, _, err := s.idempiereClient.GetRawEndpoint(token, fmt.Sprintf("models/m_inout/%d/attachments", shipmentID))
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

func (s *Service) UploadAttachment(token string, shipmentID int, fileName string, fileBytes []byte) error {
	payload := map[string]interface{}{
		"name": fileName,
		"data": base64.StdEncoding.EncodeToString(fileBytes),
	}
	_, err := s.idempiereClient.PostModel(token, fmt.Sprintf("m_inout/%d/attachments", shipmentID), payload)
	return err
}

func (s *Service) DownloadAttachment(token string, shipmentID int, fileName string) ([]byte, string, error) {
	return s.idempiereClient.GetRawEndpoint(token, fmt.Sprintf("models/m_inout/%d/attachments/%s", shipmentID, url.PathEscape(fileName)))
}

func (s *Service) DeleteAttachment(token string, shipmentID int, fileName string) error {
	return s.idempiereClient.DeleteEndpoint(token, fmt.Sprintf("models/m_inout/%d/attachments/%s", shipmentID, url.PathEscape(fileName)))
}

func extractID(res map[string]interface{}) int {
	for _, key := range []string{"id", "M_InOut_ID", "recordID"} {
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
