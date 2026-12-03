package aioffice

import (
	"context"
	"fmt"
	"strconv"
	"strings"
	"time"
)

var validSkillCategories = map[string]bool{
	"ORCHESTRATION": true,
	"EMAIL":         true,
	"EXTRACTION":    true,
	"VALIDATION":    true,
	"ERP":           true,
	"QC":            true,
}

func (s *Service) logAuditREST(
	token string,
	orgID, userID, empID int,
	category, action, targetEntity, targetRecordID, severity, msg string,
) {
	if strings.TrimSpace(token) == "" || s.idempiere == nil {
		return
	}
	payload := map[string]interface{}{
		"AD_Org_ID":        orgID,
		"IsActive":         true,
		"Actor_Type":       "USER",
		"Event_Category":   category,
		"Event_Action":     action,
		"Target_Entity":    targetEntity,
		"Target_Record_ID": targetRecordID,
		"Severity":         severity,
		"Message_Text":     truncateRunes(msg, 500),
	}
	if userID > 0 {
		payload["AD_User_ID"] = userID
	}
	if empID > 0 {
		payload["ADW_AI_Employee_ID"] = empID
	}
	_, _ = s.idempiere.PostModel(token, "adw_ai_auditlog", payload)
}

// GetEmployeeConfig returns editable profile, active SOP/system prompt, and skill items for one AI employee.
func (s *Service) GetEmployeeConfig(ctx context.Context, clientID int, idOrCode string) (*EmployeeConfigResponse, error) {
	emp, dataSource, err := s.GetEmployeeDetail(ctx, clientID, idOrCode)
	if err != nil {
		return nil, err
	}

	res := &EmployeeConfigResponse{
		Employee:           *emp,
		InstructionVersion: 1,
		InstructionTitle:   fmt.Sprintf("System Prompt & Guardrails (%s)", s.resolveQwenModel(emp.ModelName)),
		SystemPrompt:       BlueprintSystemPrompt(*emp),
		SkillItems:         make([]EmployeeSkillItemDTO, 0),
	}

	if dataSource != "idempiere" || s.db == nil || s.db.DB == nil {
		return res, nil
	}

	readiness, err := s.CheckSchemaReadiness(ctx)
	if err != nil || !readiness.Wave2Ready {
		return res, nil
	}

	var instrRow struct {
		ID      int    `gorm:"column:id"`
		Version int    `gorm:"column:version_no"`
		Title   string `gorm:"column:title"`
		Content string `gorm:"column:content_text"`
	}
	if err := s.db.DB.WithContext(ctx).Raw(`
		SELECT
			adw_ai_agentinstr_id AS id,
			COALESCE(version_no, 1) AS version_no,
			COALESCE(title, '') AS title,
			COALESCE(content_text, '') AS content_text
		FROM adw_ai_agentinstr
		WHERE adw_ai_employee_id = ? AND isactive = 'Y' AND is_current = 'Y'
		ORDER BY version_no DESC, adw_ai_agentinstr_id DESC
		LIMIT 1
	`, emp.ID).Scan(&instrRow).Error; err == nil && instrRow.ID > 0 {
		res.InstructionID = instrRow.ID
		res.InstructionVersion = instrRow.Version
		if strings.TrimSpace(instrRow.Title) != "" {
			res.InstructionTitle = instrRow.Title
		}
		if strings.TrimSpace(instrRow.Content) != "" {
			res.SystemPrompt = instrRow.Content
		}
	}

	var skillRows []EmployeeSkillItemDTO
	if err := s.db.DB.WithContext(ctx).Raw(`
		SELECT
			adw_ai_agentskill_id AS id,
			COALESCE(skill_code, '') AS skill_code,
			COALESCE(name, '') AS name,
			COALESCE(category, 'ORCHESTRATION') AS category,
			COALESCE(proficiency_level, 100) AS proficiency_level
		FROM adw_ai_agentskill
		WHERE adw_ai_employee_id = ? AND isactive = 'Y'
		ORDER BY proficiency_level DESC, adw_ai_agentskill_id ASC
	`, emp.ID).Scan(&skillRows).Error; err == nil && len(skillRows) > 0 {
		res.SkillItems = skillRows
	}

	return res, nil
}

