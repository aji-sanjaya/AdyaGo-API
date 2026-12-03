package aioffice

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"factoryhub-go/config"
	"github.com/gin-gonic/gin"
)

func TestRequiredTablesManifest(t *testing.T) {
	tables := RequiredTables()
	if len(tables) != 26 {
		t.Fatalf("expected 26 required ADW_* tables, got %d", len(tables))
	}

	seen := make(map[string]bool)
	waveCounts := map[int]int{}
	for _, tbl := range tables {
		if seen[tbl.DBName] {
			t.Fatalf("duplicate db_name in manifest: %s", tbl.DBName)
		}
		seen[tbl.DBName] = true
		waveCounts[tbl.Wave]++
	}

	if waveCounts[1] != 6 || waveCounts[2] != 12 || waveCounts[3] != 8 {
		t.Fatalf("unexpected wave counts: %+v", waveCounts)
	}
}

func TestBlueprintRoomsAndEmployees(t *testing.T) {
	rooms := BlueprintRooms()
	if len(rooms) != 9 {
		t.Fatalf("expected 9 office zones, got %d", len(rooms))
	}

	employees := BlueprintEmployees()
	if len(employees) != 7 {
		t.Fatalf("expected 7 AI employees, got %d", len(employees))
	}

	seenCodes := make(map[string]bool)
	for _, emp := range employees {
		if seenCodes[emp.Value] {
			t.Fatalf("duplicate employee code: %s", emp.Value)
		}
		seenCodes[emp.Value] = true
		if !IsValidEmployeeStatus(emp.CurrentStatus) {
			t.Fatalf("employee %s has invalid status %q", emp.Value, emp.CurrentStatus)
		}
		if len(emp.Tools) == 0 || len(emp.PermissionSummary) == 0 {
			t.Fatalf("employee %s missing tools or permissions", emp.Value)
		}
		if emp.ModelProvider != "OLLAMA" || emp.ModelName != "qwen3.5:4b" {
			t.Fatalf("employee %s must use OLLAMA/qwen3.5:4b, got %s/%s", emp.Value, emp.ModelProvider, emp.ModelName)
		}
		if emp.FallbackProvider != "" || emp.FallbackModel != "" {
			t.Fatalf("employee %s must not have non-Qwen fallback, got %s/%s", emp.Value, emp.FallbackProvider, emp.FallbackModel)
		}
	}
}

func TestIsValidEmployeeStatus(t *testing.T) {
	valid := []string{
		StatusAvailable,
		StatusWorking,
		StatusThinking,
		StatusWaitingApproval,
		StatusCompleted,
		StatusFailed,
		StatusOffline,
	}
	for _, s := range valid {
		if !IsValidEmployeeStatus(s) {
			t.Fatalf("expected %q to be valid", s)
		}
	}
	for _, bad := range []string{"", "IDLE", "HACKED", "working"} {
		if IsValidEmployeeStatus(bad) {
			t.Fatalf("expected %q to be invalid", bad)
		}
	}
}

func TestEventBusPubSub(t *testing.T) {
	bus := NewEventBus()
	ch, unsub := bus.Subscribe()
	defer unsub()

	if bus.SubscriberCount() != 1 {
		t.Fatalf("expected 1 subscriber, got %d", bus.SubscriberCount())
	}

	want := StatusEvent{
		EventType:    "employee_status",
		ClientID:     1000000,
		EmployeeCode: "EMP_PO_READER",
		Status:       StatusWorking,
		Message:      "Extracting PO-2026-001",
		Timestamp:    time.Now(),
	}
	bus.Publish(want)

	select {
	case got := <-ch:
		if got.EmployeeCode != want.EmployeeCode || got.Status != want.Status {
			t.Fatalf("unexpected event payload: %+v", got)
		}
	case <-time.After(time.Second):
		t.Fatal("timed out waiting for event")
	}

	unsub()
	if bus.SubscriberCount() != 0 {
		t.Fatalf("expected 0 subscribers after unsubscribe, got %d", bus.SubscriberCount())
	}
}

