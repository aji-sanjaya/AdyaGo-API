package receipt

import (
	"encoding/base64"
	"fmt"
	"log"
	"strings"
	"time"

	"factoryhub-go/internal/database"
	"factoryhub-go/internal/idempiere"
)

type Service struct {
	db              *database.DBInstance
	idempiereClient *idempiere.Client
}

func NewService(db *database.DBInstance, idempiereClient *idempiere.Client) *Service {
	return &Service{
		db:              db,
		idempiereClient: idempiereClient,
	}
}

func (s *Service) GetReceipts(
	clientID, orgID int,
	search, status string,
	vendorID int,
	dateStart, dateEnd string,
	page, limit int,
	sortBy, sortDir string,
) (*ReceiptListResponse, error) {
	if page < 1 {
		page = 1
	}
	if limit < 1 || limit > 100 {
		limit = 10
	}
	offset := (page - 1) * limit

	resp := &ReceiptListResponse{
		Receipts: make([]ReceiptListItem, 0),
		Page:     page,
		Limit:    limit,
	}

	statsSQL := `
		SELECT
			COUNT(1) AS total,
			COUNT(CASE WHEN docstatus = 'DR' THEN 1 END) AS draft,
			COUNT(CASE WHEN docstatus = 'IP' THEN 1 END) AS in_progress,
			COUNT(CASE WHEN docstatus IN ('CO', 'CL') THEN 1 END) AS completed,
			COUNT(CASE WHEN docstatus IN ('VO', 'RE') THEN 1 END) AS voided
		FROM m_inout
		WHERE isactive = 'Y'
		  AND movementtype = 'V+'
		  AND issotrx = 'N'
		  AND c_doctype_id = 1000014
		  AND movementdate >= DATE_TRUNC('month', CURRENT_DATE)
		  AND movementdate < DATE_TRUNC('month', CURRENT_DATE) + INTERVAL '1 month'
	`
	var statsArgs []interface{}
	if clientID > 0 {
		statsSQL += " AND ad_client_id = ?"
		statsArgs = append(statsArgs, clientID)
	}
	if orgID > 0 {
		statsSQL += " AND ad_org_id = ?"
		statsArgs = append(statsArgs, orgID)
	}
	_ = s.db.DB.Raw(statsSQL, statsArgs...).Scan(&resp.Stats)

	baseFrom := `
		FROM m_inout io
		LEFT JOIN ad_org org ON org.ad_org_id = io.ad_org_id
		LEFT JOIN m_warehouse w ON w.m_warehouse_id = io.m_warehouse_id
		LEFT JOIN c_bpartner bp ON bp.c_bpartner_id = io.c_bpartner_id
		LEFT JOIN c_order o ON o.c_order_id = io.c_order_id
		LEFT JOIN ad_user u ON u.ad_user_id = io.createdby
		WHERE io.isactive = 'Y' AND io.movementtype = 'V+' AND io.issotrx = 'N' AND io.c_doctype_id = 1000014
	`
	var args []interface{}
	var conds []string
	if clientID > 0 {
		conds = append(conds, "io.ad_client_id = ?")
		args = append(args, clientID)
	}
	if orgID > 0 {
		conds = append(conds, "io.ad_org_id = ?")
		args = append(args, orgID)
	}
	if status != "" {
		conds = append(conds, "io.docstatus = ?")
		args = append(args, strings.ToUpper(status))
	}
	if vendorID > 0 {
		conds = append(conds, "io.c_bpartner_id = ?")
		args = append(args, vendorID)
	}
	if dateStart != "" {
		conds = append(conds, "io.movementdate >= ?")
		args = append(args, dateStart)
	}
	if dateEnd != "" {
		conds = append(conds, "io.movementdate <= ?")
		args = append(args, dateEnd+" 23:59:59")
	}
	if strings.TrimSpace(search) != "" {
		like := "%" + strings.TrimSpace(search) + "%"
		conds = append(conds, "(io.documentno ILIKE ? OR io.description ILIKE ? OR io.poreference ILIKE ? OR bp.name ILIKE ? OR o.documentno ILIKE ?)")
		args = append(args, like, like, like, like, like)
	}

	whereExtra := ""
	if len(conds) > 0 {
		whereExtra = " AND " + strings.Join(conds, " AND ")
	}

	_ = s.db.DB.Raw("SELECT COUNT(1) "+baseFrom+whereExtra, args...).Scan(&resp.Total)

	orderCol := "io.movementdate"
	switch strings.ToLower(strings.TrimSpace(sortBy)) {
	case "documentno":
		orderCol = "io.documentno"
	case "movementdate":
		orderCol = "io.movementdate"
	case "vendor_name":
		orderCol = "bp.name"
	case "createdby":
		orderCol = "u.name"
	case "line_count":
		orderCol = "line_count"
	case "docstatus":
		orderCol = "io.docstatus"
	}
	dir := "DESC"
	if strings.EqualFold(strings.TrimSpace(sortDir), "asc") {
		dir = "ASC"
	}

	dataSQL := `
		SELECT
			io.m_inout_id AS id,
			COALESCE(io.documentno, '') AS documentno,
			io.movementdate,
			io.dateacct,
			COALESCE(io.docstatus, 'DR') AS docstatus,
			CASE
				WHEN io.docstatus = 'DR' THEN 'Draft'
				WHEN io.docstatus = 'IP' THEN 'In Progress'
				WHEN io.docstatus = 'CO' THEN 'Completed'
				WHEN io.docstatus = 'CL' THEN 'Closed'
				WHEN io.docstatus = 'VO' THEN 'Voided'
				WHEN io.docstatus = 'RE' THEN 'Reversed'
				ELSE COALESCE(io.docstatus, 'Draft')
			END AS status_label,
			io.ad_org_id,
			COALESCE(org.name, '-') AS org_name,
			io.m_warehouse_id,
			COALESCE(w.name, '-') AS warehouse_name,
			io.c_bpartner_id,
			COALESCE(bp.name, '-') AS vendor_name,
			io.c_order_id,
			COALESCE(o.documentno, '') AS order_docno,
			COALESCE(io.poreference, '') AS poreference,
			COALESCE(io.description, '') AS description,
			COALESCE(u.name, '-') AS createdby,
			(SELECT COUNT(1) FROM m_inoutline il WHERE il.m_inout_id = io.m_inout_id AND il.isactive = 'Y') AS line_count
	` + baseFrom + whereExtra + fmt.Sprintf(" ORDER BY %s %s, io.m_inout_id DESC LIMIT ? OFFSET ?", orderCol, dir)

	dataArgs := append(args, limit, offset)
	if err := s.db.DB.Raw(dataSQL, dataArgs...).Scan(&resp.Receipts).Error; err != nil {
		return nil, fmt.Errorf("failed to fetch material receipts: %w", err)
	}

	return resp, nil
}

