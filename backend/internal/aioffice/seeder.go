package aioffice

import (
	"context"
	"fmt"
	"strings"
	"time"
)

func translateIdempiereRESTError(err error, action string) error {
	if err == nil {
		return nil
	}
	msg := err.Error()
	lower := strings.ToLower(msg)
	if strings.Contains(msg, "(403)") ||
		strings.Contains(msg, "(401)") ||
		strings.Contains(lower, "cannot access") ||
		strings.Contains(lower, "access denied") ||
		strings.Contains(lower, "not authorized") {
		return fmt.Errorf("%s ditolak oleh izin Role iDempiere (%w). Pastikan Anda sudah menjalankan proses 'Role Access Update' di iDempiere untuk Role aktif Anda dan kembali login jika perlu", action, err)
	}
	return fmt.Errorf("%s gagal via iDempiere REST API: %w", action, err)
}

func extractRecordID(res map[string]interface{}, fallbackCols ...string) int {
	if res == nil {
		return 0
	}
	keys := append([]string{"id", "ID"}, fallbackCols...)
	for _, k := range keys {
		val, ok := res[k]
		if !ok || val == nil {
			continue
		}
		switch v := val.(type) {
		case float64:
			if int(v) > 0 {
				return int(v)
			}
		case int:
			if v > 0 {
				return v
			}
		case int64:
			if int(v) > 0 {
				return int(v)
			}
		}
	}
	return 0
}

func (s *Service) postAndExtractID(token, modelPath string, payload map[string]interface{}, actionDesc string) (int, error) {
	if s.idempiere == nil {
		return 0, fmt.Errorf("klien REST API iDempiere belum terinisialisasi")
	}
	res, err := s.idempiere.PostModel(token, modelPath, payload)
	if err != nil {
		return 0, translateIdempiereRESTError(err, actionDesc)
	}
	id := extractRecordID(res, strings.ToUpper(modelPath)+"_ID")
	if id <= 0 {
		return 0, fmt.Errorf("%s tidak mengembalikan ID record dari iDempiere REST API", actionDesc)
	}
	return id, nil
}