func TestOfflineHandlersWithoutDB(t *testing.T) {
	gin.SetMode(gin.TestMode)
	cfg := &config.Config{
		AIOffice: &config.AIOfficeConfig{
			OllamaBaseURL: "http://localhost:11434",
			OllamaModel:   "qwen3.5:4b",
		},
	}
	bus := NewEventBus()
	svc := NewService(nil, nil, cfg, bus)
	handler := NewHandler(svc, bus)

	r := gin.New()
	v1 := r.Group("/api/v1")
	v1.Use(func(c *gin.Context) {
		c.Set("client_id", 1000000)
		c.Next()
	})
	handler.RegisterRoutes(v1)

	t.Run("GET /health", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/v1/ai-office/health", nil)
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d: %s", w.Code, w.Body.String())
		}
		var body OfficeHealthResponse
		if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
			t.Fatalf("unmarshal health: %v", err)
		}
		if body.TotalTables != 26 || body.ExistingTables != 0 || body.SchemaReady {
			t.Fatalf("unexpected health body: %+v", body)
		}
	})

	t.Run("GET /schema-status", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/v1/ai-office/schema-status", nil)
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d", w.Code)
		}
		var report SchemaReadinessReport
		if err := json.Unmarshal(w.Body.Bytes(), &report); err != nil {
			t.Fatalf("unmarshal schema-status: %v", err)
		}
		if len(report.MissingTables) != 26 || report.Wave1Ready {
			t.Fatalf("expected 26 missing tables, got %d", len(report.MissingTables))
		}
	})

	t.Run("GET /bootstrap", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/v1/ai-office/bootstrap", nil)
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d", w.Code)
		}
		var boot OfficeBootstrapResponse
		if err := json.Unmarshal(w.Body.Bytes(), &boot); err != nil {
			t.Fatalf("unmarshal bootstrap: %v", err)
		}
		if boot.DataSource != "blueprint_preview" || len(boot.Rooms) != 9 || len(boot.Employees) != 7 {
			t.Fatalf("unexpected bootstrap payload: source=%s rooms=%d emps=%d", boot.DataSource, len(boot.Rooms), len(boot.Employees))
		}
	})

	t.Run("GET /dashboard returns honest zeroed metrics", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/v1/ai-office/dashboard?period=weekly", nil)
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d", w.Code)
		}
		var dash DashboardMetricsDTO
		if err := json.Unmarshal(w.Body.Bytes(), &dash); err != nil {
			t.Fatalf("unmarshal dashboard: %v", err)
		}
		if dash.SchemaReady || dash.Period != "weekly" || dash.TotalPOReceived != 0 {
			t.Fatalf("unexpected dashboard payload: %+v", dash)
		}
	})

	t.Run("GET /employees/:id lookup by code", func(t *testing.T) {
		emp, src, err := svc.GetEmployeeDetail(context.Background(), 1000000, "EMP_COORDINATOR")
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if src != "blueprint_preview" || emp.Value != "EMP_COORDINATOR" {
			t.Fatalf("unexpected employee detail: src=%s val=%s", src, emp.Value)
		}
	})
}