func (s *Service) GetReceiptDetail(id int) (*ReceiptDetail, error) {
	detail := &ReceiptDetail{
		Lines: make([]ReceiptLine, 0),
	}

	headerSQL := `
		SELECT
			io.m_inout_id AS id,
			io.ad_client_id,
			COALESCE(cl.name, '') AS client_name,
			io.ad_org_id,
			COALESCE(org.name, '-') AS org_name,
			COALESCE(io.documentno, '') AS documentno,
			io.movementdate,
			io.dateacct,
			COALESCE(io.docstatus, 'DR') AS docstatus,
			CASE
				WHEN io.docstatus = 'DR' THEN 'Draft'
				WHEN io.docstatus = 'IP' THEN 'In Progress'
				WHEN io.docstatus = 'CO' THEN 'Completed'
				WHEN io.docstatus = 'CL' THEN 'Closed'
				WHEN io.docstatus = 'VO' THEN 'Voided'
				WHEN io.docstatus = 'RE' THEN 'Reversed'
				ELSE COALESCE(io.docstatus, 'Draft')
			END AS status_label,
			io.c_doctype_id,
			COALESCE(dt.name, '-') AS doctype_name,
			io.m_warehouse_id,
			COALESCE(w.name, '-') AS warehouse_name,
			io.c_bpartner_id,
			COALESCE(bp.value, '') AS vendor_code,
			COALESCE(bp.name, '-') AS vendor_name,
			io.c_bpartner_location_id,
			io.c_order_id,
			COALESCE(o.documentno, '') AS order_docno,
			COALESCE(io.c_costcenter_id, o.c_costcenter_id) AS c_costcenter_id,
			COALESCE(cc.value || ' - ' || cc.name, cc.name, '') AS cost_center_name,
			io.c_project_id,
			COALESCE(prj.value || ' - ' || prj.name, prj.name, '') AS project_name,
			io.adw_ad_user_checked_id,
			COALESCE(uchk.name, '') AS checked_by_name,
			io.adw_ad_user_approved_id,
			COALESCE(uapp.name, '') AS approved_by_name,
			COALESCE(io.poreference, '') AS poreference,
			COALESCE(io.description, '') AS description,
			COALESCE(u.name, '-') AS createdby,
			io.created AS created_at,
			(SELECT COUNT(1) FROM m_inoutline il WHERE il.m_inout_id = io.m_inout_id AND il.isactive = 'Y') AS line_count,
			COALESCE((SELECT SUM(COALESCE(il.movementqty, 0)) FROM m_inoutline il WHERE il.m_inout_id = io.m_inout_id AND il.isactive = 'Y'), 0) AS total_qty
		FROM m_inout io
		LEFT JOIN ad_client cl ON cl.ad_client_id = io.ad_client_id
		LEFT JOIN ad_org org ON org.ad_org_id = io.ad_org_id
		LEFT JOIN c_doctype dt ON dt.c_doctype_id = io.c_doctype_id
		LEFT JOIN m_warehouse w ON w.m_warehouse_id = io.m_warehouse_id
		LEFT JOIN c_bpartner bp ON bp.c_bpartner_id = io.c_bpartner_id
		LEFT JOIN c_order o ON o.c_order_id = io.c_order_id
		LEFT JOIN c_costcenter cc ON cc.c_costcenter_id = COALESCE(io.c_costcenter_id, o.c_costcenter_id)
		LEFT JOIN c_project prj ON prj.c_project_id = io.c_project_id
		LEFT JOIN ad_user uchk ON uchk.ad_user_id = io.adw_ad_user_checked_id
		LEFT JOIN ad_user uapp ON uapp.ad_user_id = io.adw_ad_user_approved_id
		LEFT JOIN ad_user u ON u.ad_user_id = io.createdby
		WHERE io.m_inout_id = ?
	`
	if err := s.db.DB.Raw(headerSQL, id).Scan(&detail.Header).Error; err != nil {
		return nil, fmt.Errorf("failed to fetch material receipt header: %w", err)
	}
	if detail.Header.ID == 0 {
		return nil, fmt.Errorf("material receipt not found")
	}

	// Fetch tenant logo from ad_clientinfo -> ad_image (same as order service)
	var logoBinary []byte
	logoSQL := `
		SELECT img.binarydata
		FROM m_inout io
		JOIN ad_clientinfo ci ON ci.ad_client_id = io.ad_client_id
		JOIN ad_image img ON img.ad_image_id = COALESCE(ci.logo_id, ci.logoreport_id, ci.logoweb_id)
		WHERE io.m_inout_id = ?
		  AND img.binarydata IS NOT NULL
		LIMIT 1
	`
	if err := s.db.DB.Raw(logoSQL, id).Row().Scan(&logoBinary); err == nil && len(logoBinary) > 0 {
		detail.Header.LogoBase64 = "data:image/png;base64," + base64.StdEncoding.EncodeToString(logoBinary)
	} else {
		// Fallback: active tenant logo
		var fallbackBinary []byte
		fallbackSQL := `
			SELECT img.binarydata
			FROM ad_clientinfo ci
			JOIN ad_image img ON img.ad_image_id = COALESCE(ci.logo_id, ci.logoreport_id, ci.logoweb_id)
			WHERE img.binarydata IS NOT NULL
			LIMIT 1
		`
		if err2 := s.db.DB.Raw(fallbackSQL).Row().Scan(&fallbackBinary); err2 == nil && len(fallbackBinary) > 0 {
			detail.Header.LogoBase64 = "data:image/png;base64," + base64.StdEncoding.EncodeToString(fallbackBinary)
		}
	}

	lines, err := s.GetReceiptLines(id)
	if err == nil {
		detail.Lines = lines
	}
	return detail, nil
}