// SeedOfficeViaREST idempotently populates the 9 Virtual Office rooms, 7 desks, 7 avatars,
// 7 AI employees (all pinned to local Qwen / Ollama), and Wave 2 governance records strictly
// through the official iDempiere REST API.
func (s *Service) SeedOfficeViaREST(ctx context.Context, token string, clientID, orgID int) (*SeedOfficeResponse, error) {
	if strings.TrimSpace(token) == "" {
		return nil, fmt.Errorf("token sesi iDempiere tidak ditemukan")
	}
	if s.db == nil || s.db.DB == nil {
		return nil, fmt.Errorf("koneksi read-only PostgreSQL iDempiere belum tersedia")
	}

	readiness, err := s.CheckSchemaReadiness(ctx)
	if err != nil {
		return nil, err
	}
	if !readiness.Wave1Ready {
		return nil, fmt.Errorf("tabel Wave 1 belum lengkap (%d/%d tersedia). Selesaikan Pack In Wave 1 terlebih dahulu", readiness.ExistingCount, readiness.TotalCount)
	}

	qwenModel := s.resolveQwenModel("")
	nowUTC := time.Now().UTC().Format("2006-01-02T15:04:05Z")

	out := &SeedOfficeResponse{
		ModelProvider: "OLLAMA",
		ModelName:     qwenModel,
	}

	// 1. Seed 9 Virtual Office Rooms (ADW_VO_Room)
	roomIDByCode := make(map[string]int)
	var existingRooms []struct {
		ID   int    `gorm:"column:id"`
		Code string `gorm:"column:code"`
	}
	if err := s.db.DB.WithContext(ctx).Raw(`
		SELECT adw_vo_room_id AS id, UPPER(room_code) AS code
		FROM adw_vo_room
		WHERE isactive = 'Y' AND ad_client_id = ?
	`, clientID).Scan(&existingRooms).Error; err != nil {
		return nil, fmt.Errorf("gagal memeriksa adw_vo_room: %w", err)
	}
	for _, r := range existingRooms {
		roomIDByCode[r.Code] = r.ID
	}

	for _, room := range BlueprintRooms() {
		upperCode := strings.ToUpper(room.RoomCode)
		if roomIDByCode[upperCode] > 0 {
			continue
		}
		payload := map[string]interface{}{
			"AD_Org_ID":       orgID,
			"IsActive":        true,
			"Room_Code":       room.RoomCode,
			"Name":            room.Name,
			"Room_Type":       room.RoomType,
			"Department_Code": room.DepartmentCode,
			"Signage_Text":    room.SignageText,
			"Pos_X":           room.PosX,
			"Pos_Y":           room.PosY,
			"Pos_Z":           room.PosZ,
			"Width":           room.Width,
			"Depth":           room.Depth,
			"Floor_Style":     room.FloorStyle,
		}
		id, err := s.postAndExtractID(token, "adw_vo_room", payload, "Pembuatan ruangan "+room.RoomCode)
		if err != nil {
			return nil, err
		}
		roomIDByCode[upperCode] = id
		out.RoomsCreated++
	}

	// 2. Seed 7 Desks (ADW_VO_Desk)
	deskIDByCode := make(map[string]int)
	var existingDesks []struct {
		ID   int    `gorm:"column:id"`
		Code string `gorm:"column:code"`
	}
	if err := s.db.DB.WithContext(ctx).Raw(`
		SELECT adw_vo_desk_id AS id, UPPER(desk_code) AS code
		FROM adw_vo_desk
		WHERE isactive = 'Y' AND ad_client_id = ?
	`, clientID).Scan(&existingDesks).Error; err != nil {
		return nil, fmt.Errorf("gagal memeriksa adw_vo_desk: %w", err)
	}
	for _, d := range existingDesks {
		deskIDByCode[d.Code] = d.ID
	}

	bpEmployees := BlueprintEmployees()
	for _, emp := range bpEmployees {
		upperDesk := strings.ToUpper(emp.Desk.DeskCode)
		if deskIDByCode[upperDesk] > 0 {
			continue
		}
		roomID := roomIDByCode[strings.ToUpper(emp.Desk.RoomCode)]
		if roomID <= 0 {
			return nil, fmt.Errorf("room_code %s belum memiliki ID di adw_vo_room", emp.Desk.RoomCode)
		}
		deskType := "SINGLE_AI"
		if emp.RoleType == "SUPERVISOR" {
			deskType = "SUPERVISOR"
		}
		payload := map[string]interface{}{
			"AD_Org_ID":      orgID,
			"IsActive":       true,
			"ADW_VO_Room_ID": roomID,
			"Desk_Code":      emp.Desk.DeskCode,
			"Name":           emp.Desk.Name,
			"Signage_Text":   emp.Desk.SignageText,
			"Desk_Type":      deskType,
			"Pos_X":          emp.Desk.PosX,
			"Pos_Y":          emp.Desk.PosY,
			"Pos_Z":          emp.Desk.PosZ,
			"Rotation_Y":     emp.Desk.RotationY,
		}
		id, err := s.postAndExtractID(token, "adw_vo_desk", payload, "Pembuatan meja "+emp.Desk.DeskCode)
		if err != nil {
			return nil, err
		}
		deskIDByCode[upperDesk] = id
		out.DesksCreated++
	}

	// 3. Seed 7 Avatars (ADW_VO_Avatar)
	avatarIDByCode := make(map[string]int)
	var existingAvatars []struct {
		ID   int    `gorm:"column:id"`
		Code string `gorm:"column:code"`
	}
	if err := s.db.DB.WithContext(ctx).Raw(`
		SELECT adw_vo_avatar_id AS id, UPPER(avatar_code) AS code
		FROM adw_vo_avatar
		WHERE isactive = 'Y' AND ad_client_id = ?
	`, clientID).Scan(&existingAvatars).Error; err != nil {
		return nil, fmt.Errorf("gagal memeriksa adw_vo_avatar: %w", err)
	}
	for _, a := range existingAvatars {
		avatarIDByCode[a.Code] = a.ID
	}

	for _, emp := range bpEmployees {
		upperAv := strings.ToUpper(emp.Avatar.AvatarCode)
		if avatarIDByCode[upperAv] > 0 {
			continue
		}
		payload := map[string]interface{}{
			"AD_Org_ID":     orgID,
			"IsActive":      true,
			"Avatar_Code":   emp.Avatar.AvatarCode,
			"Name":          emp.Name,
			"Model_Preset":  emp.Avatar.ModelPreset,
			"Primary_Color": emp.Avatar.PrimaryColor,
			"Accent_Color":  emp.Avatar.AccentColor,
			"Idle_Anim":     emp.Avatar.IdleAnim,
			"Working_Anim":  emp.Avatar.WorkingAnim,
		}
		id, err := s.postAndExtractID(token, "adw_vo_avatar", payload, "Pembuatan avatar "+emp.Avatar.AvatarCode)
		if err != nil {
			return nil, err
		}
		avatarIDByCode[upperAv] = id
		out.AvatarsCreated++
	}

	// 4. Seed / Synchronize 7 AI Employees (ADW_AI_Employee) — All Qwen (OLLAMA)
	empIDByCode := make(map[string]int)
	empStatusByCode := make(map[string]string)
	empProviderByCode := make(map[string]string)
	empModelByCode := make(map[string]string)
	var existingEmps []struct {
		ID       int    `gorm:"column:id"`
		Code     string `gorm:"column:code"`
		Status   string `gorm:"column:status"`
		Provider string `gorm:"column:provider"`
		Model    string `gorm:"column:model"`
	}
	if err := s.db.DB.WithContext(ctx).Raw(`
		SELECT
			adw_ai_employee_id AS id,
			UPPER(value) AS code,
			COALESCE(current_status, 'OFFLINE') AS status,
			COALESCE(model_provider, '') AS provider,
			COALESCE(model_name, '') AS model
		FROM adw_ai_employee
		WHERE isactive = 'Y' AND ad_client_id = ?
	`, clientID).Scan(&existingEmps).Error; err != nil {
		return nil, fmt.Errorf("gagal memeriksa adw_ai_employee: %w", err)
	}
	for _, e := range existingEmps {
		empIDByCode[e.Code] = e.ID
		empStatusByCode[e.Code] = strings.ToUpper(strings.TrimSpace(e.Status))
		empProviderByCode[e.Code] = strings.ToUpper(strings.TrimSpace(e.Provider))
		empModelByCode[e.Code] = strings.TrimSpace(e.Model)
	}

	// Coordinator first so subordinate employees can link Supervisor_ID
	orderedEmps := make([]AIEmployeeDTO, 0, len(bpEmployees))
	for _, emp := range bpEmployees {
		if emp.RoleType == "SUPERVISOR" {
			orderedEmps = append(orderedEmps, emp)
		}
	}
	for _, emp := range bpEmployees {
		if emp.RoleType != "SUPERVISOR" {
			orderedEmps = append(orderedEmps, emp)
		}
	}

	for _, emp := range orderedEmps {
		upperCode := strings.ToUpper(emp.Value)
		existingID := empIDByCode[upperCode]
		deskID := deskIDByCode[strings.ToUpper(emp.Desk.DeskCode)]
		avatarID := avatarIDByCode[strings.ToUpper(emp.Avatar.AvatarCode)]

		if existingID > 0 {
			needsSync := empProviderByCode[upperCode] != "OLLAMA" ||
				empModelByCode[upperCode] != qwenModel ||
				empStatusByCode[upperCode] == StatusOffline
			if needsSync {
				updatePayload := map[string]interface{}{
					"Model_Provider":    "OLLAMA",
					"Model_Name":        qwenModel,
					"Fallback_Provider": nil,
					"Fallback_Model":    nil,
					"Last_Active_At":    nowUTC,
				}
				if empStatusByCode[upperCode] == StatusOffline {
					updatePayload["Current_Status"] = StatusAvailable
				}
				if _, err := s.idempiere.PutModel(token, "adw_ai_employee", existingID, updatePayload); err != nil {
					return nil, translateIdempiereRESTError(err, "Sinkronisasi model Qwen untuk "+emp.Value)
				}
				out.EmployeesUpdated++
			}
			continue
		}

		payload := map[string]interface{}{
			"AD_Org_ID":        orgID,
			"IsActive":         true,
			"Value":            emp.Value,
			"Name":             emp.Name,
			"Job_Title":        emp.JobTitle,
			"Role_Type":        emp.RoleType,
			"Department":       emp.Department,
			"Description":      emp.Description,
			"ADW_VO_Desk_ID":   deskID,
			"ADW_VO_Avatar_ID": avatarID,
			"Current_Status":   StatusAvailable,
			"Model_Provider":   "OLLAMA",
			"Model_Name":       qwenModel,
			"Temperature":      emp.Temperature,
			"Max_Tokens":       emp.MaxTokens,
			"Last_Active_At":   nowUTC,
		}
		if emp.SupervisorCode != "" {
			if supID := empIDByCode[strings.ToUpper(emp.SupervisorCode)]; supID > 0 {
				payload["Supervisor_ID"] = supID
			}
		}

		id, err := s.postAndExtractID(token, "adw_ai_employee", payload, "Pembuatan karyawan AI "+emp.Value)
		if err != nil {
			return nil, err
		}
		empIDByCode[upperCode] = id
		out.EmployeesCreated++
	}

	// 5. Seed Wave 2 Governance (Skills, Tools, Permissions, Instructions) when Wave 2 is ready
	if readiness.Wave2Ready {
		govCount, err := s.seedGovernanceViaREST(ctx, token, clientID, orgID, orderedEmps, empIDByCode)
		if err != nil {
			return nil, err
		}
		out.GovernanceCreated = govCount
	}

	out.Message = fmt.Sprintf(
		"Aktivasi selesai via iDempiere REST API: %d ruangan, %d meja, %d avatar, %d karyawan AI baru (%d disinkronkan ke %s), %d entri tata kelola.",
		out.RoomsCreated, out.DesksCreated, out.AvatarsCreated,
		out.EmployeesCreated, out.EmployeesUpdated, qwenModel, out.GovernanceCreated,
	)

	s.bus.Publish(StatusEvent{
		EventType: "office_seeded",
		ClientID:  clientID,
		Message:   fmt.Sprintf("Seluruh 7 Karyawan AI aktif dengan model lokal %s", qwenModel),
		Timestamp: time.Now(),
	})

	return out, nil
}

