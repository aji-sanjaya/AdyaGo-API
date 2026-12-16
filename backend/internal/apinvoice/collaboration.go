package apinvoice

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
)

const (
	tableIDCInvoice     = 318
	tableIDCInvoiceLine = 333
	tableIDChatEntry    = 877
)

func extractIDFromREST(res map[string]interface{}) int {
	if res == nil {
		return 0
	}
	for _, k := range []string{"id", "CM_Chat_ID", "CM_ChatEntry_ID", "C_Invoice_ID", "C_InvoiceLine_ID"} {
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

func (s *Service) GetInvoiceCounts(invoiceID int) (*InvoiceCounts, error) {
	counts := &InvoiceCounts{}

	_ = s.db.DB.Raw(`SELECT COUNT(*) FROM c_invoiceline WHERE c_invoice_id = ? AND isactive = 'Y'`, invoiceID).Scan(&counts.Lines)

	_ = s.db.DB.Raw(`
		SELECT COUNT(DISTINCT o.c_order_id)
		FROM c_order o
		WHERE o.c_order_id IN (
			SELECT c_order_id FROM c_invoice WHERE c_invoice_id = ? AND c_order_id IS NOT NULL
			UNION
			SELECT ol.c_order_id
			FROM c_invoiceline il
			LEFT JOIN m_inoutline iol ON iol.m_inoutline_id = il.m_inoutline_id
			JOIN c_orderline ol ON ol.c_orderline_id = COALESCE(il.c_orderline_id, iol.c_orderline_id)
			WHERE il.c_invoice_id = ? AND il.isactive = 'Y'
		)
	`, invoiceID, invoiceID).Scan(&counts.Orders)

	_ = s.db.DB.Raw(`
		SELECT COUNT(DISTINCT iol.m_inout_id)
		FROM c_invoiceline il
		JOIN m_inoutline iol ON iol.m_inoutline_id = il.m_inoutline_id
		WHERE il.c_invoice_id = ? AND il.isactive = 'Y'
	`, invoiceID).Scan(&counts.Receipts)

	_ = s.db.DB.Raw(`SELECT COUNT(*) FROM fact_acct WHERE ad_table_id = 318 AND record_id = ?`, invoiceID).Scan(&counts.Journals)

	if atts, err := s.GetAttachments(invoiceID); err == nil {
		counts.Attachments = len(atts)
	}

	_ = s.db.DB.Raw(`
		SELECT COUNT(e.cm_chatentry_id)
		FROM cm_chatentry e
		JOIN cm_chat c ON c.cm_chat_id = e.cm_chat_id
		WHERE c.ad_table_id = ? AND c.record_id = ? AND e.isactive = 'Y' AND c.isactive = 'Y'
	`, tableIDCInvoice, invoiceID).Scan(&counts.Chats)

	_ = s.db.DB.Raw(`
		SELECT COUNT(*)
		FROM ad_changelog cl
		WHERE (
			(cl.ad_table_id = ? AND cl.record_id = ?)
			OR (cl.ad_table_id = ? AND cl.record_id IN (
				SELECT c_invoiceline_id FROM c_invoiceline WHERE c_invoice_id = ?
			))
		)
	`, tableIDCInvoice, invoiceID, tableIDCInvoiceLine, invoiceID).Scan(&counts.ChangeLogs)

	return counts, nil
}

func (s *Service) GetLinkedOrders(invoiceID int) ([]LinkedOrderItem, error) {
	items := make([]LinkedOrderItem, 0)
	sql := `
		SELECT
			o.c_order_id,
			COALESCE(o.documentno, '') AS documentno,
			COALESCE(TO_CHAR(o.dateordered, 'YYYY-MM-DD'), '') AS dateordered,
			COALESCE(o.docstatus, 'DR') AS docstatus,
			COALESCE(org.name, '-') AS org_name,
			COALESCE(dt.name, '') AS doctype_name,
			COALESCE(bp.name, '-') AS vendor_name,
			COALESCE(w.name, '-') AS warehouse_name,
			COALESCE(cur.iso_code, 'IDR') AS currency_code,
			COALESCE(o.poreference, '') AS poreference,
			COALESCE(o.description, '') AS description,
			COALESCE(o.totallines, 0) AS totallines,
			COALESCE(o.grandtotal, 0) AS grandtotal,
			(
				SELECT COUNT(*)
				FROM c_invoiceline il
				LEFT JOIN m_inoutline iol ON iol.m_inoutline_id = il.m_inoutline_id
				JOIN c_orderline ol ON ol.c_orderline_id = COALESCE(il.c_orderline_id, iol.c_orderline_id)
				WHERE il.c_invoice_id = ? AND il.isactive = 'Y' AND ol.c_order_id = o.c_order_id
			) AS matched_lines
		FROM c_order o
		LEFT JOIN ad_org org ON org.ad_org_id = o.ad_org_id
		LEFT JOIN c_doctype dt ON dt.c_doctype_id = COALESCE(NULLIF(o.c_doctype_id, 0), o.c_doctypetarget_id)
		LEFT JOIN c_bpartner bp ON bp.c_bpartner_id = o.c_bpartner_id
		LEFT JOIN m_warehouse w ON w.m_warehouse_id = o.m_warehouse_id
		LEFT JOIN c_currency cur ON cur.c_currency_id = o.c_currency_id
		WHERE o.c_order_id IN (
			SELECT c_order_id FROM c_invoice WHERE c_invoice_id = ? AND c_order_id IS NOT NULL
			UNION
			SELECT ol.c_order_id
			FROM c_invoiceline il
			LEFT JOIN m_inoutline iol ON iol.m_inoutline_id = il.m_inoutline_id
			JOIN c_orderline ol ON ol.c_orderline_id = COALESCE(il.c_orderline_id, iol.c_orderline_id)
			WHERE il.c_invoice_id = ? AND il.isactive = 'Y'
		)
		ORDER BY o.dateordered DESC, o.c_order_id DESC
	`
	if err := s.db.DB.Raw(sql, invoiceID, invoiceID, invoiceID).Scan(&items).Error; err != nil {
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
			COALESCE(ol.qtyordered, 0) AS qtyordered,
			COALESCE(ol.qtyinvoiced, 0) AS qtyinvoiced,
			COALESCE(ap.invoiced_qty, 0) AS invoiced_in_this_ap,
			COALESCE(ol.priceactual, 0) AS priceactual,
			COALESCE(ol.linenetamt, 0) AS linenetamt
		FROM c_orderline ol
		LEFT JOIN m_product p ON p.m_product_id = ol.m_product_id
		LEFT JOIN c_charge chg ON chg.c_charge_id = ol.c_charge_id
		LEFT JOIN c_uom u ON u.c_uom_id = COALESCE(ol.c_uom_id, p.c_uom_id)
		LEFT JOIN LATERAL (
			SELECT SUM(COALESCE(il.qtyinvoiced, il.qtyentered, 0)) AS invoiced_qty
			FROM c_invoiceline il
			LEFT JOIN m_inoutline iol ON iol.m_inoutline_id = il.m_inoutline_id
			WHERE il.c_invoice_id = ?
			  AND COALESCE(il.c_orderline_id, iol.c_orderline_id) = ol.c_orderline_id
			  AND il.isactive = 'Y'
		) ap ON TRUE
		WHERE ol.c_order_id = ? AND ol.isactive = 'Y'
		ORDER BY ol.line ASC, ol.c_orderline_id ASC
	`

	for i := range items {
		lines := make([]LinkedOrderLineItem, 0)
		_ = s.db.DB.Raw(lineSQL, invoiceID, items[i].OrderID).Scan(&lines)
		items[i].Lines = lines
	}

	return items, nil
}

func (s *Service) GetLinkedReceipts(invoiceID int) ([]LinkedReceiptItem, error) {
	items := make([]LinkedReceiptItem, 0)
	sql := `
		SELECT
			io.m_inout_id,
			COALESCE(io.documentno, '') AS documentno,
			COALESCE(TO_CHAR(io.movementdate, 'YYYY-MM-DD'), '') AS movementdate,
			COALESCE(io.docstatus, 'DR') AS docstatus,
			COALESCE(w.name, '-') AS warehouse_name,
			COALESCE(bp.name, '-') AS vendor_name,
			COALESCE(io.poreference, '') AS poreference,
			COALESCE(io.description, '') AS description,
			(
				SELECT COUNT(*)
				FROM c_invoiceline il
				JOIN m_inoutline iol ON iol.m_inoutline_id = il.m_inoutline_id
				WHERE il.c_invoice_id = ? AND il.isactive = 'Y' AND iol.m_inout_id = io.m_inout_id
			) AS matched_lines
		FROM m_inout io
		LEFT JOIN m_warehouse w ON w.m_warehouse_id = io.m_warehouse_id
		LEFT JOIN c_bpartner bp ON bp.c_bpartner_id = io.c_bpartner_id
		WHERE io.m_inout_id IN (
			SELECT DISTINCT iol.m_inout_id
			FROM c_invoiceline il
			JOIN m_inoutline iol ON iol.m_inoutline_id = il.m_inoutline_id
			WHERE il.c_invoice_id = ? AND il.isactive = 'Y'
		)
		ORDER BY io.movementdate DESC, io.m_inout_id DESC
	`
	if err := s.db.DB.Raw(sql, invoiceID, invoiceID).Scan(&items).Error; err != nil {
		return nil, fmt.Errorf("failed to fetch linked material receipts: %w", err)
	}

	lineSQL := `
		SELECT
			iol.m_inoutline_id,
			COALESCE(iol.line, 10) AS line,
			COALESCE(p.value, '') AS product_code,
			COALESCE(p.name, chg.name, '-') AS product_name,
			COALESCE(u.uomsymbol, u.name, '') AS uom_name,
			COALESCE(u.stdprecision, 0) AS uom_precision,
			COALESCE(iol.movementqty, 0) AS movementqty,
			COALESCE(ap.invoiced_qty, 0) AS invoiced_in_this_ap
		FROM m_inoutline iol
		LEFT JOIN m_product p ON p.m_product_id = iol.m_product_id
		LEFT JOIN c_charge chg ON chg.c_charge_id = iol.c_charge_id
		LEFT JOIN c_uom u ON u.c_uom_id = COALESCE(iol.c_uom_id, p.c_uom_id)
		LEFT JOIN LATERAL (
			SELECT SUM(COALESCE(il.qtyinvoiced, il.qtyentered, 0)) AS invoiced_qty
			FROM c_invoiceline il
			WHERE il.c_invoice_id = ?
			  AND il.m_inoutline_id = iol.m_inoutline_id
			  AND il.isactive = 'Y'
		) ap ON TRUE
		WHERE iol.m_inout_id = ? AND iol.isactive = 'Y'
		ORDER BY iol.line ASC, iol.m_inoutline_id ASC
	`

	for i := range items {
		lines := make([]LinkedReceiptLineItem, 0)
		_ = s.db.DB.Raw(lineSQL, invoiceID, items[i].InOutID).Scan(&lines)
		items[i].Lines = lines
	}

	return items, nil
}

func (s *Service) GetAttachments(invoiceID int) ([]AttachmentItem, error) {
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
	`, tableIDCInvoice, invoiceID).Scan(&rows).Error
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
				RecordID:     invoiceID,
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

func (s *Service) DownloadAttachment(invoiceID int, fileName string) ([]byte, string, error) {
	var rows []struct {
		BinaryData []byte `gorm:"column:binarydata"`
	}
	err := s.db.DB.Raw(`
		SELECT binarydata
		FROM ad_attachment
		WHERE ad_table_id = ? AND record_id = ? AND isactive = 'Y'
		ORDER BY ad_attachment_id DESC
	`, tableIDCInvoice, invoiceID).Scan(&rows).Error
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

func (s *Service) UploadAttachment(token string, invoiceID int, fileName string, fileBytes []byte) (map[string]interface{}, error) {
	payload := map[string]interface{}{
		"name": fileName,
		"data": base64.StdEncoding.EncodeToString(fileBytes),
	}
	endpoint := fmt.Sprintf("c_invoice/%d/attachments", invoiceID)
	res, err := s.idempiereClient.PostModel(token, endpoint, payload)
	if err != nil {
		return nil, fmt.Errorf("failed to upload attachment via API Engine: %w", err)
	}
	return res, nil
}

func (s *Service) DeleteAttachment(token string, invoiceID int, fileName string) error {
	encodedName := url.PathEscape(fileName)
	endpoint := fmt.Sprintf("models/c_invoice/%d/attachments/%s", invoiceID, encodedName)
	if err := s.idempiereClient.DeleteEndpoint(token, endpoint); err != nil {
		return fmt.Errorf("failed to delete attachment via API Engine: %w", err)
	}
	return nil
}

func (s *Service) GetChat(invoiceID int) ([]ChatEntryItem, error) {
	var chatID int
	_ = s.db.DB.Raw("SELECT cm_chat_id FROM cm_chat WHERE ad_table_id = ? AND record_id = ? AND isactive = 'Y' LIMIT 1", tableIDCInvoice, invoiceID).Scan(&chatID)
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
					URL:      fmt.Sprintf("/api/v1/ap-invoices/chat/attachments/%d/%s", a.RecordID, url.PathEscape(f.Name)),
				})
			}
		}
	}
	return entries, nil
}

