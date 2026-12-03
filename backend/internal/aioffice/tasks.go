package aioffice

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"
)

var validTaskTypes = map[string]bool{
	"EMAIL_POLL":     true,
	"PO_EXTRACT":     true,
	"CUSTOMER_MATCH": true,
	"PO_VALIDATE":    true,
	"HUMAN_REVIEW":   true,
	"ERP_CREATE_SO":  true,
	"QC_VERIFY":      true,
	"AD_HOC_CHAT":    true,
}

var validWorkflowSteps = map[string]bool{
	"EMAIL_RECEIVED":    true,
	"DOC_PROCESSING":    true,
	"CUSTOMER_MATCHING": true,
	"DATA_VALIDATION":   true,
	"HUMAN_REVIEW":      true,
	"ERP_PROCESSING":    true,
	"QUALITY_CHECK":     true,
	"COMPLETION":        true,
}

func defaultTaskTypeForRole(roleType string) string {
	switch strings.ToUpper(roleType) {
	case "RECEIVER":
		return "EMAIL_POLL"
	case "READER":
		return "PO_EXTRACT"
	case "ANALYST":
		return "CUSTOMER_MATCH"
	case "VALIDATOR":
		return "PO_VALIDATE"
	case "OPERATOR":
		return "ERP_CREATE_SO"
	case "QC":
		return "QC_VERIFY"
	default:
		return "AD_HOC_CHAT"
	}
}

func (s *Service) queryTaskByID(ctx context.Context, clientID, taskID int) (*AITaskDTO, string, error) {
	if s.db == nil || s.db.DB == nil {
		return nil, "", fmt.Errorf("koneksi PostgreSQL tidak tersedia")
	}
	var row struct {
		AITaskDTO
		Description string `gorm:"column:description"`
	}
	err := s.db.DB.WithContext(ctx).Raw(`
		SELECT
			t.adw_ai_task_id AS id,
			COALESCE(t.documentno, '') AS document_no,
			COALESCE(t.title, '') AS title,
			COALESCE(t.description, '') AS description,
			COALESCE(t.task_type, '') AS task_type,
			COALESCE(t.workflow_step, '') AS workflow_step,
			COALESCE(t.priority, 50) AS priority,
			COALESCE(t.status, '') AS status,
			t.adw_ai_employee_id AS employee_id,
			COALESCE(e.value, '') AS employee_code,
			COALESCE(e.name, '') AS employee_name,
			t.adw_customerpo_id AS customer_po_id,
			t.started_at,
			t.completed_at,
			COALESCE(t.duration_ms, 0) AS duration_ms,
			COALESCE(t.error_message, '') AS error_message,
			t.created AS created_at
		FROM adw_ai_task t
		LEFT JOIN adw_ai_employee e ON e.adw_ai_employee_id = t.adw_ai_employee_id
		WHERE t.adw_ai_task_id = ? AND t.isactive = 'Y' AND (? = 0 OR t.ad_client_id = ?)
		LIMIT 1
	`, taskID, clientID, clientID).Scan(&row).Error
	if err != nil {
		return nil, "", fmt.Errorf("gagal membaca adw_ai_task #%d: %w", taskID, err)
	}
	if row.ID <= 0 {
		return nil, "", fmt.Errorf("tugas #%d tidak ditemukan", taskID)
	}
	return &row.AITaskDTO, row.Description, nil
}