func (s *Service) GetReceiptLines(inoutID int) ([]ReceiptLine, error) {
	lines := make([]ReceiptLine, 0)
	sql := `
		SELECT
			il.m_inoutline_id AS id,
			il.m_inout_id,
			COALESCE(il.line, 10) AS line,
			il.m_product_id,
			COALESCE(p.value, '') AS product_code,
			COALESCE(p.name, chg.name, '-') AS product_name,
			il.c_uom_id,
			COALESCE(uom.uomsymbol, uom.name, '') AS uom_name,
			COALESCE(uom.stdprecision, 0) AS uom_precision,
			il.m_locator_id,
			COALESCE(loc.value, '-') AS locator_name,
			il.c_orderline_id,
			COALESCE(po.documentno, '') AS po_documentno,
			COALESCE(ol.qtyordered, 0) AS qtyordered,
			COALESCE(il.qtyentered, 0) AS qtyentered,
			COALESCE(il.movementqty, 0) AS movementqty,
			COALESCE(il.description, '') AS description
		FROM m_inoutline il
		LEFT JOIN m_product p ON p.m_product_id = il.m_product_id
		LEFT JOIN c_charge chg ON chg.c_charge_id = il.c_charge_id
		LEFT JOIN c_uom uom ON uom.c_uom_id = il.c_uom_id
		LEFT JOIN m_locator loc ON loc.m_locator_id = il.m_locator_id
		LEFT JOIN c_orderline ol ON ol.c_orderline_id = il.c_orderline_id
		LEFT JOIN c_order po ON po.c_order_id = ol.c_order_id
		WHERE il.m_inout_id = ? AND il.isactive = 'Y'
		ORDER BY il.line ASC, il.m_inoutline_id ASC
	`
	if err := s.db.DB.Raw(sql, inoutID).Scan(&lines).Error; err != nil {
		return nil, fmt.Errorf("failed to fetch material receipt lines: %w", err)
	}
	return lines, nil
}

