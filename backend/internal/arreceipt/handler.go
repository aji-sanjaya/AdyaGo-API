package arreceipt

import (
	"fmt"
	"io"
	"net/http"
	"path/filepath"
	"strconv"
	"strings"

	"factoryhub-go/internal/security"

	"github.com/gin-gonic/gin"
)

type Handler struct {
	service *Service
}

func NewHandler(service *Service) *Handler {
	return &Handler{service: service}
}

func (h *Handler) RegisterRoutes(rg *gin.RouterGroup) {
	ar := rg.Group("/ar-receipts")
	{
		ar.GET("", h.ListReceipts)
		ar.GET("/options", h.GetOptions)
		ar.GET("/readiness", h.GetReadiness)
		ar.GET("/module-config", h.GetModuleConfig)
		ar.PUT("/module-config", h.SaveModuleConfig)
		ar.POST("", h.CreateReceipt)
		ar.GET("/chat/attachments/:chatentry_id/:filename", h.GetChatAttachment)
		ar.GET("/:id", h.GetReceiptDetail)
		ar.PUT("/:id", h.UpdateReceipt)
		ar.DELETE("/:id", h.DeleteReceipt)
		ar.POST("/:id/process", h.ProcessReceipt)
		ar.GET("/:id/open-invoices", h.GetOpenInvoices)
		ar.POST("/:id/allocations", h.StoreAllocation)
		ar.POST("/:id/allocations/batch", h.StoreBatchAllocation)
		ar.PUT("/:id/allocations/:allocId", h.UpdateAllocation)
		ar.DELETE("/:id/allocations", h.DeleteAllocations)
		ar.GET("/:id/journals", h.GetJournals)
		ar.POST("/:id/repost", h.RepostReceipt)
		ar.GET("/:id/counts", h.GetCounts)
		ar.GET("/:id/attachments", h.GetAttachments)
		ar.POST("/:id/attachments", h.UploadAttachment)
		ar.GET("/:id/attachments/:filename", h.DownloadAttachment)
		ar.DELETE("/:id/attachments/:filename", h.DeleteAttachment)
		ar.GET("/:id/chat", h.GetChat)
		ar.POST("/:id/chat", h.SendChat)
		ar.GET("/:id/audit-logs", h.GetAuditLogs)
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

func (h *Handler) ListReceipts(c *gin.Context) {
	clientID := getCtxInt64(c, "client_id")
	search := c.Query("search")
	status := c.Query("status")
	customerID, _ := strconv.ParseInt(c.Query("customer_id"), 10, 64)
	orgID, _ := strconv.ParseInt(c.Query("org_id"), 10, 64)
	bankAccountID, _ := strconv.ParseInt(c.Query("bank_account_id"), 10, 64)
	dateStart := c.Query("date_start")
	dateEnd := c.Query("date_end")
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	perPage, _ := strconv.Atoi(c.Query("per_page"))

	res, err := h.service.ListReceipts(clientID, search, status, customerID, orgID, bankAccountID, dateStart, dateEnd, page, perPage)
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

func (h *Handler) GetReceiptDetail(c *gin.Context) {
	clientID := getCtxInt64(c, "client_id")
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid receipt ID"})
		return
	}
	detail, err := h.service.GetReceiptDetail(clientID, id)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, detail)
}

func (h *Handler) CreateReceipt(c *gin.Context) {
	clientID := getCtxInt64(c, "client_id")
	token := getCtxToken(c)
	var req CreateReceiptRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	id, err := h.service.CreateReceipt(token, clientID, req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"message": "AR Receipt created successfully", "c_payment_id": id})
}

func (h *Handler) UpdateReceipt(c *gin.Context) {
	clientID := getCtxInt64(c, "client_id")
	token := getCtxToken(c)
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid receipt ID"})
		return
	}
	var req UpdateReceiptRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if err := h.service.UpdateReceipt(token, clientID, id, req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "AR Receipt updated successfully"})
}

func (h *Handler) DeleteReceipt(c *gin.Context) {
	clientID := getCtxInt64(c, "client_id")
	token := getCtxToken(c)
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid receipt ID"})
		return
	}
	if err := h.service.DeleteReceipt(token, clientID, id); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "AR Receipt deleted successfully"})
}

func (h *Handler) ProcessReceipt(c *gin.Context) {
	clientID := getCtxInt64(c, "client_id")
	token := getCtxToken(c)
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid receipt ID"})
		return
	}
	var req ProcessReceiptRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if err := h.service.ProcessReceipt(token, clientID, id, req.DocAction); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Document processed successfully"})
}

func (h *Handler) GetOpenInvoices(c *gin.Context) {
	clientID := getCtxInt64(c, "client_id")
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid receipt ID"})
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
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid receipt ID"})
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

func (h *Handler) StoreBatchAllocation(c *gin.Context) {
	clientID := getCtxInt64(c, "client_id")
	token := getCtxToken(c)
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid receipt ID"})
		return
	}
	var req BatchAllocationRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	allocated, err := h.service.StoreBatchAllocation(token, clientID, id, req.Invoices)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"message": "Invoices allocated successfully", "allocated": allocated})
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
	clientID := getCtxInt64(c, "client_id")
	token := getCtxToken(c)
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid receipt ID"})
		return
	}
	var req DeleteAllocationsRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if err := h.service.DeleteAllocations(token, clientID, id, req.LineIDs); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Allocation(s) deleted successfully"})
}

func (h *Handler) GetJournals(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid receipt ID"})
		return
	}
	items, err := h.service.GetJournals(id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": items})
}

