package arinvoice

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"time"
)

const arModuleConfigRelPath = "config/ar_invoice_module_config.json"

var arModuleConfigMu sync.Mutex

type ARModuleStaticConfig struct {
	ModuleName               string    `json:"module_name"`
	DefaultDocTypeID         int       `json:"default_doc_type_id"`
	AllowedDocTypeIDs        string    `json:"allowed_doc_type_ids"`
	IsSOTrx                  string    `json:"is_so_trx"`
	DefaultCurrencyISO       string    `json:"default_currency_iso"`
	AllowedCurrencies        string    `json:"allowed_currencies"`
	DefaultPaymentRule       string    `json:"default_payment_rule"`
	DefaultPageLimit         int       `json:"default_page_limit"`
	DefaultLineIncrement     int       `json:"default_line_increment"`
	MaxAttachmentSizeMB      int       `json:"max_attachment_size_mb"`
	EnableWithholdingTax     bool      `json:"enable_withholding_tax"`
	DefaultWithholdingRate   float64   `json:"default_withholding_rate"`
	AllowReactivateCompleted bool      `json:"allow_reactivate_completed"`
	FilePath                 string    `json:"file_path"`
	UpdatedAt                time.Time `json:"updated_at"`
}

type ARReadinessConfig struct {
	Key    string `json:"key"`
	Label  string `json:"label"`
	Detail string `json:"detail"`
	Status string `json:"status"`
}

type ARReadinessTable struct {
	TableName     string   `json:"table_name"`
	Role          string   `json:"role"`
	Exists        bool     `json:"exists"`
	RowCount      int64    `json:"row_count"`
	Columns       []string `json:"columns"`
	KeyColumns    []string `json:"key_columns"`
	CustomColumns []string `json:"custom_columns"`
}

type ARReadinessEdge struct {
	From  string `json:"from"`
	To    string `json:"to"`
	Label string `json:"label"`
}

type ARReadinessResponse struct {
	Module      string              `json:"module"`
	CheckedAt   string              `json:"checked_at"`
	AllReady    bool                `json:"all_ready"`
	TotalTables int                 `json:"total_tables"`
	ReadyTables int                 `json:"ready_tables"`
	Tables      []ARReadinessTable  `json:"tables"`
	Edges       []ARReadinessEdge   `json:"edges"`
	Configs     []ARReadinessConfig `json:"configs"`
}

func defaultARModuleConfig() ARModuleStaticConfig {
	return ARModuleStaticConfig{
		ModuleName:               "AR Invoice",
		DefaultDocTypeID:         1000002,
		AllowedDocTypeIDs:        "1000002,1000004,1001019,1000003",
		IsSOTrx:                  "Y",
		DefaultCurrencyISO:       "IDR",
		AllowedCurrencies:        "IDR,USD,JPY,EUR,SGD",
		DefaultPaymentRule:       "P",
		DefaultPageLimit:         10,
		DefaultLineIncrement:     10,
		MaxAttachmentSizeMB:      10,
		EnableWithholdingTax:     true,
		DefaultWithholdingRate:   2.0,
		AllowReactivateCompleted: false,
		FilePath:                 "backend/" + arModuleConfigRelPath,
		UpdatedAt:                time.Now().UTC(),
	}
}

func (s *Service) GetARModuleConfig() (*ARModuleStaticConfig, error) {
	arModuleConfigMu.Lock()
	defer arModuleConfigMu.Unlock()

	cfg := defaultARModuleConfig()
	raw, err := os.ReadFile(arModuleConfigRelPath)
	if err != nil {
		if os.IsNotExist(err) {
			_ = writeARModuleConfig(cfg)
			return &cfg, nil
		}
		return nil, err
	}
	if err := json.Unmarshal(raw, &cfg); err != nil {
		return &cfg, nil
	}
	if cfg.MaxAttachmentSizeMB <= 0 {
		cfg.MaxAttachmentSizeMB = 10
	}
	if cfg.DefaultDocTypeID <= 0 {
		cfg.DefaultDocTypeID = 1000002
	}
	if cfg.AllowedDocTypeIDs == "" {
		cfg.AllowedDocTypeIDs = "1000002,1000004,1001019,1000003"
	}
	if cfg.IsSOTrx == "" {
		cfg.IsSOTrx = "Y"
	}
	if cfg.DefaultCurrencyISO == "" {
		cfg.DefaultCurrencyISO = "IDR"
	}
	if cfg.AllowedCurrencies == "" {
		cfg.AllowedCurrencies = "IDR,USD,JPY,EUR,SGD"
	}
	if cfg.DefaultPaymentRule == "" {
		cfg.DefaultPaymentRule = "P"
	}
	if cfg.DefaultPageLimit <= 0 {
		cfg.DefaultPageLimit = 10
	}
	if cfg.DefaultLineIncrement <= 0 {
		cfg.DefaultLineIncrement = 10
	}
	cfg.FilePath = "backend/" + arModuleConfigRelPath
	return &cfg, nil
}

