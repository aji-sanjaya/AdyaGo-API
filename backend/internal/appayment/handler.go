package appayment

import (
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
)

type Handler struct {
	service *Service
}

func NewHandler(service *Service) *Handler {
	return &Handler{service: service}
}

func (h *Handler) RegisterRoutes(rg *gin.RouterGroup) {
	ap := rg.Group("/ap-payments")
	{
		ap.GET("", h.ListPayments)
		ap.GET("/options", h.GetOptions)
		ap.GET("/readiness", h.GetReadiness)
		ap.GET("/module-config", h.GetModuleConfig)
		ap.PUT("/module-config", h.SaveModuleConfig)
		ap.GET("/partner-bank-accounts", h.GetPartnerBankAccounts)
		ap.POST("", h.CreatePayment)
		ap.GET("/chat/attachments/:chatentry_id/:filename", h.GetChatAttachment)
		ap.GET("/:id", h.GetPaymentDetail)
		ap.PUT("/:id", h.UpdatePayment)
		ap.DELETE("/:id", h.DeletePayment)
		ap.POST("/:id/process", h.ProcessPayment)
		ap.GET("/:id/open-invoices", h.GetOpenInvoices)
		ap.POST("/:id/allocations", h.StoreAllocation)
		ap.PUT("/:id/allocations/:allocId", h.UpdateAllocation)
		ap.DELETE("/:id/allocations", h.DeleteAllocations)
		ap.GET("/:id/journals", h.GetJournals)
		ap.POST("/:id/repost", h.RepostPayment)
		ap.GET("/:id/print-data", h.GetPrintData)
		ap.GET("/:id/counts", h.GetCounts)
		ap.GET("/:id/attachments", h.GetAttachments)
		ap.POST("/:id/attachments", h.UploadAttachment)
		ap.GET("/:id/attachments/:filename", h.DownloadAttachment)
		ap.DELETE("/:id/attachments/:filename", h.DeleteAttachment)
		ap.GET("/:id/chat", h.GetChat)
		ap.POST("/:id/chat", h.SendChat)
		ap.GET("/:id/audit-logs", h.GetAuditLogs)
	}
}

func getCtxInt64(c *gin.Context, key string) int64 {
	if v, ok := c.Get(key); ok {
		switch val := v.(type) {
		case int:
			return int64(val)
		case int64:
			return val
		case float64:
			return int64(val)
		}
	}
	return 0
}

func getCtxToken(c *gin.Context) string {
	if tok := strings.TrimSpace(strings.TrimPrefix(c.GetHeader("Authorization"), "Bearer ")); tok != "" {
		return tok
	}
	if cookieTok, err := c.Cookie("adyago_token"); err == nil && strings.TrimSpace(cookieTok) != "" {
		return strings.TrimSpace(cookieTok)
	}
	return strings.TrimSpace(c.Query("token"))
}

func (h *Handler) ListPayments(c *gin.Context) {
	clientID := getCtxInt64(c, "client_id")
	search := c.Query("search")
	status := c.Query("status")
	vendorID, _ := strconv.ParseInt(c.Query("vendor_id"), 10, 64)
	orgID, _ := strconv.ParseInt(c.Query("org_id"), 10, 64)
	bankAccountID, _ := strconv.ParseInt(c.Query("bank_account_id"), 10, 64)
	dateStart := c.Query("date_start")
	dateEnd := c.Query("date_end")
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	perPage, _ := strconv.Atoi(c.DefaultQuery("per_page", "10"))

	res, err := h.service.ListPayments(clientID, search, status, vendorID, orgID, bankAccountID, dateStart, dateEnd, page, perPage)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *Handler) GetOptions(c *gin.Context) {
	clientID := getCtxInt64(c, "client_id")
	roleID := getCtxInt64(c, "role_id")
	opts, err := h.service.GetOptions(clientID, roleID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, opts)
}

func (h *Handler) GetPartnerBankAccounts(c *gin.Context) {
	clientID := getCtxInt64(c, "client_id")
	vendorID, _ := strconv.ParseInt(c.Query("vendor_id"), 10, 64)
	items, err := h.service.GetPartnerBankAccounts(clientID, vendorID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": items})
}

func (h *Handler) GetPaymentDetail(c *gin.Context) {
	clientID := getCtxInt64(c, "client_id")
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid payment ID"})
		return
	}
	detail, err := h.service.GetPaymentDetail(clientID, id)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, detail)
}

