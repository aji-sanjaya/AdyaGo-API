package aioffice

import (
	"context"
	"fmt"
	"strconv"
	"strings"
	"time"

	"factoryhub-go/config"
	"factoryhub-go/internal/database"
	"factoryhub-go/internal/idempiere"
)

type Service struct {
	db        *database.DBInstance
	idempiere *idempiere.Client
	cfg       *config.Config
	bus       *EventBus
}

func NewService(dbInstance *database.DBInstance, idempiereClient *idempiere.Client, cfg *config.Config, bus *EventBus) *Service {
	if bus == nil {
		bus = NewEventBus()
	}
	return &Service{
		db:        dbInstance,
		idempiere: idempiereClient,
		cfg:       cfg,
		bus:       bus,
	}
}

// CheckSchemaReadiness inspects existing ADW_* tables in PostgreSQL using SELECT-only queries.
func (s *Service) CheckSchemaReadiness(ctx context.Context) (*SchemaReadinessReport, error) {
	specs := RequiredTables()
	existingSet := make(map[string]bool)

	if s.db != nil && s.db.DB != nil {
		var tableNames []string
		err := s.db.DB.WithContext(ctx).Raw(`
			SELECT LOWER(table_name)
			FROM information_schema.tables
			WHERE table_schema = current_schema()
			  AND LOWER(table_name) LIKE 'adw_%'
		`).Scan(&tableNames).Error
		if err != nil {
			return nil, fmt.Errorf("failed to inspect iDempiere schema readiness: %w", err)
		}
		for _, name := range tableNames {
			existingSet[strings.ToLower(strings.TrimSpace(name))] = true
		}
	}

	report := &SchemaReadinessReport{
		AllReady:      true,
		Wave1Ready:    true,
		Wave2Ready:    true,
		Wave3Ready:    true,
		TotalCount:    len(specs),
		MissingTables: make([]string, 0),
		Tables:        make([]SchemaTableStatus, 0, len(specs)),
	}

	for _, spec := range specs {
		exists := existingSet[strings.ToLower(spec.DBName)]
		if exists {
			report.ExistingCount++
		} else {
			report.AllReady = false
			report.MissingTables = append(report.MissingTables, spec.TableName)
			switch spec.Wave {
			case 1:
				report.Wave1Ready = false
			case 2:
				report.Wave2Ready = false
			case 3:
				report.Wave3Ready = false
			}
		}
		report.Tables = append(report.Tables, SchemaTableStatus{
			SchemaTableSpec: spec,
			Exists:          exists,
		})
	}

	return report, nil
}

// GetHealth returns live Phase 1 module readiness, configured AI providers, and event bus status.
func (s *Service) GetHealth(ctx context.Context) (*OfficeHealthResponse, error) {
	readiness, err := s.CheckSchemaReadiness(ctx)
	if err != nil {
		return nil, err
	}

	aiStatus := AIProviderStatus{
		OllamaURL:       s.ollamaBaseURL(),
		OllamaModel:     s.resolveQwenModel(""),
		OllamaReachable: s.probeOllama(ctx),
		ActiveMode:      "LOCAL_QWEN_ONLY",
	}
	redisConfigured := false
	if s.cfg != nil && s.cfg.AIOffice != nil {
		aiStatus.OpenAIConfigured = strings.TrimSpace(s.cfg.AIOffice.OpenAIAPIKey) != ""
		redisConfigured = strings.TrimSpace(s.cfg.AIOffice.RedisAddr) != ""
	}

	eventBusMode := "in-memory"
	if redisConfigured {
		eventBusMode = "in-memory+redis-configured"
	}

	return &OfficeHealthResponse{
		Status:          "ok",
		Module:          "AdyaAI Marketing Office",
		Version:         "1.0.0-phase1",
		SchemaReady:     readiness.AllReady,
		ExistingTables:  readiness.ExistingCount,
		TotalTables:     readiness.TotalCount,
		Wave1Ready:      readiness.Wave1Ready,
		Wave2Ready:      readiness.Wave2Ready,
		Wave3Ready:      readiness.Wave3Ready,
		AIProviders:     aiStatus,
		RedisConfigured: redisConfigured,
		EventBusMode:    eventBusMode,
		Timestamp:       time.Now(),
	}, nil
}

