package salesorder

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"
)

const soModuleConfigRelPath = "config/sales_order_module_config.json"

var soModuleConfigMu sync.Mutex

// SOModuleStaticConfig holds all static, non-database parameters for the /sales-order module.
type SOModuleStaticConfig struct {
	DefaultTargetDocTypeID   int       `json:"default_target_doc_type_id"`
	AllowedDocTypes          string    `json:"allowed_doc_types"`
	AllowedProductCategories string    `json:"allowed_product_categories"`
	DefaultPageLimit         int       `json:"default_page_limit"`
	DefaultLineIncrement     int       `json:"default_line_increment"`
	DefaultPricePrecision    int       `json:"default_price_precision"`
	MaxAttachmentSizeMB      int       `json:"max_attachment_size_mb"`
	AllowReactivateCompleted bool      `json:"allow_reactivate_completed"`
	IsSOTrx                  string    `json:"is_so_trx"`
	IsSalesPriceList         string    `json:"is_sales_price_list"`
	IsCustomerOnly           bool      `json:"is_customer_only"`
	UpdatedAt                time.Time `json:"updated_at"`
}

type SOModuleConfigResponse struct {
	FilePath   string               `json:"file_path"`
	Format     string               `json:"format"`
	Permission string               `json:"permission"`
	Parameters SOModuleStaticConfig `json:"parameters"`
}

func defaultSOModuleStaticConfig() SOModuleStaticConfig {
	return SOModuleStaticConfig{
		DefaultTargetDocTypeID:   DocTypeForecastOrderMonthly,
		AllowedDocTypes:          "1000073,1000072,1000071",
		AllowedProductCategories: "FG,FG Inj,RM,RMP,PL,WIP,WIP NI",
		DefaultPageLimit:         10,
		DefaultLineIncrement:     10,
		DefaultPricePrecision:    2,
		MaxAttachmentSizeMB:      10,
		AllowReactivateCompleted: true,
		IsSOTrx:                  "Y",
		IsSalesPriceList:         "Y",
		IsCustomerOnly:           true,
		UpdatedAt:                time.Now().UTC(),
	}
}

func normalizeSOModuleStaticConfig(cfg SOModuleStaticConfig) SOModuleStaticConfig {
	def := defaultSOModuleStaticConfig()
	if cfg.DefaultTargetDocTypeID <= 0 {
		cfg.DefaultTargetDocTypeID = def.DefaultTargetDocTypeID
	}
	cfg.AllowedDocTypes = strings.TrimSpace(cfg.AllowedDocTypes)
	if cfg.AllowedDocTypes == "" {
		cfg.AllowedDocTypes = def.AllowedDocTypes
	}
	cfg.AllowedProductCategories = strings.TrimSpace(cfg.AllowedProductCategories)
	if cfg.AllowedProductCategories == "" {
		cfg.AllowedProductCategories = def.AllowedProductCategories
	}
	if cfg.DefaultPageLimit < 5 || cfg.DefaultPageLimit > 100 {
		cfg.DefaultPageLimit = def.DefaultPageLimit
	}
	if cfg.DefaultLineIncrement < 1 || cfg.DefaultLineIncrement > 100 {
		cfg.DefaultLineIncrement = def.DefaultLineIncrement
	}
	if cfg.DefaultPricePrecision < 0 || cfg.DefaultPricePrecision > 6 {
		cfg.DefaultPricePrecision = def.DefaultPricePrecision
	}
	if cfg.MaxAttachmentSizeMB < 1 || cfg.MaxAttachmentSizeMB > 50 {
		cfg.MaxAttachmentSizeMB = def.MaxAttachmentSizeMB
	}
	cfg.IsSOTrx = strings.ToUpper(strings.TrimSpace(cfg.IsSOTrx))
	if cfg.IsSOTrx != "Y" && cfg.IsSOTrx != "N" {
		cfg.IsSOTrx = def.IsSOTrx
	}
	cfg.IsSalesPriceList = strings.ToUpper(strings.TrimSpace(cfg.IsSalesPriceList))
	if cfg.IsSalesPriceList != "Y" && cfg.IsSalesPriceList != "N" {
		cfg.IsSalesPriceList = def.IsSalesPriceList
	}
	return cfg
}

