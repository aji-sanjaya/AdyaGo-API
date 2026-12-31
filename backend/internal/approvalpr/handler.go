package approvalpr

import (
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
	grp := rg.Group("/approval-pr")
	{
		grp.GET("", h.List)
		grp.GET("/options", h.GetOptions)
		grp.GET("/:id", h.GetDetail)
		grp.POST("/:id/process", h.Process)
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

func (h *Handler) GetOptions(c *gin.Context) {
	opts, err := h.service.GetOptions(getCtxInt64(c, "client_id"))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, opts)
}

func (h *Handler) List(c *gin.Context) {
	clientID := getCtxInt64(c, "client_id")
	roleID := getCtxInt64(c, "role_id")
	userID := getCtxInt64(c, "user_id")
	status := c.DefaultQuery("status", "all")
	search := c.Query("search")
	supplierID, _ := strconv.ParseInt(c.Query("c_bpartner_id"), 10, 64)
	costCenterID, _ := strconv.ParseInt(c.Query("c_costcenter_id"), 10, 64)
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	perPage, _ := strconv.Atoi(c.DefaultQuery("per_page", "25"))

	res, err := h.service.List(clientID, roleID, userID, status, search, supplierID, costCenterID, page, perPage)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *Handler) GetDetail(c *gin.Context) {
	reqID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || reqID <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid requisition id"})
		return
	}
	res, err := h.service.GetDetail(
		getCtxInt64(c, "client_id"),
		getCtxInt64(c, "role_id"),
		getCtxInt64(c, "user_id"),
		reqID,
	)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *Handler) Process(c *gin.Context) {
	reqID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || reqID <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid requisition id"})
		return
	}
	var req ProcessRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := h.service.Process(
		getCtxToken(c),
		getCtxInt64(c, "role_id"),
		getCtxInt64(c, "user_id"),
		reqID,
		req.Action,
		req.Comment,
	); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "Requisition workflow action processed successfully.",
	})
}
