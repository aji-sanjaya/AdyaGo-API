package aioffice

import "time"

// Official AI Employee runtime statuses synced with ADW_AI_Employee.Current_Status.
const (
	StatusAvailable       = "AVAILABLE"
	StatusWorking         = "WORKING"
	StatusThinking        = "THINKING"
	StatusWaitingApproval = "WAITING_APPROVAL"
	StatusCompleted       = "COMPLETED"
	StatusFailed          = "FAILED"
	StatusOffline         = "OFFLINE"
)

var validEmployeeStatuses = map[string]bool{
	StatusAvailable:       true,
	StatusWorking:         true,
	StatusThinking:        true,
	StatusWaitingApproval: true,
	StatusCompleted:       true,
	StatusFailed:          true,
	StatusOffline:         true,
}

// IsValidEmployeeStatus checks whether status matches one of the 7 official employee statuses.
func IsValidEmployeeStatus(status string) bool {
	return validEmployeeStatuses[status]
}

// SchemaTableSpec describes a required custom iDempiere ADW_* table.
type SchemaTableSpec struct {
	Wave        int    `json:"wave"`
	Domain      string `json:"domain"`
	TableName   string `json:"table_name"`
	DBName      string `json:"db_name"`
	Description string `json:"description"`
}

// SchemaTableStatus adds live PostgreSQL existence status to SchemaTableSpec.
type SchemaTableStatus struct {
	SchemaTableSpec
	Exists bool `json:"exists"`
}

// SchemaReadinessReport summarizes which waves of ADW_* tables exist in iDempiere PostgreSQL.
type SchemaReadinessReport struct {
	AllReady      bool                `json:"all_ready"`
	Wave1Ready    bool                `json:"wave1_ready"`
	Wave2Ready    bool                `json:"wave2_ready"`
	Wave3Ready    bool                `json:"wave3_ready"`
	ExistingCount int                 `json:"existing_count"`
	TotalCount    int                 `json:"total_count"`
	MissingTables []string            `json:"missing_tables"`
	Tables        []SchemaTableStatus `json:"tables"`
}

// OfficeRoomDTO describes a spatial room or workstation zone in the virtual office.
type OfficeRoomDTO struct {
	ID             int     `json:"id"`
	RoomCode       string  `json:"room_code"`
	Name           string  `json:"name"`
	RoomType       string  `json:"room_type"`
	DepartmentCode string  `json:"department_code"`
	SignageText    string  `json:"signage_text"`
	PosX           float64 `json:"pos_x"`
	PosY           float64 `json:"pos_y"`
	PosZ           float64 `json:"pos_z"`
	Width          float64 `json:"width"`
	Depth          float64 `json:"depth"`
	FloorStyle     string  `json:"floor_style"`
}

// OfficeDeskDTO describes an individual workstation desk and spatial transform.
type OfficeDeskDTO struct {
	ID          int     `json:"id"`
	DeskCode    string  `json:"desk_code"`
	Name        string  `json:"name"`
	RoomID      int     `json:"room_id"`
	RoomCode    string  `json:"room_code"`
	SignageText string  `json:"signage_text"`
	PosX        float64 `json:"pos_x"`
	PosY        float64 `json:"pos_y"`
	PosZ        float64 `json:"pos_z"`
	RotationY   float64 `json:"rotation_y"`
}

// AvatarDTO defines visual styling parameters for a 3D AI employee avatar.
type AvatarDTO struct {
	AvatarCode   string `json:"avatar_code"`
	PrimaryColor string `json:"primary_color"`
	AccentColor  string `json:"accent_color"`
	ModelPreset  string `json:"model_preset"`
	IdleAnim     string `json:"idle_anim"`
	WorkingAnim  string `json:"working_anim"`
}

// AIEmployeeStatsDTO reports real execution metrics calculated from database records.
type AIEmployeeStatsDTO struct {
	TasksCompleted int     `json:"tasks_completed"`
	TasksFailed    int     `json:"tasks_failed"`
	AvgLatencyMs   float64 `json:"avg_latency_ms"`
}