func (s *Service) GetMasterOptions(clientID int) (*ReceiptMasterOptions, error) {
	opts := &ReceiptMasterOptions{
		Orgs:        make([]SelectOption, 0),
		DocTypes:    make([]SelectOption, 0),
		Warehouses:  make([]SelectOption, 0),
		Locators:    make([]SelectOption, 0),
		Vendors:     make([]SelectOption, 0),
		CostCenters: make([]SelectOption, 0),
		Projects:    make([]SelectOption, 0),
		Users:       make([]SelectOption, 0),
		OpenOrders:  make([]SelectOption, 0),
	}

	if clientID > 0 {
		_ = s.db.DB.Raw(`SELECT COALESCE(name, '') FROM ad_client WHERE ad_client_id = ? LIMIT 1`, clientID).Scan(&opts.ClientName)
	}
	_ = s.db.DB.Raw(`SELECT ad_org_id AS id, name AS text FROM ad_org WHERE isactive = 'Y' AND issummary = 'N' AND (? = 0 OR ad_client_id = ?) ORDER BY name`, clientID, clientID).Scan(&opts.Orgs)
	_ = s.db.DB.Raw(`SELECT c_doctype_id AS id, name AS text FROM c_doctype WHERE isactive = 'Y' AND docbasetype = 'MMR' AND (? = 0 OR ad_client_id = ?) ORDER BY isdefault DESC, name`, clientID, clientID).Scan(&opts.DocTypes)
	_ = s.db.DB.Raw(`SELECT m_warehouse_id AS id, name AS text, ad_org_id AS extra_id FROM m_warehouse WHERE isactive = 'Y' AND (? = 0 OR ad_client_id = ?) ORDER BY name`, clientID, clientID).Scan(&opts.Warehouses)
	_ = s.db.DB.Raw(`SELECT m_locator_id AS id, value AS text, m_warehouse_id AS extra_id FROM m_locator WHERE isactive = 'Y' AND (? = 0 OR ad_client_id = ?) ORDER BY isdefault DESC, value`, clientID, clientID).Scan(&opts.Locators)
	_ = s.db.DB.Raw(`SELECT c_bpartner_id AS id, name || COALESCE(' (' || value || ')', '') AS text FROM c_bpartner WHERE isactive = 'Y' AND isvendor = 'Y' AND (? = 0 OR ad_client_id = ?) ORDER BY name LIMIT 1000`, clientID, clientID).Scan(&opts.Vendors)
	_ = s.db.DB.Raw(`SELECT c_costcenter_id AS id, COALESCE(value || ' - ' || name, name) AS text FROM c_costcenter WHERE isactive = 'Y' AND (? = 0 OR ad_client_id = ?) ORDER BY value, name`, clientID, clientID).Scan(&opts.CostCenters)
	_ = s.db.DB.Raw(`SELECT c_project_id AS id, COALESCE(value || ' - ' || name, name) AS text FROM c_project WHERE isactive = 'Y' AND (? = 0 OR ad_client_id = ?) ORDER BY name LIMIT 200`, clientID, clientID).Scan(&opts.Projects)
	_ = s.db.DB.Raw(`
		SELECT DISTINCT u.ad_user_id AS id, u.name AS text
		FROM ad_user u
		JOIN ad_user_roles ur ON ur.ad_user_id = u.ad_user_id AND ur.isactive = 'Y'
		WHERE u.isactive = 'Y' AND (? = 0 OR u.ad_client_id IN (0, ?))
		ORDER BY u.name
		LIMIT 300
	`, clientID, clientID).Scan(&opts.Users)
	_ = s.db.DB.Raw(`
		SELECT
			o.c_order_id AS id,
			o.documentno || ' — ' || COALESCE(bp.name, '') AS text,
			o.c_bpartner_id AS extra_id,
			COALESCE(o.m_warehouse_id, 0) AS m_warehouse_id,
			COALESCE(o.c_costcenter_id, 0) AS c_costcenter_id
		FROM c_order o
		LEFT JOIN c_bpartner bp ON bp.c_bpartner_id = o.c_bpartner_id
		WHERE o.isactive = 'Y' AND o.issotrx = 'N' AND o.docstatus = 'CO'
		  AND (? = 0 OR o.ad_client_id = ?)
		ORDER BY o.dateordered DESC, o.c_order_id DESC
		LIMIT 200
	`, clientID, clientID).Scan(&opts.OpenOrders)

	return opts, nil
}

func (s *Service) GetOpenPOLines(orderID int) ([]OpenPOLineItem, error) {
	items := make([]OpenPOLineItem, 0)
	sql := `
		SELECT
			ol.c_orderline_id,
			COALESCE(o.documentno, '') AS po_documentno,
			COALESCE(ol.line, 10) AS line,
			COALESCE(ol.m_product_id, 0) AS m_product_id,
			COALESCE(p.value, '') AS product_code,
			COALESCE(p.name, chg.name, '-') AS product_name,
			COALESCE(ol.c_uom_id, p.c_uom_id, 0) AS c_uom_id,
			COALESCE(u.uomsymbol, u.name, '') AS uom_name,
			COALESCE(u.stdprecision, 0) AS uom_precision,
			COALESCE(ol.qtyordered, 0) AS qtyordered,
			COALESCE(ol.qtydelivered, 0) AS qtydelivered,
			GREATEST(COALESCE(ol.qtyordered, 0) - COALESCE(ol.qtydelivered, 0), 0) AS qty_remaining,
			COALESCE(ol.description, '') AS description
		FROM c_orderline ol
		JOIN c_order o ON o.c_order_id = ol.c_order_id
		LEFT JOIN m_product p ON p.m_product_id = ol.m_product_id
		LEFT JOIN c_charge chg ON chg.c_charge_id = ol.c_charge_id
		LEFT JOIN c_uom u ON u.c_uom_id = COALESCE(ol.c_uom_id, p.c_uom_id)
		WHERE ol.c_order_id = ? AND ol.isactive = 'Y' AND ol.m_product_id IS NOT NULL
		ORDER BY ol.line ASC
	`
	if err := s.db.DB.Raw(sql, orderID).Scan(&items).Error; err != nil {
		return nil, fmt.Errorf("failed to fetch open PO lines: %w", err)
	}
	return items, nil
}

func (s *Service) resolveBPartnerLocation(bpartnerID int) int {
	var locID int
	_ = s.db.DB.Raw(`
		SELECT c_bpartner_location_id
		FROM c_bpartner_location
		WHERE c_bpartner_id = ? AND isactive = 'Y'
		ORDER BY isshipto DESC, c_bpartner_location_id ASC
		LIMIT 1
	`, bpartnerID).Scan(&locID)
	return locID
}

func (s *Service) resolveDefaultLocator(warehouseID int) int {
	var locID int
	_ = s.db.DB.Raw(`
		SELECT m_locator_id
		FROM m_locator
		WHERE m_warehouse_id = ? AND isactive = 'Y'
		ORDER BY isdefault DESC, priorityno DESC, m_locator_id ASC
		LIMIT 1
	`, warehouseID).Scan(&locID)
	return locID
}

