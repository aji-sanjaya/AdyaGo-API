package deliveryschedule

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
	so := rg.Group("/delivery-schedules")
	{
		so.GET("", h.GetSalesOrders)
		so.GET("/options", h.GetMasterOptions)
		so.GET("/readiness", h.GetReadiness)
		so.GET("/module-config", h.GetSOModuleConfig)
		so.PUT("/module-config", h.SaveSOModuleConfig)
		so.GET("/warehouses", h.GetWarehouses)
		so.GET("/customers", h.GetCustomers)
		so.GET("/bpartner-locations", h.GetBPartnerLocations)
		so.GET("/products", h.GetProducts)
		so.GET("/product-price", h.GetProductPrice)

		so.GET("/:id", h.GetSalesOrderDetail)
		so.GET("/:id/lines", h.GetSalesOrderLines)
		so.POST("", h.CreateSalesOrder)
		so.PUT("/:id", h.UpdateSalesOrder)
		so.DELETE("/:id", h.DeleteSalesOrder)
		so.POST("/:id/lines", h.CreateSalesOrderLine)
		so.POST("/:id/lines/import-row", h.ImportSalesOrderLineRow)
		so.PUT("/:id/lines/:line_id", h.UpdateSalesOrderLine)
		so.DELETE("/:id/lines/:line_id", h.DeleteSalesOrderLine)
		so.POST("/:id/process", h.ProcessSalesOrder)
		so.POST("/:id/copy", h.CopySalesOrder)

		// Attachments
		so.GET("/:id/attachments", h.GetAttachments)
		so.POST("/:id/attachments", h.UploadAttachment)
		so.GET("/:id/attachments/:filename", h.DownloadAttachment)
		so.DELETE("/:id/attachments/:filename", h.DeleteAttachment)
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
	c.JSON(status, gin.H{
		"success": false,
		"message": errStr,
		"error":   errStr,
	})
}

func (h *Handler) GetSalesOrders(c *gin.Context) {
	clientID, _ := strconv.Atoi(c.Query("client_id"))
	orgID, _ := strconv.Atoi(c.Query("org_id"))
	search := c.Query("search")
	description := c.Query("description")
	status := c.Query("status")
	bpartnerID, _ := strconv.Atoi(c.Query("c_bpartner_id"))
	periodID, _ := strconv.Atoi(c.Query("c_period_id"))
	docTypeTargetID, _ := strconv.Atoi(c.Query("c_doctypetarget_id"))
	dateStart := c.Query("date_required_start")
	dateEnd := c.Query("date_required_end")
	sortCol := c.Query("sort_col")
	sortDir := c.Query("sort_dir")
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "10"))

	res, err := h.service.GetSalesOrders(
		clientID, orgID,
		search, description, status,
		bpartnerID, periodID, docTypeTargetID,
		dateStart, dateEnd,
		sortCol, sortDir,
		page, limit,
	)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    res,
	})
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
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    res,
	})
}

func (h *Handler) GetReadiness(c *gin.Context) {
	clientID, _ := strconv.Atoi(c.Query("client_id"))
	res, err := h.service.GetReadiness(clientID)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    res,
	})
}

func (h *Handler) GetSOModuleConfig(c *gin.Context) {
	res, err := h.service.GetSOModuleStaticConfig()
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    res,
	})
}

func (h *Handler) SaveSOModuleConfig(c *gin.Context) {
	var req SOModuleStaticConfig
	if err := c.ShouldBindJSON(&req); err != nil {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("invalid config payload: %w", err))
		return
	}
	res, err := h.service.SaveSOModuleStaticConfig(req)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "Sales Order static configuration saved successfully",
		"data":    res,
	})
}

func (h *Handler) GetWarehouses(c *gin.Context) {
	orgID, _ := strconv.Atoi(c.Query("org_id"))
	res, err := h.service.GetWarehouses(orgID)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    res,
	})
}

func (h *Handler) GetCustomers(c *gin.Context) {
	clientID, _ := strconv.Atoi(c.Query("client_id"))
	search := c.Query("q")
	if search == "" {
		search = c.Query("search")
	}
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "30"))

	res, err := h.service.GetCustomers(clientID, search, limit)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    res,
	})
}

func (h *Handler) GetBPartnerLocations(c *gin.Context) {
	bpartnerID, _ := strconv.Atoi(c.Query("bpartner_id"))
	res, err := h.service.GetBPartnerLocations(bpartnerID)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    res,
	})
}