type rawRoomRow struct {
	ID             int     `gorm:"column:adw_vo_room_id"`
	RoomCode       string  `gorm:"column:room_code"`
	Name           string  `gorm:"column:name"`
	RoomType       string  `gorm:"column:room_type"`
	DepartmentCode string  `gorm:"column:department_code"`
	SignageText    string  `gorm:"column:signage_text"`
	PosX           float64 `gorm:"column:pos_x"`
	PosY           float64 `gorm:"column:pos_y"`
	PosZ           float64 `gorm:"column:pos_z"`
	Width          float64 `gorm:"column:width"`
	Depth          float64 `gorm:"column:depth"`
	FloorStyle     string  `gorm:"column:floor_style"`
}

type rawEmployeeRow struct {
	ID               int        `gorm:"column:adw_ai_employee_id"`
	Value            string     `gorm:"column:value"`
	Name             string     `gorm:"column:name"`
	JobTitle         string     `gorm:"column:job_title"`
	RoleType         string     `gorm:"column:role_type"`
	Department       string     `gorm:"column:department"`
	Description      string     `gorm:"column:description"`
	CurrentStatus    string     `gorm:"column:current_status"`
	CurrentTaskID    *int       `gorm:"column:current_task_id"`
	ModelProvider    string     `gorm:"column:model_provider"`
	ModelName        string     `gorm:"column:model_name"`
	FallbackProvider string     `gorm:"column:fallback_provider"`
	FallbackModel    string     `gorm:"column:fallback_model"`
	Temperature      float64    `gorm:"column:temperature"`
	MaxTokens        int        `gorm:"column:max_tokens"`
	LastActiveAt     *time.Time `gorm:"column:last_active_at"`
	SupervisorID     *int       `gorm:"column:supervisor_id"`
	DeskID           int        `gorm:"column:desk_id"`
	DeskCode         string     `gorm:"column:desk_code"`
	DeskName         string     `gorm:"column:desk_name"`
	DeskSignageText  string     `gorm:"column:desk_signage_text"`
	RoomID           int        `gorm:"column:room_id"`
	RoomCode         string     `gorm:"column:room_code"`
	DeskPosX         float64    `gorm:"column:desk_pos_x"`
	DeskPosY         float64    `gorm:"column:desk_pos_y"`
	DeskPosZ         float64    `gorm:"column:desk_pos_z"`
	DeskRotationY    float64    `gorm:"column:desk_rotation_y"`
	AvatarCode       string     `gorm:"column:avatar_code"`
	PrimaryColor     string     `gorm:"column:primary_color"`
	AccentColor      string     `gorm:"column:accent_color"`
	ModelPreset      string     `gorm:"column:model_preset"`
	IdleAnim         string     `gorm:"column:idle_anim"`
	WorkingAnim      string     `gorm:"column:working_anim"`
}

// GetOfficeBootstrap loads rooms and AI employees from iDempiere if Wave 1 exists & is seeded,
// or falls back honestly to Blueprint Preview mode without fabricating live task states.
func (s *Service) GetOfficeBootstrap(ctx context.Context, clientID int) (*OfficeBootstrapResponse, error) {
	readiness, err := s.CheckSchemaReadiness(ctx)
	if err != nil {
		return nil, err
	}

	resp := &OfficeBootstrapResponse{
		SchemaReady:   readiness.Wave1Ready,
		Seeded:        false,
		DataSource:    "blueprint_preview",
		ClientID:      clientID,
		MissingTables: readiness.MissingTables,
		Rooms:         BlueprintRooms(),
		Employees:     BlueprintEmployees(),
	}

	if !readiness.Wave1Ready || s.db == nil || s.db.DB == nil {
		return resp, nil
	}

	rooms, err := s.queryRooms(ctx, clientID)
	if err != nil {
		return nil, err
	}
	employees, err := s.queryEmployees(ctx, clientID, readiness)
	if err != nil {
		return nil, err
	}

	if len(rooms) > 0 || len(employees) > 0 {
		resp.Seeded = true
		resp.DataSource = "idempiere"
		if len(rooms) > 0 {
			resp.Rooms = rooms
		}
		if len(employees) > 0 {
			resp.Employees = employees
		}
	}

	return resp, nil
}

