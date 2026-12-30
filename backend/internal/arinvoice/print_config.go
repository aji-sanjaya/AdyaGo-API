package arinvoice

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

const arPrintConfigRelPath = "config/ar_invoice_print_configs.json"

var arPrintConfigMu sync.Mutex

type ARPrintTemplate struct {
	ID                string                   `json:"id"`
	Name              string                   `json:"name"`
	IsDefault         bool                     `json:"is_default"`
	PaperSize         string                   `json:"paper_size"`  // A4, A5, Letter, Custom
	Orientation       string                   `json:"orientation"` // portrait, landscape
	CustomWidthMM     float64                  `json:"custom_width_mm,omitempty"`
	CustomHeightMM    float64                  `json:"custom_height_mm,omitempty"`
	AccentColor       string                   `json:"accent_color"`
	CompanyName       string                   `json:"company_name"`
	CompanyAddress    string                   `json:"company_address"`
	DocumentTitle     string                   `json:"document_title"`
	BankInfo          string                   `json:"bank_info"`
	PaymentNotice     string                   `json:"payment_notice"`
	FooterNote        string                   `json:"footer_note"`
	SignatoryName     string                   `json:"signatory_name"`
	SignatoryTitle    string                   `json:"signatory_title"`
	ShowDppNilaiLain  bool                     `json:"show_dpp_nilai_lain"`
	ShowAmountInWords bool                     `json:"show_amount_in_words"`
	ShowPOReference   bool                     `json:"show_po_reference"`
	RepeatHeader      bool                     `json:"repeat_header"`
	RepeatFooter      bool                     `json:"repeat_footer"`
	CanvasElements    []map[string]interface{} `json:"canvas_elements,omitempty"`
	UpdatedAt         time.Time                `json:"updated_at"`
}

type ARPrintConfigFile struct {
	Templates []ARPrintTemplate `json:"templates"`
	UpdatedAt time.Time         `json:"updated_at"`
}

type ARPrintConfigResponse struct {
	FilePath   string            `json:"file_path"`
	Format     string            `json:"format"`
	LogoBase64 string            `json:"logo_base64,omitempty"`
	Templates  []ARPrintTemplate `json:"templates"`
	UpdatedAt  time.Time         `json:"updated_at"`
}

func defaultARPrintTemplates() []ARPrintTemplate {
	now := time.Now().UTC()
	return []ARPrintTemplate{
		{
			ID:                "standard-ar-invoice",
			Name:              "Standard AR Invoice (A4)",
			IsDefault:         true,
			PaperSize:         "A4",
			Orientation:       "portrait",
			AccentColor:       "#000000",
			CompanyName:       "{{client_name}}",
			CompanyAddress:    "{{org_address1}}\n{{org_address2}}\n{{org_address3}}",
			DocumentTitle:     "AR INVOICE",
			BankInfo:          "PT Bank SMBC Indonesia Tbk., A/C No : 1011772001 (IDR)",
			PaymentNotice:     "Pembayaran tagihan mohon ditransferkan ke rekening:",
			FooterNote:        "Piutang dianggap lunas bila dana sudah masuk ke rekening kami.",
			SignatoryName:     "Nur Aini",
			SignatoryTitle:    "FAT Dept.",
			ShowDppNilaiLain:  true,
			ShowAmountInWords: true,
			ShowPOReference:   true,
			RepeatHeader:      true,
			RepeatFooter:      false,
			UpdatedAt:         now,
		},
	}
}

