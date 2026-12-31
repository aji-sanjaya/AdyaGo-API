package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"factoryhub-go/config"
	"factoryhub-go/internal/ai"
	"factoryhub-go/internal/aioffice"
	"factoryhub-go/internal/apinvoice"
	"factoryhub-go/internal/appayment"
	"factoryhub-go/internal/customerrecapshipment"
	"factoryhub-go/internal/deliveryoutstanding"
	"factoryhub-go/internal/approvalpr"
	"factoryhub-go/internal/salescosting"
	"factoryhub-go/internal/spplist"
	"factoryhub-go/internal/procurementreport"
	"factoryhub-go/internal/poreport"
	"factoryhub-go/internal/receiptreport"
	"factoryhub-go/internal/agingap"
	"factoryhub-go/internal/agingar"
	"factoryhub-go/internal/auth"
	"factoryhub-go/internal/dashboard"
	"factoryhub-go/internal/database"
	"factoryhub-go/internal/idempiere"
	"factoryhub-go/internal/menu"
	"factoryhub-go/internal/notification"
	"factoryhub-go/internal/order"
	"factoryhub-go/internal/receipt"
	"factoryhub-go/internal/requisition"
	"factoryhub-go/internal/salesorder"
	"factoryhub-go/internal/deliveryschedule"
	"factoryhub-go/internal/customershipment"
	"factoryhub-go/internal/arinvoice"
	"factoryhub-go/internal/arreceipt"
	"factoryhub-go/internal/security"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
)