func (cfg SOModuleStaticConfig) AllowedDocTypeInts() []int {
	parts := strings.Split(cfg.AllowedDocTypes, ",")
	res := make([]int, 0, len(parts))
	for _, p := range parts {
		if n, err := strconv.Atoi(strings.TrimSpace(p)); err == nil && n > 0 {
			res = append(res, n)
		}
	}
	if len(res) == 0 {
		return []int{DocTypeForecastBudgetYearly, DocTypeForecastOrderMonthly, DocTypeForecastPO}
	}
	return res
}

func (cfg SOModuleStaticConfig) AllowedCategoryList() []string {
	parts := strings.Split(cfg.AllowedProductCategories, ",")
	res := make([]string, 0, len(parts))
	for _, p := range parts {
		if trimmed := strings.TrimSpace(p); trimmed != "" {
			res = append(res, trimmed)
		}
	}
	if len(res) == 0 {
		return []string{"FG", "FG Inj", "RM", "RMP", "PL", "WIP", "WIP NI"}
	}
	return res
}

func writeSOModuleConfigAtomically(path string, cfg SOModuleStaticConfig) error {
	if err := os.MkdirAll(filepath.Dir(path), 0750); err != nil {
		return fmt.Errorf("failed to create config directory: %w", err)
	}
	raw, err := json.MarshalIndent(cfg, "", "  ")
	if err != nil {
		return fmt.Errorf("failed to encode config JSON: %w", err)
	}
	raw = append(raw, '\n')

	tmpPath := path + ".tmp"
	if err := os.WriteFile(tmpPath, raw, 0640); err != nil {
		return fmt.Errorf("failed to write temp config file: %w", err)
	}
	if err := os.Rename(tmpPath, path); err != nil {
		_ = os.Remove(tmpPath)
		return fmt.Errorf("failed to commit config file: %w", err)
	}
	return nil
}

func (s *Service) GetSOModuleStaticConfig() (*SOModuleConfigResponse, error) {
	soModuleConfigMu.Lock()
	defer soModuleConfigMu.Unlock()

	cfg := defaultSOModuleStaticConfig()
	raw, err := os.ReadFile(soModuleConfigRelPath)
	if err != nil {
		if os.IsNotExist(err) {
			_ = writeSOModuleConfigAtomically(soModuleConfigRelPath, cfg)
		} else {
			return nil, fmt.Errorf("failed to read static config file: %w", err)
		}
	} else if len(raw) > 0 {
		if unmarshalErr := json.Unmarshal(raw, &cfg); unmarshalErr != nil {
			return nil, fmt.Errorf("invalid JSON in %s: %w", soModuleConfigRelPath, unmarshalErr)
		}
		cfg = normalizeSOModuleStaticConfig(cfg)
	}

	return &SOModuleConfigResponse{
		FilePath:   "backend/" + soModuleConfigRelPath,
		Format:     "JSON (strict schema, server-side only)",
		Permission: "0640",
		Parameters: cfg,
	}, nil
}

func (s *Service) SaveSOModuleStaticConfig(in SOModuleStaticConfig) (*SOModuleConfigResponse, error) {
	soModuleConfigMu.Lock()
	defer soModuleConfigMu.Unlock()

	cfg := normalizeSOModuleStaticConfig(in)
	cfg.UpdatedAt = time.Now().UTC()

	if err := writeSOModuleConfigAtomically(soModuleConfigRelPath, cfg); err != nil {
		return nil, err
	}

	return &SOModuleConfigResponse{
		FilePath:   "backend/" + soModuleConfigRelPath,
		Format:     "JSON (strict schema, server-side only)",
		Permission: "0640",
		Parameters: cfg,
	}, nil
}

func (s *Service) loadStaticConfig() SOModuleStaticConfig {
	res, err := s.GetSOModuleStaticConfig()
	if err != nil || res == nil {
		return defaultSOModuleStaticConfig()
	}
	return res.Parameters
}
