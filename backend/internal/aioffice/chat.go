package aioffice

import (
	"context"
	"crypto/rand"
	"fmt"
	"strings"
	"time"
)

func generateUUIDv4() string {
	var b [16]byte
	_, _ = rand.Read(b[:])
	b[6] = (b[6] & 0x0f) | 0x40
	b[8] = (b[8] & 0x3f) | 0x80
	return fmt.Sprintf("%08x-%04x-%04x-%04x-%012x",
		b[0:4], b[4:6], b[6:8], b[8:10], b[10:16])
}

func truncateRunes(s string, max int) string {
	s = strings.TrimSpace(s)
	if max <= 0 {
		return ""
	}
	r := []rune(s)
	if len(r) <= max {
		return s
	}
	if max <= 3 {
		return string(r[:max])
	}
	return string(r[:max-3]) + "..."
}

func (s *Service) resolveConversationForEmployee(ctx context.Context, clientID, userID, employeeID int, sessionUUID string) (int, string, int) {
	if s.db == nil || s.db.DB == nil {
		return 0, "", 0
	}

	var row struct {
		ID           int    `gorm:"column:id"`
		SessionUUID  string `gorm:"column:session_uuid"`
		MessageCount int    `gorm:"column:message_count"`
	}

	if sessionUUID != "" {
		err := s.db.DB.WithContext(ctx).Raw(`
			SELECT adw_ai_conversation_id AS id, session_uuid, COALESCE(message_count, 0) AS message_count
			FROM adw_ai_conversation
			WHERE isactive = 'Y'
			  AND session_uuid = ?
			  AND adw_ai_employee_id = ?
			  AND (? = 0 OR ad_client_id = ?)
			LIMIT 1
		`, sessionUUID, employeeID, clientID, clientID).Scan(&row).Error
		if err == nil && row.ID > 0 {
			return row.ID, row.SessionUUID, row.MessageCount
		}
		return 0, sessionUUID, 0
	}

	err := s.db.DB.WithContext(ctx).Raw(`
		SELECT adw_ai_conversation_id AS id, session_uuid, COALESCE(message_count, 0) AS message_count
		FROM adw_ai_conversation
		WHERE isactive = 'Y'
		  AND adw_ai_employee_id = ?
		  AND (? = 0 OR ad_client_id = ?)
		  AND (? = 0 OR ad_user_id = ?)
		ORDER BY COALESCE(last_message_at, created) DESC, adw_ai_conversation_id DESC
		LIMIT 1
	`, employeeID, clientID, clientID, userID, userID).Scan(&row).Error
	if err == nil && row.ID > 0 {
		return row.ID, row.SessionUUID, row.MessageCount
	}
	return 0, "", 0
}

func (s *Service) queryConversationMessages(ctx context.Context, conversationID int, limit int) []EmployeeChatMessageDTO {
	if s.db == nil || s.db.DB == nil || conversationID <= 0 {
		return []EmployeeChatMessageDTO{}
	}
	var rows []EmployeeChatMessageDTO
	err := s.db.DB.WithContext(ctx).Raw(`
		SELECT
			adw_ai_convmsg_id AS id,
			seq_no,
			COALESCE(role_name, 'USER') AS role_name,
			COALESCE(content_text, '') AS content,
			COALESCE(model_provider, '') AS model_provider,
			COALESCE(model_name, '') AS model_name,
			COALESCE(latency_ms, 0) AS latency_ms,
			created AS created_at
		FROM adw_ai_convmsg
		WHERE isactive = 'Y' AND adw_ai_conversation_id = ?
		ORDER BY seq_no ASC, adw_ai_convmsg_id ASC
	`, conversationID).Scan(&rows).Error
	if err != nil || len(rows) == 0 {
		return []EmployeeChatMessageDTO{}
	}
	if limit > 0 && len(rows) > limit {
		return rows[len(rows)-limit:]
	}
	return rows
}

