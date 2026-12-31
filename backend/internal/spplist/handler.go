package spplist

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
	grp := rg.Group("/spp-list")
	{
		grp.GET("", h.List)
		grp.GET("/options", h.GetOptions)
		grp.GET("/shipments", h.GetShipments)
		grp.GET("/print-data", h.GetPrintData)
		grp.GET("/sync-prices", h.GetSyncPrices)
		grp.POST("/sync-price", h.SyncPrice)
	}
}

func getClientID(c *gin.Context) int64 {
	if v, ok := c.Get("client_id"); ok {
		switch val := v.(type) {
		case int:
			return int64(val)
		case int64:
			return val
		case float64:
			return int64(val)
		}
	}
	return 1000000
}

func (h *Handler) GetOptions(c *gin.Context) {
	opts, err := h.service.GetOptions(getClientID(c))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, opts)
}

func (h *Handler) List(c *gin.Context) {
	clientID := getClientID(c)
	search := c.Query("search")
	bpartnerID, _ := strconv.ParseInt(c.Query("c_bpartner_id"), 10, 64)
	dateStart := c.Query("date_start")
	dateEnd := c.Query("date_end")
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	perPage, _ := strconv.Atoi(c.DefaultQuery("per_page", "25"))

	res, err := h.service.List(clientID, search, bpartnerID, dateStart, dateEnd, page, perPage)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *Handler) GetShipments(c *gin.Context) {
	sppno := strings.TrimSpace(c.Query("sppno"))
	if sppno == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "sppno is required"})
		return
	}
	items, err := h.service.GetShipments(getClientID(c), sppno)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"sppno": sppno, "shipments": items})
}

func (h *Handler) GetPrintData(c *gin.Context) {
	sppno := strings.TrimSpace(c.Query("sppno"))
	if sppno == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "sppno is required"})
		return
	}
	style := c.Query("style")
	data, err := h.service.GetPrintData(getClientID(c), sppno, style)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, data)
}

func (h *Handler) GetSyncPrices(c *gin.Context) {
	sppno := strings.TrimSpace(c.Query("sppno"))
	if sppno == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "sppno is required"})
		return
	}

	reqVersions := make(map[int64]int64)
	for plStr, verStr := range c.QueryMap("versions") {
		plID, err1 := strconv.ParseInt(plStr, 10, 64)
		verID, err2 := strconv.ParseInt(verStr, 10, 64)
		if err1 == nil && err2 == nil && plID > 0 && verID > 0 {
			reqVersions[plID] = verID
		}
	}

	res, err := h.service.GetSyncPrices(getClientID(c), sppno, reqVersions)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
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

func (h *Handler) SyncPrice(c *gin.Context) {
	var req SyncPriceRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	tokenStr := getCtxToken(c)

	synced, err := h.service.SyncPrice(tokenStr, getClientID(c), req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success":      true,
		"synced_count": synced,
		"message":      "Successfully synchronized price for " + strconv.Itoa(synced) + " order line(s).",
	})
}