func (h *Handler) RepostReceipt(c *gin.Context) {
	clientID := getCtxInt64(c, "client_id")
	token := getCtxToken(c)
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid receipt ID"})
		return
	}
	if err := h.service.RepostReceipt(token, clientID, id); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "AR Receipt re-posted successfully"})
}

func (h *Handler) GetCounts(c *gin.Context) {
	token := getCtxToken(c)
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid receipt ID"})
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
	clientID := getCtxInt64(c, "client_id")
	token := getCtxToken(c)
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid receipt ID"})
		return
	}
	fileHeader, err := c.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "File is required"})
		return
	}
	maxMB := 10
	if cfg, cfgErr := h.service.GetModuleConfig(); cfgErr == nil && cfg != nil && cfg.MaxAttachmentSizeMB > 0 {
		maxMB = cfg.MaxAttachmentSizeMB
	}
	if fileHeader.Size > int64(maxMB)*1024*1024 {
		c.JSON(http.StatusBadRequest, gin.H{"error": fmt.Sprintf("File size exceeds the %dMB limit", maxMB)})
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
	safeName := filepath.Base(fileHeader.Filename)
	if vErr := security.ValidateUploadedFile(safeName, data, false); vErr != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": vErr.Error()})
		return
	}
	if err := h.service.UploadAttachment(token, clientID, id, safeName, data); err != nil {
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
	clientID := getCtxInt64(c, "client_id")
	token := getCtxToken(c)
	id, _ := strconv.ParseInt(c.Param("id"), 10, 64)
	fileName := c.Param("filename")
	if err := h.service.DeleteAttachment(token, clientID, id, fileName); err != nil {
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

func validateChatText(msg string) error {
	if len(msg) > 4000 {
		return fmt.Errorf("chat message exceeds maximum length of 4000 characters")
	}
	if strings.ContainsRune(msg, '\x00') {
		return fmt.Errorf("chat message contains invalid null byte")
	}
	lower := strings.ToLower(msg)
	blockedPatterns := []string{
		"<script",
		"</script",
		"javascript:",
		"vbscript:",
		"data:text/html",
		"<iframe",
		"<object",
		"<embed",
		"onerror=",
		"onload=",
		"onclick=",
		"onmouseover=",
	}
	for _, pat := range blockedPatterns {
		if strings.Contains(lower, pat) {
			return fmt.Errorf("chat message contains potentially unsafe content")
		}
	}
	return nil
}

func (h *Handler) SendChat(c *gin.Context) {
	token := getCtxToken(c)
	clientID := getCtxInt64(c, "client_id")
	orgID := getCtxInt64(c, "org_id")
	userID := getCtxInt64(c, "user_id")
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid receipt ID", "message": "Invalid receipt ID"})
		return
	}

	message := strings.TrimSpace(c.PostForm("message"))
	if message != "" {
		if vErr := validateChatText(message); vErr != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": vErr.Error(), "message": vErr.Error()})
			return
		}
	}

	var fileName string
	var fileBytes []byte
	fileHeader, fhErr := c.FormFile("image")
	if fhErr != nil || fileHeader == nil {
		fileHeader, fhErr = c.FormFile("file")
	}
	if fhErr == nil && fileHeader != nil {
		maxChatMB := 5
		if cfg, cfgErr := h.service.GetModuleConfig(); cfgErr == nil && cfg != nil && cfg.MaxChatImageSizeMB > 0 {
			maxChatMB = cfg.MaxChatImageSizeMB
		}
		maxChatImgBytes := int64(maxChatMB) * 1024 * 1024
		if fileHeader.Size > maxChatImgBytes {
			msg := fmt.Sprintf("Chat image size exceeds the %dMB limit", maxChatMB)
			c.JSON(http.StatusBadRequest, gin.H{"error": msg, "message": msg})
			return
		}
		f, oerr := fileHeader.Open()
		if oerr != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to read uploaded file", "message": "Failed to read uploaded file"})
			return
		}
		defer f.Close()
		fb, rerr := io.ReadAll(f)
		if rerr != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to read uploaded file", "message": "Failed to read uploaded file"})
			return
		}
		if len(fb) > 0 {
			sanitizedName, _, vErr := security.ValidateImageAttachment(fileHeader.Filename, fb, maxChatImgBytes)
			if vErr != nil {
				c.JSON(http.StatusBadRequest, gin.H{"error": vErr.Error(), "message": vErr.Error()})
				return
			}
			if secErr := security.ValidateUploadedFile(sanitizedName, fb, true); secErr != nil {
				c.JSON(http.StatusBadRequest, gin.H{"error": secErr.Error(), "message": secErr.Error()})
				return
			}
			fileName = sanitizedName
			fileBytes = fb
		}
	}

	if message == "" && len(fileBytes) == 0 {
		msg := "Message or image is required"
		c.JSON(http.StatusBadRequest, gin.H{"error": msg, "message": msg})
		return
	}
	if err := h.service.SendChat(token, clientID, orgID, userID, id, message, fileName, fileBytes); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error(), "message": err.Error()})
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
	res, err := h.service.GetReadiness(clientID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": res})
}

func (h *Handler) GetModuleConfig(c *gin.Context) {
	clientID := getCtxInt64(c, "client_id")
	res, err := h.service.GetModuleConfig(clientID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": res})
}

func (h *Handler) SaveModuleConfig(c *gin.Context) {
	clientID := getCtxInt64(c, "client_id")
	var in ARReceiptModuleStaticConfig
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid configuration payload"})
		return
	}
	res, err := h.service.SaveModuleConfig(clientID, in)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error(), "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": fmt.Sprintf("AR Receipt config saved (DocType: %d — %s).", res.DefaultDocTypeID, res.DefaultDocTypeName),
		"data":    res,
	})
}