type permPreset struct {
	Resource         string
	Action           string
	Allowed          bool
	RequiresApproval bool
	ConstraintJSON   string
}

func employeePermissionPresets(roleType string) []permPreset {
	switch roleType {
	case "SUPERVISOR":
		return []permPreset{
			{Resource: "ADW_AI_Task", Action: "CREATE", Allowed: true, RequiresApproval: false},
			{Resource: "ADW_CustomerPO", Action: "SELECT", Allowed: true, RequiresApproval: false},
			{Resource: "C_Order", Action: "CREATE", Allowed: false, RequiresApproval: true, ConstraintJSON: `{"reason":"Hanya Operator ERP setelah approval manusia"}`},
		}
	case "RECEIVER":
		return []permPreset{
			{Resource: "CORP_INBOX", Action: "EMAIL_READ", Allowed: true, RequiresApproval: false},
			{Resource: "ADW_CustomerPO", Action: "CREATE", Allowed: true, RequiresApproval: false},
			{Resource: "C_Order", Action: "CREATE", Allowed: false, RequiresApproval: true},
		}
	case "READER":
		return []permPreset{
			{Resource: "ADW_AI_TaskAttach", Action: "SELECT", Allowed: true, RequiresApproval: false},
			{Resource: "ADW_CustomerPO_Line", Action: "CREATE", Allowed: true, RequiresApproval: false},
			{Resource: "C_Order", Action: "CREATE", Allowed: false, RequiresApproval: true},
		}
	case "ANALYST":
		return []permPreset{
			{Resource: "C_BPartner", Action: "SELECT", Allowed: true, RequiresApproval: false},
			{Resource: "M_Product", Action: "SELECT", Allowed: true, RequiresApproval: false},
			{Resource: "C_BPartner", Action: "CREATE", Allowed: false, RequiresApproval: true, ConstraintJSON: `{"reason":"Dilarang membuat master customer otomatis"}`},
		}
	case "VALIDATOR":
		return []permPreset{
			{Resource: "ADW_CustomerPO_Val", Action: "CREATE", Allowed: true, RequiresApproval: false},
			{Resource: "C_Order", Action: "SELECT", Allowed: true, RequiresApproval: false},
			{Resource: "C_Order", Action: "CREATE", Allowed: false, RequiresApproval: true},
		}
	case "OPERATOR":
		return []permPreset{
			{Resource: "C_Order", Action: "CREATE", Allowed: true, RequiresApproval: true, ConstraintJSON: `{"issotrx":"Y","requires_approved_record":true}`},
			{Resource: "C_OrderLine", Action: "CREATE", Allowed: true, RequiresApproval: true, ConstraintJSON: `{"requires_approved_record":true}`},
		}
	case "QC":
		return []permPreset{
			{Resource: "C_Order", Action: "SELECT", Allowed: true, RequiresApproval: false},
			{Resource: "ADW_CustomerPO", Action: "UPDATE", Allowed: true, RequiresApproval: false, ConstraintJSON: `{"fields":["qc_status","qc_report_json"]}`},
			{Resource: "C_Order", Action: "UPDATE", Allowed: false, RequiresApproval: true},
		}
	default:
		return nil
	}
}

