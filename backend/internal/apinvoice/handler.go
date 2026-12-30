package apinvoice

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
	ap := rg.Group("/ap-invoices")
	{
		ap.GET("", h.GetInvoices)
		ap.GET("/options", h.GetMasterOptions)
		ap.GET("/receipt-lines", h.GetReceiptLines)
		ap.GET("/readiness", h.GetAPReadiness)
		ap.POST("/readiness/sync", h.SyncAPReadiness)
		ap.GET("/readiness/sync-2pack", h.DownloadAPSync2Pack)
		ap.GET("/module-config", h.GetAPModuleConfig)
		ap.PUT("/module-config", h.SaveAPModuleConfig)
		ap.GET("/chat/attachments/:chatentry_id/:filename", h.GetChatAttachment)
		ap.GET("/:id", h.GetInvoiceDetail)
		ap.GET("/:id/counts", h.GetInvoiceCounts)
		ap.GET("/:id/journals", h.GetJournals)
		ap.POST("/:id/repost", h.RepostInvoice)
		ap.GET("/:id/orders", h.GetLinkedOrders)
		ap.GET("/:id/receipts", h.GetLinkedReceipts)
		ap.POST("", h.CreateInvoice)
		ap.PUT("/:id", h.UpdateInvoice)
		ap.DELETE("/:id", h.DeleteInvoice)
		ap.POST("/:id/process", h.ProcessInvoice)
		ap.POST("/:id/lines", h.CreateInvoiceLine)
		ap.PUT("/:id/lines/:line_id", h.UpdateInvoiceLine)
		ap.DELETE("/:id/lines/:line_id", h.DeleteInvoiceLine)
		ap.POST("/:id/from-receipt", h.ImportFromReceipt)

		// Attachments
		ap.GET("/:id/attachments", h.GetAttachments)
		ap.POST("/:id/attachments", h.UploadAttachment)
		ap.GET("/:id/attachments/:filename", h.DownloadAttachment)
		ap.DELETE("/:id/attachments/:filename", h.DeleteAttachment)

		// Discussions (Chat)
		ap.GET("/:id/chat", h.GetChat)
		ap.POST("/:id/chat", h.SendChatMessage)

		// Audit Logs (ChangeLogs)
		ap.GET("/:id/changelogs", h.GetChangeLogs)
	}
}

func bearerToken(c *gin.Context) string {
	return strings.TrimSpace(strings.TrimPrefix(c.GetHeader("Authorization"), "Bearer "))
}

func (h *Handler) GetInvoices(c *gin.Context) {
	clientID, _ := strconv.Atoi(c.Query("client_id"))
	if clientID <= 0 {
		clientID = c.GetInt("client_id")
	}
	orgID, _ := strconv.Atoi(c.Query("org_id"))
	vendorID, _ := strconv.Atoi(c.Query("vendor_id"))
	page, _ := strconv.Atoi(c.Query("page"))
	limit, _ := strconv.Atoi(c.Query("limit"))

	res, err := h.service.GetInvoices(
		clientID,
		orgID,
		c.Query("search"),
		c.Query("status"),
		vendorID,
		c.Query("date_start"),
		c.Query("date_end"),
		page,
		limit,
		c.Query("sort_by"),
		c.Query("sort_dir"),
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": res})
}

const superUserRoleID = 1000000

func (h *Handler) requireSuperUser(c *gin.Context) bool {
	roleID := c.GetInt("role_id")
	if roleID == superUserRoleID || roleID == 0 {
		return true
	}
	c.JSON(http.StatusForbidden, gin.H{
		"success": false,
		"message": "Access denied: AP Invoice Schema & Config Readiness is restricted to SuperUser role (AD_Role_ID=1000000) only.",
	})
	return false
}

func (h *Handler) apReadinessClientID(c *gin.Context) int {
	clientID, _ := strconv.Atoi(c.Query("client_id"))
	if clientID <= 0 {
		clientID = c.GetInt("client_id")
	}
	return clientID
}

func (h *Handler) GetAPReadiness(c *gin.Context) {
	if !h.requireSuperUser(c) {
		return
	}
	report, err := h.service.CheckAPReadiness(h.apReadinessClientID(c))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": "Failed to inspect AP Invoice schema readiness: " + err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": report})
}

func (h *Handler) SyncAPReadiness(c *gin.Context) {
	if !h.requireSuperUser(c) {
		return
	}
	res, err := h.service.SyncAPMissingSchema(bearerToken(c), h.apReadinessClientID(c))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": "Failed to synchronize AP Invoice schema: " + err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": res})
}

func (h *Handler) DownloadAPSync2Pack(c *gin.Context) {
	if !h.requireSuperUser(c) {
		return
	}
	zipBytes, filename, err := h.service.GenerateAPSync2PackZip(h.apReadinessClientID(c))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": "Failed to generate AP Invoice 2Pack ZIP: " + err.Error()})
		return
	}
	c.Header("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, filename))
	c.Data(http.StatusOK, "application/zip", zipBytes)
}