// CreateTask creates an orchestrated task in ADW_AI_Task via iDempiere REST API and optionally executes it with Qwen.
func (s *Service) CreateTask(
	ctx context.Context,
	token string,
	clientID, orgID, userID int,
	req CreateTaskRequest,
) (*TaskExecutionResultDTO, error) {
	if strings.TrimSpace(token) == "" {
		return nil, fmt.Errorf("token sesi iDempiere tidak ditemukan")
	}
	title := strings.TrimSpace(req.Title)
	if title == "" {
		return nil, fmt.Errorf("judul tugas wajib diisi")
	}

	readiness, err := s.CheckSchemaReadiness(ctx)
	if err != nil {
		return nil, err
	}
	if !readiness.Wave1Ready {
		return nil, fmt.Errorf("tabel Wave 1 belum tersedia di iDempiere")
	}

	target := strings.TrimSpace(req.EmployeeIDOrCode)
	if target == "" {
		target = "EMP_COORDINATOR"
	}
	emp, dataSource, err := s.GetEmployeeDetail(ctx, clientID, target)
	if err != nil {
		return nil, err
	}
	if dataSource != "idempiere" || emp.ID <= 0 {
		return nil, fmt.Errorf("karyawan AI belum diaktifkan di iDempiere. Klik tombol Aktifkan & Seed terlebih dahulu")
	}

	taskType := strings.ToUpper(strings.TrimSpace(req.TaskType))
	if !validTaskTypes[taskType] {
		taskType = defaultTaskTypeForRole(emp.RoleType)
	}

	priority := req.Priority
	if priority <= 0 {
		priority = 50
	} else if priority < 10 {
		priority = 10
	} else if priority > 90 {
		priority = 90
	}

	suffix := strings.ToUpper(generateUUIDv4()[:4])
	docNo := fmt.Sprintf("TSK-%s-%s", time.Now().Format("20060102-150405"), suffix)

	payload := map[string]interface{}{
		"AD_Org_ID":          orgID,
		"IsActive":           true,
		"DocumentNo":         docNo,
		"Title":              truncateRunes(title, 200),
		"Task_Type":          taskType,
		"Priority":           priority,
		"Status":             "ASSIGNED",
		"ADW_AI_Employee_ID": emp.ID,
		"Idempotency_Key":    generateUUIDv4(),
	}
	if desc := strings.TrimSpace(req.Description); desc != "" {
		payload["Description"] = desc
	}
	if step := strings.ToUpper(strings.TrimSpace(req.WorkflowStep)); validWorkflowSteps[step] {
		payload["Workflow_Step"] = step
	}
	if userID > 0 {
		payload["Requested_By_User_ID"] = userID
	}

	taskID, err := s.postAndExtractID(token, "adw_ai_task", payload, "Pembuatan tugas ADW_AI_Task")
	if err != nil {
		return nil, err
	}

	s.recordActionHistREST(token, orgID, emp.ID, emp.CurrentStatus, StatusAvailable, "TASK_ASSIGNED", "task.assign", title, 0, true)
	s.bus.Publish(StatusEvent{
		EventType:    "employee_status",
		ClientID:     clientID,
		EmployeeCode: emp.Value,
		Status:       StatusAvailable,
		TaskID:       &taskID,
		Message:      "Tugas baru diterima: " + truncateRunes(title, 65),
		Timestamp:    time.Now(),
	})

	if req.ExecuteNow {
		return s.RunTaskByID(ctx, token, clientID, orgID, taskID)
	}

	createdTask, _, err := s.queryTaskByID(ctx, clientID, taskID)
	if err != nil {
		createdTask = &AITaskDTO{
			ID:           taskID,
			DocumentNo:   docNo,
			Title:        title,
			TaskType:     taskType,
			Priority:     priority,
			Status:       "ASSIGNED",
			EmployeeID:   emp.ID,
			EmployeeCode: emp.Value,
			EmployeeName: emp.Name,
		}
	}

	return &TaskExecutionResultDTO{
		Task:     *createdTask,
		Executed: false,
	}, nil
}