// AIEmployeeActionDTO represents a single entry in an AI employee's action history.
type AIEmployeeActionDTO struct {
	ID         int        `json:"id"`
	TaskID     *int       `json:"task_id,omitempty"`
	FromStatus string     `json:"from_status"`
	ToStatus   string     `json:"to_status"`
	ActionCode string     `json:"action_code"`
	ToolName   string     `json:"tool_name,omitempty"`
	Summary    string     `json:"summary"`
	DurationMs int64      `json:"duration_ms"`
	IsSuccess  bool       `json:"is_success"`
	CreatedAt  *time.Time `json:"created_at,omitempty"`
}

// AIEmployeeDTO holds full configuration, live status, workstation, tools, and permissions for an AI employee.
type AIEmployeeDTO struct {
	ID                int                   `json:"id"`
	Value             string                `json:"value"`
	Name              string                `json:"name"`
	JobTitle          string                `json:"job_title"`
	RoleType          string                `json:"role_type"`
	Department        string                `json:"department"`
	Description       string                `json:"description"`
	SupervisorID      *int                  `json:"supervisor_id,omitempty"`
	SupervisorCode    string                `json:"supervisor_code,omitempty"`
	CurrentStatus     string                `json:"current_status"`
	CurrentTaskID     *int                  `json:"current_task_id,omitempty"`
	CurrentActivity   string                `json:"current_activity"`
	ModelProvider     string                `json:"model_provider"`
	ModelName         string                `json:"model_name"`
	FallbackProvider  string                `json:"fallback_provider,omitempty"`
	FallbackModel     string                `json:"fallback_model,omitempty"`
	Temperature       float64               `json:"temperature"`
	MaxTokens         int                   `json:"max_tokens"`
	LastActiveAt      *time.Time            `json:"last_active_at,omitempty"`
	Desk              OfficeDeskDTO         `json:"desk"`
	Avatar            AvatarDTO             `json:"avatar"`
	Skills            []string              `json:"skills"`
	Tools             []string              `json:"tools"`
	PermissionSummary []string              `json:"permission_summary"`
	Stats             AIEmployeeStatsDTO    `json:"stats"`
	ActionHistory     []AIEmployeeActionDTO `json:"action_history,omitempty"`
}

// OfficeBootstrapResponse returns rooms and employees along with explicit schema readiness metadata.
type OfficeBootstrapResponse struct {
	SchemaReady   bool            `json:"schema_ready"`
	Seeded        bool            `json:"seeded"`
	DataSource    string          `json:"data_source"`
	ClientID      int             `json:"client_id"`
	MissingTables []string        `json:"missing_tables"`
	Rooms         []OfficeRoomDTO `json:"rooms"`
	Employees     []AIEmployeeDTO `json:"employees"`
}

// AITaskDTO represents an orchestrated task assigned to an AI employee.
type AITaskDTO struct {
	ID             int        `json:"id"`
	DocumentNo     string     `json:"document_no"`
	Title          string     `json:"title"`
	TaskType       string     `json:"task_type"`
	WorkflowStep   string     `json:"workflow_step,omitempty"`
	Priority       int        `json:"priority"`
	Status         string     `json:"status"`
	EmployeeID     int        `json:"employee_id"`
	EmployeeCode   string     `json:"employee_code"`
	EmployeeName   string     `json:"employee_name"`
	CustomerPOID   *int       `json:"customer_po_id,omitempty"`
	StartedAt      *time.Time `json:"started_at,omitempty"`
	CompletedAt    *time.Time `json:"completed_at,omitempty"`
	DurationMs     int64      `json:"duration_ms"`
	ErrorMessage   string     `json:"error_message,omitempty"`
	CreatedAt      *time.Time `json:"created_at,omitempty"`
}

// AITasksResponse wraps task query results with schema readiness metadata.
type AITasksResponse struct {
	SchemaReady bool        `json:"schema_ready"`
	DataSource  string      `json:"data_source"`
	Tasks       []AITaskDTO `json:"tasks"`
}