func (s *Service) CreateReceipt(token string, req CreateReceiptRequest) (map[string]interface{}, error) {
	if req.BPartnerID <= 0 || req.WarehouseID <= 0 || req.DocTypeID <= 0 {
		return nil, fmt.Errorf("vendor, warehouse, and document type are required")
	}

	moveDate := strings.TrimSpace(req.MovementDate)
	if moveDate == "" {
		moveDate = time.Now().Format("2006-01-02")
	}
	acctDate := strings.TrimSpace(req.DateAcct)
	if acctDate == "" {
		acctDate = moveDate
	}

	payload := map[string]interface{}{
		"AD_Org_ID":      req.OrgID,
		"C_DocType_ID":   req.DocTypeID,
		"M_Warehouse_ID": req.WarehouseID,
		"C_BPartner_ID":  req.BPartnerID,
		"MovementType":   "V+",
		"IsSOTrx":        false,
		"MovementDate":   moveDate,
		"DateAcct":       acctDate,
		"POReference":    strings.TrimSpace(req.POReference),
		"Description":    strings.TrimSpace(req.Description),
	}

	if bpLocID := s.resolveBPartnerLocation(req.BPartnerID); bpLocID > 0 {
		payload["C_BPartner_Location_ID"] = bpLocID
	}
	if req.OrderID != nil && *req.OrderID > 0 {
		payload["C_Order_ID"] = *req.OrderID
	}
	if req.CostCenterID != nil && *req.CostCenterID > 0 {
		payload["C_CostCenter_ID"] = *req.CostCenterID
	}
	if req.ProjectID != nil && *req.ProjectID > 0 {
		payload["C_Project_ID"] = *req.ProjectID
	}
	if req.CheckedByID != nil && *req.CheckedByID > 0 {
		payload["ADW_AD_User_Checked_ID"] = *req.CheckedByID
	}
	if req.ApprovedByID != nil && *req.ApprovedByID > 0 {
		payload["ADW_AD_User_Approved_ID"] = *req.ApprovedByID
	}

	return s.idempiereClient.PostModel(token, "m_inout", payload)
}

func (s *Service) UpdateReceipt(token string, id int, req UpdateReceiptRequest) (map[string]interface{}, error) {
	var cur struct {
		OrgID        int  `gorm:"column:ad_org_id"`
		DocTypeID    int  `gorm:"column:c_doctype_id"`
		WarehouseID  int  `gorm:"column:m_warehouse_id"`
		BPartnerID   int  `gorm:"column:c_bpartner_id"`
		OrderID      *int `gorm:"column:c_order_id"`
		CostCenterID *int `gorm:"column:c_costcenter_id"`
		ProjectID    *int `gorm:"column:c_project_id"`
		LineCount    int  `gorm:"column:line_count"`
	}
	_ = s.db.DB.Raw(`
		SELECT
			io.ad_org_id,
			io.c_doctype_id,
			io.m_warehouse_id,
			io.c_bpartner_id,
			io.c_order_id,
			io.c_costcenter_id,
			io.c_project_id,
			(SELECT COUNT(1) FROM m_inoutline il WHERE il.m_inout_id = io.m_inout_id AND il.isactive = 'Y') AS line_count
		FROM m_inout io
		WHERE io.m_inout_id = ?
	`, id).Scan(&cur)

	payload := map[string]interface{}{
		"POReference": strings.TrimSpace(req.POReference),
		"Description": strings.TrimSpace(req.Description),
	}

	// Note: AD_Org_ID and C_DocType_ID are non-updateable once M_InOut is created in iDempiere.
	// Warehouse, Vendor, and Order can only be modified when no receipt lines exist.
	if cur.LineCount == 0 {
		if req.WarehouseID > 0 && req.WarehouseID != cur.WarehouseID {
			payload["M_Warehouse_ID"] = req.WarehouseID
		}
		if req.BPartnerID > 0 && req.BPartnerID != cur.BPartnerID {
			payload["C_BPartner_ID"] = req.BPartnerID
			if bpLocID := s.resolveBPartnerLocation(req.BPartnerID); bpLocID > 0 {
				payload["C_BPartner_Location_ID"] = bpLocID
			}
		}
		curOrderID := 0
		if cur.OrderID != nil {
			curOrderID = *cur.OrderID
		}
		if req.OrderID != nil && *req.OrderID > 0 && *req.OrderID != curOrderID {
			payload["C_Order_ID"] = *req.OrderID
		}
	}

	curCostCenterID := 0
	if cur.CostCenterID != nil {
		curCostCenterID = *cur.CostCenterID
	}
	if req.CostCenterID != nil && *req.CostCenterID > 0 && *req.CostCenterID != curCostCenterID {
		payload["C_CostCenter_ID"] = *req.CostCenterID
	}

	curProjectID := 0
	if cur.ProjectID != nil {
		curProjectID = *cur.ProjectID
	}
	if req.ProjectID != nil && *req.ProjectID > 0 && *req.ProjectID != curProjectID {
		payload["C_Project_ID"] = *req.ProjectID
	}

	if strings.TrimSpace(req.MovementDate) != "" {
		payload["MovementDate"] = strings.TrimSpace(req.MovementDate)
	}
	if strings.TrimSpace(req.DateAcct) != "" {
		payload["DateAcct"] = strings.TrimSpace(req.DateAcct)
	}

	res, err := s.idempiereClient.PutModel(token, "m_inout", id, payload)
	if err != nil {
		log.Printf("[UpdateReceipt] id=%d payload=%+v err=%v", id, payload, err)
		return nil, err
	}
	return res, nil
}

func (s *Service) DeleteReceipt(token string, id int) error {
	return s.idempiereClient.DeleteModel(token, "m_inout", id)
}