// RunTaskByID executes an existing ADW_AI_Task using the assigned employee's Qwen prompt & live ERP context.
func (s *Service) RunTaskByID(ctx context.Context, token string, clientID, orgID, taskID int) (*TaskExecutionResultDTO, error) {
	if strings.TrimSpace(token) == "" {
		return nil, fmt.Errorf("token sesi iDempiere tidak ditemukan")
	}

	task, taskDesc, err := s.queryTaskByID(ctx, clientID, taskID)
	if err != nil {
		return nil, err
	}
	emp, dataSource, err := s.GetEmployeeDetail(ctx, clientID, fmt.Sprintf("%d", task.EmployeeID))
	if err != nil {
		return nil, err
	}
	if dataSource != "idempiere" || emp.ID <= 0 {
		return nil, fmt.Errorf("karyawan AI untuk task #%d belum aktif di iDempiere", taskID)
	}

	readiness, _ := s.CheckSchemaReadiness(ctx)
	qwenModel := s.resolveQwenModel(emp.ModelName)
	startTime := time.Now()
	startUTC := startTime.UTC().Format("2006-01-02T15:04:05Z")

	// Transition task & employee -> WORKING
	_, _ = s.idempiere.PutModel(token, "adw_ai_task", taskID, map[string]interface{}{
		"Status":        "WORKING",
		"Started_At":    startUTC,
		"Error_Message": nil,
	})
	_, _ = s.idempiere.PutModel(token, "adw_ai_employee", emp.ID, map[string]interface{}{
		"Current_Status":  StatusWorking,
		"Current_Task_ID": taskID,
		"Last_Active_At":  startUTC,
	})

	s.bus.Publish(StatusEvent{
		EventType:    "employee_status",
		ClientID:     clientID,
		EmployeeCode: emp.Value,
		Status:       StatusWorking,
		TaskID:       &taskID,
		Message:      "Mengerjakan tugas: " + truncateRunes(task.Title, 65),
		Timestamp:    time.Now(),
	})

	// Resolve prompt & instruction
	systemPrompt := BlueprintSystemPrompt(*emp)
	if readiness != nil && readiness.Wave2Ready && s.db != nil && s.db.DB != nil {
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

	taskPrompt := fmt.Sprintf(
		"TUGAS RESMI (%s)\nJudul: %s\nJenis Tugas: %s\nTahap Workflow: %s\nInstruksi Detail:\n%s\n\n"+
			"Berikan hasil eksekusi tugas ini secara konkret, terstruktur, dan siap ditindaklanjuti Marketing Manager.",
		task.DocumentNo,
		task.Title,
		task.TaskType,
		task.WorkflowStep,
		taskDesc,
	)

	reply, promptTok, compTok, latencyMs, callErr := s.callOllamaChat(
		ctx,
		qwenModel,
		[]ollamaChatMessage{
			{Role: "system", Content: systemPrompt + "\n\n" + erpSnapshot},
			{Role: "user", Content: taskPrompt},
		},
		emp.Temperature,
		emp.MaxTokens,
	)

	finishTime := time.Now()
	finishUTC := finishTime.UTC().Format("2006-01-02T15:04:05Z")
	totalMs := finishTime.Sub(startTime).Milliseconds()
	if totalMs <= 0 {
		totalMs = latencyMs
	}

	if callErr != nil {
		if readiness != nil && readiness.Wave2Ready {
			_, _ = s.idempiere.PostModel(token, "adw_ai_taskexec", map[string]interface{}{
				"AD_Org_ID":          orgID,
				"IsActive":           true,
				"ADW_AI_Task_ID":     taskID,
				"ADW_AI_Employee_ID": emp.ID,
				"Attempt_No":         1,
				"Status":             "FAILED",
				"Model_Provider":     "OLLAMA",
				"Model_Name":         qwenModel,
				"Prompt_Tokens":      promptTok,
				"Completion_Tokens":  compTok,
				"Total_Tokens":       promptTok + compTok,
				"Estimated_Cost_USD": 0,
				"Latency_Ms":         totalMs,
				"Input_Summary":      truncateRunes(taskPrompt, 400),
				"Error_Detail":       truncateRunes(callErr.Error(), 600),
				"Started_At":         startUTC,
				"Finished_At":        finishUTC,
			})
		}

		_, _ = s.idempiere.PutModel(token, "adw_ai_task", taskID, map[string]interface{}{
			"Status":        "FAILED",
			"Completed_At":  finishUTC,
			"Duration_Ms":   totalMs,
			"Error_Message": truncateRunes(callErr.Error(), 600),
		})
		_, _ = s.idempiere.PutModel(token, "adw_ai_employee", emp.ID, map[string]interface{}{
			"Current_Status":  StatusFailed,
			"Current_Task_ID": nil,
			"Last_Active_At":  finishUTC,
		})
		s.recordActionHistREST(token, orgID, emp.ID, StatusWorking, StatusFailed, "TASK_FAILED", "ollama.chat", callErr.Error(), totalMs, false)
		s.bus.Publish(StatusEvent{
			EventType:    "employee_status",
			ClientID:     clientID,
			EmployeeCode: emp.Value,
			Status:       StatusFailed,
			TaskID:       &taskID,
			Message:      "Tugas gagal: " + truncateRunes(callErr.Error(), 80),
			Timestamp:    time.Now(),
		})
		return nil, callErr
	}

	if readiness != nil && readiness.Wave2Ready {
		_, _ = s.idempiere.PostModel(token, "adw_ai_taskexec", map[string]interface{}{
			"AD_Org_ID":          orgID,
			"IsActive":           true,
			"ADW_AI_Task_ID":     taskID,
			"ADW_AI_Employee_ID": emp.ID,
			"Attempt_No":         1,
			"Status":             "SUCCEEDED",
			"Model_Provider":     "OLLAMA",
			"Model_Name":         qwenModel,
			"Prompt_Tokens":      promptTok,
			"Completion_Tokens":  compTok,
			"Total_Tokens":       promptTok + compTok,
			"Estimated_Cost_USD": 0,
			"Latency_Ms":         totalMs,
			"Input_Summary":      truncateRunes(taskPrompt, 400),
			"Output_Summary":     truncateRunes(reply, 1000),
			"Started_At":         startUTC,
			"Finished_At":        finishUTC,
		})
	}

	resultJSON, _ := json.Marshal(map[string]interface{}{
		"model_provider": "OLLAMA",
		"model_name":     qwenModel,
		"reply":          reply,
		"latency_ms":     totalMs,
	})

	_, _ = s.idempiere.PutModel(token, "adw_ai_task", taskID, map[string]interface{}{
		"Status":       "COMPLETED",
		"Completed_At": finishUTC,
		"Duration_Ms":  totalMs,
		"Result_JSON":  string(resultJSON),
	})
	_, _ = s.idempiere.PutModel(token, "adw_ai_employee", emp.ID, map[string]interface{}{
		"Current_Status":  StatusAvailable,
		"Current_Task_ID": nil,
		"Last_Active_At":  finishUTC,
	})
	s.recordActionHistREST(token, orgID, emp.ID, StatusWorking, StatusAvailable, "TASK_COMPLETED", "ollama.chat", reply, totalMs, true)

	s.bus.Publish(StatusEvent{
		EventType:    "employee_status",
		ClientID:     clientID,
		EmployeeCode: emp.Value,
		Status:       StatusAvailable,
		TaskID:       &taskID,
		Message:      "Tugas selesai: " + truncateRunes(reply, 75),
		Timestamp:    time.Now(),
	})

	updatedTask, _, err := s.queryTaskByID(ctx, clientID, taskID)
	if err != nil {
		task.Status = "COMPLETED"
		task.DurationMs = totalMs
		updatedTask = task
	}

	return &TaskExecutionResultDTO{
		Task:      *updatedTask,
		Executed:  true,
		Reply:     reply,
		ModelName: qwenModel,
		LatencyMs: totalMs,
	}, nil
}