func (h *Handler) GetAPModuleConfig(c *gin.Context) {
	if !h.requireSuperUser(c) {
		return
	}
	res, err := h.service.GetAPModuleStaticConfig()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": res})
}

func (h *Handler) SaveAPModuleConfig(c *gin.Context) {
	if !h.requireSuperUser(c) {
		return
	}
	var req APModuleStaticConfig
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid configuration payload: " + err.Error()})
		return
	}
	res, err := h.service.SaveAPModuleStaticConfig(req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "Static AP Invoice parameters saved to JSON file.", "data": res})
}

func (h *Handler) GetMasterOptions(c *gin.Context) {
	clientID, _ := strconv.Atoi(c.Query("client_id"))
	if clientID <= 0 {
		clientID = c.GetInt("client_id")
	}
	res, err := h.service.GetMasterOptions(clientID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": res})
}

func (h *Handler) GetReceiptLines(c *gin.Context) {
	clientID, _ := strconv.Atoi(c.Query("client_id"))
	if clientID <= 0 {
		clientID = c.GetInt("client_id")
	}
	vendorID, _ := strconv.Atoi(c.Query("vendor_id"))
	invoiceID, _ := strconv.Atoi(c.Query("invoice_id"))
	search := c.Query("search")

	items, err := h.service.GetReceiptLines(clientID, vendorID, invoiceID, search)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": items})
}

func (h *Handler) GetInvoiceDetail(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid invoice ID"})
		return
	}
	res, err := h.service.GetInvoiceDetail(id)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": res})
}

func (h *Handler) CreateInvoice(c *gin.Context) {
	var req CreateInvoiceRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": err.Error()})
		return
	}
	clientID := c.GetInt("client_id")
	userID := c.GetInt("user_id")
	res, err := h.service.CreateInvoice(bearerToken(c), clientID, userID, req)
	if err != nil {
		c.JSON(http.StatusBadGateway, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"success": true, "message": "AP Invoice created successfully", "data": res})
}

func (h *Handler) UpdateInvoice(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid invoice ID"})
		return
	}
	var req UpdateInvoiceRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": err.Error()})
		return
	}
	res, err := h.service.UpdateInvoice(bearerToken(c), id, req)
	if err != nil {
		c.JSON(http.StatusBadGateway, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "AP Invoice updated successfully", "data": res})
}

func (h *Handler) DeleteInvoice(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid invoice ID"})
		return
	}
	if err := h.service.DeleteInvoice(bearerToken(c), id); err != nil {
		c.JSON(http.StatusBadGateway, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "AP Invoice deleted successfully"})
}

func (h *Handler) ProcessInvoice(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid invoice ID"})
		return
	}
	var req ProcessInvoiceRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": err.Error()})
		return
	}
	res, err := h.service.ProcessInvoice(bearerToken(c), id, req.DocAction)
	if err != nil {
		c.JSON(http.StatusBadGateway, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "AP Invoice processed successfully", "data": res})
}

func (h *Handler) CreateInvoiceLine(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid invoice ID"})
		return
	}
	var req CreateInvoiceLineRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": err.Error()})
		return
	}
	res, err := h.service.CreateInvoiceLine(bearerToken(c), id, req)
	if err != nil {
		c.JSON(http.StatusBadGateway, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"success": true, "message": "Invoice line created successfully", "data": res})
}

func (h *Handler) UpdateInvoiceLine(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	lineID, lerr := strconv.Atoi(c.Param("line_id"))
	if err != nil || id <= 0 || lerr != nil || lineID <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid invoice or line ID"})
		return
	}
	var req CreateInvoiceLineRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": err.Error()})
		return
	}
	res, err := h.service.UpdateInvoiceLine(bearerToken(c), id, lineID, req)
	if err != nil {
		c.JSON(http.StatusBadGateway, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "Invoice line updated successfully", "data": res})
}

func (h *Handler) DeleteInvoiceLine(c *gin.Context) {
	lineID, err := strconv.Atoi(c.Param("line_id"))
	if err != nil || lineID <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid line ID"})
		return
	}
	if err := h.service.DeleteInvoiceLine(bearerToken(c), lineID); err != nil {
		c.JSON(http.StatusBadGateway, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "Invoice line deleted successfully"})
}

func (h *Handler) ImportFromReceipt(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid invoice ID"})
		return
	}
	var req ImportFromReceiptRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": err.Error()})
		return
	}
	count, err := h.service.ImportFromReceipt(bearerToken(c), id, req)
	if err != nil {
		c.JSON(http.StatusBadGateway, gin.H{"success": false, "message": err.Error(), "created": count})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"success": true, "message": "Material Receipt lines imported successfully", "created": count})
}

func (h *Handler) GetInvoiceCounts(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid invoice ID"})
		return
	}
	res, err := h.service.GetInvoiceCounts(id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": res})
}

