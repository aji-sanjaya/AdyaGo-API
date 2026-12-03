package aioffice

import (
	"encoding/json"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
)

type Handler struct {
	service *Service
	bus     *EventBus
}

func NewHandler(service *Service, bus *EventBus) *Handler {
	return &Handler{
		service: service,
		bus:     bus,
	}
}

func (h *Handler) RegisterRoutes(r *gin.RouterGroup) {
	group := r.Group("/ai-office")
	{
		group.GET("/health", h.Health)
		group.GET("/schema-status", h.SchemaStatus)
		group.GET("/bootstrap", h.Bootstrap)
		group.POST("/seed", h.SeedOffice)
		group.GET("/employees", h.Employees)
		group.GET("/employees/:id", h.EmployeeDetail)
		group.GET("/employees/:id/config", h.GetEmployeeConfig)
		group.PUT("/employees/:id/config", h.UpdateEmployeeConfig)
		group.GET("/employees/:id/conversations", h.EmployeeConversations)
		group.POST("/employees/:id/chat", h.ChatEmployee)
		group.GET("/tasks", h.Tasks)
		group.POST("/tasks", h.CreateTask)
		group.POST("/tasks/:id/run", h.RunTask)
		group.GET("/email-triggers", h.ListEmailTriggers)
		group.POST("/email-triggers", h.SaveEmailTrigger)
		group.POST("/email-triggers/:id/test", h.TestEmailTrigger)
		group.POST("/email-triggers/:id/poll", h.PollEmailTrigger)
		group.GET("/customer-pos", h.CustomerPOs)
		group.GET("/dashboard", h.Dashboard)
		group.GET("/events", h.StreamEvents)
	}
}

func (h *Handler) Health(c *gin.Context) {
	res, err := h.service.GetHealth(c.Request.Context())
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *Handler) SchemaStatus(c *gin.Context) {
	res, err := h.service.CheckSchemaReadiness(c.Request.Context())
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *Handler) Bootstrap(c *gin.Context) {
	clientID := c.GetInt("client_id")
	res, err := h.service.GetOfficeBootstrap(c.Request.Context(), clientID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *Handler) SeedOffice(c *gin.Context) {
	token := c.GetString("token")
	clientID := c.GetInt("client_id")
	orgID := c.GetInt("org_id")
	res, err := h.service.SeedOfficeViaREST(c.Request.Context(), token, clientID, orgID)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *Handler) Employees(c *gin.Context) {
	clientID := c.GetInt("client_id")
	emps, dataSource, err := h.service.GetEmployees(c.Request.Context(), clientID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"data_source": dataSource,
		"employees":   emps,
	})
}

func (h *Handler) EmployeeDetail(c *gin.Context) {
	clientID := c.GetInt("client_id")
	idOrCode := c.Param("id")
	emp, dataSource, err := h.service.GetEmployeeDetail(c.Request.Context(), clientID, idOrCode)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"data_source": dataSource,
		"employee":    emp,
	})
}

func (h *Handler) GetEmployeeConfig(c *gin.Context) {
	clientID := c.GetInt("client_id")
	idOrCode := c.Param("id")
	res, err := h.service.GetEmployeeConfig(c.Request.Context(), clientID, idOrCode)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *Handler) UpdateEmployeeConfig(c *gin.Context) {
	var req UpdateEmployeeConfigRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "format payload konfigurasi karyawan tidak valid"})
		return
	}
	token := c.GetString("token")
	clientID := c.GetInt("client_id")
	orgID := c.GetInt("org_id")
	userID := c.GetInt("user_id")
	idOrCode := c.Param("id")

	res, err := h.service.UpdateEmployeeConfig(c.Request.Context(), token, clientID, orgID, userID, idOrCode, req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *Handler) EmployeeConversations(c *gin.Context) {
	clientID := c.GetInt("client_id")
	userID := c.GetInt("user_id")
	idOrCode := c.Param("id")
	sessUUID, msgs, err := h.service.GetEmployeeConversations(c.Request.Context(), clientID, userID, idOrCode)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"session_uuid": sessUUID,
		"messages":     msgs,
	})
}

