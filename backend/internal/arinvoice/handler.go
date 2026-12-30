package arinvoice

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
	ar := rg.Group("/ar-invoices")
	{
		ar.GET("", h.GetInvoices)
		ar.GET("/options", h.GetMasterOptions)
		ar.GET("/readiness", h.GetReadiness)
		ar.GET("/module-config", h.GetModuleConfig)
		ar.PUT("/module-config", h.SaveModuleConfig)
		ar.GET("/print-templates", h.GetPrintTemplates)
		ar.PUT("/print-templates", h.SavePrintTemplates)
		ar.GET("/bpartner-details", h.GetBPartnerDetails)
		ar.GET("/products", h.GetProducts)

		ar.GET("/:id", h.GetInvoiceDetail)
		ar.GET("/:id/lines", h.GetInvoiceLines)
		ar.GET("/:id/shipment-lines", h.GetShipmentLinesForImport)
		ar.POST("", h.CreateInvoice)
		ar.PUT("/:id", h.UpdateInvoice)
		ar.DELETE("/:id", h.DeleteInvoice)
		ar.POST("/:id/process", h.ProcessInvoice)

		ar.POST("/:id/lines", h.CreateInvoiceLine)
		ar.PUT("/:id/lines/:lineId", h.UpdateInvoiceLine)
		ar.DELETE("/:id/lines/:lineId", h.DeleteInvoiceLine)

		ar.GET("/:id/attachments", h.GetAttachments)
		ar.POST("/:id/attachments", h.UploadAttachment)
		ar.GET("/:id/attachments/:filename", h.DownloadAttachment)
		ar.DELETE("/:id/attachments/:filename", h.DeleteAttachment)
		ar.GET("/:id/audit-logs", h.GetAuditLogs)
	}
}

func bearerToken(c *gin.Context) string {
	auth := c.GetHeader("Authorization")
	return strings.TrimSpace(strings.TrimPrefix(auth, "Bearer "))
}

func parseIntQuery(c *gin.Context, key string, def int) int {
	v := strings.TrimSpace(c.Query(key))
	if v == "" {
		return def
	}
	n, err := strconv.Atoi(v)
	if err != nil {
		return def
	}
	return n
}

func (h *Handler) GetInvoices(c *gin.Context) {
	res, err := h.service.GetInvoices(
		parseIntQuery(c, "client_id", 0),
		parseIntQuery(c, "org_id", 0),
		c.Query("search"),
		c.Query("status"),
		parseIntQuery(c, "c_bpartner_id", 0),
		c.Query("date_start"),
		c.Query("date_end"),
		c.Query("description"),
		c.Query("sort_col"),
		c.Query("sort_dir"),
		parseIntQuery(c, "page", 1),
		parseIntQuery(c, "limit", 10),
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": res})
}

func (h *Handler) GetMasterOptions(c *gin.Context) {
	res, err := h.service.GetMasterOptions(parseIntQuery(c, "client_id", 0))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": res})
}

func (h *Handler) GetReadiness(c *gin.Context) {
	res, err := h.service.GetReadiness()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": res})
}

func (h *Handler) GetModuleConfig(c *gin.Context) {
	res, err := h.service.GetARModuleConfig()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": res})
}

func (h *Handler) SaveModuleConfig(c *gin.Context) {
	var req ARModuleStaticConfig
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": err.Error()})
		return
	}
	res, err := h.service.SaveARModuleConfig(req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "Configuration saved successfully", "data": res})
}

func (h *Handler) GetBPartnerDetails(c *gin.Context) {
	bpID := parseIntQuery(c, "bpartner_id", 0)
	if bpID <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "bpartner_id is required"})
		return
	}
	res, err := h.service.GetBPartnerDetails(bpID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": res})
}

func (h *Handler) GetProducts(c *gin.Context) {
	res, err := h.service.GetProducts(parseIntQuery(c, "client_id", 0), c.Query("q"))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": res})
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

func (h *Handler) GetInvoiceLines(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid invoice ID"})
		return
	}
	res, err := h.service.GetInvoiceLines(id, parseIntQuery(c, "page", 1), parseIntQuery(c, "per_page", 50))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": res})
}