// GetEmployeeConversations returns the most recent persisted Qwen chat session for an AI employee.
func (s *Service) GetEmployeeConversations(ctx context.Context, clientID, userID int, idOrCode string) (string, []EmployeeChatMessageDTO, error) {
	emp, dataSource, err := s.GetEmployeeDetail(ctx, clientID, idOrCode)
	if err != nil {
		return "", nil, err
	}
	if dataSource != "idempiere" || s.db == nil || s.db.DB == nil {
		return "", []EmployeeChatMessageDTO{}, nil
	}
	readiness, err := s.CheckSchemaReadiness(ctx)
	if err != nil || !readiness.Wave3Ready {
		return "", []EmployeeChatMessageDTO{}, nil
	}

	convID, sessUUID, _ := s.resolveConversationForEmployee(ctx, clientID, userID, emp.ID, "")
	if convID <= 0 {
		return "", []EmployeeChatMessageDTO{}, nil
	}
	msgs := s.queryConversationMessages(ctx, convID, 50)
	return sessUUID, msgs, nil
}

func (s *Service) buildERPContextSummary(ctx context.Context, clientID int, readiness *SchemaReadinessReport) string {
	if s.db == nil || s.db.DB == nil {
		return "Konteks ERP live tidak terhubung (mode offline/test)."
	}

	var customerCount, productCount, poCount, pendingReviewCount, taskCount int64
	_ = s.db.DB.WithContext(ctx).Raw(`
		SELECT COUNT(*) FROM c_bpartner
		WHERE iscustomer = 'Y' AND isactive = 'Y' AND (? = 0 OR ad_client_id = ?)
	`, clientID, clientID).Scan(&customerCount).Error

	_ = s.db.DB.WithContext(ctx).Raw(`
		SELECT COUNT(*) FROM m_product
		WHERE isactive = 'Y' AND (? = 0 OR ad_client_id = ?)
	`, clientID, clientID).Scan(&productCount).Error

	if readiness != nil && readiness.Wave1Ready {
		_ = s.db.DB.WithContext(ctx).Raw(`
			SELECT COUNT(*) FROM adw_ai_task
			WHERE isactive = 'Y' AND (? = 0 OR ad_client_id = ?)
		`, clientID, clientID).Scan(&taskCount).Error
	}

	if readiness != nil && readiness.Wave2Ready {
		_ = s.db.DB.WithContext(ctx).Raw(`
			SELECT COUNT(*) FROM adw_customerpo
			WHERE isactive = 'Y' AND COALESCE(is_deleted, 'N') = 'N' AND (? = 0 OR ad_client_id = ?)
		`, clientID, clientID).Scan(&poCount).Error

		_ = s.db.DB.WithContext(ctx).Raw(`
			SELECT COUNT(*) FROM adw_customerpo
			WHERE isactive = 'Y' AND COALESCE(is_deleted, 'N') = 'N'
			  AND workflow_status = 'PENDING_REVIEW'
			  AND (? = 0 OR ad_client_id = ?)
		`, clientID, clientID).Scan(&pendingReviewCount).Error
	}

	return fmt.Sprintf(
		"DATA AKTUAL ERP SAAT INI (Tenant AD_Client_ID=%d):\n"+
			"- Jumlah Customer aktif di iDempiere (C_BPartner): %d\n"+
			"- Jumlah Produk aktif di iDempiere (M_Product): %d\n"+
			"- Total Customer PO di staging AdyaAI (ADW_CustomerPO): %d (menunggu review manusia: %d)\n"+
			"- Total Task Orkestrasi AI (ADW_AI_Task): %d",
		clientID, customerCount, productCount, poCount, pendingReviewCount, taskCount,
	)
}

func (s *Service) updateEmployeeStatusREST(token string, empID int, status string) {
	if strings.TrimSpace(token) == "" || s.idempiere == nil || empID <= 0 {
		return
	}
	_, _ = s.idempiere.PutModel(token, "adw_ai_employee", empID, map[string]interface{}{
		"Current_Status": status,
		"Last_Active_At": time.Now().UTC().Format("2006-01-02T15:04:05Z"),
	})
}

func (s *Service) recordActionHistREST(token string, orgID int, empID int, fromStatus, toStatus, actionCode, toolName, summary string, durationMs int64, success bool) {
	if strings.TrimSpace(token) == "" || s.idempiere == nil || empID <= 0 {
		return
	}
	_, _ = s.idempiere.PostModel(token, "adw_ai_actionhist", map[string]interface{}{
		"AD_Org_ID":          orgID,
		"IsActive":           true,
		"ADW_AI_Employee_ID": empID,
		"From_Status":        fromStatus,
		"To_Status":          toStatus,
		"Action_Code":        actionCode,
		"Tool_Name":          toolName,
		"Summary_Text":       truncateRunes(summary, 500),
		"Duration_Ms":        durationMs,
		"Is_Success":         success,
	})
}