func (s *Service) queryRooms(ctx context.Context, clientID int) ([]OfficeRoomDTO, error) {
	var rows []rawRoomRow
	err := s.db.DB.WithContext(ctx).Raw(`
		SELECT
			adw_vo_room_id,
			COALESCE(room_code, '') AS room_code,
			COALESCE(name, '') AS name,
			COALESCE(room_type, 'WORKSTATION_ZONE') AS room_type,
			COALESCE(department_code, 'MKT') AS department_code,
			COALESCE(signage_text, '') AS signage_text,
			COALESCE(pos_x, 0) AS pos_x,
			COALESCE(pos_y, 0) AS pos_y,
			COALESCE(pos_z, 0) AS pos_z,
			COALESCE(width, 4) AS width,
			COALESCE(depth, 4) AS depth,
			COALESCE(floor_style, 'OAK_WOOD') AS floor_style
		FROM adw_vo_room
		WHERE isactive = 'Y'
		  AND (? = 0 OR ad_client_id = ?)
		ORDER BY pos_z ASC, pos_x ASC, adw_vo_room_id ASC
	`, clientID, clientID).Scan(&rows).Error
	if err != nil {
		return nil, fmt.Errorf("failed to query adw_vo_room: %w", err)
	}

	out := make([]OfficeRoomDTO, 0, len(rows))
	for _, r := range rows {
		out = append(out, OfficeRoomDTO{
			ID:             r.ID,
			RoomCode:       r.RoomCode,
			Name:           r.Name,
			RoomType:       r.RoomType,
			DepartmentCode: r.DepartmentCode,
			SignageText:    r.SignageText,
			PosX:           r.PosX,
			PosY:           r.PosY,
			PosZ:           r.PosZ,
			Width:          r.Width,
			Depth:          r.Depth,
			FloorStyle:     r.FloorStyle,
		})
	}
	return out, nil
}

