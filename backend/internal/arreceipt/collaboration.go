package arreceipt

import (
	"archive/zip"
	"bytes"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"mime"
	"net/url"
	"path/filepath"
	"strings"
)

const CMChatEntryTableID = 877

func (s *Service) GetAttachments(token string, paymentID int64) ([]AttachmentItem, error) {
	items := make([]AttachmentItem, 0)
	endpoint := fmt.Sprintf("models/c_payment/%d/attachments", paymentID)
	body, _, err := s.idempiereClient.GetRawEndpoint(token, endpoint)
	if err != nil {
		return items, nil
	}

	var wrapper struct {
		Attachments []AttachmentItem `json:"attachments"`
		Records     []AttachmentItem `json:"records"`
	}
	if err := json.Unmarshal(body, &wrapper); err == nil {
		if len(wrapper.Attachments) > 0 {
			return wrapper.Attachments, nil
		}
		if len(wrapper.Records) > 0 {
			return wrapper.Records, nil
		}
	}
	var direct []AttachmentItem
	if err := json.Unmarshal(body, &direct); err == nil {
		return direct, nil
	}
	return items, nil
}

func (s *Service) UploadAttachment(token string, clientID, paymentID int64, fileName string, fileBytes []byte) error {
	if err := s.ensureEditable(clientID, paymentID); err != nil {
		return err
	}
	endpoint := fmt.Sprintf("c_payment/%d/attachments", paymentID)
	payload := map[string]interface{}{
		"name": fileName,
		"data": base64.StdEncoding.EncodeToString(fileBytes),
	}
	_, err := s.idempiereClient.PostModel(token, endpoint, payload)
	if err != nil {
		return fmt.Errorf("failed to upload attachment: %w", err)
	}
	return nil
}

func (s *Service) DownloadAttachment(token string, paymentID int64, fileName string) ([]byte, string, error) {
	encoded := url.PathEscape(fileName)
	endpoint := fmt.Sprintf("models/c_payment/%d/attachments/%s", paymentID, encoded)
	return s.idempiereClient.GetRawEndpoint(token, endpoint)
}

func (s *Service) DeleteAttachment(token string, clientID, paymentID int64, fileName string) error {
	if err := s.ensureEditable(clientID, paymentID); err != nil {
		return err
	}
	encoded := url.PathEscape(fileName)
	endpoint := fmt.Sprintf("models/c_payment/%d/attachments/%s", paymentID, encoded)
	return s.idempiereClient.DeleteEndpoint(token, endpoint)
}

func (s *Service) GetChat(token string, paymentID int64) ([]ChatEntry, error) {
	entries := make([]ChatEntry, 0)

	var chatID int64
	err := s.sqlDB().QueryRow(`
		SELECT cm_chat_id FROM cm_chat
		WHERE ad_table_id = $1 AND record_id = $2 AND isactive = 'Y'
		ORDER BY cm_chat_id ASC LIMIT 1
	`, CPaymentTableID, paymentID).Scan(&chatID)
	if err != nil || chatID == 0 {
		return entries, nil
	}

	rows, err := s.sqlDB().Query(`
		SELECT
			e.cm_chatentry_id,
			COALESCE(TO_CHAR(e.created, 'YYYY-MM-DD HH24:MI'), ''),
			COALESCE(e.createdby, 0),
			COALESCE(u.name, 'User'),
			COALESCE(u.description, ''),
			COALESCE(e.characterdata, '')
		FROM cm_chatentry e
		LEFT JOIN ad_user u ON u.ad_user_id = e.createdby
		WHERE e.cm_chat_id = $1 AND e.isactive = 'Y'
		ORDER BY e.created ASC, e.cm_chatentry_id ASC
	`, chatID)
	if err != nil {
		return entries, err
	}
	defer rows.Close()

	for rows.Next() {
		var entry ChatEntry
		if rows.Scan(&entry.ID, &entry.Created, &entry.CreatedBy, &entry.UserName, &entry.UserDescription, &entry.CharacterData) == nil {
			entry.Attachments = s.getChatEntryAttachments(token, entry.ID)
			entries = append(entries, entry)
		}
	}
	return entries, nil
}

func (s *Service) getChatEntryAttachments(token string, entryID int64) []ChatAttachment {
	atts := make([]ChatAttachment, 0)
	endpoint := fmt.Sprintf("models/cm_chatentry/%d/attachments", entryID)
	body, _, err := s.idempiereClient.GetRawEndpoint(token, endpoint)
	if err != nil {
		return atts
	}
	var wrapper struct {
		Attachments []ChatAttachment `json:"attachments"`
		Records     []ChatAttachment `json:"records"`
	}
	if json.Unmarshal(body, &wrapper) == nil {
		if len(wrapper.Attachments) > 0 {
			return wrapper.Attachments
		}
		if len(wrapper.Records) > 0 {
			return wrapper.Records
		}
	}
	var direct []ChatAttachment
	if json.Unmarshal(body, &direct) == nil {
		return direct
	}
	return atts
}