// CustomerPOSummaryDTO represents a Customer PO record in the Marketing automation pipeline.
type CustomerPOSummaryDTO struct {
	ID                   int        `json:"id"`
	DocumentNo           string     `json:"document_no"`
	CustomerNameRaw      string     `json:"customer_name_raw"`
	CustomerPONo         string     `json:"customer_po_no"`
	SourceChannel        string     `json:"source_channel"`
	WorkflowStatus       string     `json:"workflow_status"`
	ValidationStatus     string     `json:"validation_status"`
	ExtractionConfidence float64    `json:"extraction_confidence"`
	CurrencyCodeRaw      string     `json:"currency_code_raw"`
	GrandTotalAmt        float64    `json:"grand_total_amt"`
	ERPOrderID           *int       `json:"erp_order_id,omitempty"`
	ERPOrderDocNo        string     `json:"erp_order_doc_no,omitempty"`
	QCStatus             string     `json:"qc_status,omitempty"`
	ReceivedAt           *time.Time `json:"received_at,omitempty"`
	CreatedAt            *time.Time `json:"created_at,omitempty"`
}

// CustomerPOListResponse wraps Customer PO records with schema readiness metadata.
type CustomerPOListResponse struct {
	SchemaReady bool                   `json:"schema_ready"`
	DataSource  string                 `json:"data_source"`
	Items       []CustomerPOSummaryDTO `json:"items"`
}

// DashboardMetricsDTO contains real KPI counters computed strictly from database records.
type DashboardMetricsDTO struct {
	SchemaReady              bool    `json:"schema_ready"`
	DataSource               string  `json:"data_source"`
	Period                   string  `json:"period"`
	TotalPOReceived          int64   `json:"total_po_received"`
	POProcessed              int64   `json:"po_processed"`
	POPendingReview          int64   `json:"po_pending_review"`
	PORejected               int64   `json:"po_rejected"`
	POExceptions             int64   `json:"po_exceptions"`
	SuccessfulERPTransactions int64  `json:"successful_erp_transactions"`
	AvgProcessingTimeMs      float64 `json:"avg_processing_time_ms"`
	DataExtractionAccuracy   float64 `json:"data_extraction_accuracy"`
	ERPInputAccuracy         float64 `json:"erp_input_accuracy"`
	StraightThroughRate      float64 `json:"straight_through_rate"`
	AIAPICostUSD             float64 `json:"ai_api_cost_usd"`
	TotalTaskExecutions      int64   `json:"total_task_executions"`
}

// AIProviderStatus summarizes configured AI runtimes without leaking secret keys.
type AIProviderStatus struct {
	OllamaURL        string `json:"ollama_url"`
	OllamaModel      string `json:"ollama_model"`
	OllamaReachable  bool   `json:"ollama_reachable"`
	OpenAIConfigured bool   `json:"openai_configured"`
	ActiveMode       string `json:"active_mode"`
}

// OfficeHealthResponse reports Phase 1 readiness and configured services.
type OfficeHealthResponse struct {
	Status          string           `json:"status"`
	Module          string           `json:"module"`
	Version         string           `json:"version"`
	SchemaReady     bool             `json:"schema_ready"`
	ExistingTables  int              `json:"existing_tables"`
	TotalTables     int              `json:"total_tables"`
	Wave1Ready      bool             `json:"wave1_ready"`
	Wave2Ready      bool             `json:"wave2_ready"`
	Wave3Ready      bool             `json:"wave3_ready"`
	AIProviders     AIProviderStatus `json:"ai_providers"`
	RedisConfigured bool             `json:"redis_configured"`
	EventBusMode    string           `json:"event_bus_mode"`
	Timestamp       time.Time        `json:"timestamp"`
}

// StatusEvent represents a real-time SSE notification emitted when agent/task state changes.
type StatusEvent struct {
	EventType    string    `json:"event_type"`
	ClientID     int       `json:"client_id"`
	EmployeeCode string    `json:"employee_code,omitempty"`
	Status       string    `json:"status,omitempty"`
	TaskID       *int      `json:"task_id,omitempty"`
	Message      string    `json:"message"`
	Timestamp    time.Time `json:"timestamp"`
}

// SeedOfficeResponse reports counts of objects created or synced via iDempiere REST API.
type SeedOfficeResponse struct {
	RoomsCreated      int    `json:"rooms_created"`
	DesksCreated      int    `json:"desks_created"`
	AvatarsCreated    int    `json:"avatars_created"`
	EmployeesCreated  int    `json:"employees_created"`
	EmployeesUpdated  int    `json:"employees_updated"`
	GovernanceCreated int    `json:"governance_created"`
	ModelProvider     string `json:"model_provider"`
	ModelName         string `json:"model_name"`
	Message           string `json:"message"`
}

