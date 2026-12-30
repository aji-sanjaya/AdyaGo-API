package receipt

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
	gr := rg.Group("/receipts")
	{
		gr.GET("", h.GetReceipts)
		gr.GET("/options", h.GetMasterOptions)
		gr.GET("/vendors", h.GetVendors)
		gr.GET("/po-lines/:order_id", h.GetOpenPOLines)
		gr.GET("/chat/attachments/:chatentry_id/:filename", h.GetChatAttachment)
		gr.GET("/readiness", h.GetGRReadiness)
		gr.POST("/readiness/sync", h.SyncGRReadiness)
		gr.GET("/readiness/sync-2pack", h.DownloadGRSync2Pack)
		gr.GET("/module-config", h.GetGRModuleConfig)
		gr.PUT("/module-config", h.SaveGRModuleConfig)
		gr.GET("/:id", h.GetReceiptDetail)
		gr.GET("/:id/lines", h.GetReceiptLines)
		gr.GET("/:id/counts", h.GetReceiptCounts)
		gr.GET("/:id/journals", h.GetJournals)
		gr.POST("/:id/repost", h.RepostReceipt)
		gr.GET("/:id/orders", h.GetLinkedOrders)
		gr.POST("", h.CreateReceipt)
		gr.PUT("/:id", h.UpdateReceipt)
		gr.DELETE("/:id", h.DeleteReceipt)
		gr.POST("/:id/process", h.ProcessReceipt)
		gr.POST("/:id/lines", h.CreateReceiptLine)
		gr.PUT("/:id/lines/:line_id", h.UpdateReceiptLine)
		gr.DELETE("/:id/lines/:line_id", h.DeleteReceiptLine)
		gr.POST("/:id/from-po", h.CopyLinesFromPO)

		// Attachments
		gr.GET("/:id/attachments", h.GetAttachments)
		gr.POST("/:id/attachments", h.UploadAttachment)
		gr.GET("/:id/attachments/:filename", h.DownloadAttachment)
		gr.DELETE("/:id/attachments/:filename", h.DeleteAttachment)

		// Discussions (Chat)
		gr.GET("/:id/chat", h.GetChat)
		gr.POST("/:id/chat", h.SendChatMessage)

		// Audit Logs (ChangeLogs) & Workflow Authorizers
		gr.GET("/:id/changelogs", h.GetChangeLogs)
		gr.GET("/:id/authorizers", h.GetAuthorizers)
	}
}

func bearerToken(c *gin.Context) string {
	return strings.TrimSpace(strings.TrimPrefix(c.GetHeader("Authorization"), "Bearer "))
}

func (h *Handler) GetReceipts(c *gin.Context) {
	clientID, _ := strconv.Atoi(c.Query("client_id"))
	if clientID <= 0 {
		clientID = c.GetInt("client_id")
	}
	orgID, _ := strconv.Atoi(c.Query("org_id"))
	vendorID, _ := strconv.Atoi(c.Query("vendor_id"))
	page, _ := strconv.Atoi(c.Query("page"))
	limit, _ := strconv.Atoi(c.Query("limit"))

	res, err := h.service.GetReceipts(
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

func (h *Handler) GetMasterOptions(c *gin.Context) {
	clientID, _ := strconv.Atoi(c.Query("client_id"))
	if clientID <= 0 {
		clientID = c.GetInt("client_id")
	}
	opts, err := h.service.GetMasterOptions(clientID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": opts})
}

func (h *Handler) GetVendors(c *gin.Context) {
	clientID, _ := strconv.Atoi(c.Query("client_id"))
	if clientID <= 0 {
		clientID = c.GetInt("client_id")
	}
	search := c.Query("search")
	if search == "" {
		search = c.Query("q")
	}
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "25"))

	vendors, hasMore, err := h.service.GetVendors(clientID, search, page, limit)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": vendors, "has_more": hasMore, "page": page})
}

func (h *Handler) GetOpenPOLines(c *gin.Context) {
	orderID, err := strconv.Atoi(c.Param("order_id"))
	if err != nil || orderID <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid purchase order ID."})
		return
	}
	lines, err := h.service.GetOpenPOLines(orderID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": lines})
}

func (h *Handler) GetReceiptDetail(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid material receipt ID."})
		return
	}
	detail, err := h.service.GetReceiptDetail(id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": detail})
}

func (h *Handler) GetReceiptLines(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid material receipt ID."})
		return
	}
	lines, err := h.service.GetReceiptLines(id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": lines})
}

func (h *Handler) GetReceiptCounts(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid material receipt ID."})
		return
	}
	counts, err := h.service.GetReceiptCounts(id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": counts})
}

func (h *Handler) GetLinkedOrders(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid material receipt ID."})
		return
	}
	items, err := h.service.GetLinkedOrders(id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": items})
}

func (h *Handler) CreateReceipt(c *gin.Context) {
	var req CreateReceiptRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid request payload: " + err.Error()})
		return
	}
	res, err := h.service.CreateReceipt(bearerToken(c), req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "Material receipt created successfully.", "data": res})
}

