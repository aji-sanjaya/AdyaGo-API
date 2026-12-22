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

const csPrintConfigRelPath = "config/customer_shipment_print_configs.json"

var csPrintConfigMu sync.Mutex

type CSPrintTemplate struct {
	ID                string    `json:"id"`
	Name              string    `json:"name"`
	IsDefault         bool      `json:"is_default"`
	PaperSize         string    `json:"paper_size"`   // A4, A5, Letter, Custom
	Orientation       string    `json:"orientation"`  // portrait, landscape
	CustomWidthMM     float64   `json:"custom_width_mm,omitempty"`
	CustomHeightMM    float64   `json:"custom_height_mm,omitempty"`
	AccentColor       string    `json:"accent_color"` // hex e.g. #1e3a8a
	CompanyName       string    `json:"company_name"`
	CompanySubtitle   string    `json:"company_subtitle"`
	CompanyAddress    string    `json:"company_address"`
	DocumentTitle     string    `json:"document_title"`
	ShowQRCode        bool      `json:"show_qr_code"`
	ShowPOReference   bool      `json:"show_po_reference"`
	ShowDOReference   bool      `json:"show_do_reference"`
	ShowVehicleDriver bool      `json:"show_vehicle_driver"`
	ShowDescription   bool      `json:"show_description"`
	ShowLocatorCol    bool      `json:"show_locator_col"`
	ShowUOMCol        bool      `json:"show_uom_col"`
	FooterNote        string                   `json:"footer_note"`
	SignatureColumns  []string                 `json:"signature_columns"`
	SectionOrder      []string                 `json:"section_order"`
	TableColumns      []string                 `json:"table_columns"`
	RepeatHeader      bool                     `json:"repeat_header"`
	RepeatFooter      bool                     `json:"repeat_footer"`
	CanvasElements    []map[string]interface{} `json:"canvas_elements,omitempty"`
	UpdatedAt         time.Time                `json:"updated_at"`
}

type CSPrintConfigFile struct {
	Templates []CSPrintTemplate `json:"templates"`
	UpdatedAt time.Time         `json:"updated_at"`
}

type CSPrintConfigResponse struct {
	FilePath   string            `json:"file_path"`
	Format     string            `json:"format"`
	LogoBase64 string            `json:"logo_base64,omitempty"`
	Templates  []CSPrintTemplate `json:"templates"`
	UpdatedAt  time.Time         `json:"updated_at"`
}

func defaultCSPrintTemplates() []CSPrintTemplate {
	now := time.Now().UTC()
	return []CSPrintTemplate{
		{
			ID:                "standard-delivery-note",
			Name:              "Standard Delivery Note (A4)",
			IsDefault:         true,
			PaperSize:         "A4",
			Orientation:       "portrait",
			AccentColor:       "#1e3a8a",
			CompanyName:       "PT. ADYAWINSA STAMPING INDUSTRIES",
			CompanySubtitle:   "Manufacturing & Stamping Division",
			CompanyAddress:    "Jl. Surotokunto No. 109, Karawang, Jawa Barat, Indonesia",
			DocumentTitle:     "CUSTOMER SHIPMENT / DELIVERY NOTE",
			ShowQRCode:        true,
			ShowPOReference:   true,
			ShowDOReference:   true,
			ShowVehicleDriver: true,
			ShowDescription:   true,
			ShowLocatorCol:    true,
			ShowUOMCol:        true,
			FooterNote:        "Please verify all delivered items upon receipt. Goods received in good condition.",
			SignatureColumns:  []string{"Prepared By", "Checked By", "Driver / Security", "Received By"},
			SectionOrder:      []string{"header", "title_banner", "meta_info", "items_table", "footer_note", "signatures"},
			TableColumns:      []string{"line", "product_code", "product_name", "locator", "qty", "uom"},
			RepeatHeader:      true,
			RepeatFooter:      false,
			UpdatedAt:         now,
		},
		{
			ID:                "compact-delivery-slip",
			Name:              "Compact Delivery Slip (A5 Landscape)",
			IsDefault:         false,
			PaperSize:         "A5",
			Orientation:       "landscape",
			AccentColor:       "#0f766e",
			CompanyName:       "PT. ADYAWINSA STAMPING INDUSTRIES",
			CompanySubtitle:   "Warehouse & Logistics",
			CompanyAddress:    "Karawang Plant, Jawa Barat",
			DocumentTitle:     "DELIVERY SLIP",
			ShowQRCode:        true,
			ShowPOReference:   true,
			ShowDOReference:   false,
			ShowVehicleDriver: true,
			ShowDescription:   false,
			ShowLocatorCol:    false,
			ShowUOMCol:        true,
			FooterNote:        "Document generated electronically via AdyaGo ERP.",
			SignatureColumns:  []string{"Warehouse", "Driver", "Customer"},
			SectionOrder:      []string{"header", "title_banner", "meta_info", "items_table", "footer_note", "signatures"},
			TableColumns:      []string{"line", "product_code", "product_name", "qty", "uom"},
			UpdatedAt:         now,
		},
	}
}