func main() {
	cfg, err := config.LoadConfig()
	if err != nil {
		log.Fatalf("Failed to load config: %v", err)
	}

	gin.SetMode(cfg.GinMode)

	// Connect to PostgreSQL iDempiere
	dbInstance, err := database.ConnectPostgres(cfg)
	if err != nil {
		log.Fatalf("Failed to connect to iDempiere PostgreSQL: %v", err)
	}

	// Initialize iDempiere API client
	idempiereClient := idempiere.NewClient(cfg)

	// Initialize Security Rate Limiter (Max 3 failed attempts, 60s lockout hold)
	rateLimiter := security.NewRateLimiter(3, 60*time.Second)

	// Initialize Auth module
	authService := auth.NewService(dbInstance, idempiereClient)
	authHandler := auth.NewHandler(authService, rateLimiter)

	// Initialize Menu module
	menuService := menu.NewService(dbInstance)
	menuHandler := menu.NewHandler(menuService)

	// Initialize Dashboard module
	dashService := dashboard.NewService(dbInstance)
	dashHandler := dashboard.NewHandler(dashService)

	// Initialize Requisition (Create PR) module
	reqService := requisition.NewService(dbInstance, idempiereClient, cfg)
	reqHandler := requisition.NewHandler(reqService)

	// Initialize Purchase Order (Create PO) module
	orderService := order.NewService(dbInstance, idempiereClient, cfg)
	orderHandler := order.NewHandler(orderService)

	// Initialize Sales Order module
	salesOrderService := salesorder.NewService(dbInstance, idempiereClient)
	salesOrderHandler := salesorder.NewHandler(salesOrderService)

	// Initialize Delivery Schedule module
	deliveryScheduleService := deliveryschedule.NewService(dbInstance, idempiereClient)
	deliveryScheduleHandler := deliveryschedule.NewHandler(deliveryScheduleService)

	// Initialize Customer Shipment module
	customerShipmentService := customershipment.NewService(dbInstance, idempiereClient)
	customerShipmentHandler := customershipment.NewHandler(customerShipmentService)

	// Initialize AR Invoice module
	arInvoiceService := arinvoice.NewService(dbInstance, idempiereClient)
	arInvoiceHandler := arinvoice.NewHandler(arInvoiceService)

	// Initialize AR Receipt module
	arReceiptService := arreceipt.NewService(dbInstance, idempiereClient)
	arReceiptHandler := arreceipt.NewHandler(arReceiptService)

	// Initialize Material Receipt (Create GR) module
	receiptService := receipt.NewService(dbInstance, idempiereClient)
	receiptHandler := receipt.NewHandler(receiptService)

	// Initialize AP Invoice module
	apInvoiceService := apinvoice.NewService(dbInstance, idempiereClient)
	apInvoiceHandler := apinvoice.NewHandler(apInvoiceService)

	// Initialize AP Payment module
	apPaymentService := appayment.NewService(dbInstance, idempiereClient)
	apPaymentHandler := appayment.NewHandler(apPaymentService)

	// Initialize Procurement Report module
	procReportService := procurementreport.NewService(dbInstance)
	procReportHandler := procurementreport.NewHandler(procReportService)

	// Initialize Delivery Outstanding Report module
	deliveryOutstandingService := deliveryoutstanding.NewService(dbInstance)
	deliveryOutstandingHandler := deliveryoutstanding.NewHandler(deliveryOutstandingService)

	// Initialize Customer Recap Shipment Report module
	customerRecapShipmentService := customerrecapshipment.NewService(dbInstance)
	customerRecapShipmentHandler := customerrecapshipment.NewHandler(customerRecapShipmentService)

	// Initialize SPP List module
	sppListService := spplist.NewService(dbInstance, idempiereClient)
	sppListHandler := spplist.NewHandler(sppListService)

	// Initialize Sales Costing module
	salesCostingService := salescosting.NewService(dbInstance)
	salesCostingHandler := salescosting.NewHandler(salesCostingService)

	// Initialize Approval PR module
	approvalPrService := approvalpr.NewService(dbInstance, idempiereClient)
	approvalPrHandler := approvalpr.NewHandler(approvalPrService)

	// Initialize Purchase Order Report module
	poReportService := poreport.NewService(dbInstance)
	poReportHandler := poreport.NewHandler(poReportService)

	// Initialize Material Receipt Report module
	receiptReportService := receiptreport.NewService(dbInstance)
	receiptReportHandler := receiptreport.NewHandler(receiptReportService)

	// Initialize Aging AP Invoice Report module
	agingAPService := agingap.NewService(dbInstance)
	agingAPHandler := agingap.NewHandler(agingAPService)

	agingARService := agingar.NewService(dbInstance)
	agingARHandler := agingar.NewHandler(agingARService)

	// Initialize Notification module
	notifService := notification.NewService(dbInstance)
	notifHandler := notification.NewHandler(notifService)

	// Initialize AI Chat module
	ollamaClient := ai.NewOllamaClient("qwen3.5:4b")
	toolRegistry := ai.NewToolRegistry(dbInstance)
	aiService := ai.NewService(ollamaClient, toolRegistry)
	aiHandler := ai.NewHandler(aiService)

	// Initialize AdyaAI Marketing Office module
	aiOfficeBus := aioffice.NewEventBus()
	aiOfficeService := aioffice.NewService(dbInstance, idempiereClient, cfg, aiOfficeBus)
	aiOfficeHandler := aioffice.NewHandler(aiOfficeService, aiOfficeBus)

	// Setup Gin router
	r := gin.Default()

	// Apply Security Headers Middleware
	r.Use(security.SecurityHeadersMiddleware())

	// Setup CORS
	corsConfig := cors.DefaultConfig()
	corsConfig.AllowOrigins = cfg.CORSAllowedOrigins
	corsConfig.AllowHeaders = []string{"Origin", "Content-Type", "Accept", "Authorization", "X-Requested-With"}
	corsConfig.AllowMethods = []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"}
	corsConfig.AllowCredentials = true
	r.Use(cors.New(corsConfig))

	// Health check endpoint
	r.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{
			"status":  "ok",
			"app":     "AdyaGo API",
			"version": "1.0.0",
		})
	})

	// API Group v1
	v1 := r.Group("/api/v1")

	// Public Auth endpoints
	authHandler.RegisterRoutes(v1)

	// Protected ERP routes - enforced with default-deny AuthMiddleware
	protected := v1.Group("")
	protected.Use(security.AuthMiddleware(idempiereClient, dbInstance))
	{
		menuHandler.RegisterRoutes(protected)
		dashHandler.RegisterRoutes(protected)
		reqHandler.RegisterRoutes(protected)
		orderHandler.RegisterRoutes(protected)
		salesOrderHandler.RegisterRoutes(protected)
		deliveryScheduleHandler.RegisterRoutes(protected)
		customerShipmentHandler.RegisterRoutes(protected)
		arInvoiceHandler.RegisterRoutes(protected)
		arReceiptHandler.RegisterRoutes(protected)
		receiptHandler.RegisterRoutes(protected)
		apInvoiceHandler.RegisterRoutes(protected)
		apPaymentHandler.RegisterRoutes(protected)
		procReportHandler.RegisterRoutes(protected)
		deliveryOutstandingHandler.RegisterRoutes(protected)
		customerRecapShipmentHandler.RegisterRoutes(protected)
		sppListHandler.RegisterRoutes(protected)
		salesCostingHandler.RegisterRoutes(protected)
		approvalPrHandler.RegisterRoutes(protected)
		poReportHandler.RegisterRoutes(protected)
		receiptReportHandler.RegisterRoutes(protected)
		agingAPHandler.RegisterRoutes(protected)
		agingARHandler.RegisterRoutes(protected)
		notifHandler.RegisterRoutes(protected)
		aiHandler.RegisterRoutes(protected)
		aiOfficeHandler.RegisterRoutes(protected)
	}

	// Graceful server startup
	server := &http.Server{
		Addr:    ":" + cfg.Port,
		Handler: r,
	}

	go func() {
		log.Printf("AdyaGo Server running on http://localhost:%s", cfg.Port)
		if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("Server error: %v", err)
		}
	}()

	// Wait for interrupt signal to gracefully shut down the server with a timeout of 5 seconds.
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit
	log.Println("Shutting down AdyaGo server...")

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := server.Shutdown(ctx); err != nil {
		log.Fatalf("Server forced to shutdown: %v", err)
	}

	log.Println("AdyaGo Server exited properly")
}