// EmployeeChatRequest carries a user message for a 1-on-1 AI employee session.
type EmployeeChatRequest struct {
	Message     string `json:"message"`
	SessionUUID string `json:"session_uuid,omitempty"`
}

// EmployeeChatMessageDTO represents a single stored or live chat message turn.
type EmployeeChatMessageDTO struct {
	ID            int        `json:"id"`
	SeqNo         int        `json:"seq_no"`
	RoleName      string     `json:"role_name"`
	Content       string     `json:"content"`
	ModelProvider string     `json:"model_provider,omitempty"`
	ModelName     string     `json:"model_name,omitempty"`
	LatencyMs     int64      `json:"latency_ms"`
	CreatedAt     *time.Time `json:"created_at,omitempty"`
}

// EmployeeChatResponse returns Qwen's answer, telemetry, and persistence status.
type EmployeeChatResponse struct {
	SessionUUID    string                   `json:"session_uuid"`
	ConversationID int                      `json:"conversation_id"`
	EmployeeCode   string                   `json:"employee_code"`
	EmployeeName   string                   `json:"employee_name"`
	ModelProvider  string                   `json:"model_provider"`
	ModelName      string                   `json:"model_name"`
	Reply          string                   `json:"reply"`
	LatencyMs      int64                    `json:"latency_ms"`
	Status         string                   `json:"status"`
	Persisted      bool                     `json:"persisted"`
	Messages       []EmployeeChatMessageDTO `json:"messages"`
}

// EmployeeSkillItemDTO represents a skill record stored in ADW_AI_AgentSkill.
type EmployeeSkillItemDTO struct {
	ID               int    `json:"id"`
	SkillCode        string `json:"skill_code"`
	Name             string `json:"name"`
	Category         string `json:"category"`
	ProficiencyLevel int    `json:"proficiency_level"`
}

// EmployeeConfigResponse bundles editable employee metadata, active prompt, and skills.
type EmployeeConfigResponse struct {
	Employee           AIEmployeeDTO          `json:"employee"`
	InstructionID      int                    `json:"instruction_id"`
	InstructionVersion int                    `json:"instruction_version"`
	InstructionTitle   string                 `json:"instruction_title"`
	SystemPrompt       string                 `json:"system_prompt"`
	SkillItems         []EmployeeSkillItemDTO `json:"skill_items"`
}

// UpdateEmployeeConfigRequest updates employee profile, Qwen tuning, SOP prompt, and optional new skill.
type UpdateEmployeeConfigRequest struct {
	Name             string   `json:"name"`
	JobTitle         string   `json:"job_title"`
	Description      string   `json:"description"`
	CurrentStatus    string   `json:"current_status"`
	ModelName        string   `json:"model_name"`
	Temperature      *float64 `json:"temperature,omitempty"`
	MaxTokens        *int     `json:"max_tokens,omitempty"`
	SystemPrompt     string   `json:"system_prompt"`
	NewSkillName     string   `json:"new_skill_name,omitempty"`
	NewSkillCategory string   `json:"new_skill_category,omitempty"`
}

// CreateTaskRequest assigns a manual or scheduled task to an AI employee.
type CreateTaskRequest struct {
	EmployeeIDOrCode string `json:"employee_id_or_code"`
	Title            string `json:"title"`
	Description      string `json:"description"`
	TaskType         string `json:"task_type"`
	WorkflowStep     string `json:"workflow_step,omitempty"`
	Priority         int    `json:"priority"`
	ExecuteNow       bool   `json:"execute_now"`
}

// TaskExecutionResultDTO returns created/executed task metadata and Qwen output when executed.
type TaskExecutionResultDTO struct {
	Task      AITaskDTO `json:"task"`
	Executed  bool      `json:"executed"`
	Reply     string    `json:"reply,omitempty"`
	ModelName string    `json:"model_name,omitempty"`
	LatencyMs int64     `json:"latency_ms"`
	Error     string    `json:"error,omitempty"`
}