// ChatWithEmployee runs an interactive turn against local Qwen (Ollama), emits real SSE status events,
// and persists conversations + action history through the official iDempiere REST API when seeded.
func (s *Service) ChatWithEmployee(
	ctx context.Context,
	token string,
	clientID, orgID, userID int,
	idOrCode string,
	req EmployeeChatRequest,
) (*EmployeeChatResponse, error) {
	trimmedMsg := strings.TrimSpace(req.Message)
	if trimmedMsg == "" {
		return nil, fmt.Errorf("pesan chat tidak boleh kosong")
	}
	if len([]rune(trimmedMsg)) > 4000 {
		return nil, fmt.Errorf("pesan melebihi batas maksimum 4000 karakter")
	}

	emp, dataSource, err := s.GetEmployeeDetail(ctx, clientID, idOrCode)
	if err != nil {
		return nil, err
	}

	qwenModel := s.resolveQwenModel(emp.ModelName)
	var readiness *SchemaReadinessReport
	if s.db != nil && s.db.DB != nil {
		readiness, _ = s.CheckSchemaReadiness(ctx)
	}
	isSeeded := dataSource == "idempiere" && strings.TrimSpace(token) != "" && s.idempiere != nil && readiness != nil && readiness.Wave1Ready

	// 1. Transition real state -> THINKING
	if isSeeded {
		s.updateEmployeeStatusREST(token, emp.ID, StatusThinking)
	}
	s.bus.Publish(StatusEvent{
		EventType:    "employee_status",
		ClientID:     clientID,
		EmployeeCode: emp.Value,
		Status:       StatusThinking,
		Message:      fmt.Sprintf("Sedang berpikir dengan Qwen (%s)...", qwenModel),
		Timestamp:    time.Now(),
	})

	// 2. Build system prompt (custom DB instruction if Wave 2 exists, fallback to blueprint)
	systemPrompt := BlueprintSystemPrompt(*emp)
	if isSeeded && readiness.Wave2Ready && s.db != nil && s.db.DB != nil {
		var dbInstr string
		if err := s.db.DB.WithContext(ctx).Raw(`
			SELECT content_text
			FROM adw_ai_agentinstr
			WHERE adw_ai_employee_id = ? AND isactive = 'Y' AND is_current = 'Y'
			ORDER BY version_no DESC, adw_ai_agentinstr_id DESC
			LIMIT 1
		`, emp.ID).Scan(&dbInstr).Error; err == nil && strings.TrimSpace(dbInstr) != "" {
			systemPrompt = dbInstr
		}
	}
	erpSnapshot := s.buildERPContextSummary(ctx, clientID, readiness)

	ollamaMessages := []ollamaChatMessage{
		{
			Role:    "system",
			Content: systemPrompt + "\n\n" + erpSnapshot,
		},
	}

	sessionUUID := strings.TrimSpace(req.SessionUUID)
	var convID int
	if sessionUUID == "" {
		sessionUUID = generateUUIDv4()
	} else if isSeeded && readiness.Wave3Ready {
		existingConvID, _, _ := s.resolveConversationForEmployee(ctx, clientID, userID, emp.ID, sessionUUID)
		convID = existingConvID
		if convID > 0 {
			for _, m := range s.queryConversationMessages(ctx, convID, 8) {
				role := "user"
				if strings.EqualFold(m.RoleName, "ASSISTANT") {
					role = "assistant"
				}
				ollamaMessages = append(ollamaMessages, ollamaChatMessage{
					Role:    role,
					Content: m.Content,
				})
			}
		}
	}

	ollamaMessages = append(ollamaMessages, ollamaChatMessage{
		Role:    "user",
		Content: trimmedMsg,
	})

	// 3. Call local Qwen via Ollama
	reply, promptTok, compTok, latencyMs, err := s.callOllamaChat(ctx, qwenModel, ollamaMessages, emp.Temperature, emp.MaxTokens)
	if err != nil {
		if isSeeded {
			s.updateEmployeeStatusREST(token, emp.ID, StatusFailed)
			s.recordActionHistREST(token, orgID, emp.ID, StatusThinking, StatusFailed, "CHAT_FAILED", "ollama.chat", err.Error(), latencyMs, false)
		}
		s.bus.Publish(StatusEvent{
			EventType:    "employee_status",
			ClientID:     clientID,
			EmployeeCode: emp.Value,
			Status:       StatusFailed,
			Message:      "Gagal memproses pesan: " + truncateRunes(err.Error(), 90),
			Timestamp:    time.Now(),
		})
		return nil, err
	}

	// 4. Transition real state -> WORKING while persisting results
	s.bus.Publish(StatusEvent{
		EventType:    "employee_status",
		ClientID:     clientID,
		EmployeeCode: emp.Value,
		Status:       StatusWorking,
		Message:      "Menyusun jawaban & menyimpan riwayat ke iDempiere...",
		Timestamp:    time.Now(),
	})

	persisted := false
	msgsOut := []EmployeeChatMessageDTO{
		{SeqNo: 1, RoleName: "USER", Content: trimmedMsg},
		{SeqNo: 2, RoleName: "ASSISTANT", Content: reply, ModelProvider: "OLLAMA", ModelName: qwenModel, LatencyMs: latencyMs},
	}

	if isSeeded && readiness.Wave3Ready && userID > 0 {
		nowUTC := time.Now().UTC().Format("2006-01-02T15:04:05Z")
		if convID <= 0 {
			newID, err := s.postAndExtractID(token, "adw_ai_conversation", map[string]interface{}{
				"AD_Org_ID":          orgID,
				"IsActive":           true,
				"ADW_AI_Employee_ID": emp.ID,
				"AD_User_ID":         userID,
				"Session_UUID":       sessionUUID,
				"Title":              truncateRunes(trimmedMsg, 80),
				"Last_Message_At":    nowUTC,
				"Message_Count":      0,
			}, "Pembuatan sesi percakapan")
			if err == nil {
				convID = newID
			}
		}

		if convID > 0 {
			var maxSeq int
			_ = s.db.DB.WithContext(ctx).Raw(`
				SELECT COALESCE(MAX(seq_no), 0) FROM adw_ai_convmsg WHERE adw_ai_conversation_id = ?
			`, convID).Scan(&maxSeq).Error

			nextSeq := maxSeq + 1
			_, errUser := s.idempiere.PostModel(token, "adw_ai_convmsg", map[string]interface{}{
				"AD_Org_ID":              orgID,
				"IsActive":               true,
				"ADW_AI_Conversation_ID": convID,
				"Seq_No":                 nextSeq,
				"Role_Name":              "USER",
				"Content_Text":           trimmedMsg,
			})
			_, errBot := s.idempiere.PostModel(token, "adw_ai_convmsg", map[string]interface{}{
				"AD_Org_ID":              orgID,
				"IsActive":               true,
				"ADW_AI_Conversation_ID": convID,
				"Seq_No":                 nextSeq + 1,
				"Role_Name":              "ASSISTANT",
				"Content_Text":           reply,
				"Model_Provider":         "OLLAMA",
				"Model_Name":             qwenModel,
				"Total_Tokens":           promptTok + compTok,
				"Latency_Ms":             latencyMs,
			})
			if errUser == nil && errBot == nil {
				_, _ = s.idempiere.PutModel(token, "adw_ai_conversation", convID, map[string]interface{}{
					"Last_Message_At": nowUTC,
					"Message_Count":   nextSeq + 1,
				})
				persisted = true
				msgsOut = s.queryConversationMessages(ctx, convID, 50)
			}
		}
	}

	if isSeeded {
		s.recordActionHistREST(token, orgID, emp.ID, StatusThinking, StatusAvailable, "CHAT_RESPONSE", "ollama.chat", reply, latencyMs, true)
		s.updateEmployeeStatusREST(token, emp.ID, StatusAvailable)
	}

	// 5. Return to AVAILABLE and emit preview bubble
	s.bus.Publish(StatusEvent{
		EventType:    "employee_status",
		ClientID:     clientID,
		EmployeeCode: emp.Value,
		Status:       StatusAvailable,
		Message:      truncateRunes(reply, 90),
		Timestamp:    time.Now(),
	})

	return &EmployeeChatResponse{
		SessionUUID:    sessionUUID,
		ConversationID: convID,
		EmployeeCode:   emp.Value,
		EmployeeName:   emp.Name,
		ModelProvider:  "OLLAMA",
		ModelName:      qwenModel,
		Reply:          reply,
		LatencyMs:      latencyMs,
		Status:         StatusAvailable,
		Persisted:      persisted,
		Messages:       msgsOut,
	}, nil
}