func (h *Handler) GetProducts(c *gin.Context) {
	clientID, _ := strconv.Atoi(c.Query("client_id"))
	search := c.Query("q")
	if search == "" {
		search = c.Query("search")
	}
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	perPage, _ := strconv.Atoi(c.DefaultQuery("per_page", "25"))

	items, hasMore, err := h.service.GetProducts(clientID, search, page, perPage)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    items,
		"more":    hasMore,
	})
}

func (h *Handler) GetProductPrice(c *gin.Context) {
	productID, _ := strconv.Atoi(c.Query("product_id"))
	priceListID, _ := strconv.Atoi(c.Query("pricelist_id"))

	res, err := h.service.GetProductPrice(productID, priceListID)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    res,
	})
}

func (h *Handler) GetSalesOrderDetail(c *gin.Context) {
	orderID, err := strconv.Atoi(c.Param("id"))
	if err != nil || orderID <= 0 {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("invalid sales order ID"))
		return
	}
	res, err := h.service.GetSalesOrderDetail(orderID)
	if err != nil {
		status := http.StatusInternalServerError
		if strings.Contains(err.Error(), "not found") {
			status = http.StatusNotFound
		}
		h.respondError(c, status, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    res,
	})
}

func (h *Handler) GetSalesOrderLines(c *gin.Context) {
	orderID, err := strconv.Atoi(c.Param("id"))
	if err != nil || orderID <= 0 {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("invalid sales order ID"))
		return
	}
	search := c.Query("q_lines")
	if search == "" {
		search = c.Query("search")
	}
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	perPage, _ := strconv.Atoi(c.DefaultQuery("per_page", "10"))

	res, err := h.service.GetSalesOrderLines(orderID, search, page, perPage)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    res,
	})
}

func (h *Handler) CreateSalesOrder(c *gin.Context) {
	var req CreateSalesOrderRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("invalid request payload: %w", err))
		return
	}
	clientID, _ := strconv.Atoi(c.Query("client_id"))
	userID, _ := strconv.Atoi(c.Query("user_id"))
	token := extractToken(c)

	id, err := h.service.CreateSalesOrder(token, clientID, userID, req)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusCreated, gin.H{
		"success": true,
		"message": "Sales Order created successfully",
		"data": gin.H{
			"c_order_id": id,
		},
	})
}

func (h *Handler) UpdateSalesOrder(c *gin.Context) {
	orderID, err := strconv.Atoi(c.Param("id"))
	if err != nil || orderID <= 0 {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("invalid sales order ID"))
		return
	}
	var req UpdateSalesOrderRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("invalid request payload: %w", err))
		return
	}
	token := extractToken(c)
	if err := h.service.UpdateSalesOrder(token, orderID, req); err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "Sales Order updated successfully",
	})
}

func (h *Handler) DeleteSalesOrder(c *gin.Context) {
	orderID, err := strconv.Atoi(c.Param("id"))
	if err != nil || orderID <= 0 {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("invalid sales order ID"))
		return
	}
	token := extractToken(c)
	if err := h.service.DeleteSalesOrder(token, orderID); err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "Sales Order deleted successfully",
	})
}

func (h *Handler) CreateSalesOrderLine(c *gin.Context) {
	orderID, err := strconv.Atoi(c.Param("id"))
	if err != nil || orderID <= 0 {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("invalid sales order ID"))
		return
	}
	var req CreateSalesOrderLineRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("invalid line payload: %w", err))
		return
	}
	token := extractToken(c)
	if err := h.service.CreateSalesOrderLine(token, orderID, req); err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusCreated, gin.H{
		"success": true,
		"message": "Sales Order line created successfully",
	})
}

func (h *Handler) UpdateSalesOrderLine(c *gin.Context) {
	orderID, err := strconv.Atoi(c.Param("id"))
	if err != nil || orderID <= 0 {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("invalid sales order ID"))
		return
	}
	lineID, err := strconv.Atoi(c.Param("line_id"))
	if err != nil || lineID <= 0 {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("invalid line ID"))
		return
	}
	var req UpdateSalesOrderLineRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("invalid line payload: %w", err))
		return
	}
	token := extractToken(c)
	if err := h.service.UpdateSalesOrderLine(token, orderID, lineID, req); err != nil {
		status := http.StatusInternalServerError
		if strings.Contains(err.Error(), "delivered quantity") {
			status = http.StatusBadRequest
		}
		h.respondError(c, status, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "Sales Order line updated successfully",
	})
}

