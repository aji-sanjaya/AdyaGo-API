package receipt

import (
	"archive/zip"
	"bytes"
	"encoding/base64"
	"fmt"
	"io"
	"log"
	"net/url"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

const (
	tableIDMInOut     = 319
	tableIDMInOutLine = 320
	tableIDChatEntry  = 877
)

func extractIDFromREST(res map[string]interface{}) int {
	if res == nil {
		return 0
	}
	for _, k := range []string{"id", "CM_Chat_ID", "CM_ChatEntry_ID", "M_InOut_ID", "M_InOutLine_ID"} {
		if v, ok := res[k]; ok {
			switch val := v.(type) {
			case float64:
				return int(val)
			case int:
				return val
			case string:
				if id, err := strconv.Atoi(val); err == nil {
					return id
				}
			}
		}
	}
	return 0
}

func (s *Service) GetReceiptCounts(inoutID int) (*ReceiptCounts, error) {
	counts := &ReceiptCounts{}

	_ = s.db.DB.Raw(`SELECT COUNT(*) FROM m_inoutline WHERE m_inout_id = ? AND isactive = 'Y'`, inoutID).Scan(&counts.Lines)

	_ = s.db.DB.Raw(`
		SELECT COUNT(DISTINCT o.c_order_id)
		FROM c_order o
		WHERE o.c_order_id IN (
			SELECT c_order_id FROM m_inout WHERE m_inout_id = ? AND c_order_id IS NOT NULL
			UNION
			SELECT ol.c_order_id
			FROM m_inoutline iol
			JOIN c_orderline ol ON ol.c_orderline_id = iol.c_orderline_id
			WHERE iol.m_inout_id = ? AND iol.isactive = 'Y'
		)
	`, inoutID, inoutID).Scan(&counts.Orders)

	if atts, err := s.GetAttachments(inoutID); err == nil {
		counts.Attachments = len(atts)
	}

	_ = s.db.DB.Raw(`
		SELECT COUNT(e.cm_chatentry_id)
		FROM cm_chatentry e
		JOIN cm_chat c ON c.cm_chat_id = e.cm_chat_id
		WHERE c.ad_table_id = ? AND c.record_id = ? AND e.isactive = 'Y' AND c.isactive = 'Y'
	`, tableIDMInOut, inoutID).Scan(&counts.Chats)

	_ = s.db.DB.Raw(`
		SELECT COUNT(*)
		FROM ad_changelog cl
		WHERE (
			(cl.ad_table_id = ? AND cl.record_id = ?)
			OR (cl.ad_table_id = ? AND cl.record_id IN (
				SELECT m_inoutline_id FROM m_inoutline WHERE m_inout_id = ?
			))
		)
	`, tableIDMInOut, inoutID, tableIDMInOutLine, inoutID).Scan(&counts.ChangeLogs)

	return counts, nil
}

func (s *Service) GetLinkedOrders(inoutID int) ([]LinkedOrderItem, error) {
	items := make([]LinkedOrderItem, 0)
	sql := `
		SELECT
			o.c_order_id,
			COALESCE(o.documentno, '') AS documentno,
			o.dateordered,
			o.datepromised,
			COALESCE(o.docstatus, 'DR') AS docstatus,
			COALESCE(org.name, '-') AS org_name,
			COALESCE(dt.name, '') AS doctype_name,
			COALESCE(bp.name, '-') AS vendor_name,
			COALESCE(w.name, '-') AS warehouse_name,
			COALESCE(cc.value || ' - ' || cc.name, cc.name, '') AS cost_center_name,
			COALESCE(cur.iso_code, 'IDR') AS currency_code,
			COALESCE(o.poreference, '') AS poreference,
			COALESCE(o.description, '') AS description,
			COALESCE(o.totallines, 0) AS totallines,
			COALESCE(o.grandtotal, 0) AS grandtotal,
			(
				SELECT COUNT(*)
				FROM m_inoutline iol
				JOIN c_orderline ol ON ol.c_orderline_id = iol.c_orderline_id
				WHERE iol.m_inout_id = ? AND iol.isactive = 'Y' AND ol.c_order_id = o.c_order_id
			) AS matched_lines
		FROM c_order o
		LEFT JOIN ad_org org ON org.ad_org_id = o.ad_org_id
		LEFT JOIN c_doctype dt ON dt.c_doctype_id = COALESCE(NULLIF(o.c_doctype_id, 0), o.c_doctypetarget_id)
		LEFT JOIN c_bpartner bp ON bp.c_bpartner_id = o.c_bpartner_id
		LEFT JOIN m_warehouse w ON w.m_warehouse_id = o.m_warehouse_id
		LEFT JOIN c_costcenter cc ON cc.c_costcenter_id = o.c_costcenter_id
		LEFT JOIN c_currency cur ON cur.c_currency_id = o.c_currency_id
		WHERE o.c_order_id IN (
			SELECT c_order_id FROM m_inout WHERE m_inout_id = ? AND c_order_id IS NOT NULL
			UNION
			SELECT ol.c_order_id
			FROM m_inoutline iol
			JOIN c_orderline ol ON ol.c_orderline_id = iol.c_orderline_id
			WHERE iol.m_inout_id = ? AND iol.isactive = 'Y'
		)
		ORDER BY o.dateordered DESC, o.c_order_id DESC
	`
	if err := s.db.DB.Raw(sql, inoutID, inoutID, inoutID).Scan(&items).Error; err != nil {
		return nil, fmt.Errorf("failed to fetch linked purchase orders: %w", err)
	}

	lineSQL := `
		SELECT
			ol.c_orderline_id,
			COALESCE(ol.line, 10) AS line,
			COALESCE(p.value, '') AS product_code,
			COALESCE(p.name, chg.name, '-') AS product_name,
			COALESCE(ol.description, '') AS description,
			COALESCE(u.uomsymbol, u.name, '') AS uom_name,
			COALESCE(u.stdprecision, 0) AS uom_precision,
			COALESCE(ol.qtyordered, 0) AS qtyordered,
			COALESCE(ol.qtydelivered, 0) AS qtydelivered,
			GREATEST(COALESCE(ol.qtyordered, 0) - COALESCE(ol.qtydelivered, 0), 0) AS qty_remaining,
			COALESCE(gr.received_qty, 0) AS received_in_this_gr,
			gr.receipt_line_no,
			COALESCE(ol.priceactual, 0) AS priceactual,
			COALESCE(ol.linenetamt, 0) AS linenetamt
		FROM c_orderline ol
		LEFT JOIN m_product p ON p.m_product_id = ol.m_product_id
		LEFT JOIN c_charge chg ON chg.c_charge_id = ol.c_charge_id
		LEFT JOIN c_uom u ON u.c_uom_id = COALESCE(ol.c_uom_id, p.c_uom_id)
		LEFT JOIN LATERAL (
			SELECT
				SUM(COALESCE(iol.movementqty, iol.qtyentered, 0)) AS received_qty,
				MIN(iol.line) AS receipt_line_no
			FROM m_inoutline iol
			WHERE iol.m_inout_id = ?
			  AND iol.c_orderline_id = ol.c_orderline_id
			  AND iol.isactive = 'Y'
		) gr ON TRUE
		WHERE ol.c_order_id = ? AND ol.isactive = 'Y'
		ORDER BY ol.line ASC, ol.c_orderline_id ASC
	`

	for i := range items {
		lines := make([]LinkedOrderLineItem, 0)
		_ = s.db.DB.Raw(lineSQL, inoutID, items[i].OrderID).Scan(&lines)
		items[i].Lines = lines
	}

	return items, nil
}

func detectMimeAndFlags(fileName string) (string, bool, bool) {
	ext := strings.ToLower(filepath.Ext(fileName))
	switch ext {
	case ".pdf":
		return "application/pdf", true, false
	case ".jpg", ".jpeg":
		return "image/jpeg", false, true
	case ".png":
		return "image/png", false, true
	case ".webp":
		return "image/webp", false, true
	case ".gif":
		return "image/gif", false, true
	default:
		return "application/octet-stream", false, false
	}
}

func (s *Service) GetAttachments(inoutID int) ([]AttachmentItem, error) {
	var rows []struct {
		AttachmentID int    `gorm:"column:ad_attachment_id"`
		BinaryData   []byte `gorm:"column:binarydata"`
		Created      string `gorm:"column:created"`
	}
	err := s.db.DB.Raw(`
		SELECT ad_attachment_id, binarydata, TO_CHAR(created, 'YYYY-MM-DD HH24:MI:SS') AS created
		FROM ad_attachment
		WHERE ad_table_id = ? AND record_id = ? AND isactive = 'Y'
		ORDER BY ad_attachment_id DESC
	`, tableIDMInOut, inoutID).Scan(&rows).Error
	if err != nil {
		return nil, fmt.Errorf("failed to query attachments: %w", err)
	}

	items := make([]AttachmentItem, 0)
	for _, r := range rows {
		if len(r.BinaryData) == 0 {
			continue
		}
		zr, err := zip.NewReader(bytes.NewReader(r.BinaryData), int64(len(r.BinaryData)))
		if err != nil {
			continue
		}
		for _, f := range zr.File {
			mime, isPDF, isImg := detectMimeAndFlags(f.Name)
			items = append(items, AttachmentItem{
				AttachmentID: r.AttachmentID,
				RecordID:     inoutID,
				FileName:     f.Name,
				FileSize:     int64(f.UncompressedSize64),
				MimeType:     mime,
				IsPDF:        isPDF,
				IsImage:      isImg,
				CreatedAt:    r.Created,
			})
		}
	}
	return items, nil
}

func (s *Service) DownloadAttachment(inoutID int, fileName string) ([]byte, string, error) {
	var rows []struct {
		BinaryData []byte `gorm:"column:binarydata"`
	}
	err := s.db.DB.Raw(`
		SELECT binarydata
		FROM ad_attachment
		WHERE ad_table_id = ? AND record_id = ? AND isactive = 'Y'
		ORDER BY ad_attachment_id DESC
	`, tableIDMInOut, inoutID).Scan(&rows).Error
	if err != nil {
		return nil, "", err
	}

	for _, r := range rows {
		if len(r.BinaryData) == 0 {
			continue
		}
		zr, err := zip.NewReader(bytes.NewReader(r.BinaryData), int64(len(r.BinaryData)))
		if err != nil {
			continue
		}
		for _, f := range zr.File {
			if f.Name == fileName || strings.EqualFold(f.Name, fileName) {
				rc, err := f.Open()
				if err != nil {
					return nil, "", err
				}
				defer rc.Close()
				data, err := io.ReadAll(rc)
				if err != nil {
					return nil, "", err
				}
				mime, _, _ := detectMimeAndFlags(fileName)
				return data, mime, nil
			}
		}
	}
	return nil, "", fmt.Errorf("attachment not found: %s", fileName)
}

func (s *Service) UploadAttachment(token string, inoutID int, fileName string, fileBytes []byte) (map[string]interface{}, error) {
	payload := map[string]interface{}{
		"name": fileName,
		"data": base64.StdEncoding.EncodeToString(fileBytes),
	}
	endpoint := fmt.Sprintf("m_inout/%d/attachments", inoutID)
	res, err := s.idempiereClient.PostModel(token, endpoint, payload)
	if err != nil {
		return nil, fmt.Errorf("failed to upload attachment via API Engine: %w", err)
	}
	return res, nil
}

func (s *Service) DeleteAttachment(token string, inoutID int, fileName string) error {
	encodedName := url.PathEscape(fileName)
	endpoint := fmt.Sprintf("models/m_inout/%d/attachments/%s", inoutID, encodedName)
	if err := s.idempiereClient.DeleteEndpoint(token, endpoint); err != nil {
		return fmt.Errorf("failed to delete attachment via API Engine: %w", err)
	}
	return nil
}

func (s *Service) GetChat(inoutID int) ([]ChatEntryItem, error) {
	var chatID int
	_ = s.db.DB.Raw("SELECT cm_chat_id FROM cm_chat WHERE ad_table_id = ? AND record_id = ? AND isactive = 'Y' LIMIT 1", tableIDMInOut, inoutID).Scan(&chatID)
	if chatID == 0 {
		return []ChatEntryItem{}, nil
	}

	var entries []ChatEntryItem
	err := s.db.DB.Raw(`
		SELECT
			e.cm_chatentry_id,
			e.cm_chat_id,
			TO_CHAR(e.created, 'YYYY-MM-DD"T"HH24:MI:SS') AS created,
			e.createdby,
			e.characterdata,
			COALESCE(u.name, '') AS user_name,
			COALESCE(u.description, '') AS user_description
		FROM cm_chatentry e
		LEFT JOIN ad_user u ON u.ad_user_id = e.createdby
		WHERE e.cm_chat_id = ? AND e.isactive = 'Y'
		ORDER BY e.created ASC, e.cm_chatentry_id ASC
	`, chatID).Scan(&entries).Error
	if err != nil {
		return nil, fmt.Errorf("failed to fetch chat entries: %w", err)
	}
	if len(entries) == 0 {
		return []ChatEntryItem{}, nil
	}

	entryIDs := make([]int, len(entries))
	entryMap := make(map[int]int)
	for i, e := range entries {
		entryIDs[i] = e.ID
		entryMap[e.ID] = i
		entries[i].Attachments = []ChatAttachmentItem{}
	}

	var atts []struct {
		RecordID   int    `gorm:"column:record_id"`
		BinaryData []byte `gorm:"column:binarydata"`
	}
	if err := s.db.DB.Raw("SELECT record_id, binarydata FROM ad_attachment WHERE ad_table_id = ? AND record_id IN (?) AND isactive = 'Y'", tableIDChatEntry, entryIDs).Scan(&atts).Error; err == nil {
		for _, a := range atts {
			if len(a.BinaryData) == 0 {
				continue
			}
			idx, ok := entryMap[a.RecordID]
			if !ok {
				continue
			}
			zr, err := zip.NewReader(bytes.NewReader(a.BinaryData), int64(len(a.BinaryData)))
			if err != nil {
				continue
			}
			for _, f := range zr.File {
				mime, _, _ := detectMimeAndFlags(f.Name)
				entries[idx].Attachments = append(entries[idx].Attachments, ChatAttachmentItem{
					Name:     f.Name,
					Size:     int64(f.UncompressedSize64),
					MimeType: mime,
					URL:      fmt.Sprintf("/api/v1/receipts/chat/attachments/%d/%s", a.RecordID, url.PathEscape(f.Name)),
				})
			}
		}
	}
	return entries, nil
}

func (s *Service) SendChatMessage(token string, inoutID, clientID, userID int, message string, fileBytes []byte, fileName string) error {
	var chatID int
	_ = s.db.DB.Raw("SELECT cm_chat_id FROM cm_chat WHERE ad_table_id = ? AND record_id = ? AND isactive = 'Y' LIMIT 1", tableIDMInOut, inoutID).Scan(&chatID)

	if chatID == 0 {
		var docNo string
		_ = s.db.DB.Raw("SELECT documentno FROM m_inout WHERE m_inout_id = ?", inoutID).Scan(&docNo)
		chatPayload := map[string]interface{}{
			"AD_Client_ID": clientID,
			"AD_Org_ID":    0,
			"AD_Table_ID":  tableIDMInOut,
			"Record_ID":    inoutID,
			"Description":  "Discussion for Material Receipt " + docNo,
		}
		res, err := s.idempiereClient.PostModel(token, "cm_chat", chatPayload)
		if err != nil {
			return fmt.Errorf("failed to create chat session: %w", err)
		}
		chatID = extractIDFromREST(res)
	}
	if chatID == 0 {
		return fmt.Errorf("unable to initialize chat session")
	}

	entryPayload := map[string]interface{}{
		"AD_Client_ID":  clientID,
		"AD_Org_ID":     0,
		"CM_Chat_ID":    chatID,
		"CharacterData": message,
		"ChatEntryType": "N",
	}
	entryRes, err := s.idempiereClient.PostModel(token, "cm_chatentry", entryPayload)
	if err != nil {
		return fmt.Errorf("failed to save chat message: %w", err)
	}

	if len(fileBytes) > 0 && fileName != "" {
		if entryID := extractIDFromREST(entryRes); entryID > 0 {
			attPayload := map[string]interface{}{
				"name": fileName,
				"data": base64.StdEncoding.EncodeToString(fileBytes),
			}
			endpoint := fmt.Sprintf("cm_chatentry/%d/attachments", entryID)
			if _, err := s.idempiereClient.PostModel(token, endpoint, attPayload); err != nil {
				log.Printf("[SendReceiptChatMessage] Warning: failed to upload chat attachment: %v", err)
			}
		}
	}
	return nil
}

func (s *Service) GetChatAttachmentContent(chatEntryID int, fileName string) ([]byte, string, error) {
	var atts []struct {
		BinaryData []byte `gorm:"column:binarydata"`
	}
	err := s.db.DB.Raw(`
		SELECT binarydata
		FROM ad_attachment
		WHERE ad_table_id = ? AND record_id = ? AND isactive = 'Y'
		ORDER BY ad_attachment_id DESC
	`, tableIDChatEntry, chatEntryID).Scan(&atts).Error
	if err != nil {
		return nil, "", err
	}

	for _, a := range atts {
		if len(a.BinaryData) == 0 {
			continue
		}
		zr, err := zip.NewReader(bytes.NewReader(a.BinaryData), int64(len(a.BinaryData)))
		if err != nil {
			continue
		}
		for _, f := range zr.File {
			if f.Name == fileName || strings.EqualFold(f.Name, fileName) {
				rc, err := f.Open()
				if err != nil {
					return nil, "", err
				}
				defer rc.Close()
				data, err := io.ReadAll(rc)
				if err != nil {
					return nil, "", err
				}
				mime, _, _ := detectMimeAndFlags(fileName)
				return data, mime, nil
			}
		}
	}
	return nil, "", fmt.Errorf("file not found: %s", fileName)
}

func (s *Service) GetChangeLogs(inoutID int) ([]map[string]interface{}, error) {
	var rows []struct {
		ADChangeLogID int    `gorm:"column:ad_changelog_id"`
		Created       string `gorm:"column:created"`
		UserName      string `gorm:"column:user_name"`
		ColumnName    string `gorm:"column:column_name"`
		OldValue      string `gorm:"column:old_value"`
		NewValue      string `gorm:"column:new_value"`
		TableName     string `gorm:"column:table_name"`
		RecordID      int    `gorm:"column:record_id"`
	}
	err := s.db.DB.Raw(`
		SELECT
			cl.ad_changelog_id,
			TO_CHAR(cl.created, 'YYYY-MM-DD HH24:MI:SS') AS created,
			COALESCE(u.name, 'System') AS user_name,
			COALESCE(c.columnname, '') AS column_name,
			COALESCE(cl.oldvalue, '') AS old_value,
			COALESCE(cl.newvalue, '') AS new_value,
			t.tablename AS table_name,
			cl.record_id
		FROM ad_changelog cl
		LEFT JOIN ad_column c ON c.ad_column_id = cl.ad_column_id
		LEFT JOIN ad_table t ON t.ad_table_id = cl.ad_table_id
		LEFT JOIN ad_user u ON u.ad_user_id = cl.createdby
		WHERE (
			(cl.ad_table_id = ? AND cl.record_id = ?)
			OR (cl.ad_table_id = ? AND cl.record_id IN (
				SELECT m_inoutline_id FROM m_inoutline WHERE m_inout_id = ?
			))
		)
		ORDER BY cl.created DESC
		LIMIT 100
	`, tableIDMInOut, inoutID, tableIDMInOutLine, inoutID).Scan(&rows).Error
	if err != nil {
		return nil, err
	}

	results := make([]map[string]interface{}, 0, len(rows))
	for _, r := range rows {
		results = append(results, map[string]interface{}{
			"ad_changelog_id": r.ADChangeLogID,
			"created":         r.Created,
			"user_name":       r.UserName,
			"column_name":     r.ColumnName,
			"old_value":       r.OldValue,
			"new_value":       r.NewValue,
			"table_name":      r.TableName,
			"record_id":       r.RecordID,
		})
	}
	return results, nil
}

// GetReceiptAuthorizers fetches workflow signature stages for a Material Receipt via standard iDempiere workflow (Process_InOut).
func (s *Service) GetReceiptAuthorizers(inoutID int) ([]ReceiptAuthorizerStatus, error) {
	if inoutID <= 0 {
		return []ReceiptAuthorizerStatus{}, nil
	}

	workflowSQL := `
		WITH RECURSIVE doc_workflow AS (
			SELECT
				p.AD_WF_Process_ID,
				COALESCE(p.AD_Workflow_ID, w_default.AD_Workflow_ID) AS AD_Workflow_ID,
				p.AD_Table_ID,
				io.M_InOut_ID AS Record_ID,
				p.WFState AS Process_WFState,
				p.Created
			FROM adempiere.M_InOut io
			LEFT JOIN LATERAL (
				SELECT w0.AD_Workflow_ID
				FROM adempiere.AD_Workflow w0
				WHERE (w0.Name = 'Process_InOut' OR w0.AD_Table_ID = 319)
				  AND w0.IsActive = 'Y'
				ORDER BY CASE WHEN w0.Name = 'Process_InOut' THEN 0 ELSE 1 END, w0.AD_Workflow_ID ASC
				LIMIT 1
			) w_default ON TRUE
			LEFT JOIN LATERAL (
				SELECT
					p1.AD_WF_Process_ID,
					p1.AD_Workflow_ID,
					p1.AD_Table_ID,
					p1.WFState,
					p1.Created
				FROM adempiere.AD_WF_Process p1
				JOIN adempiere.AD_Workflow w1
					ON w1.AD_Workflow_ID = p1.AD_Workflow_ID
				WHERE (w1.Name = 'Process_InOut' OR p1.AD_Table_ID = 319)
				  AND p1.Record_ID = io.M_InOut_ID
				ORDER BY p1.Created DESC
				LIMIT 1
			) p ON TRUE
			WHERE io.M_InOut_ID = ?
			LIMIT 1
		),

		workflow_route AS (
			SELECT
				w.AD_Workflow_ID,
				w.AD_WF_Node_ID AS Node_ID,
				1 AS Approval_Level,
				ARRAY[w.AD_WF_Node_ID]::numeric[] AS Node_Path,
				NULL::numeric AS Previous_Node_ID,
				NULL::numeric AS Transition_SeqNo
			FROM doc_workflow dw
			JOIN adempiere.AD_Workflow w
				ON w.AD_Workflow_ID = dw.AD_Workflow_ID

			UNION ALL

			SELECT
				r.AD_Workflow_ID,
				nn.AD_WF_Next_ID,
				r.Approval_Level + 1,
				r.Node_Path || nn.AD_WF_Next_ID,
				nn.AD_WF_Node_ID,
				nn.SeqNo
			FROM workflow_route r
			JOIN adempiere.AD_WF_NodeNext nn
				ON nn.AD_WF_Node_ID = r.Node_ID
			   AND nn.IsActive = 'Y'
			WHERE nn.AD_WF_Next_ID IS NOT NULL
			  AND NOT (nn.AD_WF_Next_ID = ANY(r.Node_Path))
		),

		workflow_route_unique AS (
			SELECT
				AD_Workflow_ID,
				Node_ID,
				Approval_Level,
				Node_Path,
				Previous_Node_ID,
				Transition_SeqNo
			FROM (
				SELECT
					r.*,
					ROW_NUMBER() OVER (
						PARTITION BY r.AD_Workflow_ID, r.Node_ID
						ORDER BY
							r.Approval_Level,
							r.Transition_SeqNo NULLS FIRST
					) AS rn
				FROM workflow_route r
			) x
			WHERE x.rn = 1
		),

		workflow_detail AS (
			SELECT
				r.*,
				n.Name AS Node_Name,
				n.Description AS Node_Description,
				n.Value AS Node_Value,
				n.Action AS Node_Action,
				COALESCE(
					NULLIF(n.AD_WF_Responsible_ID, 0),
					NULLIF(w.AD_WF_Responsible_ID, 0)
				) AS Responsible_ID
			FROM workflow_route_unique r
			JOIN adempiere.AD_WF_Node n
				ON n.AD_WF_Node_ID = r.Node_ID
			JOIN adempiere.AD_Workflow w
				ON w.AD_Workflow_ID = r.AD_Workflow_ID
		)

		SELECT
			dw.AD_WF_Process_ID AS workflow_process_id,
			dw.Record_ID AS document_id,
			wd.Approval_Level AS approval_level,
			wd.Transition_SeqNo AS transition_seqno,
			wd.Node_Name AS approval_step,
			wd.Node_Description AS node_description,
			wd.Node_Value AS node_value,
			ro.Name AS responsible_role,
			org.Name AS responsible_organization,
			role_users.Applicable_Users AS applicable_users,
			a.AD_WF_Activity_ID AS ad_wf_activity_id,
			COALESCE(
				assigned_users.Approver_Name,
				assigned_user.Name,
				'Not Assigned'
			) AS actual_approver,
			CASE
				WHEN lower(
					COALESCE(ar.Result_Info, '') || ' ' ||
					COALESCE(audit.Audit_Info, '')
				) ~ '(reject|rejected|deny|denied|declin)'
					THEN 'Rejected'
				WHEN lower(
					COALESCE(ar.Result_Info, '') || ' ' ||
					COALESCE(audit.Audit_Info, '')
				) ~ '(approve|approved)'
					THEN 'Approved'
				WHEN a.WFState = 'CC'
					THEN 'Completed - Verify Result'
				WHEN a.WFState = 'CA'
					THEN 'Aborted'
				WHEN a.WFState = 'OR'
					THEN 'In Progress'
				WHEN a.WFState = 'ON'
					THEN 'Not Started'
				WHEN a.WFState = 'OS'
					THEN 'Suspended'
				WHEN a.WFState = 'CT'
					THEN 'Terminated'
				WHEN a.AD_WF_Activity_ID IS NULL
					THEN 'Not Created'
				ELSE 'Unknown'
			END AS approval_status,
			CASE
				WHEN a.AD_WF_Activity_ID IS NULL THEN 'Pending'
				WHEN a.Processed <> 'Y' THEN 'Pending'
				WHEN a.WFState IN ('ON', 'OR', 'OS') THEN 'Pending'
				WHEN lower(COALESCE(ar.Result_Info, '')) ~ '(reject|rejected|deny|denied|declin)' THEN 'Reject'
				WHEN lower(COALESCE(ar.Result_Info, '')) ~ '(approve|approved)' THEN 'Approve'
				WHEN a.WFState = 'CC' THEN 'Approve'
				WHEN a.WFState = 'CA' THEN 'Reject'
				ELSE 'Pending'
			END AS approval_decision,
			COALESCE(
				audit.Decision_Date,
				ar.Result_Date,
				CASE WHEN a.Processed = 'Y' THEN a.Updated END
			) AS approval_date,
			COALESCE(
				audit.Action_User,
				assigned_user.Name
			) AS action_by,
			ar.Result_Info AS result_info,
			audit.Audit_Info AS audit_info
		FROM workflow_detail wd
		JOIN doc_workflow dw
			ON dw.AD_Workflow_ID = wd.AD_Workflow_ID
		LEFT JOIN adempiere.AD_WF_Responsible wr
			ON wr.AD_WF_Responsible_ID = wd.Responsible_ID
		LEFT JOIN adempiere.AD_Role ro
			ON ro.AD_Role_ID = wr.AD_Role_ID
		LEFT JOIN adempiere.AD_Org org
			ON org.AD_Org_ID = wr.AD_Org_ID
		LEFT JOIN LATERAL (
			SELECT
				STRING_AGG(DISTINCT u.Name, ', ' ORDER BY u.Name) AS Applicable_Users
			FROM adempiere.AD_User_Roles ur
			JOIN adempiere.AD_User u ON u.AD_User_ID = ur.AD_User_ID
			WHERE ur.AD_Role_ID = wr.AD_Role_ID
			  AND ur.IsActive = 'Y'
			  AND u.IsActive = 'Y'
		) role_users ON TRUE
		LEFT JOIN LATERAL (
			SELECT a1.*
			FROM adempiere.AD_WF_Activity a1
			WHERE a1.AD_WF_Process_ID = dw.AD_WF_Process_ID
			  AND a1.AD_WF_Node_ID = wd.Node_ID
			ORDER BY a1.Created DESC, a1.AD_WF_Activity_ID DESC
			LIMIT 1
		) a ON TRUE
		LEFT JOIN LATERAL (
			SELECT
				STRING_AGG(DISTINCT u.Name, ', ' ORDER BY u.Name) AS Approver_Name
			FROM adempiere.AD_WF_ActivityApprover ap
			JOIN adempiere.AD_User u ON u.AD_User_ID = ap.AD_User_ID
			WHERE ap.AD_WF_Activity_ID = a.AD_WF_Activity_ID
			  AND ap.IsActive = 'Y'
			  AND u.IsActive = 'Y'
		) assigned_users ON TRUE
		LEFT JOIN adempiere.AD_User assigned_user
			ON assigned_user.AD_User_ID = a.AD_User_ID
		LEFT JOIN LATERAL (
			SELECT
				STRING_AGG(CONCAT(r.AttributeName, ' = ', r.AttributeValue), '; ') AS Result_Info,
				MAX(r.Created) AS Result_Date
			FROM adempiere.AD_WF_ActivityResult r
			WHERE r.AD_WF_Activity_ID = a.AD_WF_Activity_ID
			  AND r.IsActive = 'Y'
		) ar ON TRUE
		LEFT JOIN LATERAL (
			SELECT
				MAX(e.Created) FILTER (WHERE e.WFState IN ('CC', 'CA')) AS Decision_Date,
				STRING_AGG(
					DISTINCT CONCAT_WS(' ', e.Description, e.TextMsg, e.AttributeName, e.NewValue),
					'; '
				) AS Audit_Info,
				(
					SELECT u2.Name
					FROM adempiere.AD_WF_EventAudit e2
					JOIN adempiere.AD_User u2 ON u2.AD_User_ID = e2.AD_User_ID
					WHERE e2.AD_WF_Process_ID = a.AD_WF_Process_ID
					  AND e2.AD_WF_Node_ID = a.AD_WF_Node_ID
					  AND e2.WFState IN ('CC', 'CA')
					ORDER BY e2.Created DESC
					LIMIT 1
				) AS Action_User
			FROM adempiere.AD_WF_EventAudit e
			WHERE e.AD_WF_Process_ID = a.AD_WF_Process_ID
			  AND e.AD_WF_Node_ID = a.AD_WF_Node_ID
		) audit ON TRUE
		WHERE (wd.Transition_SeqNo = 11 OR wd.Node_Action = 'C')
		  AND role_users.Applicable_Users IS NOT NULL
		ORDER BY
			wd.Approval_Level,
			wd.Transition_SeqNo NULLS FIRST;
	`

	type workflowRow struct {
		WorkflowProcessID       *int64     `gorm:"column:workflow_process_id"`
		DocumentID              int64      `gorm:"column:document_id"`
		ApprovalLevel           int        `gorm:"column:approval_level"`
		TransitionSeqNo         *int64     `gorm:"column:transition_seqno"`
		ApprovalStep            string     `gorm:"column:approval_step"`
		NodeDescription         string     `gorm:"column:node_description"`
		NodeValue               string     `gorm:"column:node_value"`
		ResponsibleRole         string     `gorm:"column:responsible_role"`
		ResponsibleOrganization string     `gorm:"column:responsible_organization"`
		ApplicableUsers         string     `gorm:"column:applicable_users"`
		ADWFActivityID          *int64     `gorm:"column:ad_wf_activity_id"`
		ActualApprover          string     `gorm:"column:actual_approver"`
		ApprovalStatus          string     `gorm:"column:approval_status"`
		ApprovalDecision        string     `gorm:"column:approval_decision"`
		ApprovalDate            *time.Time `gorm:"column:approval_date"`
		ActionBy                string     `gorm:"column:action_by"`
		ResultInfo              string     `gorm:"column:result_info"`
		AuditInfo               string     `gorm:"column:audit_info"`
	}

	var rows []workflowRow
	if err := s.db.DB.Raw(workflowSQL, inoutID).Scan(&rows).Error; err != nil {
		log.Printf("[ReceiptWorkflowAuthorizer] Error querying workflow authorizers for receipt %d: %v", inoutID, err)
		return nil, fmt.Errorf("failed to fetch receipt workflow authorizers: %w", err)
	}

	list := make([]ReceiptAuthorizerStatus, 0, len(rows))
	for i, r := range rows {
		funcName := strings.TrimSpace(r.NodeDescription)
		if funcName == "" {
			if i == 0 {
				funcName = "Checked By"
			} else {
				funcName = "Approved By"
			}
		}

		docStatus := "IP"
		statusLabel := "In Progress"
		dec := strings.ToUpper(strings.TrimSpace(r.ApprovalDecision))
		if dec == "APPROVE" {
			docStatus = "AP"
			statusLabel = "Approved"
		} else if dec == "REJECT" {
			docStatus = "RE"
			statusLabel = "Rejected"
		} else if r.ApprovalStatus == "Approved" && r.ApprovalDate != nil {
			docStatus = "AP"
			statusLabel = "Approved"
		}

		var approverName string
		if docStatus == "AP" && strings.TrimSpace(r.ActionBy) != "" {
			approverName = strings.TrimSpace(r.ActionBy)
		} else if docStatus == "AP" && strings.TrimSpace(r.ActualApprover) != "" && strings.ToLower(strings.TrimSpace(r.ActualApprover)) != "not assigned" {
			approverName = strings.TrimSpace(r.ActualApprover)
		} else if strings.TrimSpace(r.ResponsibleRole) != "" {
			approverName = strings.TrimSpace(r.ResponsibleRole)
		} else {
			approverName = "Authorized User"
		}

		desc := r.AuditInfo
		if desc == "" {
			desc = r.ResultInfo
		}

		var rowID int64
		if r.ADWFActivityID != nil && *r.ADWFActivityID > 0 {
			rowID = *r.ADWFActivityID
		} else {
			rowID = int64(i + 1)
		}

		list = append(list, ReceiptAuthorizerStatus{
			ID:               rowID,
			InOutID:          int64(inoutID),
			Sequence:         float64((i + 1) * 10),
			Name:             funcName,
			NodeDescription:  r.NodeDescription,
			DocStatus:        docStatus,
			StatusLabel:      statusLabel,
			ApprovalDecision: r.ApprovalDecision,
			ApprovedDecision: r.ApprovalDecision,
			Description:      desc,
			UserName:         approverName,
			UserDescription:  r.ResponsibleRole,
			ResponsibleRole:  r.ResponsibleRole,
			ApplicableUsers:  r.ApplicableUsers,
			ActionBy:         r.ActionBy,
			ActualApprover:   r.ActualApprover,
			Updated:          r.ApprovalDate,
		})
	}

	return list, nil
}

func (s *Service) GetJournals(inoutID int) ([]JournalItem, error) {
	items := make([]JournalItem, 0)
	err := s.db.DB.Raw(`
		SELECT
			fa.fact_acct_id,
			COALESCE(ev.value, '') AS account_value,
			COALESCE(ev.name, '') AS account_name,
			COALESCE(fa.description, '') AS description,
			COALESCE(fa.amtsourcedr, 0) AS amt_source_dr,
			COALESCE(fa.amtsourcecr, 0) AS amt_source_cr,
			COALESCE(fa.amtacctdr, 0) AS amt_acct_dr,
			COALESCE(fa.amtacctcr, 0) AS amt_acct_cr
		FROM fact_acct fa
		JOIN c_elementvalue ev ON ev.c_elementvalue_id = fa.account_id
		WHERE fa.ad_table_id = 319 AND fa.record_id = ?
		ORDER BY fa.fact_acct_id ASC
	`, inoutID).Scan(&items).Error
	if err != nil {
		return items, err
	}
	return items, nil
}

func (s *Service) RepostReceipt(token string, clientID, inoutID int) error {
	var dateAcct string
	_ = s.db.DB.Raw(`SELECT COALESCE(TO_CHAR(dateacct, 'YYYY-MM-DD'), TO_CHAR(movementdate, 'YYYY-MM-DD'), '') FROM m_inout WHERE m_inout_id = ?`, inoutID).Scan(&dateAcct)

	payload := map[string]interface{}{
		"AD_Client_ID":  clientID,
		"AD_Table_ID":   319,
		"DeletePosting": true,
	}
	if dateAcct != "" {
		payload["DateAcct"] = dateAcct
		payload["DateAcct_To"] = dateAcct
	}
	_, err := s.idempiereClient.PostProcess(token, "fact_acct_reset", payload)
	if err != nil {
		return fmt.Errorf("failed to re-post Material Receipt: %w", err)
	}
	return nil
}
