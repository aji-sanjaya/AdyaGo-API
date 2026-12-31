package approvalpr

import (
	"database/sql"
	"fmt"
	"math"
	"strings"
	"time"

	"factoryhub-go/internal/database"
	"factoryhub-go/internal/idempiere"
)

const tableIDRequisition = 702

type Service struct {
	db              *database.DBInstance
	idempiereClient *idempiere.Client
}

func NewService(db *database.DBInstance, idempiereClient *idempiere.Client) *Service {
	return &Service{db: db, idempiereClient: idempiereClient}
}

func (s *Service) sqlDB() *sql.DB {
	db, _ := s.db.DB.DB()
	return db
}

func (s *Service) GetOptions(clientID int64) (*OptionsResponse, error) {
	if clientID <= 0 {
		clientID = 1000000
	}
	opts := &OptionsResponse{
		Suppliers:   make([]OptionItem, 0),
		CostCenters: make([]OptionItem, 0),
	}

	if rows, err := s.sqlDB().Query(`
		SELECT c_bpartner_id, COALESCE(name, '')
		FROM c_bpartner
		WHERE isactive = 'Y' AND isvendor = 'Y' AND ad_client_id = $1
		ORDER BY name ASC
		LIMIT 1500
	`, clientID); err == nil {
		defer rows.Close()
		for rows.Next() {
			var it OptionItem
			if rows.Scan(&it.ID, &it.Text) == nil {
				opts.Suppliers = append(opts.Suppliers, it)
			}
		}
	}

	if rows, err := s.sqlDB().Query(`
		SELECT c_costcenter_id, COALESCE(name, '')
		FROM c_costcenter
		WHERE isactive = 'Y' AND ad_client_id = $1
		ORDER BY name ASC
	`, clientID); err == nil {
		defer rows.Close()
		for rows.Next() {
			var it OptionItem
			if rows.Scan(&it.ID, &it.Text) == nil {
				opts.CostCenters = append(opts.CostCenters, it)
			}
		}
	}

	return opts, nil
}

const anyPendingWorkflowSQL = `(r.docstatus NOT IN ('CO', 'CL', 'VO', 'RE') AND (r.docstatus = 'IP' OR EXISTS (
	SELECT 1
	FROM ad_wf_process p
	INNER JOIN ad_wf_activity a ON a.ad_wf_process_id = p.ad_wf_process_id
	WHERE p.record_id = r.m_requisition_id
	  AND p.ad_table_id = 702
	  AND a.wfstate IN ('ON', 'OR', 'OS')
	  AND COALESCE(a.processed, 'N') <> 'Y'
	  AND a.isactive = 'Y'
)))`

const myApprovalExistsSQL = `(r.docstatus NOT IN ('CO', 'CL', 'VO', 'RE') AND EXISTS (
	SELECT 1
	FROM ad_wf_process p
	INNER JOIN ad_wf_activity a ON a.ad_wf_process_id = p.ad_wf_process_id
	LEFT JOIN ad_wf_responsible wr ON wr.ad_wf_responsible_id = a.ad_wf_responsible_id
	WHERE p.record_id = r.m_requisition_id
	  AND p.ad_table_id = 702
	  AND a.wfstate IN ('ON', 'OR', 'OS')
	  AND COALESCE(a.processed, 'N') <> 'Y'
	  AND a.isactive = 'Y'
	  AND (
		wr.ad_role_id = $2
		OR (wr.ad_role_id IS NULL AND (a.ad_user_id = $3 OR wr.ad_user_id = $3))
	  )
))`

