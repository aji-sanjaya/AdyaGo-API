package customerrecapshipment

import (
	"errors"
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
	grp := rg.Group("/customer-recap-shipment")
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

func (h *Handler) GetReport(c *gin.Context) {
	clientID := getClientID(c)
	warehouseID, _ := strconv.ParseInt(c.Query("m_warehouse_id"), 10, 64)

	var bpartnerIDs []int64
	if raw := strings.TrimSpace(c.Query("c_bpartner_ids")); raw != "" {
		seen := make(map[int64]bool)
		for _, part := range strings.Split(raw, ",") {
			if id, err := strconv.ParseInt(strings.TrimSpace(part), 10, 64); err == nil && id > 0 && !seen[id] {
				seen[id] = true
				bpartnerIDs = append(bpartnerIDs, id)
			}
		}
	}

	soNumber := c.Query("so_number")
	doReference := c.Query("doreference")
	locatorValue := c.Query("locator_value")
	docStatus := c.DefaultQuery("docstatus", "CO")
	search := c.Query("search")
	startDate := c.Query("start_date")
	endDate := c.Query("end_date")
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	perPage, _ := strconv.Atoi(c.DefaultQuery("per_page", "25"))
	exportAll := c.Query("export") == "true"

	res, err := h.service.QueryReport(
		clientID, warehouseID, bpartnerIDs, soNumber, doReference, locatorValue,
		docStatus, search, startDate, endDate, page, perPage, exportAll,
	)
	if err != nil {
		if errors.Is(err, ErrValidation) {
			c.JSON(http.StatusUnprocessableEntity, gin.H{"error": err.Error()})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}