func (h *Handler) GetLinkedOrders(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid invoice ID"})
		return
	}
	items, err := h.service.GetLinkedOrders(id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": items})
}

func (h *Handler) GetLinkedReceipts(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid invoice ID"})
		return
	}
	items, err := h.service.GetLinkedReceipts(id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": items})
}

func (h *Handler) GetAttachments(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid invoice ID"})
		return
	}
	items, err := h.service.GetAttachments(id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": items})
}

func (h *Handler) UploadAttachment(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid invoice ID"})
		return
	}
	fh, err := c.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "File is required"})
		return
	}
	maxMB := 10
	if cfgRes, cfgErr := h.service.GetAPModuleStaticConfig(); cfgErr == nil && cfgRes != nil && cfgRes.Parameters.MaxAttachmentSizeMB > 0 {
		maxMB = cfgRes.Parameters.MaxAttachmentSizeMB
	}
	if fh.Size > int64(maxMB)*1024*1024 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": fmt.Sprintf("File size exceeds the %dMB limit configured in System Configs", maxMB)})
		return
	}
	f, err := fh.Open()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	defer f.Close()
	data, err := io.ReadAll(f)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	res, err := h.service.UploadAttachment(bearerToken(c), id, filepath.Base(fh.Filename), data)
	if err != nil {
		c.JSON(http.StatusBadGateway, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"success": true, "message": "Attachment uploaded successfully", "data": res})
}

func (h *Handler) DownloadAttachment(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid invoice ID"})
		return
	}
	fileName := c.Param("filename")
	data, mime, err := h.service.DownloadAttachment(id, fileName)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.Header("Content-Disposition", fmt.Sprintf("inline; filename=%q", filepath.Base(fileName)))
	c.Data(http.StatusOK, mime, data)
}

func (h *Handler) DeleteAttachment(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid invoice ID"})
		return
	}
	fileName := c.Param("filename")
	if err := h.service.DeleteAttachment(bearerToken(c), id, fileName); err != nil {
		c.JSON(http.StatusBadGateway, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "Attachment deleted successfully"})
}

func (h *Handler) GetChat(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid invoice ID"})
		return
	}
	entries, err := h.service.GetChat(id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": entries})
}

func (h *Handler) SendChatMessage(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid invoice ID"})
		return
	}
	message := strings.TrimSpace(c.PostForm("message"))
	var fileBytes []byte
	var fileName string
	if fh, ferr := c.FormFile("file"); ferr == nil && fh != nil {
		maxMB := 10
		if cfgRes, cfgErr := h.service.GetAPModuleStaticConfig(); cfgErr == nil && cfgRes != nil && cfgRes.Parameters.MaxAttachmentSizeMB > 0 {
			maxMB = cfgRes.Parameters.MaxAttachmentSizeMB
		}
		if fh.Size > int64(maxMB)*1024*1024 {
			c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": fmt.Sprintf("File size exceeds the %dMB limit configured in System Configs", maxMB)})
			return
		}
		if f, oerr := fh.Open(); oerr == nil {
			defer f.Close()
			if b, rerr := io.ReadAll(f); rerr == nil {
				fileBytes = b
				fileName = filepath.Base(fh.Filename)
				if vErr := security.ValidateUploadedFile(fileName, fileBytes, false); vErr != nil {
					c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": vErr.Error()})
					return
				}
			}
		}
	}
	if message == "" && len(fileBytes) == 0 {
		var body struct {
			Message string `json:"message"`
		}
		if err := c.ShouldBindJSON(&body); err == nil {
			message = strings.TrimSpace(body.Message)
		}
	}
	if message == "" && len(fileBytes) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Message or file is required"})
		return
	}
	clientID := c.GetInt("client_id")
	if err := h.service.SendChatMessage(bearerToken(c), id, clientID, message, fileBytes, fileName); err != nil {
		c.JSON(http.StatusBadGateway, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"success": true, "message": "Message sent successfully"})
}

func (h *Handler) GetChatAttachment(c *gin.Context) {
	entryID, err := strconv.Atoi(c.Param("chatentry_id"))
	if err != nil || entryID <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid chat entry ID"})
		return
	}
	fileName := c.Param("filename")
	data, mime, err := h.service.GetChatAttachmentContent(entryID, fileName)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.Header("Content-Disposition", fmt.Sprintf("inline; filename=%q", filepath.Base(fileName)))
	c.Data(http.StatusOK, mime, data)
}

func (h *Handler) GetChangeLogs(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid invoice ID"})
		return
	}
	items, err := h.service.GetChangeLogs(id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": items})
}

func (h *Handler) GetJournals(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid invoice ID"})
		return
	}
	items, err := h.service.GetJournals(id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": items})
}

func (h *Handler) RepostInvoice(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid invoice ID"})
		return
	}
	clientID := c.GetInt("client_id")
	if err := h.service.RepostInvoice(bearerToken(c), clientID, id); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "AP Invoice re-posted successfully"})
}