func (h *Handler) ChatEmployee(c *gin.Context) {
	var req EmployeeChatRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "format permintaan chat tidak valid"})
		return
	}

	token := c.GetString("token")
	clientID := c.GetInt("client_id")
	orgID := c.GetInt("org_id")
	userID := c.GetInt("user_id")
	idOrCode := c.Param("id")

	res, err := h.service.ChatWithEmployee(c.Request.Context(), token, clientID, orgID, userID, idOrCode, req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *Handler) Tasks(c *gin.Context) {
	clientID := c.GetInt("client_id")
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "25"))
	res, err := h.service.GetTasks(c.Request.Context(), clientID, limit)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *Handler) CreateTask(c *gin.Context) {
	var req CreateTaskRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "format payload pembuatan tugas tidak valid"})
		return
	}
	token := c.GetString("token")
	clientID := c.GetInt("client_id")
	orgID := c.GetInt("org_id")
	userID := c.GetInt("user_id")

	res, err := h.service.CreateTask(c.Request.Context(), token, clientID, orgID, userID, req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *Handler) RunTask(c *gin.Context) {
	taskID, err := strconv.Atoi(c.Param("id"))
	if err != nil || taskID <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID tugas tidak valid"})
		return
	}
	token := c.GetString("token")
	clientID := c.GetInt("client_id")
	orgID := c.GetInt("org_id")

	res, err := h.service.RunTaskByID(c.Request.Context(), token, clientID, orgID, taskID)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *Handler) ListEmailTriggers(c *gin.Context) {
	clientID := c.GetInt("client_id")
	items, err := h.service.ListEmailTriggers(c.Request.Context(), clientID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"triggers": items})
}

func (h *Handler) SaveEmailTrigger(c *gin.Context) {
	var req SaveEmailTriggerRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "format payload konfigurasi email trigger tidak valid"})
		return
	}
	token := c.GetString("token")
	clientID := c.GetInt("client_id")
	orgID := c.GetInt("org_id")
	userID := c.GetInt("user_id")

	res, err := h.service.SaveEmailTrigger(c.Request.Context(), token, clientID, orgID, userID, req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *Handler) TestEmailTrigger(c *gin.Context) {
	connID, err := strconv.Atoi(c.Param("id"))
	if err != nil || connID <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID konektor email tidak valid"})
		return
	}
	token := c.GetString("token")
	clientID := c.GetInt("client_id")
	orgID := c.GetInt("org_id")

	res, err := h.service.TestEmailTrigger(c.Request.Context(), token, clientID, orgID, connID)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *Handler) PollEmailTrigger(c *gin.Context) {
	connID, err := strconv.Atoi(c.Param("id"))
	if err != nil || connID <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID konektor email tidak valid"})
		return
	}
	token := c.GetString("token")
	clientID := c.GetInt("client_id")
	orgID := c.GetInt("org_id")

	res, err := h.service.PollEmailTrigger(c.Request.Context(), token, clientID, orgID, connID)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *Handler) CustomerPOs(c *gin.Context) {
	clientID := c.GetInt("client_id")
	status := c.Query("status")
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "25"))
	res, err := h.service.GetCustomerPOs(c.Request.Context(), clientID, status, limit)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *Handler) Dashboard(c *gin.Context) {
	clientID := c.GetInt("client_id")
	period := c.DefaultQuery("period", "monthly")
	res, err := h.service.GetDashboardSummary(c.Request.Context(), clientID, period)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

// StreamEvents pushes real-time agent/task SSE notifications to authorized listeners.
func (h *Handler) StreamEvents(c *gin.Context) {
	clientID := c.GetInt("client_id")

	c.Header("Content-Type", "text/event-stream")
	c.Header("Cache-Control", "no-cache")
	c.Header("Connection", "keep-alive")
	c.Header("X-Accel-Buffering", "no")

	ch, unsubscribe := h.bus.Subscribe()
	defer unsubscribe()

	writeEvent := func(name string, payload interface{}) bool {
		raw, err := json.Marshal(payload)
		if err != nil {
			return true
		}
		_, _ = c.Writer.WriteString("event: " + name + "\ndata: " + string(raw) + "\n\n")
		c.Writer.Flush()
		return true
	}

	writeEvent("connected", StatusEvent{
		EventType: "connected",
		ClientID:  clientID,
		Message:   "SSE stream active for AdyaAI Marketing Office",
		Timestamp: time.Now(),
	})

	ticker := time.NewTicker(25 * time.Second)
	defer ticker.Stop()

	ctx := c.Request.Context()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			writeEvent("heartbeat", StatusEvent{
				EventType: "heartbeat",
				ClientID:  clientID,
				Message:   "keepalive",
				Timestamp: time.Now(),
			})
		case evt, ok := <-ch:
			if !ok {
				return
			}
			// Enforce multi-tenant isolation on event delivery (Client 0 = System Admin)
			if clientID != 0 && evt.ClientID != 0 && evt.ClientID != clientID {
				continue
			}
			eventName := evt.EventType
			if eventName == "" {
				eventName = "employee_status"
			}
			writeEvent(eventName, evt)
		}
	}
}