// UpdateEmployeeConfig updates AI employee configuration, SOP prompt version, and optional new skill via iDempiere REST API.
func (s *Service) UpdateEmployeeConfig(
	ctx context.Context,
	token string,
	clientID, orgID, userID int,
	idOrCode string,
	req UpdateEmployeeConfigRequest,
) (*EmployeeConfigResponse, error) {
	if strings.TrimSpace(token) == "" {
		return nil, fmt.Errorf("token sesi iDempiere tidak ditemukan")
	}

	emp, dataSource, err := s.GetEmployeeDetail(ctx, clientID, idOrCode)
	if err != nil {
		return nil, err
	}
	if dataSource != "idempiere" || emp.ID <= 0 {
		return nil, fmt.Errorf("karyawan AI belum diaktifkan di iDempiere. Klik tombol Aktifkan & Seed terlebih dahulu")
	}

	qwenModel := s.resolveQwenModel(req.ModelName)
	nextStatus := emp.CurrentStatus
	if st := strings.ToUpper(strings.TrimSpace(req.CurrentStatus)); st != "" {
		if !IsValidEmployeeStatus(st) {
			return nil, fmt.Errorf("status karyawan tidak valid: %s", req.CurrentStatus)
		}
		nextStatus = st
	}

	temp := emp.Temperature
	if req.Temperature != nil {
		temp = *req.Temperature
	}
	if temp < 0 {
		temp = 0
	} else if temp > 1 {
		temp = 1
	}

	maxTok := emp.MaxTokens
	if req.MaxTokens != nil {
		maxTok = *req.MaxTokens
	}
	if maxTok < 128 {
		maxTok = 128
	} else if maxTok > 8192 {
		maxTok = 8192
	}

	updatePayload := map[string]interface{}{
		"Model_Provider":    "OLLAMA",
		"Model_Name":        qwenModel,
		"Fallback_Provider": nil,
		"Fallback_Model":    nil,
		"Current_Status":    nextStatus,
		"Temperature":       temp,
		"Max_Tokens":        maxTok,
		"Last_Active_At":    time.Now().UTC().Format("2006-01-02T15:04:05Z"),
	}
	if name := strings.TrimSpace(req.Name); name != "" {
		updatePayload["Name"] = truncateRunes(name, 100)
	}
	if title := strings.TrimSpace(req.JobTitle); title != "" {
		updatePayload["Job_Title"] = truncateRunes(title, 120)
	}
	if desc := strings.TrimSpace(req.Description); desc != "" {
		updatePayload["Description"] = desc
	}

	if _, err := s.idempiere.PutModel(token, "adw_ai_employee", emp.ID, updatePayload); err != nil {
		return nil, translateIdempiereRESTError(err, "Pembaruan konfigurasi karyawan "+emp.Value)
	}

	readiness, _ := s.CheckSchemaReadiness(ctx)

	if readiness != nil && readiness.Wave2Ready {
		if trimmedPrompt := strings.TrimSpace(req.SystemPrompt); trimmedPrompt != "" {
			var curInstr struct {
				ID      int    `gorm:"column:id"`
				Version int    `gorm:"column:version_no"`
				Content string `gorm:"column:content_text"`
			}
			_ = s.db.DB.WithContext(ctx).Raw(`
				SELECT adw_ai_agentinstr_id AS id, COALESCE(version_no, 0) AS version_no, COALESCE(content_text, '') AS content_text
				FROM adw_ai_agentinstr
				WHERE adw_ai_employee_id = ? AND isactive = 'Y' AND is_current = 'Y'
				ORDER BY version_no DESC, adw_ai_agentinstr_id DESC
				LIMIT 1
			`, emp.ID).Scan(&curInstr).Error

			if strings.TrimSpace(curInstr.Content) != trimmedPrompt {
				if curInstr.ID > 0 {
					_, _ = s.idempiere.PutModel(token, "adw_ai_agentinstr", curInstr.ID, map[string]interface{}{
						"Is_Current": false,
					})
				}
				nextVer := curInstr.Version + 1
				if nextVer <= 0 {
					nextVer = 1
				}
				_, err := s.idempiere.PostModel(token, "adw_ai_agentinstr", map[string]interface{}{
					"AD_Org_ID":          orgID,
					"IsActive":           true,
					"ADW_AI_Employee_ID": emp.ID,
					"Version_No":         nextVer,
					"Instruction_Type":   "SYSTEM",
					"Title":              "Konfigurasi Instruksi SOP",
					"Content_Text":       trimmedPrompt,
					"Is_Current":         true,
				})
				if err != nil {
					return nil, translateIdempiereRESTError(err, "Penyimpanan versi instruksi SOP baru")
				}
			}
		}

		if newSkill := strings.TrimSpace(req.NewSkillName); newSkill != "" {
			cat := strings.ToUpper(strings.TrimSpace(req.NewSkillCategory))
			if !validSkillCategories[cat] {
				cat = skillCategoryForRole(emp.RoleType)
			}
			skillCode := fmt.Sprintf("SK_CUSTOM_%s", strings.ToUpper(generateUUIDv4()[:8]))
			_, err := s.idempiere.PostModel(token, "adw_ai_agentskill", map[string]interface{}{
				"AD_Org_ID":          orgID,
				"IsActive":           true,
				"ADW_AI_Employee_ID": emp.ID,
				"Skill_Code":         skillCode,
				"Name":               truncateRunes(newSkill, 120),
				"Category":           cat,
				"Proficiency_Level":  100,
			})
			if err != nil {
				return nil, translateIdempiereRESTError(err, "Penambahan skill karyawan AI")
			}
		}
	}

	if readiness != nil && readiness.Wave3Ready {
		s.logAuditREST(
			token,
			orgID,
			userID,
			emp.ID,
			"CONFIG",
			"EMPLOYEE_CONFIG_UPDATED",
			"ADW_AI_Employee",
			strconv.Itoa(emp.ID),
			"INFO",
			fmt.Sprintf("Konfigurasi %s diperbarui (Model: %s, Status: %s)", emp.Value, qwenModel, nextStatus),
		)
	}

	s.bus.Publish(StatusEvent{
		EventType:    "employee_status",
		ClientID:     clientID,
		EmployeeCode: emp.Value,
		Status:       nextStatus,
		Message:      fmt.Sprintf("Konfigurasi & SOP diperbarui (%s)", qwenModel),
		Timestamp:    time.Now(),
	})

	return s.GetEmployeeConfig(ctx, clientID, emp.Value)
}