func (s *Service) GetVendors(clientID int, search string, page, limit int) ([]SelectOption, bool, error) {
	if page < 1 {
		page = 1
	}
	if limit < 1 || limit > 100 {
		limit = 25
	}
	offset := (page - 1) * limit

	query := `
		SELECT c_bpartner_id AS id, name || COALESCE(' (' || value || ')', '') AS text
		FROM c_bpartner
		WHERE isactive = 'Y' AND isvendor = 'Y'
		  AND (? = 0 OR ad_client_id = ?)
	`
	args := []interface{}{clientID, clientID}

	if strings.TrimSpace(search) != "" {
		query += " AND (name ILIKE ? OR value ILIKE ?)"
		st := "%" + strings.TrimSpace(search) + "%"
		args = append(args, st, st)
	}

	query += " ORDER BY name LIMIT ? OFFSET ?"
	args = append(args, limit+1, offset)

	var results []SelectOption
	if err := s.db.DB.Raw(query, args...).Scan(&results).Error; err != nil {
		return nil, false, err
	}

	hasMore := len(results) > limit
	if hasMore {
		results = results[:limit]
	}
	return results, hasMore, nil
}

func (s *Service) ProcessReceipt(token string, id int, action string) (map[string]interface{}, error) {
	act := strings.ToUpper(strings.TrimSpace(action))
	if act != "CO" && act != "VO" && act != "RE" && act != "RA" && act != "PR" && act != "CL" {
		return nil, fmt.Errorf("invalid document action: %s", action)
	}
	if act == "RE" {
		return s.reverseReceipt(token, id)
	}
	return s.idempiereClient.PutModel(token, "m_inout", id, map[string]interface{}{
		"doc-action": act,
	})
}