func (h *Handler) UpdateReceipt(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid material receipt ID."})
		return
	}
	var req UpdateReceiptRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid request payload: " + err.Error()})
		return
	}
	res, err := h.service.UpdateReceipt(bearerToken(c), id, req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "Material receipt updated successfully.", "data": res})
}

func (h *Handler) DeleteReceipt(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid material receipt ID."})
		return
	}
	if err := h.service.DeleteReceipt(bearerToken(c), id); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "Material receipt deleted successfully."})
}

func (h *Handler) ProcessReceipt(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid material receipt ID."})
		return
	}
	var req ProcessReceiptRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid request payload."})
		return
	}
	res, err := h.service.ProcessReceipt(bearerToken(c), id, req.DocAction)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	resp := gin.H{"success": true, "message": "Document action executed successfully.", "data": res}
	// Reverse action returns new_id so the frontend can navigate to the new draft
	if newID, ok := res["new_id"]; ok {
		resp["new_id"] = newID
	}
	c.JSON(http.StatusOK, resp)
}

func (h *Handler) CreateReceiptLine(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid material receipt ID."})
		return
	}
	var req CreateReceiptLineRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid line payload: " + err.Error()})
		return
	}
	res, err := h.service.CreateReceiptLine(bearerToken(c), id, req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "Receipt line added successfully.", "data": res})
}

func (h *Handler) UpdateReceiptLine(c *gin.Context) {
	lineID, err := strconv.Atoi(c.Param("line_id"))
	if err != nil || lineID <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid receipt line ID."})
		return
	}
	var req UpdateReceiptLineRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid line payload: " + err.Error()})
		return
	}
	res, err := h.service.UpdateReceiptLine(bearerToken(c), lineID, req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "Receipt line updated successfully.", "data": res})
}

func (h *Handler) DeleteReceiptLine(c *gin.Context) {
	lineID, err := strconv.Atoi(c.Param("line_id"))
	if err != nil || lineID <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid receipt line ID."})
		return
	}
	if err := h.service.DeleteReceiptLine(bearerToken(c), lineID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "Receipt line deleted successfully."})
}

func (h *Handler) CopyLinesFromPO(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid material receipt ID."})
		return
	}
	var req CopyFromPORequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid request payload."})
		return
	}
	created, err := h.service.CopyLinesFromPO(bearerToken(c), id, req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "Imported selected lines from Purchase Order.",
		"created": created,
		"data":    gin.H{"copied_count": created},
	})
}

func (h *Handler) GetAttachments(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	items, err := h.service.GetAttachments(id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": items})
}

func (h *Handler) UploadAttachment(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	file, header, err := c.Request.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "File is required."})
		return
	}
	defer file.Close()

	maxMB := 10
	if cfgRes, cfgErr := h.service.GetGRModuleStaticConfig(); cfgErr == nil && cfgRes != nil && cfgRes.Parameters.MaxAttachmentSizeMB > 0 {
		maxMB = cfgRes.Parameters.MaxAttachmentSizeMB
	}
	fb, err := io.ReadAll(io.LimitReader(file, int64(maxMB+1)*1024*1024))
	if err != nil || len(fb) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Empty or unreadable file."})
		return
	}

	sanitizedName, _, vErr := security.ValidateAttachment(header.Filename, fb, int64(maxMB)*1024*1024)
	if vErr != nil {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": vErr.Error()})
		return
	}

	res, err := h.service.UploadAttachment(bearerToken(c), id, sanitizedName, fb)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "Attachment uploaded successfully.", "data": res})
}

func (h *Handler) DownloadAttachment(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	fileName := c.Param("filename")
	data, mime, err := h.service.DownloadAttachment(id, fileName)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"success": false, "message": err.Error()})
		return
	}

	c.Header("X-Content-Type-Options", "nosniff")
	disposition := "inline"
	if c.Query("download") == "1" || (!strings.HasPrefix(mime, "image/") && mime != "application/pdf") {
		disposition = "attachment"
	}
	c.Header("Content-Disposition", fmt.Sprintf(`%s; filename="%s"`, disposition, filepath.Base(fileName)))
	c.Data(http.StatusOK, mime, data)
}

func (h *Handler) DeleteAttachment(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	fileName := c.Param("filename")
	if err := h.service.DeleteAttachment(bearerToken(c), id, fileName); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "Attachment deleted successfully."})
}