func (s *Service) List(
	clientID, roleID, userID int64,
	status, search string,
	supplierID, costCenterID int64,
	page, perPage int,
) (*ListResponse, error) {
	if clientID <= 0 {
		clientID = 1000000
	}
	if page < 1 {
		page = 1
	}
	if perPage < 1 || perPage > 200 {
		perPage = 25
	}

	// Current Month Stats
	now := time.Now()
	startOfMonth := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, now.Location()).Format("2006-01-02")
	endOfMonth := time.Date(now.Year(), now.Month()+1, 0, 0, 0, 0, 0, now.Location()).Format("2006-01-02")

	var stats Stats
	statsSQL := fmt.Sprintf(`
		SELECT
			COUNT(*) FILTER (WHERE %s),
			COUNT(*) FILTER (WHERE r.datedoc::date BETWEEN $4::date AND $5::date AND r.docstatus IN ('CO', 'CL')),
			COUNT(*) FILTER (WHERE r.datedoc::date BETWEEN $4::date AND $5::date AND r.docstatus IN ('VO', 'RE', 'NA')),
			COUNT(*) FILTER (WHERE r.datedoc::date BETWEEN $4::date AND $5::date),
			COUNT(*) FILTER (WHERE %s)
		FROM m_requisition r
		WHERE r.ad_client_id = $1
		  AND r.docstatus <> 'DR'
	`, anyPendingWorkflowSQL, myApprovalExistsSQL)
	_ = s.sqlDB().QueryRow(statsSQL, clientID, roleID, userID, startOfMonth, endOfMonth).Scan(
		&stats.Pending, &stats.Approved, &stats.Rejected, &stats.All, &stats.MyApproval,
	)

	args := []any{clientID, roleID, userID}
	argIdx := 4
	var where []string

	q := strings.TrimSpace(search)

	switch strings.ToLower(strings.TrimSpace(status)) {
	case "pending", "ip":
		if q == "" {
			where = append(where, fmt.Sprintf("AND %s", anyPendingWorkflowSQL))
		}
	case "approved", "co":
		where = append(where, "AND r.docstatus IN ('CO', 'CL')")
	case "rejected", "vo":
		where = append(where, "AND r.docstatus IN ('VO', 'RE', 'NA')")
	case "my_approval":
		where = append(where, fmt.Sprintf("AND %s", myApprovalExistsSQL))
	}

	if q != "" {
		where = append(where, fmt.Sprintf(`AND (
			r.documentno ILIKE $%d OR
			COALESCE(r.description, '') ILIKE $%d OR
			EXISTS (
				SELECT 1 FROM m_requisitionline rls
				INNER JOIN c_bpartner cbs ON cbs.c_bpartner_id = rls.c_bpartner_id
				WHERE rls.m_requisition_id = r.m_requisition_id AND cbs.name ILIKE $%d
			)
		)`, argIdx, argIdx, argIdx))
		args = append(args, "%"+q+"%")
		argIdx++
	}

	if supplierID > 0 {
		where = append(where, fmt.Sprintf(`AND EXISTS (
			SELECT 1 FROM m_requisitionline rlf
			WHERE rlf.m_requisition_id = r.m_requisition_id AND rlf.c_bpartner_id = $%d
		)`, argIdx))
		args = append(args, supplierID)
		argIdx++
	}

	if costCenterID > 0 {
		where = append(where, fmt.Sprintf("AND r.c_costcenter_id = $%d", argIdx))
		args = append(args, costCenterID)
		argIdx++
	}

	whereSQL := strings.Join(where, " ")

	var total int
	countSQL := fmt.Sprintf(`
		SELECT COUNT(*)
		FROM m_requisition r
		WHERE r.ad_client_id = $1
		  AND ($2::bigint IS NOT NULL OR $3::bigint IS NOT NULL)
		  AND r.docstatus <> 'DR'
		  %s
	`, whereSQL)
	if err := s.sqlDB().QueryRow(countSQL, args...).Scan(&total); err != nil {
		return nil, err
	}

	totalPages := int(math.Ceil(float64(total) / float64(perPage)))
	if totalPages < 1 {
		totalPages = 1
	}
	if page > totalPages {
		page = totalPages
	}
	offset := (page - 1) * perPage

	listArgs := append(args, perPage, offset)
	listSQL := fmt.Sprintf(`
		SELECT
			r.m_requisition_id,
			COALESCE(r.documentno, ''),
			COALESCE(TO_CHAR(r.datedoc, 'YYYY-MM-DD'), ''),
			COALESCE(TO_CHAR(r.daterequired, 'YYYY-MM-DD'), ''),
			COALESCE(r.docstatus, ''),
			COALESCE(r.description, ''),
			COALESCE(r.totallines, 0),
			COALESCE(cc.name, ''),
			COALESCE(w.name, ''),
			COALESCE(u.name, ''),
			COALESCE((
				SELECT cb.name
				FROM m_requisitionline rl
				INNER JOIN c_bpartner cb ON cb.c_bpartner_id = rl.c_bpartner_id
				WHERE rl.m_requisition_id = r.m_requisition_id AND rl.isactive = 'Y'
				LIMIT 1
			), ''),
			%s AS is_my_approval
		FROM m_requisition r
		LEFT JOIN c_costcenter cc ON cc.c_costcenter_id = r.c_costcenter_id
		LEFT JOIN m_warehouse w ON w.m_warehouse_id = r.m_warehouse_id
		LEFT JOIN ad_user u ON u.ad_user_id = r.ad_user_id
		WHERE r.ad_client_id = $1
		  AND r.docstatus <> 'DR'
		  %s
		ORDER BY is_my_approval DESC, r.datedoc DESC, r.m_requisition_id DESC
		LIMIT $%d OFFSET $%d
	`, myApprovalExistsSQL, whereSQL, argIdx, argIdx+1)

	rows, err := s.sqlDB().Query(listSQL, listArgs...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := make([]ApprovalPrRow, 0)
	for rows.Next() {
		var it ApprovalPrRow
		if err := rows.Scan(
			&it.ID, &it.DocumentNo, &it.DateDoc, &it.DateRequired,
			&it.DocStatus, &it.Description, &it.TotalLines,
			&it.CostCenterName, &it.WarehouseName, &it.RequesterName,
			&it.BPartnerName, &it.IsMyApproval,
		); err != nil {
			return nil, err
		}
		items = append(items, it)
	}

	return &ListResponse{
		Stats:      stats,
		Data:       items,
		Total:      total,
		Page:       page,
		PerPage:    perPage,
		TotalPages: totalPages,
	}, nil
}