// EmailTriggerSettings holds structured IMAP/PO filtering settings stored in ADW_AI_IntConfig.Settings_JSON.
type EmailTriggerSettings struct {
	IMAPHost             string   `json:"imap_host"`
	IMAPPort             int      `json:"imap_port"`
	UseTLS               bool     `json:"use_tls"`
	Folder               string   `json:"folder"`
	SubjectKeywords      []string `json:"subject_keywords"`
	AllowedSenders       []string `json:"allowed_senders"`
	AutoCreatePO         bool     `json:"auto_create_po"`
	AssignedEmployeeCode string   `json:"assigned_employee_code"`
	// Microsoft 365 (Graph OAuth2) non-secret identifiers
	TenantID string `json:"tenant_id,omitempty"`
	ClientID string `json:"client_id,omitempty"`
}

// EmailTriggerDTO combines ADW_AI_IntConfig and ADW_AI_IntConn without ever leaking secrets.
type EmailTriggerDTO struct {
	ConfigID          int                  `json:"config_id"`
	ConnID            int                  `json:"conn_id"`
	ConfigKey         string               `json:"config_key"`
	ConnectionCode    string               `json:"connection_code"`
	IntegrationType   string               `json:"integration_type"`
	Name              string               `json:"name"`
	AccountIdentifier string               `json:"account_identifier"`
	AuthType          string               `json:"auth_type"`
	SecretEnvRef      string               `json:"secret_env_ref"`
	SecretConfigured  bool                 `json:"secret_configured"`
	BaseURL           string               `json:"base_url"`
	PollIntervalSec   int                  `json:"poll_interval_sec"`
	TimeoutSec        int                  `json:"timeout_sec"`
	IsEnabled         bool                 `json:"is_enabled"`
	HealthStatus      string               `json:"health_status"`
	LastCheckedAt     *time.Time           `json:"last_checked_at,omitempty"`
	LastError         string               `json:"last_error,omitempty"`
	Settings          EmailTriggerSettings `json:"settings"`
}

// SaveEmailTriggerRequest creates or updates a Customer PO email trigger account via REST API.
type SaveEmailTriggerRequest struct {
	ConfigID             int      `json:"config_id,omitempty"`
	ConnID               int      `json:"conn_id,omitempty"`
	IntegrationType      string   `json:"integration_type"`
	Name                 string   `json:"name"`
	AccountIdentifier    string   `json:"account_identifier"`
	AuthType             string   `json:"auth_type"`
	SecretEnvRef         string   `json:"secret_env_ref"`
	IMAPHost             string   `json:"imap_host"`
	IMAPPort             int      `json:"imap_port"`
	UseTLS               bool     `json:"use_tls"`
	Folder               string   `json:"folder"`
	SubjectKeywords      []string `json:"subject_keywords"`
	AllowedSenders       []string `json:"allowed_senders"`
	PollIntervalSec      int      `json:"poll_interval_sec"`
	IsEnabled            bool     `json:"is_enabled"`
	AutoCreatePO         bool     `json:"auto_create_po"`
	AssignedEmployeeCode string   `json:"assigned_employee_code,omitempty"`
	TenantID             string   `json:"tenant_id,omitempty"`
	ClientID             string   `json:"client_id,omitempty"`
}

// EmailTestResultDTO reports real IMAP TLS handshake & login probe outcome.
type EmailTestResultDTO struct {
	Success       bool   `json:"success"`
	HealthStatus  string `json:"health_status"`
	LatencyMs     int64  `json:"latency_ms"`
	InboxMessages int    `json:"inbox_messages"`
	Message       string `json:"message"`
	EnvHint       string `json:"env_hint,omitempty"`
}

// EmailPollResultDTO reports outcomes from scanning a PO inbox trigger.
type EmailPollResultDTO struct {
	Success           bool     `json:"success"`
	ScannedCount      int      `json:"scanned_count"`
	MatchedCount      int      `json:"matched_count"`
	CreatedPOs        int      `json:"created_pos"`
	SkippedDuplicates int      `json:"skipped_duplicates"`
	CreatedTasks      int      `json:"created_tasks"`
	Message           string   `json:"message"`
	Details           []string `json:"details"`
}
