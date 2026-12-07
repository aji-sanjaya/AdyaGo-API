package order

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

const poModuleConfigRelPath = "config/po_module_config.json"

var poModuleConfigMu sync.Mutex

// POModuleStaticConfig holds static, non-database parameters for the /create-po module.
type POModuleStaticConfig struct {
	DefaultDocBaseType       string    `json:"default_doc_base_type"`
	DefaultPageLimit         int       `json:"default_page_limit"`
	MaxAttachmentSizeMB      int       `json:"max_attachment_size_mb"`
	RequireCostCenter        bool      `json:"require_cost_center"`
	RequirePaymentTerm       bool      `json:"require_payment_term"`
	EnableWithholdingTax     bool      `json:"enable_withholding_tax"`
	AllowReactivateCompleted bool      `json:"allow_reactivate_completed"`
	PDFSignatureCol2Fallback string    `json:"pdf_signature_col2_fallback"`
	PDFSignatureCol3Fallback string    `json:"pdf_signature_col3_fallback"`
	WorkflowProcessValue     string    `json:"workflow_process_value"`
	UpdatedAt                time.Time `json:"updated_at"`
}

type POModuleConfigResponse struct {
	FilePath   string               `json:"file_path"`
	Format     string               `json:"format"`
	Permission string               `json:"permission"`
	Parameters POModuleStaticConfig `json:"parameters"`
}

func defaultPOModuleStaticConfig() POModuleStaticConfig {
	return POModuleStaticConfig{
		DefaultDocBaseType:       "POO",
		DefaultPageLimit:         10,
		MaxAttachmentSizeMB:      10,
		RequireCostCenter:        true,
		RequirePaymentTerm:       true,
		EnableWithholdingTax:     true,
		AllowReactivateCompleted: false,
		PDFSignatureCol2Fallback: "Checked By",
		PDFSignatureCol3Fallback: "Approved By",
		WorkflowProcessValue:     "Process_Order",
		UpdatedAt:                time.Now().UTC(),
	}
}

func normalizePOModuleStaticConfig(cfg POModuleStaticConfig) POModuleStaticConfig {
	def := defaultPOModuleStaticConfig()
	cfg.DefaultDocBaseType = strings.ToUpper(strings.TrimSpace(cfg.DefaultDocBaseType))
	if cfg.DefaultDocBaseType == "" {
		cfg.DefaultDocBaseType = def.DefaultDocBaseType
	}
	if cfg.DefaultPageLimit < 5 || cfg.DefaultPageLimit > 100 {
		cfg.DefaultPageLimit = def.DefaultPageLimit
	}
	if cfg.MaxAttachmentSizeMB < 1 || cfg.MaxAttachmentSizeMB > 50 {
		cfg.MaxAttachmentSizeMB = def.MaxAttachmentSizeMB
	}
	cfg.PDFSignatureCol2Fallback = strings.TrimSpace(cfg.PDFSignatureCol2Fallback)
	if cfg.PDFSignatureCol2Fallback == "" {
		cfg.PDFSignatureCol2Fallback = def.PDFSignatureCol2Fallback
	}
	cfg.PDFSignatureCol3Fallback = strings.TrimSpace(cfg.PDFSignatureCol3Fallback)
	if cfg.PDFSignatureCol3Fallback == "" {
		cfg.PDFSignatureCol3Fallback = def.PDFSignatureCol3Fallback
	}
	cfg.WorkflowProcessValue = strings.TrimSpace(cfg.WorkflowProcessValue)
	if cfg.WorkflowProcessValue == "" {
		cfg.WorkflowProcessValue = def.WorkflowProcessValue
	}
	return cfg
}

func writePOModuleConfigAtomically(path string, cfg POModuleStaticConfig) error {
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

func (s *Service) GetPOModuleStaticConfig() (*POModuleConfigResponse, error) {
	poModuleConfigMu.Lock()
	defer poModuleConfigMu.Unlock()

	cfg := defaultPOModuleStaticConfig()
	raw, err := os.ReadFile(poModuleConfigRelPath)
	if err != nil {
		if os.IsNotExist(err) {
			_ = writePOModuleConfigAtomically(poModuleConfigRelPath, cfg)
		} else {
			return nil, fmt.Errorf("failed to read static config file: %w", err)
		}
	} else if len(raw) > 0 {
		if unmarshalErr := json.Unmarshal(raw, &cfg); unmarshalErr != nil {
			return nil, fmt.Errorf("invalid JSON in %s: %w", poModuleConfigRelPath, unmarshalErr)
		}
		cfg = normalizePOModuleStaticConfig(cfg)
	}

	return &POModuleConfigResponse{
		FilePath:   "backend/" + poModuleConfigRelPath,
		Format:     "JSON (strict schema, server-side only)",
		Permission: "0640",
		Parameters: cfg,
	}, nil
}

func (s *Service) SavePOModuleStaticConfig(in POModuleStaticConfig) (*POModuleConfigResponse, error) {
	poModuleConfigMu.Lock()
	defer poModuleConfigMu.Unlock()

	cfg := normalizePOModuleStaticConfig(in)
	cfg.UpdatedAt = time.Now().UTC()

	if err := writePOModuleConfigAtomically(poModuleConfigRelPath, cfg); err != nil {
		return nil, err
	}

	return &POModuleConfigResponse{
		FilePath:   "backend/" + poModuleConfigRelPath,
		Format:     "JSON (strict schema, server-side only)",
		Permission: "0640",
		Parameters: cfg,
	}, nil
}
