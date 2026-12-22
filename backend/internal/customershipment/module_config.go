package customershipment

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

const csModuleConfigRelPath = "config/customer_shipment_module_config.json"

var csModuleConfigMu sync.Mutex

type CSModuleStaticConfig struct {
	DefaultDocTypeID       int       `json:"default_doc_type_id"`
	SourceSODocTypeID      int       `json:"source_so_doc_type_id"`
	IsSOTrx                string    `json:"is_so_trx"`
	MovementType           string    `json:"movement_type"`
	DefaultDeliveryViaRule string    `json:"default_delivery_via_rule"`
	DefaultFreightCostRule string    `json:"default_freight_cost_rule"`
	DefaultPageLimit       int       `json:"default_page_limit"`
	DefaultLineIncrement   int       `json:"default_line_increment"`
	MaxAttachmentSizeMB    int       `json:"max_attachment_size_mb"`
	UpdatedAt              time.Time `json:"updated_at"`
}

type CSModuleConfigResponse struct {
	FilePath   string               `json:"file_path"`
	Format     string               `json:"format"`
	Permission string               `json:"permission"`
	Parameters CSModuleStaticConfig `json:"parameters"`
}

func defaultCSModuleStaticConfig() CSModuleStaticConfig {
	return CSModuleStaticConfig{
		DefaultDocTypeID:       1000011,
		SourceSODocTypeID:      1000074,
		IsSOTrx:                "Y",
		MovementType:           "C-",
		DefaultDeliveryViaRule: "S",
		DefaultFreightCostRule: "I",
		DefaultPageLimit:       10,
		DefaultLineIncrement:   10,
		MaxAttachmentSizeMB:    10,
		UpdatedAt:              time.Now().UTC(),
	}
}

func normalizeCSModuleStaticConfig(cfg CSModuleStaticConfig) CSModuleStaticConfig {
	def := defaultCSModuleStaticConfig()
	if cfg.DefaultDocTypeID <= 0 {
		cfg.DefaultDocTypeID = def.DefaultDocTypeID
	}
	if cfg.SourceSODocTypeID <= 0 {
		cfg.SourceSODocTypeID = def.SourceSODocTypeID
	}
	cfg.IsSOTrx = strings.ToUpper(strings.TrimSpace(cfg.IsSOTrx))
	if cfg.IsSOTrx != "Y" && cfg.IsSOTrx != "N" {
		cfg.IsSOTrx = def.IsSOTrx
	}
	cfg.MovementType = strings.TrimSpace(cfg.MovementType)
	if cfg.MovementType == "" {
		cfg.MovementType = def.MovementType
	}
	cfg.DefaultDeliveryViaRule = strings.ToUpper(strings.TrimSpace(cfg.DefaultDeliveryViaRule))
	if cfg.DefaultDeliveryViaRule == "" {
		cfg.DefaultDeliveryViaRule = def.DefaultDeliveryViaRule
	}
	cfg.DefaultFreightCostRule = strings.ToUpper(strings.TrimSpace(cfg.DefaultFreightCostRule))
	if cfg.DefaultFreightCostRule == "" {
		cfg.DefaultFreightCostRule = def.DefaultFreightCostRule
	}
	if cfg.DefaultPageLimit < 5 || cfg.DefaultPageLimit > 100 {
		cfg.DefaultPageLimit = def.DefaultPageLimit
	}
	if cfg.DefaultLineIncrement < 1 || cfg.DefaultLineIncrement > 100 {
		cfg.DefaultLineIncrement = def.DefaultLineIncrement
	}
	if cfg.MaxAttachmentSizeMB < 1 || cfg.MaxAttachmentSizeMB > 50 {
		cfg.MaxAttachmentSizeMB = def.MaxAttachmentSizeMB
	}
	return cfg
}

func writeCSModuleConfigAtomically(path string, cfg CSModuleStaticConfig) error {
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

func (s *Service) GetCSModuleStaticConfig() (*CSModuleConfigResponse, error) {
	csModuleConfigMu.Lock()
	defer csModuleConfigMu.Unlock()

	cfg := defaultCSModuleStaticConfig()
	raw, err := os.ReadFile(csModuleConfigRelPath)
	if err != nil {
		if os.IsNotExist(err) {
			_ = writeCSModuleConfigAtomically(csModuleConfigRelPath, cfg)
		} else {
			return nil, fmt.Errorf("failed to read static config file: %w", err)
		}
	} else if len(raw) > 0 {
		if unmarshalErr := json.Unmarshal(raw, &cfg); unmarshalErr != nil {
			return nil, fmt.Errorf("invalid JSON in %s: %w", csModuleConfigRelPath, unmarshalErr)
		}
		cfg = normalizeCSModuleStaticConfig(cfg)
	}

	return &CSModuleConfigResponse{
		FilePath:   "backend/" + csModuleConfigRelPath,
		Format:     "JSON (strict schema, server-side only)",
		Permission: "0640",
		Parameters: cfg,
	}, nil
}

func (s *Service) SaveCSModuleStaticConfig(in CSModuleStaticConfig) (*CSModuleConfigResponse, error) {
	csModuleConfigMu.Lock()
	defer csModuleConfigMu.Unlock()

	cfg := normalizeCSModuleStaticConfig(in)
	cfg.UpdatedAt = time.Now().UTC()

	if err := writeCSModuleConfigAtomically(csModuleConfigRelPath, cfg); err != nil {
		return nil, err
	}

	return &CSModuleConfigResponse{
		FilePath:   "backend/" + csModuleConfigRelPath,
		Format:     "JSON (strict schema, server-side only)",
		Permission: "0640",
		Parameters: cfg,
	}, nil
}

func (s *Service) loadStaticConfig() CSModuleStaticConfig {
	res, err := s.GetCSModuleStaticConfig()
	if err != nil || res == nil {
		return defaultCSModuleStaticConfig()
	}
	return res.Parameters
}