func (s *Service) SendChat(token string, clientID, orgID, userID, paymentID int64, message, fileName string, fileBytes []byte) error {
	var chatID int64
	_ = s.sqlDB().QueryRow(`
		SELECT cm_chat_id FROM cm_chat
		WHERE ad_table_id = $1 AND record_id = $2 AND isactive = 'Y'
		ORDER BY cm_chat_id ASC LIMIT 1
	`, CPaymentTableID, paymentID).Scan(&chatID)

	if chatID == 0 {
		chatPayload := map[string]interface{}{
			"AD_Client_ID":     clientID,
			"AD_Org_ID":        orgID,
			"AD_Table_ID":      CPaymentTableID,
			"Record_ID":        paymentID,
			"Description":      "AR Receipt Discussion",
			"ConfidentialType": "A",
			"ModerationType":   "N",
		}
		res, err := s.idempiereClient.PostModel(token, "cm_chat", chatPayload)
		if err != nil {
			return fmt.Errorf("failed to create chat thread: %w", err)
		}
		if idVal, ok := res["id"].(float64); ok {
			chatID = int64(idVal)
		}
	}

	entryPayload := map[string]interface{}{
		"AD_Client_ID":     clientID,
		"AD_Org_ID":        orgID,
		"CM_Chat_ID":       chatID,
		"ChatEntryType":    "N",
		"CharacterData":    message,
		"ConfidentialType": "A",
		"AD_User_ID":       userID,
	}
	entryRes, err := s.idempiereClient.PostModel(token, "cm_chatentry", entryPayload)
	if err != nil {
		return fmt.Errorf("failed to post chat message: %w", err)
	}

	if len(fileBytes) > 0 && fileName != "" {
		var entryID int64
		if idVal, ok := entryRes["id"].(float64); ok {
			entryID = int64(idVal)
		}
		if entryID > 0 {
			attEndpoint := fmt.Sprintf("cm_chatentry/%d/attachments", entryID)
			attPayload := map[string]interface{}{
				"name": fileName,
				"data": base64.StdEncoding.EncodeToString(fileBytes),
			}
			_, _ = s.idempiereClient.PostModel(token, attEndpoint, attPayload)
		}
	}
	return nil
}

func (s *Service) GetChatAttachment(token string, entryID int64, fileName string) ([]byte, string, error) {
	rows, err := s.sqlDB().Query(`
		SELECT binarydata
		FROM ad_attachment
		WHERE ad_table_id = $1 AND record_id = $2 AND isactive = 'Y'
		ORDER BY ad_attachment_id DESC
	`, CMChatEntryTableID, entryID)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var bin []byte
			if rows.Scan(&bin) != nil || len(bin) == 0 {
				continue
			}
			zr, err := zip.NewReader(bytes.NewReader(bin), int64(len(bin)))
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
					ct := mime.TypeByExtension(strings.ToLower(filepath.Ext(fileName)))
					if ct == "" {
						ct = "application/octet-stream"
					}
					return data, ct, nil
				}
			}
		}
	}

	if token != "" {
		encoded := url.PathEscape(fileName)
		endpoint := fmt.Sprintf("models/cm_chatentry/%d/attachments/%s", entryID, encoded)
		return s.idempiereClient.GetRawEndpoint(token, endpoint)
	}
	return nil, "", fmt.Errorf("chat attachment not found")
}

func (s *Service) GetAuditLogs(paymentID int64) ([]AuditLogItem, error) {
	items := make([]AuditLogItem, 0)
	rows, err := s.sqlDB().Query(`
		SELECT
			cl.ad_changelog_id,
			COALESCE(col.name, col.columnname, ''),
			COALESCE(cl.oldvalue, ''),
			COALESCE(cl.newvalue, ''),
			COALESCE(cl.eventchangelog, ''),
			COALESCE(TO_CHAR(cl.created, 'YYYY-MM-DD HH24:MI:SS'), ''),
			COALESCE(u.name, 'System')
		FROM ad_changelog cl
		LEFT JOIN ad_column col ON col.ad_column_id = cl.ad_column_id
		LEFT JOIN ad_user u ON u.ad_user_id = cl.createdby
		WHERE cl.ad_table_id = $1 AND cl.record_id = $2
		ORDER BY cl.created DESC, cl.ad_changelog_id DESC
		LIMIT 100
	`, CPaymentTableID, paymentID)
	if err != nil {
		return items, err
	}
	defer rows.Close()

	for rows.Next() {
		var it AuditLogItem
		if rows.Scan(&it.ID, &it.ColumnName, &it.OldValue, &it.NewValue, &it.EventType, &it.Created, &it.UserName) == nil {
			items = append(items, it)
		}
	}
	return items, nil
}

func (s *Service) GetCounts(token string, paymentID int64) (*ReceiptCounts, error) {
	c := &ReceiptCounts{}
	_ = s.sqlDB().QueryRow(`SELECT COUNT(*) FROM c_paymentallocate WHERE c_payment_id = $1 AND isactive = 'Y'`, paymentID).Scan(&c.Allocations)
	if journals, err := s.GetJournals(paymentID); err == nil {
		c.Journals = len(journals)
	}
	_ = s.sqlDB().QueryRow(`
		SELECT COUNT(*) FROM cm_chatentry e
		JOIN cm_chat ch ON ch.cm_chat_id = e.cm_chat_id
		WHERE ch.ad_table_id = $1 AND ch.record_id = $2 AND ch.isactive = 'Y' AND e.isactive = 'Y'
	`, CPaymentTableID, paymentID).Scan(&c.Chat)
	_ = s.sqlDB().QueryRow(`SELECT COUNT(*) FROM ad_changelog WHERE ad_table_id = $1 AND record_id = $2`, CPaymentTableID, paymentID).Scan(&c.AuditLogs)

	if atts, err := s.GetAttachments(token, paymentID); err == nil {
		c.Attachments = len(atts)
	}
	return c, nil
}
