package receipt

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

const grModuleConfigRelPath = "config/gr_module_config.json"

var grModuleConfigMu sync.Mutex

// GRModuleStaticConfig holds static, non-database parameters for the /material-receipts module.
type GRModuleStaticConfig struct {
	DefaultDocBaseType       string    `json:"default_doc_base_type"`
	DefaultMovementType      string    `json:"default_movement_type"`
	DefaultPageLimit         int       `json:"default_page_limit"`
	MaxAttachmentSizeMB      int       `json:"max_attachment_size_mb"`
	RequirePurchaseOrder     bool      `json:"require_purchase_order"`
	RequireCostCenter        bool      `json:"require_cost_center"`
	AllowPartialReceipt      bool      `json:"allow_partial_receipt"`
	AllowReverseCompleted    bool      `json:"allow_reverse_completed"`
	PDFSignatureCol2Fallback string    `json:"pdf_signature_col2_fallback"`
	PDFSignatureCol3Fallback string    `json:"pdf_signature_col3_fallback"`
	WorkflowProcessValue     string    `json:"workflow_process_value"`
	UpdatedAt                time.Time `json:"updated_at"`
}

type GRModuleConfigResponse struct {
	FilePath   string               `json:"file_path"`
	Format     string               `json:"format"`
	Permission string               `json:"permission"`
	Parameters GRModuleStaticConfig `json:"parameters"`
}

func defaultGRModuleStaticConfig() GRModuleStaticConfig {
	return GRModuleStaticConfig{
		DefaultDocBaseType:       "MMR",
		DefaultMovementType:      "V+",
		DefaultPageLimit:         10,
		MaxAttachmentSizeMB:      10,
		RequirePurchaseOrder:     true,
		RequireCostCenter:        false,
		AllowPartialReceipt:      true,
		AllowReverseCompleted:    false,
		PDFSignatureCol2Fallback: "Checked By",
		PDFSignatureCol3Fallback: "Approved By",
		WorkflowProcessValue:     "Process_InOut",
		UpdatedAt:                time.Now().UTC(),
	}
}

func normalizeGRModuleStaticConfig(cfg GRModuleStaticConfig) GRModuleStaticConfig {
	def := defaultGRModuleStaticConfig()
	cfg.DefaultDocBaseType = strings.ToUpper(strings.TrimSpace(cfg.DefaultDocBaseType))
	if cfg.DefaultDocBaseType == "" {
		cfg.DefaultDocBaseType = def.DefaultDocBaseType
	}
	cfg.DefaultMovementType = strings.ToUpper(strings.TrimSpace(cfg.DefaultMovementType))
	if cfg.DefaultMovementType == "" {
		cfg.DefaultMovementType = def.DefaultMovementType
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

func writeGRModuleConfigAtomically(path string, cfg GRModuleStaticConfig) error {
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

func (s *Service) GetGRModuleStaticConfig() (*GRModuleConfigResponse, error) {
	grModuleConfigMu.Lock()
	defer grModuleConfigMu.Unlock()

	cfg := defaultGRModuleStaticConfig()
	raw, err := os.ReadFile(grModuleConfigRelPath)
	if err != nil {
		if os.IsNotExist(err) {
			_ = writeGRModuleConfigAtomically(grModuleConfigRelPath, cfg)
		} else {
			return nil, fmt.Errorf("failed to read static config file: %w", err)
		}
	} else if len(raw) > 0 {
		if unmarshalErr := json.Unmarshal(raw, &cfg); unmarshalErr != nil {
			return nil, fmt.Errorf("invalid JSON in %s: %w", grModuleConfigRelPath, unmarshalErr)
		}
		cfg = normalizeGRModuleStaticConfig(cfg)
	}

	return &GRModuleConfigResponse{
		FilePath:   "backend/" + grModuleConfigRelPath,
		Format:     "JSON (strict schema, server-side only)",
		Permission: "0640",
		Parameters: cfg,
	}, nil
}

func (s *Service) SaveGRModuleStaticConfig(in GRModuleStaticConfig) (*GRModuleConfigResponse, error) {
	grModuleConfigMu.Lock()
	defer grModuleConfigMu.Unlock()

	cfg := normalizeGRModuleStaticConfig(in)
	cfg.UpdatedAt = time.Now().UTC()

	if err := writeGRModuleConfigAtomically(grModuleConfigRelPath, cfg); err != nil {
		return nil, err
	}

	return &GRModuleConfigResponse{
		FilePath:   "backend/" + grModuleConfigRelPath,
		Format:     "JSON (strict schema, server-side only)",
		Permission: "0640",
		Parameters: cfg,
	}, nil
}