func (s *Service) queryEmployees(ctx context.Context, clientID int, readiness *SchemaReadinessReport) ([]AIEmployeeDTO, error) {
	var rows []rawEmployeeRow
	err := s.db.DB.WithContext(ctx).Raw(`
		SELECT
			e.adw_ai_employee_id,
			COALESCE(e.value, '') AS value,
			COALESCE(e.name, '') AS name,
			COALESCE(e.job_title, '') AS job_title,
			COALESCE(e.role_type, '') AS role_type,
			COALESCE(e.department, 'Marketing') AS department,
			COALESCE(e.description, '') AS description,
			COALESCE(e.current_status, 'OFFLINE') AS current_status,
			e.current_task_id,
			COALESCE(e.model_provider, 'OLLAMA') AS model_provider,
			COALESCE(e.model_name, 'qwen3.5:4b') AS model_name,
			COALESCE(e.fallback_provider, '') AS fallback_provider,
			COALESCE(e.fallback_model, '') AS fallback_model,
			COALESCE(e.temperature, 0.1) AS temperature,
			COALESCE(e.max_tokens, 2048) AS max_tokens,
			e.last_active_at,
			e.supervisor_id,
			COALESCE(d.adw_vo_desk_id, 0) AS desk_id,
			COALESCE(d.desk_code, '') AS desk_code,
			COALESCE(d.name, '') AS desk_name,
			COALESCE(d.signage_text, '') AS desk_signage_text,
			COALESCE(d.adw_vo_room_id, 0) AS room_id,
			COALESCE(r.room_code, '') AS room_code,
			COALESCE(d.pos_x, 0) AS desk_pos_x,
			COALESCE(d.pos_y, 0) AS desk_pos_y,
			COALESCE(d.pos_z, 0) AS desk_pos_z,
			COALESCE(d.rotation_y, 0) AS desk_rotation_y,
			COALESCE(a.avatar_code, '') AS avatar_code,
			COALESCE(a.primary_color, '#4F46E5') AS primary_color,
			COALESCE(a.accent_color, '#06B6D4') AS accent_color,
			COALESCE(a.model_preset, 'STYLIZED_BOT') AS model_preset,
			COALESCE(a.idle_anim, 'IDLE_BREATHE') AS idle_anim,
			COALESCE(a.working_anim, 'TYPING_FAST') AS working_anim
		FROM adw_ai_employee e
		LEFT JOIN adw_vo_desk d ON d.adw_vo_desk_id = e.adw_vo_desk_id
		LEFT JOIN adw_vo_room r ON r.adw_vo_room_id = d.adw_vo_room_id
		LEFT JOIN adw_vo_avatar a ON a.adw_vo_avatar_id = e.adw_vo_avatar_id
		WHERE e.isactive = 'Y'
		  AND (? = 0 OR e.ad_client_id = ?)
		ORDER BY e.adw_ai_employee_id ASC
	`, clientID, clientID).Scan(&rows).Error
	if err != nil {
		return nil, fmt.Errorf("failed to query adw_ai_employee: %w", err)
	}

	bpByCode := make(map[string]AIEmployeeDTO)
	for _, bp := range BlueprintEmployees() {
		bpByCode[bp.Value] = bp
	}

	existingSet := make(map[string]bool)
	for _, t := range readiness.Tables {
		if t.Exists {
			existingSet[t.DBName] = true
		}
	}

	out := make([]AIEmployeeDTO, 0, len(rows))
	for _, r := range rows {
		status := strings.ToUpper(strings.TrimSpace(r.CurrentStatus))
		if !IsValidEmployeeStatus(status) {
			status = StatusOffline
		}

		bp := bpByCode[r.Value]
		emp := AIEmployeeDTO{
			ID:               r.ID,
			Value:            r.Value,
			Name:             r.Name,
			JobTitle:         r.JobTitle,
			RoleType:         r.RoleType,
			Department:       r.Department,
			Description:      r.Description,
			SupervisorID:     r.SupervisorID,
			SupervisorCode:   bp.SupervisorCode,
			CurrentStatus:    status,
			CurrentTaskID:    r.CurrentTaskID,
			CurrentActivity:  statusActivityDescription(status, r.CurrentTaskID),
			ModelProvider:    r.ModelProvider,
			ModelName:        r.ModelName,
			FallbackProvider: r.FallbackProvider,
			FallbackModel:    r.FallbackModel,
			Temperature:      r.Temperature,
			MaxTokens:        r.MaxTokens,
			LastActiveAt:     r.LastActiveAt,
			Desk: OfficeDeskDTO{
				ID:          r.DeskID,
				DeskCode:    r.DeskCode,
				Name:        r.DeskName,
				RoomID:      r.RoomID,
				RoomCode:    r.RoomCode,
				SignageText: r.DeskSignageText,
				PosX:        r.DeskPosX,
				PosY:        r.DeskPosY,
				PosZ:        r.DeskPosZ,
				RotationY:   r.DeskRotationY,
			},
			Avatar: AvatarDTO{
				AvatarCode:   r.AvatarCode,
				PrimaryColor: r.PrimaryColor,
				AccentColor:  r.AccentColor,
				ModelPreset:  r.ModelPreset,
				IdleAnim:     r.IdleAnim,
				WorkingAnim:  r.WorkingAnim,
			},
			Skills:            bp.Skills,
			Tools:             bp.Tools,
			PermissionSummary: bp.PermissionSummary,
		}

		if existingSet["adw_ai_agentskill"] {
			if skills := s.queryStringList(ctx, "SELECT COALESCE(name, skill_code) FROM adw_ai_agentskill WHERE adw_ai_employee_id = ? AND isactive = 'Y' ORDER BY proficiency_level DESC, adw_ai_agentskill_id", r.ID); len(skills) > 0 {
				emp.Skills = skills
			}
		}
		if existingSet["adw_ai_agenttool"] {
			if tools := s.queryStringList(ctx, "SELECT tool_code FROM adw_ai_agenttool WHERE adw_ai_employee_id = ? AND isactive = 'Y' ORDER BY adw_ai_agenttool_id", r.ID); len(tools) > 0 {
				emp.Tools = tools
			}
		}
		if existingSet["adw_ai_task"] {
			var statsRow struct {
				Completed int64 `gorm:"column:completed"`
				Failed    int64 `gorm:"column:failed"`
			}
			_ = s.db.DB.WithContext(ctx).Raw(`
				SELECT
					COALESCE(SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END), 0) AS completed,
					COALESCE(SUM(CASE WHEN status = 'FAILED' THEN 1 ELSE 0 END), 0) AS failed
				FROM adw_ai_task
				WHERE adw_ai_employee_id = ? AND isactive = 'Y'
			`, r.ID).Scan(&statsRow).Error
			emp.Stats.TasksCompleted = int(statsRow.Completed)
			emp.Stats.TasksFailed = int(statsRow.Failed)
		}
		if existingSet["adw_ai_taskexec"] {
			var avgMs float64
			_ = s.db.DB.WithContext(ctx).Raw(`
				SELECT COALESCE(AVG(latency_ms), 0)
				FROM adw_ai_taskexec
				WHERE adw_ai_employee_id = ? AND isactive = 'Y'
			`, r.ID).Scan(&avgMs).Error
			emp.Stats.AvgLatencyMs = avgMs
		}

		out = append(out, emp)
	}
	return out, nil
}