func (s *Service) SendChatMessage(token string, invoiceID, clientID int, message string, fileBytes []byte, fileName string) error {
	var chatID int
	_ = s.db.DB.Raw("SELECT cm_chat_id FROM cm_chat WHERE ad_table_id = ? AND record_id = ? AND isactive = 'Y' LIMIT 1", tableIDCInvoice, invoiceID).Scan(&chatID)

	if chatID == 0 {
		var docNo string
		_ = s.db.DB.Raw("SELECT documentno FROM c_invoice WHERE c_invoice_id = ?", invoiceID).Scan(&docNo)
		chatPayload := map[string]interface{}{
			"AD_Client_ID": clientID,
			"AD_Org_ID":    0,
			"AD_Table_ID":  tableIDCInvoice,
			"Record_ID":    invoiceID,
			"Description":  "Discussion for AP Invoice " + docNo,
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
				log.Printf("[SendAPInvoiceChatMessage] Warning: failed to upload chat attachment: %v", err)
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

func (s *Service) GetChangeLogs(invoiceID int) ([]map[string]interface{}, error) {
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
				SELECT c_invoiceline_id FROM c_invoiceline WHERE c_invoice_id = ?
			))
		)
		ORDER BY cl.created DESC
		LIMIT 100
	`, tableIDCInvoice, invoiceID, tableIDCInvoiceLine, invoiceID).Scan(&rows).Error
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

func (s *Service) GetJournals(invoiceID int) ([]JournalItem, error) {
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
		WHERE fa.ad_table_id = 318 AND fa.record_id = ?
		ORDER BY fa.fact_acct_id ASC
	`, invoiceID).Scan(&items).Error
	if err != nil {
		return items, err
	}
	return items, nil
}

func (s *Service) RepostInvoice(token string, clientID, invoiceID int) error {
	var dateAcct string
	_ = s.db.DB.Raw(`SELECT COALESCE(TO_CHAR(dateacct, 'YYYY-MM-DD'), TO_CHAR(dateinvoiced, 'YYYY-MM-DD'), '') FROM c_invoice WHERE c_invoice_id = ?`, invoiceID).Scan(&dateAcct)

	payload := map[string]interface{}{
		"AD_Client_ID":  clientID,
		"AD_Table_ID":   318,
		"DeletePosting": true,
	}
	if dateAcct != "" {
		payload["DateAcct"] = dateAcct
		payload["DateAcct_To"] = dateAcct
	}
	_, err := s.idempiereClient.PostProcess(token, "fact_acct_reset", payload)
	if err != nil {
		return fmt.Errorf("failed to re-post AP Invoice: %w", err)
	}
	return nil
}