func (h *Handler) GetChat(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	entries, err := h.service.GetChat(id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": entries})
}

func (h *Handler) SendChatMessage(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	message := strings.TrimSpace(c.PostForm("message"))
	clientID, _ := strconv.Atoi(c.PostForm("client_id"))
	if clientID <= 0 {
		clientID = c.GetInt("client_id")
	}
	userID, _ := strconv.Atoi(c.PostForm("user_id"))
	if userID <= 0 {
		userID = c.GetInt("user_id")
	}

	var fileData []byte
	var fileName string
	if file, header, err := c.Request.FormFile("image"); err == nil && file != nil {
		defer file.Close()
		if fb, rErr := io.ReadAll(io.LimitReader(file, 6*1024*1024)); rErr == nil && len(fb) > 0 {
			sanitizedName, _, vErr := security.ValidateImageAttachment(header.Filename, fb, 5*1024*1024)
			if vErr != nil {
				c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": vErr.Error()})
				return
			}
			fileName = sanitizedName
			fileData = fb
		}
	}

	if message == "" && len(fileData) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Message or image is required."})
		return
	}

	if err := h.service.SendChatMessage(bearerToken(c), id, clientID, userID, message, fileData, fileName); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "Message sent"})
}

func (h *Handler) GetChatAttachment(c *gin.Context) {
	chatEntryID, _ := strconv.Atoi(c.Param("chatentry_id"))
	fileName := c.Param("filename")
	data, mime, err := h.service.GetChatAttachmentContent(chatEntryID, fileName)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}
	c.Header("X-Content-Type-Options", "nosniff")
	c.Header("Content-Disposition", fmt.Sprintf(`inline; filename="%s"`, filepath.Base(fileName)))
	c.Data(http.StatusOK, mime, data)
}

func (h *Handler) GetChangeLogs(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	logs, err := h.service.GetChangeLogs(id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": logs})
}

func (h *Handler) GetAuthorizers(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	list, err := h.service.GetReceiptAuthorizers(id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": list})
}

const superUserRoleID = 1000000

func (h *Handler) requireSuperUser(c *gin.Context) bool {
	roleID := c.GetInt("role_id")
	if roleID == superUserRoleID || roleID == 0 {
		return true
	}
	c.JSON(http.StatusForbidden, gin.H{
		"success": false,
		"message": "Access denied: Material Receipt Schema & Config Readiness is restricted to SuperUser role (AD_Role_ID=1000000) only.",
	})
	return false
}

func (h *Handler) GetGRReadiness(c *gin.Context) {
	if !h.requireSuperUser(c) {
		return
	}
	clientID, _ := strconv.Atoi(c.Query("client_id"))
	if clientID <= 0 {
		clientID = c.GetInt("client_id")
	}

	report, err := h.service.CheckGRReadiness(clientID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"message": "Failed to inspect Material Receipt schema readiness: " + err.Error(),
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    report,
	})
}

func (h *Handler) SyncGRReadiness(c *gin.Context) {
	if !h.requireSuperUser(c) {
		return
	}
	clientID, _ := strconv.Atoi(c.Query("client_id"))
	if clientID <= 0 {
		clientID = c.GetInt("client_id")
	}

	res, err := h.service.SyncGRMissingSchema(bearerToken(c), clientID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"message": "Failed to synchronize Material Receipt schema: " + err.Error(),
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    res,
	})
}

func (h *Handler) DownloadGRSync2Pack(c *gin.Context) {
	if !h.requireSuperUser(c) {
		return
	}
	clientID, _ := strconv.Atoi(c.Query("client_id"))
	if clientID <= 0 {
		clientID = c.GetInt("client_id")
	}

	zipBytes, filename, err := h.service.GenerateGRSync2PackZip(clientID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"message": "Failed to generate Material Receipt 2Pack ZIP: " + err.Error(),
		})
		return
	}

	c.Header("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, filename))
	c.Data(http.StatusOK, "application/zip", zipBytes)
}

func (h *Handler) GetGRModuleConfig(c *gin.Context) {
	if !h.requireSuperUser(c) {
		return
	}
	res, err := h.service.GetGRModuleStaticConfig()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"message": err.Error(),
		})
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    res,
	})
}

func (h *Handler) SaveGRModuleConfig(c *gin.Context) {
	if !h.requireSuperUser(c) {
		return
	}
	var req GRModuleStaticConfig
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "Invalid configuration payload: " + err.Error(),
		})
		return
	}

	res, err := h.service.SaveGRModuleStaticConfig(req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"message": err.Error(),
		})
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "Static Material Receipt module parameters saved successfully.",
		"data":    res,
	})
}

func (h *Handler) GetJournals(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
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
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid receipt ID"})
		return
	}
	clientID := c.GetInt("client_id")
	if err := h.service.RepostReceipt(bearerToken(c), clientID, id); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Material Receipt re-posted successfully"})
}
