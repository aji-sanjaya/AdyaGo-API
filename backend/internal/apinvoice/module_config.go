package apinvoice

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

const apModuleConfigRelPath = "config/ap_module_config.json"

var apModuleConfigMu sync.Mutex

// APModuleStaticConfig holds static, non-database parameters for the /ap-invoice module.
type APModuleStaticConfig struct {
	DefaultDocBaseType       string    `json:"default_doc_base_type"`
	DefaultPageLimit         int       `json:"default_page_limit"`
	MaxAttachmentSizeMB      int       `json:"max_attachment_size_mb"`
	DefaultWithholdingRate   float64   `json:"default_withholding_rate"`
	RequireReceiptLink       bool      `json:"require_receipt_link"`
	AllowManualLines         bool      `json:"allow_manual_lines"`
	AutoGenerateWithholding  bool      `json:"auto_generate_withholding"`
	AllowReverseCompleted    bool      `json:"allow_reverse_completed"`
	PDFSignatureCol2Fallback string    `json:"pdf_signature_col2_fallback"`
	PDFSignatureCol3Fallback string    `json:"pdf_signature_col3_fallback"`
	WorkflowProcessValue     string    `json:"workflow_process_value"`
	UpdatedAt                time.Time `json:"updated_at"`
}

type APModuleConfigResponse struct {
	FilePath   string               `json:"file_path"`
	Format     string               `json:"format"`
	Permission string               `json:"permission"`
	Parameters APModuleStaticConfig `json:"parameters"`
}

func defaultAPModuleStaticConfig() APModuleStaticConfig {
	return APModuleStaticConfig{
		DefaultDocBaseType:       "API",
		DefaultPageLimit:         10,
		MaxAttachmentSizeMB:      10,
		DefaultWithholdingRate:   2,
		RequireReceiptLink:       false,
		AllowManualLines:         true,
		AutoGenerateWithholding:  true,
		AllowReverseCompleted:    true,
		PDFSignatureCol2Fallback: "Checked By",
		PDFSignatureCol3Fallback: "Approved By",
		WorkflowProcessValue:     "Process_Invoice",
		UpdatedAt:                time.Now().UTC(),
	}
}

func normalizeAPModuleStaticConfig(cfg APModuleStaticConfig) APModuleStaticConfig {
	def := defaultAPModuleStaticConfig()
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
	if cfg.DefaultWithholdingRate < 0 || cfg.DefaultWithholdingRate > 100 {
		cfg.DefaultWithholdingRate = def.DefaultWithholdingRate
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

func writeAPModuleConfigAtomically(path string, cfg APModuleStaticConfig) error {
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

func apConfigResponse(cfg APModuleStaticConfig) *APModuleConfigResponse {
	return &APModuleConfigResponse{
		FilePath:   "backend/" + apModuleConfigRelPath,
		Format:     "JSON (strict schema, server-side only)",
		Permission: "0640",
		Parameters: cfg,
	}
}

func (s *Service) GetAPModuleStaticConfig() (*APModuleConfigResponse, error) {
	apModuleConfigMu.Lock()
	defer apModuleConfigMu.Unlock()

	cfg := defaultAPModuleStaticConfig()
	raw, err := os.ReadFile(apModuleConfigRelPath)
	if err != nil {
		if os.IsNotExist(err) {
			_ = writeAPModuleConfigAtomically(apModuleConfigRelPath, cfg)
		} else {
			return nil, fmt.Errorf("failed to read static config file: %w", err)
		}
	} else if len(raw) > 0 {
		if unmarshalErr := json.Unmarshal(raw, &cfg); unmarshalErr != nil {
			return nil, fmt.Errorf("invalid JSON in %s: %w", apModuleConfigRelPath, unmarshalErr)
		}
		cfg = normalizeAPModuleStaticConfig(cfg)
	}
	return apConfigResponse(cfg), nil
}

func (s *Service) SaveAPModuleStaticConfig(in APModuleStaticConfig) (*APModuleConfigResponse, error) {
	apModuleConfigMu.Lock()
	defer apModuleConfigMu.Unlock()

	cfg := normalizeAPModuleStaticConfig(in)
	cfg.UpdatedAt = time.Now().UTC()
	if err := writeAPModuleConfigAtomically(apModuleConfigRelPath, cfg); err != nil {
		return nil, err
	}
	return apConfigResponse(cfg), nil
}