func normalizeCSPrintTemplates(list []CSPrintTemplate) []CSPrintTemplate {
	if len(list) == 0 {
		return defaultCSPrintTemplates()
	}
	now := time.Now().UTC()
	hasDefault := false
	out := make([]CSPrintTemplate, 0, len(list))
	for i, t := range list {
		t.ID = strings.TrimSpace(t.ID)
		if t.ID == "" {
			t.ID = fmt.Sprintf("style-%d", i+1)
		}
		t.Name = strings.TrimSpace(t.Name)
		if t.Name == "" {
			t.Name = fmt.Sprintf("Print Style %d", i+1)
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
			t.AccentColor = "#1e3a8a"
		}
		if strings.TrimSpace(t.DocumentTitle) == "" {
			t.DocumentTitle = "CUSTOMER SHIPMENT / DELIVERY NOTE"
		}
		if len(t.SignatureColumns) == 0 {
			t.SignatureColumns = []string{"Prepared By", "Received By"}
		}
		if len(t.SectionOrder) == 0 {
			t.SectionOrder = []string{"header", "title_banner", "meta_info", "items_table", "footer_note", "signatures"}
		}
		if len(t.TableColumns) == 0 {
			t.TableColumns = []string{"line", "product_code", "product_name", "locator", "qty", "uom"}
		}
		if t.IsDefault {
			if hasDefault {
				t.IsDefault = false
			} else {
				hasDefault = true
			}
		}
		t.UpdatedAt = now
		out = append(out, t)
	}
	if !hasDefault && len(out) > 0 {
		out[0].IsDefault = true
	}
	return out
}

func writeCSPrintConfigAtomically(path string, data CSPrintConfigFile) error {
	if err := os.MkdirAll(filepath.Dir(path), 0750); err != nil {
		return fmt.Errorf("failed to create config directory: %w", err)
	}
	raw, err := json.MarshalIndent(data, "", "  ")
	if err != nil {
		return fmt.Errorf("failed to encode print config JSON: %w", err)
	}
	raw = append(raw, '\n')
	tmpPath := path + ".tmp"
	if err := os.WriteFile(tmpPath, raw, 0640); err != nil {
		return fmt.Errorf("failed to write temp print config file: %w", err)
	}
	if err := os.Rename(tmpPath, path); err != nil {
		_ = os.Remove(tmpPath)
		return fmt.Errorf("failed to commit print config file: %w", err)
	}
	return nil
}

func (s *Service) GetCSPrintConfigs() (*CSPrintConfigResponse, error) {
	csPrintConfigMu.Lock()
	defer csPrintConfigMu.Unlock()

	data := CSPrintConfigFile{
		Templates: defaultCSPrintTemplates(),
		UpdatedAt: time.Now().UTC(),
	}
	raw, err := os.ReadFile(csPrintConfigRelPath)
	if err != nil {
		if os.IsNotExist(err) {
			_ = writeCSPrintConfigAtomically(csPrintConfigRelPath, data)
		} else {
			return nil, fmt.Errorf("failed to read print config file: %w", err)
		}
	} else {
		var parsed CSPrintConfigFile
		if err := json.Unmarshal(raw, &parsed); err == nil && len(parsed.Templates) > 0 {
			data.Templates = normalizeCSPrintTemplates(parsed.Templates)
			data.UpdatedAt = parsed.UpdatedAt
		}
	}

	return &CSPrintConfigResponse{
		FilePath:   csPrintConfigRelPath,
		Format:     "JSON",
		LogoBase64: s.getTenantLogoBase64(0),
		Templates:  data.Templates,
		UpdatedAt:  data.UpdatedAt,
	}, nil
}

func (s *Service) SaveCSPrintConfigs(templates []CSPrintTemplate) (*CSPrintConfigResponse, error) {
	csPrintConfigMu.Lock()
	defer csPrintConfigMu.Unlock()

	normalized := normalizeCSPrintTemplates(templates)
	data := CSPrintConfigFile{
		Templates: normalized,
		UpdatedAt: time.Now().UTC(),
	}
	if err := writeCSPrintConfigAtomically(csPrintConfigRelPath, data); err != nil {
		return nil, err
	}
	return &CSPrintConfigResponse{
		FilePath:   csPrintConfigRelPath,
		Format:     "JSON",
		LogoBase64: s.getTenantLogoBase64(0),
		Templates:  data.Templates,
		UpdatedAt:  data.UpdatedAt,
	}, nil
}