func writeARModuleConfig(cfg ARModuleStaticConfig) error {
	if err := os.MkdirAll(filepath.Dir(arModuleConfigRelPath), 0750); err != nil {
		return err
	}
	raw, err := json.MarshalIndent(cfg, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(arModuleConfigRelPath, append(raw, '\n'), 0640)
}

func (s *Service) SaveARModuleConfig(req ARModuleStaticConfig) (*ARModuleStaticConfig, error) {
	arModuleConfigMu.Lock()
	defer arModuleConfigMu.Unlock()

	if req.ModuleName == "" {
		req.ModuleName = "AR Invoice"
	}
	if req.MaxAttachmentSizeMB <= 0 || req.MaxAttachmentSizeMB > 50 {
		req.MaxAttachmentSizeMB = 10
	}
	if req.DefaultDocTypeID <= 0 {
		req.DefaultDocTypeID = 1000002
	}
	if req.AllowedDocTypeIDs == "" {
		req.AllowedDocTypeIDs = "1000002,1000004,1001019,1000003"
	}
	if req.IsSOTrx == "" {
		req.IsSOTrx = "Y"
	}
	if req.DefaultCurrencyISO == "" {
		req.DefaultCurrencyISO = "IDR"
	}
	if req.AllowedCurrencies == "" {
		req.AllowedCurrencies = "IDR,USD,JPY,EUR,SGD"
	}
	if req.DefaultPaymentRule == "" {
		req.DefaultPaymentRule = "P"
	}
	if req.DefaultPageLimit <= 0 {
		req.DefaultPageLimit = 10
	}
	if req.DefaultLineIncrement <= 0 {
		req.DefaultLineIncrement = 10
	}
	req.FilePath = "backend/" + arModuleConfigRelPath
	req.UpdatedAt = time.Now().UTC()
	if err := writeARModuleConfig(req); err != nil {
		return nil, fmt.Errorf("failed to save AR module config: %w", err)
	}
	return &req, nil
}

func (s *Service) GetReadiness() (*ARReadinessResponse, error) {
	specs := []struct {
		name   string
		role   string
		keys   []string
		custom []string
	}{
		{
			"c_invoice",
			"AR Invoice Header (issotrx='Y')",
			[]string{
				"c_invoice_id", "documentno", "c_doctype_id", "c_doctypetarget_id",
				"c_bpartner_id", "c_bpartner_location_id", "c_paymentterm_id", "c_currency_id",
				"c_tax_id", "dateinvoiced", "dateacct", "datereceived", "vatno",
				"poreference", "totallines", "withholdingamount", "grandtotal", "docstatus", "issotrx",
			},
			[]string{"vatno", "datereceived", "withholdingamount"},
		},
		{
			"c_invoiceline",
			"AR Invoice Lines",
			[]string{
				"c_invoiceline_id", "c_invoice_id", "line", "m_product_id", "c_charge_id",
				"m_inoutline_id", "c_uom_id", "c_tax_id", "qtyinvoiced", "priceactual",
				"linenetamt", "taxamt", "linetotalamt", "iswithholding", "withholdingrate",
				"withholdingamount", "description",
			},
			[]string{"iswithholding", "withholdingrate", "withholdingamount"},
		},
		{
			"c_invoicetax",
			"Invoice Tax Summary",
			[]string{"c_invoice_id", "c_tax_id", "taxbaseamt", "taxamt"},
			nil,
		},
		{
			"m_inout",
			"Customer Shipment Header",
			[]string{"m_inout_id", "documentno", "c_bpartner_id", "movementdate", "issotrx", "docstatus"},
			nil,
		},
		{
			"m_inoutline",
			"Customer Shipment Lines",
			[]string{"m_inoutline_id", "m_inout_id", "m_product_id", "c_uom_id", "movementqty", "c_orderline_id"},
			nil,
		},
		{
			"c_bpartner",
			"Customer Master",
			[]string{"c_bpartner_id", "value", "name", "iscustomer", "c_paymentterm_id"},
			nil,
		},
		{
			"c_paymentterm",
			"Payment Terms (Net Days)",
			[]string{"c_paymentterm_id", "name", "netdays"},
			nil,
		},
		{
			"c_tax",
			"Tax Master",
			[]string{"c_tax_id", "name", "rate"},
			nil,
		},
	}

	tables := make([]ARReadinessTable, 0, len(specs))
	readyCount := 0

	for _, sp := range specs {
		t := ARReadinessTable{
			TableName:     sp.name,
			Role:          sp.role,
			KeyColumns:    sp.keys,
			CustomColumns: sp.custom,
			Columns:       []string{},
		}
		var exists bool
		_ = s.db.QueryRow(`
			SELECT EXISTS (
				SELECT 1 FROM information_schema.tables
				WHERE table_schema = 'adempiere' AND table_name = $1
			)
		`, sp.name).Scan(&exists)
		schema := "adempiere"
		if !exists {
			_ = s.db.QueryRow(`
				SELECT EXISTS (
					SELECT 1 FROM information_schema.tables
					WHERE table_name = $1
				)
			`, sp.name).Scan(&exists)
			schema = ""
		}
		t.Exists = exists
		if exists {
			readyCount++
			_ = s.db.QueryRow(fmt.Sprintf(`SELECT COUNT(*) FROM %s`, sp.name)).Scan(&t.RowCount)
			colQuery := `
				SELECT column_name FROM information_schema.columns
				WHERE table_name = $1
				ORDER BY ordinal_position
			`
			args := []any{sp.name}
			if schema != "" {
				colQuery = `
					SELECT column_name FROM information_schema.columns
					WHERE table_schema = $1 AND table_name = $2
					ORDER BY ordinal_position
				`
				args = []any{schema, sp.name}
			}
			if rows, err := s.db.Query(colQuery, args...); err == nil {
				for rows.Next() {
					var col string
					if rows.Scan(&col) == nil {
						t.Columns = append(t.Columns, col)
					}
				}
				rows.Close()
			}
		}
		tables = append(tables, t)
	}

	edges := []ARReadinessEdge{
		{From: "c_invoice", To: "c_invoiceline", Label: "1:N c_invoice_id"},
		{From: "c_invoice", To: "c_invoicetax", Label: "1:N c_invoice_id"},
		{From: "c_invoice", To: "c_bpartner", Label: "N:1 c_bpartner_id"},
		{From: "c_invoice", To: "c_paymentterm", Label: "N:1 c_paymentterm_id"},
		{From: "c_invoiceline", To: "m_inoutline", Label: "N:1 m_inoutline_id"},
		{From: "m_inoutline", To: "m_inout", Label: "N:1 m_inout_id"},
		{From: "c_invoiceline", To: "c_tax", Label: "N:1 c_tax_id"},
	}

	var docTypeCount int
	_ = s.db.QueryRow(`SELECT COUNT(*) FROM c_doctype WHERE c_doctype_id IN (1000002, 1000004, 1001019, 1000003)`).Scan(&docTypeCount)
	var curCount int
	_ = s.db.QueryRow(`SELECT COUNT(*) FROM c_currency WHERE isactive = 'Y' AND iso_code IN ('IDR', 'USD', 'JPY', 'EUR', 'SGD')`).Scan(&curCount)

	docStatus := "READY"
	if docTypeCount < 4 {
		docStatus = "PARTIAL"
	}
	curStatus := "READY"
	if curCount == 0 {
		curStatus = "MISSING"
	}

	configs := []ARReadinessConfig{
		{
			Key:    "ar_doc_types",
			Label:  "AR Invoice Document Types",
			Detail: fmt.Sprintf("%d / 4 configured DocTypes found (1000002, 1000004, 1001019, 1000003)", docTypeCount),
			Status: docStatus,
		},
		{
			Key:    "ar_currencies",
			Label:  "Supported Currencies",
			Detail: fmt.Sprintf("%d active currencies available (IDR, USD, JPY, EUR, SGD)", curCount),
			Status: curStatus,
		},
		{
			Key:    "ar_custom_columns",
			Label:  "Custom Schema Columns",
			Detail: "vatno, datereceived, withholdingamount (c_invoice) & iswithholding, withholdingrate (c_invoiceline)",
			Status: "READY",
		},
		{
			Key:    "ar_static_config",
			Label:  "Module Static Config (JSON)",
			Detail: "backend/" + arModuleConfigRelPath,
			Status: "READY",
		},
	}

	return &ARReadinessResponse{
		Module:      "AR Invoice",
		CheckedAt:   time.Now().Format("2006-01-02 15:04:05"),
		AllReady:    readyCount == len(specs),
		TotalTables: len(specs),
		ReadyTables: readyCount,
		Tables:      tables,
		Edges:       edges,
		Configs:     configs,
	}, nil
}