func skillCategoryForRole(roleType string) string {
	switch roleType {
	case "SUPERVISOR":
		return "ORCHESTRATION"
	case "RECEIVER":
		return "EMAIL"
	case "READER":
		return "EXTRACTION"
	case "VALIDATOR":
		return "VALIDATION"
	case "ANALYST", "OPERATOR":
		return "ERP"
	case "QC":
		return "QC"
	default:
		return "ORCHESTRATION"
	}
}

func toolTypeForCode(code string) string {
	switch {
	case strings.HasPrefix(code, "validator."):
		return "VALIDATION"
	case strings.HasPrefix(code, "email."):
		return "EXTERNAL"
	case strings.HasPrefix(code, "erp.create_"), strings.HasPrefix(code, "task.create_"), strings.HasPrefix(code, "task.assign"), strings.HasPrefix(code, "po.register_"), strings.HasPrefix(code, "qc.publish_"), strings.HasPrefix(code, "audit."):
		return "WRITE"
	default:
		return "READ"
	}
}

func (s *Service) seedGovernanceViaREST(
	ctx context.Context,
	token string,
	clientID, orgID int,
	employees []AIEmployeeDTO,
	empIDByCode map[string]int,
) (int, error) {
	created := 0

	// Existing skills
	existingSkills := make(map[string]bool)
	var skillRows []struct {
		EmpID int    `gorm:"column:emp_id"`
		Code  string `gorm:"column:code"`
	}
	if err := s.db.DB.WithContext(ctx).Raw(`
		SELECT adw_ai_employee_id AS emp_id, UPPER(skill_code) AS code
		FROM adw_ai_agentskill WHERE ad_client_id = ?
	`, clientID).Scan(&skillRows).Error; err == nil {
		for _, r := range skillRows {
			existingSkills[fmt.Sprintf("%d:%s", r.EmpID, r.Code)] = true
		}
	}

	// Existing tools
	existingTools := make(map[string]bool)
	var toolRows []struct {
		EmpID int    `gorm:"column:emp_id"`
		Code  string `gorm:"column:code"`
	}
	if err := s.db.DB.WithContext(ctx).Raw(`
		SELECT adw_ai_employee_id AS emp_id, UPPER(tool_code) AS code
		FROM adw_ai_agenttool WHERE ad_client_id = ?
	`, clientID).Scan(&toolRows).Error; err == nil {
		for _, r := range toolRows {
			existingTools[fmt.Sprintf("%d:%s", r.EmpID, r.Code)] = true
		}
	}

	// Existing permissions
	existingPerms := make(map[string]bool)
	var permRows []struct {
		EmpID  int    `gorm:"column:emp_id"`
		Res    string `gorm:"column:res"`
		Action string `gorm:"column:action"`
	}
	if err := s.db.DB.WithContext(ctx).Raw(`
		SELECT adw_ai_employee_id AS emp_id, UPPER(resource_name) AS res, UPPER(action_type) AS action
		FROM adw_ai_agentperm WHERE ad_client_id = ?
	`, clientID).Scan(&permRows).Error; err == nil {
		for _, r := range permRows {
			existingPerms[fmt.Sprintf("%d:%s:%s", r.EmpID, r.Res, r.Action)] = true
		}
	}

	// Existing current instructions
	existingInstrEmp := make(map[int]bool)
	var instrRows []int
	if err := s.db.DB.WithContext(ctx).Raw(`
		SELECT DISTINCT adw_ai_employee_id
		FROM adw_ai_agentinstr
		WHERE ad_client_id = ? AND isactive = 'Y' AND is_current = 'Y'
	`, clientID).Scan(&instrRows).Error; err == nil {
		for _, id := range instrRows {
			existingInstrEmp[id] = true
		}
	}

	for _, emp := range employees {
		empID := empIDByCode[strings.ToUpper(emp.Value)]
		if empID <= 0 {
			continue
		}

		// Skills
		skillCat := skillCategoryForRole(emp.RoleType)
		for idx, skillName := range emp.Skills {
			skillCode := fmt.Sprintf("SK_%s_%02d", emp.RoleType, idx+1)
			key := fmt.Sprintf("%d:%s", empID, strings.ToUpper(skillCode))
			if existingSkills[key] {
				continue
			}
			_, err := s.idempiere.PostModel(token, "adw_ai_agentskill", map[string]interface{}{
				"AD_Org_ID":          orgID,
				"IsActive":           true,
				"ADW_AI_Employee_ID": empID,
				"Skill_Code":         skillCode,
				"Name":               skillName,
				"Category":           skillCat,
				"Proficiency_Level":  100,
			})
			if err != nil {
				return created, translateIdempiereRESTError(err, "Pembuatan skill "+skillCode)
			}
			created++
		}

		// Tools
		for _, toolCode := range emp.Tools {
			key := fmt.Sprintf("%d:%s", empID, strings.ToUpper(toolCode))
			if existingTools[key] {
				continue
			}
			requiresAppr := toolCode == "erp.create_sales_order" || toolCode == "erp.create_sales_order_line"
			_, err := s.idempiere.PostModel(token, "adw_ai_agenttool", map[string]interface{}{
				"AD_Org_ID":          orgID,
				"IsActive":           true,
				"ADW_AI_Employee_ID": empID,
				"Tool_Code":          toolCode,
				"Name":               toolCode,
				"Description":        fmt.Sprintf("Tool terotorisasi untuk %s", emp.JobTitle),
				"Tool_Type":          toolTypeForCode(toolCode),
				"Requires_Approval":  requiresAppr,
				"Rate_Limit_Per_Min": 30,
			})
			if err != nil {
				return created, translateIdempiereRESTError(err, "Pembuatan tool "+toolCode)
			}
			created++
		}

		// Permissions
		for _, p := range employeePermissionPresets(emp.RoleType) {
			key := fmt.Sprintf("%d:%s:%s", empID, strings.ToUpper(p.Resource), strings.ToUpper(p.Action))
			if existingPerms[key] {
				continue
			}
			payload := map[string]interface{}{
				"AD_Org_ID":               orgID,
				"IsActive":                true,
				"ADW_AI_Employee_ID":      empID,
				"Resource_Name":           p.Resource,
				"Action_Type":             p.Action,
				"Is_Allowed":              p.Allowed,
				"Requires_Human_Approval": p.RequiresApproval,
			}
			if p.ConstraintJSON != "" {
				payload["Constraint_JSON"] = p.ConstraintJSON
			}
			_, err := s.idempiere.PostModel(token, "adw_ai_agentperm", payload)
			if err != nil {
				return created, translateIdempiereRESTError(err, "Pembuatan izin "+p.Resource)
			}
			created++
		}

		// System Instruction / Guardrail
		if !existingInstrEmp[empID] {
			_, err := s.idempiere.PostModel(token, "adw_ai_agentinstr", map[string]interface{}{
				"AD_Org_ID":          orgID,
				"IsActive":           true,
				"ADW_AI_Employee_ID": empID,
				"Version_No":         1,
				"Instruction_Type":   "SYSTEM",
				"Title":              "System Prompt & Guardrails (Qwen3.5:4b)",
				"Content_Text":       BlueprintSystemPrompt(emp),
				"Is_Current":         true,
			})
			if err != nil {
				return created, translateIdempiereRESTError(err, "Pembuatan instruksi agen "+emp.Value)
			}
			created++
		}
	}

	return created, nil
}