// reverseReceipt implements the Reverse workflow in the correct order:
// 1. Void the original document
// 2. Copy the voided document (header + lines) into a new draft
// 3. Swap DocumentNo so the new draft keeps the original number
// Returns new_id so the frontend can navigate to the new document.
func (s *Service) reverseReceipt(token string, id int) (map[string]interface{}, error) {
	// ── Load original header ──────────────────────────────────────────────────
	var orig struct {
		MInOutID            int    `gorm:"column:m_inout_id"`
		DocumentNo          string `gorm:"column:documentno"`
		DocStatus           string `gorm:"column:docstatus"`
		ADClientID          int    `gorm:"column:ad_client_id"`
		ADOrgID             int    `gorm:"column:ad_org_id"`
		MWarehouseID        int    `gorm:"column:m_warehouse_id"`
		CDocTypeID          int    `gorm:"column:c_doctype_id"`
		MovementDate        string `gorm:"column:movementdate"`
		DateAcct            string `gorm:"column:dateacct"`
		MovementType        string `gorm:"column:movementtype"`
		IsSOTrx             string `gorm:"column:issotrx"`
		CBPartnerID         int    `gorm:"column:c_bpartner_id"`
		CBPartnerLocationID int    `gorm:"column:c_bpartner_location_id"`
		Description         string `gorm:"column:description"`
		SalesRepID          int    `gorm:"column:salesrep_id"`
		POReference         string `gorm:"column:poreference"`
		CProjectID          int    `gorm:"column:c_project_id"`
		COrderID            int    `gorm:"column:c_order_id"`
		CCostCenterID       int    `gorm:"column:c_costcenter_id"`
		DateOrdered         string `gorm:"column:dateordered"`
	}
	if err := s.db.DB.Raw(`SELECT * FROM m_inout WHERE m_inout_id = ?`, id).Scan(&orig).Error; err != nil || orig.MInOutID == 0 {
		return nil, fmt.Errorf("material receipt not found")
	}
	if orig.DocStatus != "CO" {
		return nil, fmt.Errorf("reverse can only be performed on a Completed document (current status: %s)", orig.DocStatus)
	}

	// Guard: reject if a live (non-voided) invoice already links to this receipt
	var invoiceCount int64
	s.db.DB.Raw(`
		SELECT COUNT(*) FROM c_invoiceline il
		JOIN c_invoice i ON i.c_invoice_id = il.c_invoice_id
		WHERE il.m_inoutline_id IN (
			SELECT m_inoutline_id FROM m_inoutline WHERE m_inout_id = ?
		)
		AND i.docstatus NOT IN ('VO','RE')
	`, id).Scan(&invoiceCount)
	if invoiceCount > 0 {
		return nil, fmt.Errorf("cannot reverse: linked invoices already exist for this receipt")
	}

	// ── STEP 1: Void the original document via iDempiere REST ────────────────
	// doc-action:VO lets iDempiere handle stock/inventory reversal correctly.
	// It will return a 500 from the DocAuto workflow node (Process_Shipment
	// has no VO path), but the void itself — including inventory transactions —
	// is committed before the workflow step fires. We therefore ignore the
	// workflow error and confirm success by checking docstatus in the DB.
	_, _ = s.idempiereClient.PutModel(token, "m_inout", id, map[string]interface{}{
		"doc-action": "VO",
	})

	// Confirm the void/reverse happened regardless of the REST response code.
	// iDempiere may set status to either 'VO' (Voided) or 'RE' (Reversed) —
	// both mean the original document has been invalidated and stock reversed.
	var voidedStatus string
	s.db.DB.Raw(`SELECT docstatus FROM m_inout WHERE m_inout_id = ?`, id).Scan(&voidedStatus)
	if voidedStatus != "VO" && voidedStatus != "RE" {
		return nil, fmt.Errorf("void did not complete: document status is still '%s'", voidedStatus)
	}

	// iDempiere's VO automatically creates a reversal/counter document and sets
	// reversal_id on the original. We need to delete that auto-reversal because
	// we will create our own clean draft copy in Step 2.
	var autoReversalID int
	s.db.DB.Raw(`SELECT reversal_id FROM m_inout WHERE m_inout_id = ?`, id).Scan(&autoReversalID)
	if autoReversalID > 0 {
		log.Printf("[reverseReceipt] deleting iDempiere auto-reversal document %d", autoReversalID)
		if delErr := s.idempiereClient.DeleteModel(token, "m_inout", autoReversalID); delErr != nil {
			log.Printf("[reverseReceipt] warning: could not delete auto-reversal %d: %v", autoReversalID, delErr)
		}
	}

	// ── STEP 2: Load original lines (read after void to capture final state) ──
	var lines []struct {
		ADClientID   int     `gorm:"column:ad_client_id"`
		ADOrgID      int     `gorm:"column:ad_org_id"`
		Line         int     `gorm:"column:line"`
		MLocatorID   int     `gorm:"column:m_locator_id"`
		MProductID   int     `gorm:"column:m_product_id"`
		CChargeID    int     `gorm:"column:c_charge_id"`
		CUOMID       int     `gorm:"column:c_uom_id"`
		MovementQty  float64 `gorm:"column:movementqty"`
		QtyEntered   float64 `gorm:"column:qtyentered"`
		Description  string  `gorm:"column:description"`
		COrderLineID int     `gorm:"column:c_orderline_id"`
	}
	s.db.DB.Raw(`
		SELECT ad_client_id, ad_org_id, line, m_locator_id, m_product_id,
		       c_charge_id, c_uom_id, movementqty, qtyentered, description, c_orderline_id
		FROM m_inoutline
		WHERE m_inout_id = ? AND isactive = 'Y'
		ORDER BY line
	`, id).Scan(&lines)

	// ── STEP 2a: Create new draft header (copy of voided original) ───────────
	hdr := map[string]interface{}{
		"AD_Client_ID":           orig.ADClientID,
		"AD_Org_ID":              orig.ADOrgID,
		"M_Warehouse_ID":         orig.MWarehouseID,
		"C_DocType_ID":           orig.CDocTypeID,
		"MovementDate":           orig.MovementDate[:10],
		"MovementType":           orig.MovementType,
		"IsSOTrx":                orig.IsSOTrx == "Y",
		"C_BPartner_ID":          orig.CBPartnerID,
		"C_BPartner_Location_ID": orig.CBPartnerLocationID,
	}
	if orig.DateAcct != "" {
		hdr["DateAcct"] = orig.DateAcct[:10]
	}
	if orig.Description != "" {
		hdr["Description"] = orig.Description
	}
	if orig.POReference != "" {
		hdr["POReference"] = orig.POReference
	}
	if orig.SalesRepID > 0 {
		hdr["SalesRep_ID"] = orig.SalesRepID
	}
	if orig.CProjectID > 0 {
		hdr["C_Project_ID"] = orig.CProjectID
	}
	if orig.COrderID > 0 {
		hdr["C_Order_ID"] = orig.COrderID
	}
	if orig.CCostCenterID > 0 {
		hdr["C_CostCenter_ID"] = orig.CCostCenterID
	}
	if orig.DateOrdered != "" && len(orig.DateOrdered) >= 10 {
		hdr["DateOrdered"] = orig.DateOrdered[:10]
	}

	newDocResp, err := s.idempiereClient.PostModel(token, "m_inout", hdr)
	if err != nil {
		return nil, fmt.Errorf("failed to create copy of receipt: %w", err)
	}
	newID := extractIntID(newDocResp, "id", "M_InOut_ID", "recordID")
	if newID == 0 {
		return nil, fmt.Errorf("failed to create copy of receipt: no ID returned from iDempiere")
	}

	// ── STEP 2b: Copy lines to the new document ───────────────────────────────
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
		if ln.CChargeID > 0 {
			lp["C_Charge_ID"] = ln.CChargeID
		}
		if ln.Description != "" {
			lp["Description"] = ln.Description
		}
		if ln.COrderLineID > 0 {
			lp["C_OrderLine_ID"] = ln.COrderLineID
		}
		if _, lerr := s.idempiereClient.PostModel(token, "m_inoutline", lp); lerr != nil {
			_ = s.idempiereClient.DeleteModel(token, "m_inout", newID)
			return nil, fmt.Errorf("failed to copy receipt lines: %w", lerr)
		}
	}

	// ── STEP 3: Swap DocumentNo ───────────────────────────────────────────────
	// iDempiere REST rejects DocumentNo updates on protected/auto fields,
	// so we swap directly in the database (same approach as the PHP portal).
	// voided original  → gets the new auto-generated number
	// new draft copy   → gets the original document number
	var newDocNo string
	s.db.DB.Raw(`SELECT documentno FROM m_inout WHERE m_inout_id = ?`, newID).Scan(&newDocNo)
	if orig.DocumentNo != "" && newDocNo != "" && newDocNo != orig.DocumentNo {
		s.db.DB.Exec(`UPDATE m_inout SET documentno = ? WHERE m_inout_id = ?`, newDocNo, id)
		s.db.DB.Exec(`UPDATE m_inout SET documentno = ? WHERE m_inout_id = ?`, orig.DocumentNo, newID)
	}

	return map[string]interface{}{
		"new_id":  newID,
		"message": "Receipt reversed successfully. A new draft document has been created.",
	}, nil
}