func TestChatWithEmployeeEmitsRealSSEAndUsesQwen(t *testing.T) {
	var capturedModel string
	var capturedThink bool

	ollamaSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/api/tags" {
			_, _ = w.Write([]byte(`{"models":[{"name":"qwen3.5:4b"}]}`))
			return
		}
		if r.URL.Path != "/api/chat" {
			http.NotFound(w, r)
			return
		}
		var req ollamaChatRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		capturedModel = req.Model
		capturedThink = req.Think

		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(ollamaChatResponse{
			Model:           req.Model,
			Message:         ollamaChatMessage{Role: "assistant", Content: "Halo Manager Marketing, saya siap memantau PO customer."},
			Done:            true,
			PromptEvalCount: 42,
			EvalCount:       18,
		})
	}))
	defer ollamaSrv.Close()

	cfg := &config.Config{
		AIOffice: &config.AIOfficeConfig{
			OllamaBaseURL: ollamaSrv.URL,
			OllamaModel:   "qwen3.5:4b",
		},
	}
	bus := NewEventBus()
	ch, unsub := bus.Subscribe()
	defer unsub()

	svc := NewService(nil, nil, cfg, bus)
	res, err := svc.ChatWithEmployee(context.Background(), "", 1000000, 1000000, 100, "EMP_COORDINATOR", EmployeeChatRequest{
		Message: "Halo, laporkan status tugas.",
	})
	if err != nil {
		t.Fatalf("ChatWithEmployee returned unexpected error: %v", err)
	}
	if capturedModel != "qwen3.5:4b" || capturedThink {
		t.Fatalf("expected qwen3.5:4b with think=false, got model=%s think=%v", capturedModel, capturedThink)
	}
	if res.ModelProvider != "OLLAMA" || res.ModelName != "qwen3.5:4b" {
		t.Fatalf("unexpected model metadata: %+v", res)
	}
	if res.Reply == "" || res.Status != StatusAvailable {
		t.Fatalf("unexpected reply/status: %+v", res)
	}

	var statuses []string
	timeout := time.After(time.Second)
	for len(statuses) < 3 {
		select {
		case evt := <-ch:
			if evt.EmployeeCode == "EMP_COORDINATOR" {
				statuses = append(statuses, evt.Status)
			}
		case <-timeout:
			t.Fatalf("expected 3 SSE events, got %v", statuses)
		}
	}
	want := []string{StatusThinking, StatusWorking, StatusAvailable}
	for i := range want {
		if statuses[i] != want[i] {
			t.Fatalf("SSE sequence mismatch at %d: got %v want %v", i, statuses, want)
		}
	}
}

func TestValidateEnvRefName(t *testing.T) {
	validRefs := []string{
		"AI_OFFICE_EMAIL_PASS_PO1",
		"MARKETING_IMAP_SECRET",
		"GMAIL_APP_PASS_2",
	}
	for _, ref := range validRefs {
		if err := validateEnvRefName(ref); err != nil {
			t.Fatalf("expected valid env ref %q, got error: %v", ref, err)
		}
	}

	badRefs := []string{
		"",
		"ab",
		"lowercase_ref",
		"MyP@ssw0rd!",
		"secret with spaces",
		"1_STARTS_WITH_DIGIT",
	}
	for _, ref := range badRefs {
		if err := validateEnvRefName(ref); err == nil {
			t.Fatalf("expected invalid env ref %q to fail validation", ref)
		}
	}
}

func TestMatchesEmailTriggerFilters(t *testing.T) {
	settings := EmailTriggerSettings{
		SubjectKeywords: []string{"PO", "Purchase Order"},
		AllowedSenders:  []string{"customer-a.co.id", "buyer@astra.co.id"},
	}

	if !matchesEmailTriggerFilters("New Purchase Order #PO-2026-09", "Procurement <purchasing@customer-a.co.id>", settings) {
		t.Fatal("expected matching subject and sender to pass")
	}
	if matchesEmailTriggerFilters("New Purchase Order #PO-2026-09", "spam@unknown-domain.com", settings) {
		t.Fatal("expected disallowed sender to be filtered out")
	}
	if matchesEmailTriggerFilters("Weekly Newsletter Update", "buyer@astra.co.id", settings) {
		t.Fatal("expected non-PO subject to be filtered out")
	}

	openSenderSettings := EmailTriggerSettings{
		SubjectKeywords: []string{"PO", "Order"},
		AllowedSenders:  nil,
	}
	if !matchesEmailTriggerFilters("Urgent Order #8821", "anybuyer@gmail.com", openSenderSettings) {
		t.Fatal("expected empty AllowedSenders to allow any sender when keyword matches")
	}
}
