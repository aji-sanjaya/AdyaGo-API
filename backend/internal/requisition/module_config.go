package requisition

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

const prModuleConfigRelPath = "config/pr_module_config.json"

var prModuleConfigMu sync.Mutex

// PRModuleStaticConfig holds static, non-database parameters for the /create-pr module.
// Persisted as a server-side JSON file (0640) with strict schema validation and atomic writes.
type PRModuleStaticConfig struct {
	DefaultDocBaseType       string    `json:"default_doc_base_type"`
	DefaultPriorityRule      string    `json:"default_priority_rule"`
	DefaultPageLimit         int       `json:"default_page_limit"`
	MaxAttachmentSizeMB      int       `json:"max_attachment_size_mb"`
	RequireCostCenter        bool      `json:"require_cost_center"`
	RequireDepartment        bool      `json:"require_department"`
	RequirePriceList         bool      `json:"require_price_list"`
	AllowReactivateCompleted bool      `json:"allow_reactivate_completed"`
	PDFSignatureCol2Fallback string    `json:"pdf_signature_col2_fallback"`
	PDFSignatureCol3Fallback string    `json:"pdf_signature_col3_fallback"`
	WorkflowProcessValue     string    `json:"workflow_process_value"`
	UpdatedAt                time.Time `json:"updated_at"`
}

type PRModuleConfigResponse struct {
	FilePath   string               `json:"file_path"`
	Format     string               `json:"format"`
	Permission string               `json:"permission"`
	Parameters PRModuleStaticConfig `json:"parameters"`
}

func defaultPRModuleStaticConfig() PRModuleStaticConfig {
	return PRModuleStaticConfig{
		DefaultDocBaseType:       "POR",
		DefaultPriorityRule:      "5",
		DefaultPageLimit:         10,
		MaxAttachmentSizeMB:      10,
		RequireCostCenter:        true,
		RequireDepartment:        false,
		RequirePriceList:         true,
		AllowReactivateCompleted: false,
		PDFSignatureCol2Fallback: "Checked By",
		PDFSignatureCol3Fallback: "Approved By",
		WorkflowProcessValue:     "Process_Requisition",
		UpdatedAt:                time.Now().UTC(),
	}
}

func normalizePRModuleStaticConfig(cfg PRModuleStaticConfig) PRModuleStaticConfig {
	def := defaultPRModuleStaticConfig()
	cfg.DefaultDocBaseType = strings.ToUpper(strings.TrimSpace(cfg.DefaultDocBaseType))
	if cfg.DefaultDocBaseType == "" {
		cfg.DefaultDocBaseType = def.DefaultDocBaseType
	}
	cfg.DefaultPriorityRule = strings.TrimSpace(cfg.DefaultPriorityRule)
	if cfg.DefaultPriorityRule != "3" && cfg.DefaultPriorityRule != "5" && cfg.DefaultPriorityRule != "7" {
		cfg.DefaultPriorityRule = def.DefaultPriorityRule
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

func writePRModuleConfigAtomically(path string, cfg PRModuleStaticConfig) error {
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

// GetPRModuleStaticConfig loads static PR parameters from disk (creating defaults if missing).
func (s *Service) GetPRModuleStaticConfig() (*PRModuleConfigResponse, error) {
	prModuleConfigMu.Lock()
	defer prModuleConfigMu.Unlock()

	cfg := defaultPRModuleStaticConfig()
	raw, err := os.ReadFile(prModuleConfigRelPath)
	if err != nil {
		if os.IsNotExist(err) {
			_ = writePRModuleConfigAtomically(prModuleConfigRelPath, cfg)
		} else {
			return nil, fmt.Errorf("failed to read static config file: %w", err)
		}
	} else if len(raw) > 0 {
		if unmarshalErr := json.Unmarshal(raw, &cfg); unmarshalErr != nil {
			return nil, fmt.Errorf("invalid JSON in %s: %w", prModuleConfigRelPath, unmarshalErr)
		}
		cfg = normalizePRModuleStaticConfig(cfg)
	}

	return &PRModuleConfigResponse{
		FilePath:   "backend/" + prModuleConfigRelPath,
		Format:     "JSON (strict schema, server-side only)",
		Permission: "0640",
		Parameters: cfg,
	}, nil
}

// SavePRModuleStaticConfig validates and atomically writes static PR parameters to disk.
func (s *Service) SavePRModuleStaticConfig(in PRModuleStaticConfig) (*PRModuleConfigResponse, error) {
	prModuleConfigMu.Lock()
	defer prModuleConfigMu.Unlock()

	cfg := normalizePRModuleStaticConfig(in)
	cfg.UpdatedAt = time.Now().UTC()

	if err := writePRModuleConfigAtomically(prModuleConfigRelPath, cfg); err != nil {
		return nil, err
	}

	return &PRModuleConfigResponse{
		FilePath:   "backend/" + prModuleConfigRelPath,
		Format:     "JSON (strict schema, server-side only)",
		Permission: "0640",
		Parameters: cfg,
	}, nil
}