func normalizeARPrintTemplates(list []ARPrintTemplate) []ARPrintTemplate {
	if len(list) == 0 {
		return defaultARPrintTemplates()
	}
	now := time.Now().UTC()
	hasDefault := false
	out := make([]ARPrintTemplate, 0, len(list))
	for i, t := range list {
		t.ID = strings.TrimSpace(t.ID)
		if t.ID == "" {
			t.ID = fmt.Sprintf("ar-style-%d", i+1)
		}
		t.Name = strings.TrimSpace(t.Name)
		if t.Name == "" {
			t.Name = fmt.Sprintf("AR Invoice Style %d", i+1)
		}
		switch strings.ToUpper(strings.TrimSpace(t.PaperSize)) {
		case "A5":
			t.PaperSize = "A5"
		case "LETTER":
			t.PaperSize = "Letter"
		case "CUSTOM":
			t.PaperSize = "Custom"
		default:
			t.PaperSize = "A4"
		}
		if strings.ToLower(strings.TrimSpace(t.Orientation)) == "landscape" {
			t.Orientation = "landscape"
		} else {
			t.Orientation = "portrait"
		}
		if !strings.HasPrefix(strings.TrimSpace(t.AccentColor), "#") {
			t.AccentColor = "#000000"
		}
		if strings.TrimSpace(t.DocumentTitle) == "" {
			t.DocumentTitle = "AR INVOICE"
		}
		if t.UpdatedAt.IsZero() {
			t.UpdatedAt = now
		}
		if t.IsDefault {
			if hasDefault {
				t.IsDefault = false
			} else {
				hasDefault = true
			}
		}
		out = append(out, t)
	}
	if !hasDefault && len(out) > 0 {
		out[0].IsDefault = true
	}
	return out
}

func writeARPrintConfigFile(cfg ARPrintConfigFile) error {
	if err := os.MkdirAll(filepath.Dir(arPrintConfigRelPath), 0750); err != nil {
		return err
	}
	raw, err := json.MarshalIndent(cfg, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(arPrintConfigRelPath, append(raw, '\n'), 0640)
}

func (s *Service) GetARPrintTemplates(clientID int) (*ARPrintConfigResponse, error) {
	arPrintConfigMu.Lock()
	defer arPrintConfigMu.Unlock()

	var cfg ARPrintConfigFile
	raw, err := os.ReadFile(arPrintConfigRelPath)
	if err != nil {
		if os.IsNotExist(err) {
			cfg = ARPrintConfigFile{
				Templates: defaultARPrintTemplates(),
				UpdatedAt: time.Now().UTC(),
			}
			_ = writeARPrintConfigFile(cfg)
		} else {
			return nil, fmt.Errorf("failed to read AR print config: %w", err)
		}
	} else if err := json.Unmarshal(raw, &cfg); err != nil {
		cfg = ARPrintConfigFile{
			Templates: defaultARPrintTemplates(),
			UpdatedAt: time.Now().UTC(),
		}
	}
	cfg.Templates = normalizeARPrintTemplates(cfg.Templates)

	return &ARPrintConfigResponse{
		FilePath:   "backend/" + arPrintConfigRelPath,
		Format:     "JSON",
		LogoBase64: s.getTenantLogoBase64(clientID),
		Templates:  cfg.Templates,
		UpdatedAt:  cfg.UpdatedAt,
	}, nil
}

func (s *Service) SaveARPrintTemplates(templates []ARPrintTemplate, clientID int) (*ARPrintConfigResponse, error) {
	arPrintConfigMu.Lock()
	defer arPrintConfigMu.Unlock()

	now := time.Now().UTC()
	normalized := normalizeARPrintTemplates(templates)
	for i := range normalized {
		normalized[i].UpdatedAt = now
	}
	cfg := ARPrintConfigFile{
		Templates: normalized,
		UpdatedAt: now,
	}
	if err := writeARPrintConfigFile(cfg); err != nil {
		return nil, fmt.Errorf("failed to save AR print config: %w", err)
	}
	return &ARPrintConfigResponse{
		FilePath:   "backend/" + arPrintConfigRelPath,
		Format:     "JSON",
		LogoBase64: s.getTenantLogoBase64(clientID),
		Templates:  cfg.Templates,
		UpdatedAt:  cfg.UpdatedAt,
	}, nil
}