func (h *Handler) CreatePayment(c *gin.Context) {
	clientID := getCtxInt64(c, "client_id")
	token := getCtxToken(c)
	var req CreatePaymentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	id, err := h.service.CreatePayment(token, clientID, req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"message": "AP Payment created successfully", "c_payment_id": id})
}

func (h *Handler) UpdatePayment(c *gin.Context) {
	clientID := getCtxInt64(c, "client_id")
	token := getCtxToken(c)
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid payment ID"})
		return
	}
	var req UpdatePaymentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if err := h.service.UpdatePayment(token, clientID, id, req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "AP Payment updated successfully"})
}

func (h *Handler) DeletePayment(c *gin.Context) {
	clientID := getCtxInt64(c, "client_id")
	token := getCtxToken(c)
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid payment ID"})
		return
	}
	if err := h.service.DeletePayment(token, clientID, id); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "AP Payment deleted successfully"})
}

func (h *Handler) ProcessPayment(c *gin.Context) {
	token := getCtxToken(c)
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid payment ID"})
		return
	}
	var req ProcessPaymentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if err := h.service.ProcessPayment(token, id, req.DocAction); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Document processed successfully"})
}

func (h *Handler) GetOpenInvoices(c *gin.Context) {
	clientID := getCtxInt64(c, "client_id")
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid payment ID"})
		return
	}
	search := c.Query("q")
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	perPage, _ := strconv.Atoi(c.DefaultQuery("per_page", "20"))
	res, err := h.service.GetOpenInvoices(clientID, id, search, page, perPage)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *Handler) StoreAllocation(c *gin.Context) {
	clientID := getCtxInt64(c, "client_id")
	token := getCtxToken(c)
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid payment ID"})
		return
	}
	var req StoreAllocationRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if err := h.service.StoreAllocation(token, clientID, id, req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"message": "Invoice allocated successfully"})
}

func (h *Handler) UpdateAllocation(c *gin.Context) {
	clientID := getCtxInt64(c, "client_id")
	token := getCtxToken(c)
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	allocID, err2 := strconv.ParseInt(c.Param("allocId"), 10, 64)
	if err != nil || err2 != nil || id <= 0 || allocID <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid ID"})
		return
	}
	var req StoreAllocationRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if err := h.service.UpdateAllocation(token, clientID, id, allocID, req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Allocation updated successfully"})
}

func (h *Handler) DeleteAllocations(c *gin.Context) {
	token := getCtxToken(c)
	var req DeleteAllocationsRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if err := h.service.DeleteAllocations(token, req.LineIDs); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Allocation(s) deleted successfully"})
}

func (h *Handler) GetJournals(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid payment ID"})
		return
	}
	items, err := h.service.GetJournals(id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": items})
}

func (h *Handler) RepostPayment(c *gin.Context) {
	clientID := getCtxInt64(c, "client_id")
	token := getCtxToken(c)
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid payment ID"})
		return
	}
	if err := h.service.RepostPayment(token, clientID, id); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "AP Payment re-posted successfully"})
}

func (h *Handler) GetPrintData(c *gin.Context) {
	clientID := getCtxInt64(c, "client_id")
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid payment ID"})
		return
	}
	printedBy := "User"
	if v, ok := c.Get("username"); ok {
		if s, ok := v.(string); ok && s != "" {
			printedBy = s
		}
	}
	data, err := h.service.GetPrintData(clientID, id, printedBy)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, data)
}

func (h *Handler) GetCounts(c *gin.Context) {
	token := getCtxToken(c)
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid payment ID"})
		return
	}
	counts, err := h.service.GetCounts(token, id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, counts)
}