// extractIntID picks the first matching key from a map and returns it as int.
func extractIntID(m map[string]interface{}, keys ...string) int {
	for _, k := range keys {
		if v, ok := m[k]; ok {
			switch n := v.(type) {
			case float64:
				return int(n)
			case int:
				return n
			case int64:
				return int(n)
			}
		}
	}
	return 0
}

func (s *Service) CreateReceiptLine(token string, inoutID int, req CreateReceiptLineRequest) (map[string]interface{}, error) {
	if req.ProductID <= 0 || req.QtyEntered <= 0 {
		return nil, fmt.Errorf("product and positive quantity are required")
	}

	var hdr struct {
		OrgID       int `gorm:"column:ad_org_id"`
		WarehouseID int `gorm:"column:m_warehouse_id"`
	}
	_ = s.db.DB.Raw(`SELECT ad_org_id, m_warehouse_id FROM m_inout WHERE m_inout_id = ?`, inoutID).Scan(&hdr)

	locatorID := req.LocatorID
	if locatorID <= 0 && hdr.WarehouseID > 0 {
		locatorID = s.resolveDefaultLocator(hdr.WarehouseID)
	}
	uomID := req.UomID
	if uomID <= 0 {
		_ = s.db.DB.Raw(`SELECT c_uom_id FROM m_product WHERE m_product_id = ?`, req.ProductID).Scan(&uomID)
	}

	var maxLine int
	_ = s.db.DB.Raw(`SELECT COALESCE(MAX(line), 0) FROM m_inoutline WHERE m_inout_id = ?`, inoutID).Scan(&maxLine)

	payload := map[string]interface{}{
		"AD_Org_ID":    hdr.OrgID,
		"M_InOut_ID":   inoutID,
		"Line":         maxLine + 10,
		"M_Product_ID": req.ProductID,
		"QtyEntered":   req.QtyEntered,
		"MovementQty":  req.QtyEntered,
		"Description":  strings.TrimSpace(req.Description),
	}
	if uomID > 0 {
		payload["C_UOM_ID"] = uomID
	}
	if locatorID > 0 {
		payload["M_Locator_ID"] = locatorID
	}
	if req.OrderLineID != nil && *req.OrderLineID > 0 {
		payload["C_OrderLine_ID"] = *req.OrderLineID
	}

	return s.idempiereClient.PostModel(token, "m_inoutline", payload)
}

func (s *Service) UpdateReceiptLine(token string, lineID int, req UpdateReceiptLineRequest) (map[string]interface{}, error) {
	payload := map[string]interface{}{
		"Description": strings.TrimSpace(req.Description),
	}
	if req.ProductID > 0 {
		payload["M_Product_ID"] = req.ProductID
	}
	if req.UomID > 0 {
		payload["C_UOM_ID"] = req.UomID
	}
	if req.LocatorID > 0 {
		payload["M_Locator_ID"] = req.LocatorID
	}
	if req.OrderLineID != nil && *req.OrderLineID > 0 {
		payload["C_OrderLine_ID"] = *req.OrderLineID
	}
	if req.QtyEntered > 0 {
		payload["QtyEntered"] = req.QtyEntered
		payload["MovementQty"] = req.QtyEntered
	}

	return s.idempiereClient.PutModel(token, "m_inoutline", lineID, payload)
}

func (s *Service) DeleteReceiptLine(token string, lineID int) error {
	return s.idempiereClient.DeleteModel(token, "m_inoutline", lineID)
}

func (s *Service) CopyLinesFromPO(token string, inoutID int, req CopyFromPORequest) (int, error) {
	if req.OrderID <= 0 {
		return 0, fmt.Errorf("purchase order ID is required")
	}
	poLines, err := s.GetOpenPOLines(req.OrderID)
	if err != nil {
		return 0, err
	}

	hasFilter := len(req.SelectedLines) > 0 || len(req.OrderLineIDs) > 0
	selectedQtyMap := make(map[int]float64)
	selectedSet := make(map[int]bool)

	for _, id := range req.OrderLineIDs {
		if id > 0 {
			selectedSet[id] = true
		}
	}
	for _, sl := range req.SelectedLines {
		if sl.OrderLineID > 0 {
			selectedSet[sl.OrderLineID] = true
			if sl.QtyEntered > 0 {
				selectedQtyMap[sl.OrderLineID] = sl.QtyEntered
			}
		}
	}

	created := 0
	for _, pl := range poLines {
		if pl.ProductID <= 0 {
			continue
		}
		if hasFilter && !selectedSet[pl.OrderLineID] {
			continue
		}

		qtyToReceive := pl.QtyRemaining
		if customQty, ok := selectedQtyMap[pl.OrderLineID]; ok && customQty > 0 {
			qtyToReceive = customQty
		}
		if qtyToReceive <= 0 {
			continue
		}

		olID := pl.OrderLineID
		_, err := s.CreateReceiptLine(token, inoutID, CreateReceiptLineRequest{
			ProductID:   pl.ProductID,
			UomID:       pl.UomID,
			LocatorID:   req.LocatorID,
			OrderLineID: &olID,
			QtyEntered:  qtyToReceive,
			Description: pl.Description,
		})
		if err == nil {
			created++
		} else {
			log.Printf("[CopyLinesFromPO] Failed creating receipt line for orderLine=%d: %v", olID, err)
		}
	}
	return created, nil
}