func (s *Service) queryStringList(ctx context.Context, sql string, arg interface{}) []string {
	var items []string
	if err := s.db.DB.WithContext(ctx).Raw(sql, arg).Scan(&items).Error; err != nil {
		return nil
	}
	return items
}

func statusActivityDescription(status string, taskID *int) string {
	switch status {
	case StatusAvailable:
		return "Siap menerima tugas PO customer"
	case StatusWorking:
		if taskID != nil {
			return fmt.Sprintf("Sedang memproses task #%d", *taskID)
		}
		return "Sedang memproses tugas"
	case StatusThinking:
		return "Sedang menganalisis data & konteks ERP"
	case StatusWaitingApproval:
		return "Menunggu persetujuan Marketing Manager"
	case StatusCompleted:
		return "Tugas terakhir selesai terverifikasi"
	case StatusFailed:
		return "Terhenti karena error, perlu pemeriksaan"
	default:
		return "Offline — menunggu tugas atau aktivasi layanan"
	}
}

// GetEmployees returns all AI employees (live from DB when Wave 1 exists, or blueprint preview).
func (s *Service) GetEmployees(ctx context.Context, clientID int) ([]AIEmployeeDTO, string, error) {
	boot, err := s.GetOfficeBootstrap(ctx, clientID)
	if err != nil {
		return nil, "", err
	}
	return boot.Employees, boot.DataSource, nil
}

// GetEmployeeDetail fetches a single AI employee by numeric ID or Value code, including recent history.
func (s *Service) GetEmployeeDetail(ctx context.Context, clientID int, idOrCode string) (*AIEmployeeDTO, string, error) {
	boot, err := s.GetOfficeBootstrap(ctx, clientID)
	if err != nil {
		return nil, "", err
	}

	targetID, numErr := strconv.Atoi(strings.TrimSpace(idOrCode))
	upperCode := strings.ToUpper(strings.TrimSpace(idOrCode))

	for i := range boot.Employees {
		emp := &boot.Employees[i]
		if (numErr == nil && emp.ID == targetID) || strings.ToUpper(emp.Value) == upperCode {
			if boot.SchemaReady && boot.Seeded && s.db != nil && s.db.DB != nil {
				var hist []AIEmployeeActionDTO
				_ = s.db.DB.WithContext(ctx).Raw(`
					SELECT
						adw_ai_actionhist_id AS id,
						adw_ai_task_id AS task_id,
						COALESCE(from_status, '') AS from_status,
						COALESCE(to_status, '') AS to_status,
						COALESCE(action_code, '') AS action_code,
						COALESCE(tool_name, '') AS tool_name,
						COALESCE(summary_text, '') AS summary,
						COALESCE(duration_ms, 0) AS duration_ms,
						(is_success = 'Y') AS is_success,
						created AS created_at
					FROM adw_ai_actionhist
					WHERE adw_ai_employee_id = ?
					  AND isactive = 'Y'
					ORDER BY created DESC
					LIMIT 20
				`, emp.ID).Scan(&hist).Error
				emp.ActionHistory = hist
			}
			return emp, boot.DataSource, nil
		}
	}

	return nil, boot.DataSource, fmt.Errorf("AI employee not found: %s", idOrCode)
}

// GetTasks returns orchestrated AI tasks using read-only queries when ADW_AI_Task exists.
func (s *Service) GetTasks(ctx context.Context, clientID int, limit int) (*AITasksResponse, error) {
	if limit <= 0 || limit > 100 {
		limit = 25
	}

	readiness, err := s.CheckSchemaReadiness(ctx)
	if err != nil {
		return nil, err
	}

	resp := &AITasksResponse{
		SchemaReady: readiness.Wave1Ready,
		DataSource:  "not_initialized",
		Tasks:       make([]AITaskDTO, 0),
	}

	if !readiness.Wave1Ready || s.db == nil || s.db.DB == nil {
		return resp, nil
	}

	var rows []AITaskDTO
	err = s.db.DB.WithContext(ctx).Raw(`
		SELECT
			t.adw_ai_task_id AS id,
			COALESCE(t.documentno, '') AS document_no,
			COALESCE(t.title, '') AS title,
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
		WHERE t.isactive = 'Y'
		  AND (? = 0 OR t.ad_client_id = ?)
		ORDER BY t.created DESC
		LIMIT ?
	`, clientID, clientID, limit).Scan(&rows).Error
	if err != nil {
		return nil, fmt.Errorf("failed to query adw_ai_task: %w", err)
	}

	resp.DataSource = "idempiere"
	if rows != nil {
		resp.Tasks = rows
	}
	return resp, nil
}