func (h *Handler) GetShipmentLinesForImport(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid invoice ID"})
		return
	}
	res, err := h.service.GetShipmentLinesForImport(id, c.Query("q"))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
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
	id, err := h.service.CreateInvoice(bearerToken(c), req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"success": true, "data": gin.H{"c_invoice_id": id}})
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
	if err := h.service.UpdateInvoice(bearerToken(c), id, req); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "AR Invoice updated successfully"})
}

func (h *Handler) DeleteInvoice(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid invoice ID"})
		return
	}
	if err := h.service.DeleteInvoice(bearerToken(c), id); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "AR Invoice deleted successfully"})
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
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": res})
}

func (h *Handler) CreateInvoiceLine(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid invoice ID"})
		return
	}
	var req UpsertLineRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": err.Error()})
		return
	}
	lineID, err := h.service.CreateInvoiceLine(bearerToken(c), id, req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"success": true, "data": gin.H{"c_invoiceline_id": lineID}})
}

func (h *Handler) UpdateInvoiceLine(c *gin.Context) {
	lineID, err := strconv.Atoi(c.Param("lineId"))
	if err != nil || lineID <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid line ID"})
		return
	}
	var req UpsertLineRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": err.Error()})
		return
	}
	if err := h.service.UpdateInvoiceLine(bearerToken(c), lineID, req); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "Line updated successfully"})
}

func (h *Handler) DeleteInvoiceLine(c *gin.Context) {
	lineID, err := strconv.Atoi(c.Param("lineId"))
	if err != nil || lineID <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid line ID"})
		return
	}
	if err := h.service.DeleteInvoiceLine(bearerToken(c), lineID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "Line deleted successfully"})
}

func (h *Handler) GetAttachments(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid invoice ID"})
		return
	}
	res, err := h.service.GetAttachments(bearerToken(c), id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": res})
}

func (h *Handler) UploadAttachment(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid invoice ID"})
		return
	}
	file, header, err := c.Request.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "File is required"})
		return
	}
	defer file.Close()
	maxMB := 10
	if cfg, cfgErr := h.service.GetARModuleConfig(); cfgErr == nil && cfg != nil && cfg.MaxAttachmentSizeMB > 0 {
		maxMB = cfg.MaxAttachmentSizeMB
	}
	if header.Size > int64(maxMB)*1024*1024 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": fmt.Sprintf("File size exceeds the %dMB limit", maxMB)})
		return
	}
	data, err := io.ReadAll(file)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": "Failed to read file"})
		return
	}
	safeName := filepath.Base(header.Filename)
	if vErr := security.ValidateUploadedFile(safeName, data, false); vErr != nil {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": vErr.Error()})
		return
	}
	if err := h.service.UploadAttachment(bearerToken(c), id, safeName, data); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "Attachment uploaded successfully"})
}

func (h *Handler) DownloadAttachment(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid invoice ID"})
		return
	}
	data, ct, err := h.service.DownloadAttachment(bearerToken(c), id, c.Param("filename"))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	if ct == "" {
		ct = "application/octet-stream"
	}
	c.Data(http.StatusOK, ct, data)
}

func (h *Handler) DeleteAttachment(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid invoice ID"})
		return
	}
	if err := h.service.DeleteAttachment(bearerToken(c), id, c.Param("filename")); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "Attachment deleted successfully"})
}

func (h *Handler) GetAuditLogs(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid invoice ID"})
		return
	}
	items, err := h.service.GetAuditLogs(id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": items})
}

func (h *Handler) GetPrintTemplates(c *gin.Context) {
	clientID, _ := strconv.Atoi(c.Query("client_id"))
	res, err := h.service.GetARPrintTemplates(clientID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": res})
}

func (h *Handler) SavePrintTemplates(c *gin.Context) {
	var body struct {
		ClientID  int               `json:"client_id"`
		Templates []ARPrintTemplate `json:"templates"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": err.Error()})
		return
	}
	res, err := h.service.SaveARPrintTemplates(body.Templates, body.ClientID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": res})
}
