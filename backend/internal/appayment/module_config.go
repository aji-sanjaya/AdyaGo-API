package appayment

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

const apPaymentModuleConfigRelPath = "config/ap_payment_module_config.json"

var apPaymentModuleConfigMu sync.Mutex

// APPaymentModuleStaticConfig holds static, non-database parameters for the /ap-payment module.
type APPaymentModuleStaticConfig struct {
	DefaultDocBaseType               string    `json:"default_doc_base_type"`
	DefaultTenderType                string    `json:"default_tender_type"`
	WorkflowProcessValue             string    `json:"workflow_process_value"`
	DefaultPageLimit                 int       `json:"default_page_limit"`
	MaxAttachmentSizeMB              int       `json:"max_attachment_size_mb"`
	RefInstructionModeID             int64     `json:"ref_instruction_mode_id"`
	RefInstructionSessionID          int64     `json:"ref_instruction_session_id"`
	RefServiceCodeID                 int64     `json:"ref_service_code_id"`
	RefBankChargeID                  int64     `json:"ref_bank_charge_id"`
	PDFSignatureCol2Fallback         string    `json:"pdf_signature_col2_fallback"`
	PDFSignatureCol3Fallback         string    `json:"pdf_signature_col3_fallback"`
	RequireAllocationBeforeComplete  bool      `json:"require_allocation_before_complete"`
	AllowManualAllocation            bool      `json:"allow_manual_allocation"`
	AutoSyncPayAmtFromAllocations    bool      `json:"auto_sync_payamt_from_allocations"`
	AllowReverseCompleted            bool      `json:"allow_reverse_completed"`
	UpdatedAt                        time.Time `json:"updated_at"`
}

type APPaymentModuleConfigResponse struct {
	FilePath   string                      `json:"file_path"`
	Format     string                      `json:"format"`
	Permission string                      `json:"permission"`
	Parameters APPaymentModuleStaticConfig `json:"parameters"`
}

func defaultAPPaymentModuleStaticConfig() APPaymentModuleStaticConfig {
	return APPaymentModuleStaticConfig{
		DefaultDocBaseType:              "APP",
		DefaultTenderType:               "A",
		WorkflowProcessValue:            "Process_Payment",
		DefaultPageLimit:                10,
		MaxAttachmentSizeMB:             10,
		RefInstructionModeID:            1000031,
		RefInstructionSessionID:         1000032,
		RefServiceCodeID:                1000033,
		RefBankChargeID:                 1000034,
		PDFSignatureCol2Fallback:        "Checked By",
		PDFSignatureCol3Fallback:        "Approved By",
		RequireAllocationBeforeComplete: false,
		AllowManualAllocation:           true,
		AutoSyncPayAmtFromAllocations:   true,
		AllowReverseCompleted:           true,
		UpdatedAt:                       time.Now().UTC(),
	}
}

func normalizeAPPaymentModuleStaticConfig(cfg APPaymentModuleStaticConfig) APPaymentModuleStaticConfig {
	def := defaultAPPaymentModuleStaticConfig()
	cfg.DefaultDocBaseType = strings.ToUpper(strings.TrimSpace(cfg.DefaultDocBaseType))
	if cfg.DefaultDocBaseType == "" {
		cfg.DefaultDocBaseType = def.DefaultDocBaseType
	}
	cfg.DefaultTenderType = strings.ToUpper(strings.TrimSpace(cfg.DefaultTenderType))
	if cfg.DefaultTenderType == "" {
		cfg.DefaultTenderType = def.DefaultTenderType
	}
	cfg.WorkflowProcessValue = strings.TrimSpace(cfg.WorkflowProcessValue)
	if cfg.WorkflowProcessValue == "" {
		cfg.WorkflowProcessValue = def.WorkflowProcessValue
	}
	if cfg.DefaultPageLimit < 5 || cfg.DefaultPageLimit > 100 {
		cfg.DefaultPageLimit = def.DefaultPageLimit
	}
	if cfg.MaxAttachmentSizeMB < 1 || cfg.MaxAttachmentSizeMB > 50 {
		cfg.MaxAttachmentSizeMB = def.MaxAttachmentSizeMB
	}
	if cfg.RefInstructionModeID <= 0 {
		cfg.RefInstructionModeID = def.RefInstructionModeID
	}
	if cfg.RefInstructionSessionID <= 0 {
		cfg.RefInstructionSessionID = def.RefInstructionSessionID
	}
	if cfg.RefServiceCodeID <= 0 {
		cfg.RefServiceCodeID = def.RefServiceCodeID
	}
	if cfg.RefBankChargeID <= 0 {
		cfg.RefBankChargeID = def.RefBankChargeID
	}
	cfg.PDFSignatureCol2Fallback = strings.TrimSpace(cfg.PDFSignatureCol2Fallback)
	if cfg.PDFSignatureCol2Fallback == "" {
		cfg.PDFSignatureCol2Fallback = def.PDFSignatureCol2Fallback
	}
	cfg.PDFSignatureCol3Fallback = strings.TrimSpace(cfg.PDFSignatureCol3Fallback)
	if cfg.PDFSignatureCol3Fallback == "" {
		cfg.PDFSignatureCol3Fallback = def.PDFSignatureCol3Fallback
	}
	return cfg
}

func writeAPPaymentModuleConfigAtomically(path string, cfg APPaymentModuleStaticConfig) error {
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

func apPaymentConfigResponse(cfg APPaymentModuleStaticConfig) *APPaymentModuleConfigResponse {
	return &APPaymentModuleConfigResponse{
		FilePath:   "backend/" + apPaymentModuleConfigRelPath,
		Format:     "JSON (strict schema, server-side only)",
		Permission: "0640",
		Parameters: cfg,
	}
}

func (s *Service) GetModuleStaticConfig() (*APPaymentModuleConfigResponse, error) {
	apPaymentModuleConfigMu.Lock()
	defer apPaymentModuleConfigMu.Unlock()

	cfg := defaultAPPaymentModuleStaticConfig()
	raw, err := os.ReadFile(apPaymentModuleConfigRelPath)
	if err != nil {
		if os.IsNotExist(err) {
			_ = writeAPPaymentModuleConfigAtomically(apPaymentModuleConfigRelPath, cfg)
		} else {
			return nil, fmt.Errorf("failed to read static config file: %w", err)
		}
	} else if len(raw) > 0 {
		if unmarshalErr := json.Unmarshal(raw, &cfg); unmarshalErr != nil {
			return nil, fmt.Errorf("invalid JSON in %s: %w", apPaymentModuleConfigRelPath, unmarshalErr)
		}
		cfg = normalizeAPPaymentModuleStaticConfig(cfg)
	}
	return apPaymentConfigResponse(cfg), nil
}

func (s *Service) SaveModuleStaticConfig(in APPaymentModuleStaticConfig) (*APPaymentModuleConfigResponse, error) {
	apPaymentModuleConfigMu.Lock()
	defer apPaymentModuleConfigMu.Unlock()

	cfg := normalizeAPPaymentModuleStaticConfig(in)
	cfg.UpdatedAt = time.Now().UTC()
	if err := writeAPPaymentModuleConfigAtomically(apPaymentModuleConfigRelPath, cfg); err != nil {
		return nil, err
	}
	return apPaymentConfigResponse(cfg), nil
}