func (h *Handler) GetAttachments(c *gin.Context) {
	token := getCtxToken(c)
	id, _ := strconv.ParseInt(c.Param("id"), 10, 64)
	items, err := h.service.GetAttachments(token, id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": items})
}

func (h *Handler) UploadAttachment(c *gin.Context) {
	token := getCtxToken(c)
	id, _ := strconv.ParseInt(c.Param("id"), 10, 64)
	fileHeader, err := c.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "File is required"})
		return
	}
	maxMB := 10
	if cfgRes, cfgErr := h.service.GetModuleStaticConfig(); cfgErr == nil && cfgRes != nil && cfgRes.Parameters.MaxAttachmentSizeMB > 0 {
		maxMB = cfgRes.Parameters.MaxAttachmentSizeMB
	}
	if fileHeader.Size > int64(maxMB)*1024*1024 {
		c.JSON(http.StatusBadRequest, gin.H{"error": fmt.Sprintf("File size exceeds the %dMB limit configured in System Configs", maxMB)})
		return
	}
	f, err := fileHeader.Open()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to read file"})
		return
	}
	defer f.Close()
	data, err := io.ReadAll(f)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to read file"})
		return
	}
	if err := h.service.UploadAttachment(token, id, fileHeader.Filename, data); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Attachment uploaded successfully"})
}

func (h *Handler) DownloadAttachment(c *gin.Context) {
	token := getCtxToken(c)
	id, _ := strconv.ParseInt(c.Param("id"), 10, 64)
	fileName := c.Param("filename")
	data, contentType, err := h.service.DownloadAttachment(token, id, fileName)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}
	c.Data(http.StatusOK, contentType, data)
}

func (h *Handler) DeleteAttachment(c *gin.Context) {
	token := getCtxToken(c)
	id, _ := strconv.ParseInt(c.Param("id"), 10, 64)
	fileName := c.Param("filename")
	if err := h.service.DeleteAttachment(token, id, fileName); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Attachment deleted successfully"})
}

func (h *Handler) GetChat(c *gin.Context) {
	token := getCtxToken(c)
	id, _ := strconv.ParseInt(c.Param("id"), 10, 64)
	entries, err := h.service.GetChat(token, id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": entries})
}

func (h *Handler) SendChat(c *gin.Context) {
	token := getCtxToken(c)
	clientID := getCtxInt64(c, "client_id")
	orgID := getCtxInt64(c, "org_id")
	userID := getCtxInt64(c, "user_id")
	id, _ := strconv.ParseInt(c.Param("id"), 10, 64)

	message := c.PostForm("message")
	var fileName string
	var fileBytes []byte
	if fileHeader, err := c.FormFile("image"); err == nil && fileHeader != nil {
		if f, err := fileHeader.Open(); err == nil {
			defer f.Close()
			fileBytes, _ = io.ReadAll(f)
			fileName = fileHeader.Filename
		}
	}
	if message == "" && len(fileBytes) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Message or image is required"})
		return
	}
	if err := h.service.SendChat(token, clientID, orgID, userID, id, message, fileName, fileBytes); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Message sent successfully"})
}

func (h *Handler) GetChatAttachment(c *gin.Context) {
	token := getCtxToken(c)
	entryID, _ := strconv.ParseInt(c.Param("chatentry_id"), 10, 64)
	fileName := c.Param("filename")
	data, contentType, err := h.service.GetChatAttachment(token, entryID, fileName)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}
	c.Header("X-Content-Type-Options", "nosniff")
	c.Header("Content-Disposition", `inline; filename="`+fileName+`"`)
	c.Data(http.StatusOK, contentType, data)
}

func (h *Handler) GetAuditLogs(c *gin.Context) {
	id, _ := strconv.ParseInt(c.Param("id"), 10, 64)
	items, err := h.service.GetAuditLogs(id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": items})
}

func (h *Handler) GetReadiness(c *gin.Context) {
	clientID := getCtxInt64(c, "client_id")
	report, err := h.service.GetReadiness(clientID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, report)
}

func (h *Handler) GetModuleConfig(c *gin.Context) {
	res, err := h.service.GetModuleStaticConfig()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": res})
}

func (h *Handler) SaveModuleConfig(c *gin.Context) {
	var in APPaymentModuleStaticConfig
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Invalid configuration payload"})
		return
	}
	res, err := h.service.SaveModuleStaticConfig(in)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"message": "Static AP Payment parameters saved to JSON file.",
		"data":    res,
	})
}