// GetCustomerPOs returns incoming Customer POs from ADW_CustomerPO when Wave 2 tables exist.
func (s *Service) GetCustomerPOs(ctx context.Context, clientID int, status string, limit int) (*CustomerPOListResponse, error) {
	if limit <= 0 || limit > 100 {
		limit = 25
	}
	status = strings.ToUpper(strings.TrimSpace(status))

	readiness, err := s.CheckSchemaReadiness(ctx)
	if err != nil {
		return nil, err
	}

	resp := &CustomerPOListResponse{
		SchemaReady: readiness.Wave2Ready,
		DataSource:  "not_initialized",
		Items:       make([]CustomerPOSummaryDTO, 0),
	}

	if !readiness.Wave2Ready || s.db == nil || s.db.DB == nil {
		return resp, nil
	}

	var rows []CustomerPOSummaryDTO
	err = s.db.DB.WithContext(ctx).Raw(`
		SELECT
			p.adw_customerpo_id AS id,
			COALESCE(p.documentno, '') AS document_no,
			COALESCE(p.customer_name_raw, '') AS customer_name_raw,
			COALESCE(p.customer_po_no, '') AS customer_po_no,
			COALESCE(p.source_channel, '') AS source_channel,
			COALESCE(p.workflow_status, '') AS workflow_status,
			COALESCE(p.validation_status, '') AS validation_status,
			COALESCE(p.extraction_confidence, 0) AS extraction_confidence,
			COALESCE(p.currency_code_raw, '') AS currency_code_raw,
			COALESCE(p.grandtotal_amt, 0) AS grand_total_amt,
			p.erp_order_id,
			COALESCE(p.erp_order_docno, '') AS erp_order_doc_no,
			COALESCE(p.qc_status, '') AS qc_status,
			p.email_received_at AS received_at,
			p.created AS created_at
		FROM adw_customerpo p
		WHERE p.isactive = 'Y'
		  AND COALESCE(p.is_deleted, 'N') = 'N'
		  AND (? = 0 OR p.ad_client_id = ?)
		  AND (? = '' OR UPPER(p.workflow_status) = ?)
		ORDER BY p.created DESC
		LIMIT ?
	`, clientID, clientID, status, status, limit).Scan(&rows).Error
	if err != nil {
		return nil, fmt.Errorf("failed to query adw_customerpo: %w", err)
	}

	resp.DataSource = "idempiere"
	if rows != nil {
		resp.Items = rows
	}
	return resp, nil
}