func (h *Handler) DeleteSalesOrderLine(c *gin.Context) {
	lineID, err := strconv.Atoi(c.Param("line_id"))
	if err != nil || lineID <= 0 {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("invalid line ID"))
		return
	}
	token := extractToken(c)
	if err := h.service.DeleteSalesOrderLine(token, lineID); err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "Sales Order line deleted successfully",
	})
}

func (h *Handler) ImportSalesOrderLineRow(c *gin.Context) {
	orderID, err := strconv.Atoi(c.Param("id"))
	if err != nil || orderID <= 0 {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("invalid sales order ID"))
		return
	}
	var req ImportSalesOrderLineRowRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("invalid row payload: %w", err))
		return
	}
	token := extractToken(c)
	if err := h.service.ImportSalesOrderLineRow(token, orderID, req); err != nil {
		status := http.StatusBadRequest
		if !strings.Contains(err.Error(), "not found") && !strings.Contains(err.Error(), "required") && !strings.Contains(err.Error(), "greater than 0") {
			status = http.StatusInternalServerError
		}
		h.respondError(c, status, err)
		return
	}
	c.JSON(http.StatusCreated, gin.H{
		"success": true,
		"message": "Line imported successfully",
	})
}

func (h *Handler) ProcessSalesOrder(c *gin.Context) {
	orderID, err := strconv.Atoi(c.Param("id"))
	if err != nil || orderID <= 0 {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("invalid sales order ID"))
		return
	}
	var req ProcessSalesOrderRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("invalid process payload: %w", err))
		return
	}
	token := extractToken(c)
	res, err := h.service.ProcessSalesOrder(token, orderID, req.DocAction)
	if err != nil {
		h.respondError(c, http.StatusBadRequest, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "Document processed successfully",
		"data":    res,
	})
}

func (h *Handler) CopySalesOrder(c *gin.Context) {
	orderID, err := strconv.Atoi(c.Param("id"))
	if err != nil || orderID <= 0 {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("invalid sales order ID"))
		return
	}
	clientID, _ := strconv.Atoi(c.Query("client_id"))
	userID, _ := strconv.Atoi(c.Query("user_id"))
	token := extractToken(c)

	newID, copiedLines, err := h.service.CopySalesOrder(token, clientID, userID, orderID)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusCreated, gin.H{
		"success": true,
		"message": fmt.Sprintf("Sales Order copied successfully with %d line(s)", copiedLines),
		"data": gin.H{
			"c_order_id":   newID,
			"copied_lines": copiedLines,
		},
	})
}

func (h *Handler) GetAttachments(c *gin.Context) {
	orderID, err := strconv.Atoi(c.Param("id"))
	if err != nil || orderID <= 0 {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("invalid sales order ID"))
		return
	}
	token := extractToken(c)
	items, err := h.service.GetAttachments(token, orderID)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    items,
	})
}

func (h *Handler) UploadAttachment(c *gin.Context) {
	orderID, err := strconv.Atoi(c.Param("id"))
	if err != nil || orderID <= 0 {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("invalid sales order ID"))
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

	token := extractToken(c)
	safeName := filepath.Base(header.Filename)
	if vErr := security.ValidateUploadedFile(safeName, fileBytes, false); vErr != nil {
		h.respondError(c, http.StatusBadRequest, vErr)
		return
	}
	if err := h.service.UploadAttachment(token, orderID, safeName, fileBytes); err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "Attachment uploaded successfully",
	})
}

func (h *Handler) DownloadAttachment(c *gin.Context) {
	orderID, err := strconv.Atoi(c.Param("id"))
	if err != nil || orderID <= 0 {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("invalid sales order ID"))
		return
	}
	fileName := c.Param("filename")
	token := extractToken(c)

	data, contentType, err := h.service.DownloadAttachment(token, orderID, fileName)
	if err != nil {
		h.respondError(c, http.StatusNotFound, err)
		return
	}
	c.Header("Content-Disposition", fmt.Sprintf("inline; filename=%q", filepath.Base(fileName)))
	c.Data(http.StatusOK, contentType, data)
}

func (h *Handler) DeleteAttachment(c *gin.Context) {
	orderID, err := strconv.Atoi(c.Param("id"))
	if err != nil || orderID <= 0 {
		h.respondError(c, http.StatusBadRequest, fmt.Errorf("invalid sales order ID"))
		return
	}
	fileName := c.Param("filename")
	token := extractToken(c)

	if err := h.service.DeleteAttachment(token, orderID, fileName); err != nil {
		h.respondError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "Attachment deleted successfully",
	})
}
