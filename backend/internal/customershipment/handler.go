package customershipment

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
	cs := rg.Group("/customer-shipments")
	{
		cs.GET("", h.GetShipments)
		cs.GET("/options", h.GetMasterOptions)
		cs.GET("/readiness", h.GetReadiness)
		cs.GET("/module-config", h.GetModuleConfig)
		cs.PUT("/module-config", h.SaveModuleConfig)
		cs.GET("/print-configs", h.GetPrintConfigs)
		cs.PUT("/print-configs", h.SavePrintConfigs)
		cs.GET("/warehouses", h.GetWarehouses)
		cs.GET("/locators", h.GetLocators)
		cs.GET("/locator-onhand", h.GetLocatorOnhand)
		cs.GET("/bpartner-locations", h.GetBPartnerLocations)
		cs.GET("/sales-orders", h.GetSourceSalesOrders)
		cs.GET("/so-lines", h.GetSourceSOLines)
		cs.GET("/products", h.GetProducts)

		cs.GET("/:id", h.GetShipmentDetail)
		cs.GET("/:id/lines", h.GetShipmentLines)
		cs.POST("", h.CreateShipment)
		cs.PUT("/:id", h.UpdateShipment)
		cs.DELETE("/:id", h.DeleteShipment)
		cs.POST("/:id/lines", h.CreateShipmentLine)
		cs.PUT("/:id/lines/:line_id", h.UpdateShipmentLine)
		cs.DELETE("/:id/lines/:line_id", h.DeleteShipmentLine)
		cs.POST("/:id/process", h.ProcessShipment)

		cs.GET("/:id/attachments", h.GetAttachments)
		cs.POST("/:id/attachments", h.UploadAttachment)
		cs.GET("/:id/attachments/:filename", h.DownloadAttachment)
		cs.DELETE("/:id/attachments/:filename", h.DeleteAttachment)
	}
}

func extractToken(c *gin.Context) string {
	if token := c.GetString("token"); token != "" {
		return token
	}
	return security.ExtractToken(c)
}

func (h *Handler) respondError(c *gin.Context, status int, err error) {
	errStr := err.Error()
	if strings.Contains(errStr, "401") || strings.Contains(errStr, "Token has expired") {
		status = http.StatusUnauthorized
	}
	c.JSON(status, gin.H{"success": false, "message": errStr, "error": errStr})
}

func (h *Handler) GetShipments(c *gin.Context) {
	clientID, _ := strconv.Atoi(c.Query("client_id"))
	orgID, _ := strconv.Atoi(c.Query("org_id"))
	bpartnerID, _ := strconv.Atoi(c.Query("c_bpartner_id"))
	warehouseID, _ := strconv.Atoi(c.Query("m_warehouse_id"))
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "10"))

	res, err := h.service.GetShipments(
		clientID, orgID,
		c.Query("search"), c.Query("description"), c.Query("status"),
		bpartnerID, warehouseID,
		c.Query("date_start"), c.Query("date_end"),
		c.Query("sort_col"), c.Query("sort_dir"),
		page, limit,
	)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": res})
}

func (h *Handler) GetMasterOptions(c *gin.Context) {
	clientID, _ := strconv.Atoi(c.Query("client_id"))
	roleID, _ := strconv.Atoi(c.Query("role_id"))
	orgID, _ := strconv.Atoi(c.Query("org_id"))
	res, err := h.service.GetMasterOptions(clientID, roleID, orgID)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": res})
}

func (h *Handler) GetReadiness(c *gin.Context) {
	clientID, _ := strconv.Atoi(c.Query("client_id"))
	res, err := h.service.GetReadiness(clientID)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": res})
}

func (h *Handler) GetModuleConfig(c *gin.Context) {
	res, err := h.service.GetCSModuleStaticConfig()
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": res})
}