// GetDashboardSummary computes real KPI metrics strictly from database records (never hardcoded numbers).
func (s *Service) GetDashboardSummary(ctx context.Context, clientID int, period string) (*DashboardMetricsDTO, error) {
	period = strings.ToLower(strings.TrimSpace(period))
	days := 30
	switch period {
	case "daily":
		days = 1
	case "weekly":
		days = 7
	default:
		period = "monthly"
		days = 30
	}

	readiness, err := s.CheckSchemaReadiness(ctx)
	if err != nil {
		return nil, err
	}

	metrics := &DashboardMetricsDTO{
		SchemaReady: readiness.Wave2Ready,
		DataSource:  "not_initialized",
		Period:      period,
	}

	if !readiness.Wave2Ready || s.db == nil || s.db.DB == nil {
		return metrics, nil
	}

	cutoff := time.Now().AddDate(0, 0, -days)

	var poAgg struct {
		TotalReceived     int64   `gorm:"column:total_received"`
		Processed         int64   `gorm:"column:processed"`
		PendingReview     int64   `gorm:"column:pending_review"`
		Rejected          int64   `gorm:"column:rejected"`
		Exceptions        int64   `gorm:"column:exceptions"`
		SuccessfulERP     int64   `gorm:"column:successful_erp"`
		AvgDurationMs     float64 `gorm:"column:avg_duration_ms"`
		AvgConfidence     float64 `gorm:"column:avg_confidence"`
		QCPassedCount     int64   `gorm:"column:qc_passed_count"`
		QCTotalCount      int64   `gorm:"column:qc_total_count"`
		AutoCompleted     int64   `gorm:"column:auto_completed"`
	}

	err = s.db.DB.WithContext(ctx).Raw(`
		SELECT
			COUNT(*) AS total_received,
			COALESCE(SUM(CASE WHEN workflow_status = 'COMPLETED' THEN 1 ELSE 0 END), 0) AS processed,
			COALESCE(SUM(CASE WHEN workflow_status = 'PENDING_REVIEW' THEN 1 ELSE 0 END), 0) AS pending_review,
			COALESCE(SUM(CASE WHEN workflow_status = 'REJECTED' THEN 1 ELSE 0 END), 0) AS rejected,
			COALESCE(SUM(CASE WHEN workflow_status = 'FAILED' OR validation_status IN ('WARNING','NEEDS_HUMAN_REVIEW') THEN 1 ELSE 0 END), 0) AS exceptions,
			COALESCE(SUM(CASE WHEN erp_order_id IS NOT NULL AND erp_order_id > 0 THEN 1 ELSE 0 END), 0) AS successful_erp,
			COALESCE(AVG(NULLIF(processing_duration_ms, 0)), 0) AS avg_duration_ms,
			COALESCE(AVG(NULLIF(extraction_confidence, 0)), 0) AS avg_confidence,
			COALESCE(SUM(CASE WHEN qc_status = 'PASSED' THEN 1 ELSE 0 END), 0) AS qc_passed_count,
			COALESCE(SUM(CASE WHEN qc_status IS NOT NULL AND qc_status != '' THEN 1 ELSE 0 END), 0) AS qc_total_count,
			COALESCE(SUM(CASE WHEN workflow_status = 'COMPLETED' AND validation_status = 'VALID' THEN 1 ELSE 0 END), 0) AS auto_completed
		FROM adw_customerpo
		WHERE isactive = 'Y'
		  AND COALESCE(is_deleted, 'N') = 'N'
		  AND (? = 0 OR ad_client_id = ?)
		  AND created >= ?
	`, clientID, clientID, cutoff).Scan(&poAgg).Error
	if err != nil {
		return nil, fmt.Errorf("failed to aggregate adw_customerpo metrics: %w", err)
	}

	var execAgg struct {
		TotalCostUSD float64 `gorm:"column:total_cost_usd"`
		TotalExecs   int64   `gorm:"column:total_execs"`
	}
	err = s.db.DB.WithContext(ctx).Raw(`
		SELECT
			COALESCE(SUM(estimated_cost_usd), 0) AS total_cost_usd,
			COUNT(*) AS total_execs
		FROM adw_ai_taskexec
		WHERE isactive = 'Y'
		  AND (? = 0 OR ad_client_id = ?)
		  AND created >= ?
	`, clientID, clientID, cutoff).Scan(&execAgg).Error
	if err != nil {
		return nil, fmt.Errorf("failed to aggregate adw_ai_taskexec metrics: %w", err)
	}

	metrics.DataSource = "idempiere"
	metrics.TotalPOReceived = poAgg.TotalReceived
	metrics.POProcessed = poAgg.Processed
	metrics.POPendingReview = poAgg.PendingReview
	metrics.PORejected = poAgg.Rejected
	metrics.POExceptions = poAgg.Exceptions
	metrics.SuccessfulERPTransactions = poAgg.SuccessfulERP
	metrics.AvgProcessingTimeMs = poAgg.AvgDurationMs
	metrics.DataExtractionAccuracy = poAgg.AvgConfidence * 100
	if poAgg.QCTotalCount > 0 {
		metrics.ERPInputAccuracy = (float64(poAgg.QCPassedCount) / float64(poAgg.QCTotalCount)) * 100
	}
	if poAgg.TotalReceived > 0 {
		metrics.StraightThroughRate = (float64(poAgg.AutoCompleted) / float64(poAgg.TotalReceived)) * 100
	}
	metrics.AIAPICostUSD = execAgg.TotalCostUSD
	metrics.TotalTaskExecutions = execAgg.TotalExecs

	return metrics, nil
}
