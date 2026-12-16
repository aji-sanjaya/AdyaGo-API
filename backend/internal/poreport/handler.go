package poreport

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
)

type Handler struct {
	service *Service
}

func NewHandler(service *Service) *Handler {
	return &Handler{service: service}
}

func (h *Handler) RegisterRoutes(rg *gin.RouterGroup) {
	grp := rg.Group("/purchase-order-report")
	{
		grp.GET("", h.GetReport)
		grp.GET("/options", h.GetOptions)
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
	return 0
}

func (h *Handler) GetOptions(c *gin.Context) {
	opts, err := h.service.GetOptions(getClientID(c))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, opts)
}

func (h *Handler) GetReport(c *gin.Context) {
	clientID := getClientID(c)
	search := c.Query("search")
	poStatus := c.Query("po_status")
	vendorID, _ := strconv.ParseInt(c.Query("vendor_id"), 10, 64)
	costCenterID, _ := strconv.ParseInt(c.Query("cost_center_id"), 10, 64)
	buyerID, _ := strconv.ParseInt(c.Query("buyer_id"), 10, 64)
	dateStart := c.Query("date_start")
	dateEnd := c.Query("date_end")
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	perPage, _ := strconv.Atoi(c.DefaultQuery("per_page", "25"))
	exportAll := c.Query("export") == "true"

	res, err := h.service.QueryReport(
		clientID, search, poStatus,
		vendorID, costCenterID, buyerID,
		dateStart, dateEnd, page, perPage, exportAll,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}