func (s *Service) GetDetail(clientID, roleID, userID, reqID int64) (*DetailResponse, error) {
	if clientID <= 0 {
		clientID = 1000000
	}

	var hdr ApprovalPrRow
	hdrSQL := fmt.Sprintf(`
		SELECT
			r.m_requisition_id,
			COALESCE(r.documentno, ''),
			COALESCE(TO_CHAR(r.datedoc, 'YYYY-MM-DD'), ''),
			COALESCE(TO_CHAR(r.daterequired, 'YYYY-MM-DD'), ''),
			COALESCE(r.docstatus, ''),
			COALESCE(r.description, ''),
			COALESCE(r.totallines, 0),
			COALESCE(cc.name, ''),
			COALESCE(w.name, ''),
			COALESCE(u.name, ''),
			COALESCE((
				SELECT cb.name
				FROM m_requisitionline rl
				INNER JOIN c_bpartner cb ON cb.c_bpartner_id = rl.c_bpartner_id
				WHERE rl.m_requisition_id = r.m_requisition_id AND rl.isactive = 'Y'
				LIMIT 1
			), ''),
			%s AS is_my_approval
		FROM m_requisition r
		LEFT JOIN c_costcenter cc ON cc.c_costcenter_id = r.c_costcenter_id
		LEFT JOIN m_warehouse w ON w.m_warehouse_id = r.m_warehouse_id
		LEFT JOIN ad_user u ON u.ad_user_id = r.ad_user_id
		WHERE r.m_requisition_id = $4 AND r.ad_client_id = $1
	`, myApprovalExistsSQL)

	if err := s.sqlDB().QueryRow(hdrSQL, clientID, roleID, userID, reqID).Scan(
		&hdr.ID, &hdr.DocumentNo, &hdr.DateDoc, &hdr.DateRequired,
		&hdr.DocStatus, &hdr.Description, &hdr.TotalLines,
		&hdr.CostCenterName, &hdr.WarehouseName, &hdr.RequesterName,
		&hdr.BPartnerName, &hdr.IsMyApproval,
	); err != nil {
		return nil, err
	}

	rows, err := s.sqlDB().Query(`
		SELECT
			rl.m_requisitionline_id,
			COALESCE(rl.line, 0),
			COALESCE(p.value, ''),
			COALESCE(p.name, ''),
			COALESCE(rl.description, ''),
			COALESCE(bp.name, ''),
			COALESCE(rl.qty, 0),
			COALESCE(u.uomsymbol, ''),
			COALESCE(rl.priceactual, 0),
			COALESCE(rl.linenetamt, 0)
		FROM m_requisitionline rl
		LEFT JOIN m_product p ON p.m_product_id = rl.m_product_id
		LEFT JOIN c_bpartner bp ON bp.c_bpartner_id = rl.c_bpartner_id
		LEFT JOIN c_uom u ON u.c_uom_id = rl.c_uom_id
		WHERE rl.m_requisition_id = $1 AND rl.isactive = 'Y'
		ORDER BY rl.line ASC, rl.m_requisitionline_id ASC
	`, reqID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	lines := make([]PrLine, 0)
	for rows.Next() {
		var l PrLine
		if rows.Scan(
			&l.ID, &l.Line, &l.ProductValue, &l.ProductName,
			&l.Description, &l.SupplierName, &l.Qty, &l.UoMName,
			&l.PriceActual, &l.LineNetAmt,
		) == nil {
			lines = append(lines, l)
		}
	}

	return &DetailResponse{Header: hdr, Lines: lines}, nil
}

func (s *Service) Process(token string, roleID, userID, reqID int64, action, comment string) error {
	act := strings.ToUpper(strings.TrimSpace(action))
	if act != "APPROVE" && act != "REJECT" {
		return fmt.Errorf("invalid action: must be APPROVE or REJECT")
	}

	var activityID int64
	err := s.sqlDB().QueryRow(`
		SELECT a.ad_wf_activity_id
		FROM ad_wf_process p
		INNER JOIN ad_wf_activity a ON a.ad_wf_process_id = p.ad_wf_process_id
		LEFT JOIN ad_wf_responsible wr ON wr.ad_wf_responsible_id = a.ad_wf_responsible_id
		WHERE p.record_id = $1
		  AND p.ad_table_id = $2
		  AND a.wfstate IN ('ON', 'OR', 'OS')
		  AND COALESCE(a.processed, 'N') <> 'Y'
		  AND a.isactive = 'Y'
		  AND (
			wr.ad_role_id = $3
			OR (wr.ad_role_id IS NULL AND (a.ad_user_id = $4 OR wr.ad_user_id = $4))
		  )
		ORDER BY a.ad_wf_activity_id DESC
		LIMIT 1
	`, reqID, tableIDRequisition, roleID, userID).Scan(&activityID)
	if err != nil || activityID <= 0 {
		return fmt.Errorf("no pending workflow approval activity found for your role on this requisition")
	}

	endpoint := fmt.Sprintf("workflow/approve/%d", activityID)
	if act == "REJECT" {
		endpoint = fmt.Sprintf("workflow/reject/%d", activityID)
	}

	payload := map[string]any{
		"comment": strings.TrimSpace(comment),
	}

	if _, err := s.idempiereClient.PutEndpoint(token, endpoint, payload); err != nil {
		return err
	}
	return nil
}