func (h *Handler) SaveModuleConfig(c *gin.Context) {
	var req CSModuleStaticConfig
	if err := c.ShouldBindJSON(&req); err != nil {
		h.respondError(c, http.StatusBadRequest, err)
		return
	}
	res, err := h.service.SaveCSModuleStaticConfig(req)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "Configuration saved successfully", "data": res})
}

func (h *Handler) GetPrintConfigs(c *gin.Context) {
	res, err := h.service.GetCSPrintConfigs()
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": res})
}

func (h *Handler) SavePrintConfigs(c *gin.Context) {
	var body struct {
		Templates []CSPrintTemplate `json:"templates"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		h.respondError(c, http.StatusBadRequest, err)
		return
	}
	res, err := h.service.SaveCSPrintConfigs(body.Templates)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "Printout configurations saved successfully", "data": res})
}

func (h *Handler) GetWarehouses(c *gin.Context) {
	orgID, _ := strconv.Atoi(c.Query("org_id"))
	res, err := h.service.GetWarehouses(orgID)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": res})
}

func (h *Handler) GetLocators(c *gin.Context) {
	whID, _ := strconv.Atoi(c.Query("warehouse_id"))
	res, err := h.service.GetLocators(whID)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": res})
}

func (h *Handler) GetLocatorOnhand(c *gin.Context) {
	prodID, _ := strconv.Atoi(c.Query("m_product_id"))
	locID, _ := strconv.Atoi(c.Query("m_locator_id"))
	qty, err := h.service.GetLocatorOnhand(prodID, locID)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": gin.H{"onhand_qty": qty}})
}

func (h *Handler) GetBPartnerLocations(c *gin.Context) {
	bpID, _ := strconv.Atoi(c.Query("bpartner_id"))
	res, err := h.service.GetBPartnerLocations(bpID)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": res})
}

func (h *Handler) GetSourceSalesOrders(c *gin.Context) {
	bpID, _ := strconv.Atoi(c.Query("bpartner_id"))
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "25"))
	res, hasMore, err := h.service.GetSourceSalesOrders(bpID, c.Query("q"), page, limit)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success":  true,
		"data":     res,
		"has_more": hasMore,
		"page":     page,
		"limit":    limit,
	})
}

func (h *Handler) GetSourceSOLines(c *gin.Context) {
	orderID, _ := strconv.Atoi(c.Query("c_order_id"))
	res, err := h.service.GetSourceSOLines(orderID)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": res})
}

func (h *Handler) GetProducts(c *gin.Context) {
	clientID, _ := strconv.Atoi(c.Query("client_id"))
	res, err := h.service.GetProducts(clientID, c.Query("q"))
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": res})
}

func (h *Handler) GetShipmentDetail(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("invalid customer shipment ID"))
		return
	}
	res, err := h.service.GetShipmentDetail(id)
	if err != nil {
		status := http.StatusInternalServerError
		if strings.Contains(err.Error(), "not found") {
			status = http.StatusNotFound
		}
		h.respondError(c, status, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": res})
}

func (h *Handler) GetShipmentLines(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("invalid customer shipment ID"))
		return
	}
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	perPage, _ := strconv.Atoi(c.DefaultQuery("per_page", "10"))
	res, err := h.service.GetShipmentLines(id, c.Query("q_lines"), page, perPage)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": res})
}

func (h *Handler) CreateShipment(c *gin.Context) {
	var req CreateShipmentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		h.respondError(c, http.StatusBadRequest, err)
		return
	}
	clientID, _ := strconv.Atoi(c.Query("client_id"))
	userID, _ := strconv.Atoi(c.Query("user_id"))
	id, err := h.service.CreateShipment(extractToken(c), clientID, userID, req)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusCreated, gin.H{"success": true, "message": "Customer Shipment created successfully", "data": gin.H{"m_inout_id": id}})
}

func (h *Handler) UpdateShipment(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("invalid customer shipment ID"))
		return
	}
	var req UpdateShipmentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		h.respondError(c, http.StatusBadRequest, err)
		return
	}
	if err := h.service.UpdateShipment(extractToken(c), id, req); err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "Customer Shipment updated successfully"})
}

func (h *Handler) DeleteShipment(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("invalid customer shipment ID"))
		return
	}
	if err := h.service.DeleteShipment(extractToken(c), id); err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "Customer Shipment deleted successfully"})
}

func (h *Handler) CreateShipmentLine(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("invalid customer shipment ID"))
		return
	}
	var req CreateShipmentLineRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		h.respondError(c, http.StatusBadRequest, err)
		return
	}
	if err := h.service.CreateShipmentLine(extractToken(c), id, req); err != nil {
		h.respondError(c, http.StatusBadRequest, err)
		return
	}
	c.JSON(http.StatusCreated, gin.H{"success": true, "message": "Shipment line added successfully"})
}

func (h *Handler) UpdateShipmentLine(c *gin.Context) {
	lineID, err := strconv.Atoi(c.Param("line_id"))
	if err != nil || lineID <= 0 {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("invalid line ID"))
		return
	}
	var req UpdateShipmentLineRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		h.respondError(c, http.StatusBadRequest, err)
		return
	}
	if err := h.service.UpdateShipmentLine(extractToken(c), lineID, req); err != nil {
		h.respondError(c, http.StatusBadRequest, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "Shipment line updated successfully"})
}

func (h *Handler) DeleteShipmentLine(c *gin.Context) {
	lineID, err := strconv.Atoi(c.Param("line_id"))
	if err != nil || lineID <= 0 {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("invalid line ID"))
		return
	}
	if err := h.service.DeleteShipmentLine(extractToken(c), lineID); err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "Shipment line deleted successfully"})
}

func (h *Handler) ProcessShipment(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("invalid customer shipment ID"))
		return
	}
	var req ProcessShipmentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		h.respondError(c, http.StatusBadRequest, err)
		return
	}
	res, err := h.service.ProcessShipment(extractToken(c), id, req.DocAction)
	if err != nil {
		h.respondError(c, http.StatusBadRequest, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "Document processed successfully", "data": res})
}

func (h *Handler) GetAttachments(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("invalid customer shipment ID"))
		return
	}
	items, err := h.service.GetAttachments(extractToken(c), id)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": items})
}

func (h *Handler) UploadAttachment(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("invalid customer shipment ID"))
		return
	}
	file, header, err := c.Request.FormFile("file")
	if err != nil {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("file is required"))
		return
	}
	defer file.Close()

	cfg := h.service.loadStaticConfig()
	maxMB := cfg.MaxAttachmentSizeMB
	if maxMB <= 0 {
		maxMB = 10
	}
	if header.Size > int64(maxMB)*1024*1024 {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("file size exceeds the %dMB limit configured in System Configs", maxMB))
		return
	}

	fileBytes, err := io.ReadAll(file)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, fmt.Errorf("failed to read uploaded file"))
		return
	}
	safeName := filepath.Base(header.Filename)
	if vErr := security.ValidateUploadedFile(safeName, fileBytes, false); vErr != nil {
		h.respondError(c, http.StatusBadRequest, vErr)
		return
	}
	if err := h.service.UploadAttachment(extractToken(c), id, safeName, fileBytes); err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "Attachment uploaded successfully"})
}

func (h *Handler) DownloadAttachment(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("invalid customer shipment ID"))
		return
	}
	fileName := c.Param("filename")
	data, contentType, err := h.service.DownloadAttachment(extractToken(c), id, fileName)
	if err != nil {
		h.respondError(c, http.StatusNotFound, err)
		return
	}
	c.Header("Content-Disposition", fmt.Sprintf("inline; filename=%q", filepath.Base(fileName)))
	c.Data(http.StatusOK, contentType, data)
}

func (h *Handler) DeleteAttachment(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("invalid customer shipment ID"))
		return
	}
	if err := h.service.DeleteAttachment(extractToken(c), id, c.Param("filename")); err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "Attachment deleted successfully"})
}
