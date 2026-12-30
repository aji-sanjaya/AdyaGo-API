package arreceipt

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"time"
)

const arReceiptModuleConfigRelPath = "config/ar_receipt_module_config.json"

var arReceiptModuleConfigMu sync.Mutex

type ARReceiptModuleStaticConfig struct {
	ModuleName          string       `json:"module_name"`
	DefaultDocTypeID    int64        `json:"default_doc_type_id"`
	DefaultDocTypeName  string       `json:"default_doc_type_name"`
	AvailableDocTypes   []OptionItem `json:"available_doc_types,omitempty"`
	DocBaseType         string       `json:"doc_base_type"`
	IsReceipt           string       `json:"is_receipt"`
	DefaultCurrencyISO  string       `json:"default_currency_iso"`
	DefaultPaymentRule  string       `json:"default_payment_rule"`
	DefaultPageLimit    int          `json:"default_page_limit"`
	MaxAttachmentSizeMB int          `json:"max_attachment_size_mb"`
	MaxChatImageSizeMB  int          `json:"max_chat_image_size_mb"`
	AutoSyncPayAmt      bool         `json:"auto_sync_pay_amt"`
	FilePath            string       `json:"file_path"`
	UpdatedAt           time.Time    `json:"updated_at"`
}

type ARReceiptReadinessConfig struct {
	Key    string `json:"key"`
	Label  string `json:"label"`
	Detail string `json:"detail"`
	Status string `json:"status"`
}

type ARReceiptReadinessTable struct {
	TableName     string   `json:"table_name"`
	Role          string   `json:"role"`
	Exists        bool     `json:"exists"`
	Columns       []string `json:"columns"`
	KeyColumns    []string `json:"key_columns"`
	CustomColumns []string `json:"custom_columns"`
}

type ARReceiptReadinessEdge struct {
	From  string `json:"from"`
	To    string `json:"to"`
	Label string `json:"label"`
}

type ARReceiptReadinessResponse struct {
	Module      string                     `json:"module"`
	CheckedAt   string                     `json:"checked_at"`
	AllReady    bool                       `json:"all_ready"`
	TotalTables int                        `json:"total_tables"`
	ReadyTables int                        `json:"ready_tables"`
	Tables      []ARReceiptReadinessTable  `json:"tables"`
	Edges       []ARReceiptReadinessEdge   `json:"edges"`
	Configs     []ARReceiptReadinessConfig `json:"configs"`
}

func defaultARReceiptModuleConfig() ARReceiptModuleStaticConfig {
	return ARReceiptModuleStaticConfig{
		ModuleName:          "AR Receipt",
		DocBaseType:         "ARR",
		IsReceipt:           "Y",
		DefaultCurrencyISO:  "IDR",
		DefaultPaymentRule:  "T",
		DefaultPageLimit:    10,
		MaxAttachmentSizeMB: 10,
		MaxChatImageSizeMB:  5,
		AutoSyncPayAmt:      true,
		FilePath:            "backend/" + arReceiptModuleConfigRelPath,
		UpdatedAt:           time.Now().UTC(),
	}
}

func writeARReceiptModuleConfig(cfg ARReceiptModuleStaticConfig) error {
	if err := os.MkdirAll(filepath.Dir(arReceiptModuleConfigRelPath), 0o755); err != nil {
		return err
	}
	cfg.AvailableDocTypes = nil
	cfg.FilePath = "backend/" + arReceiptModuleConfigRelPath
	cfg.UpdatedAt = time.Now().UTC()
	b, err := json.MarshalIndent(cfg, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(arReceiptModuleConfigRelPath, b, 0o644)
}

func (s *Service) lookupDocType(clientID, docTypeID int64) (name, docBaseType, isActive string, found bool) {
	if docTypeID <= 0 {
		return "", "", "", false
	}
	err := s.sqlDB().QueryRow(`
		SELECT COALESCE(name, ''), COALESCE(docbasetype, ''), COALESCE(isactive, 'N')
		FROM c_doctype
		WHERE c_doctype_id = $1 AND ($2 = 0 OR ad_client_id = $2)
		LIMIT 1
	`, docTypeID, clientID).Scan(&name, &docBaseType, &isActive)
	if err != nil {
		return "", "", "", false
	}
	return name, docBaseType, isActive, true
}

func (s *Service) listARRDocTypes(clientID int64) []OptionItem {
	items := make([]OptionItem, 0)
	rows, err := s.sqlDB().Query(`
		SELECT c_doctype_id, COALESCE(name, ''), COALESCE(isdefault, 'N')
		FROM c_doctype
		WHERE ($1 = 0 OR ad_client_id = $1) AND docbasetype = 'ARR' AND isactive = 'Y'
		ORDER BY isdefault DESC, c_doctype_id ASC
	`, clientID)
	if err != nil {
		return items
	}
	defer rows.Close()
	for rows.Next() {
		var it OptionItem
		var isDef string
		if rows.Scan(&it.ID, &it.Text, &isDef) == nil {
			it.IsDefault = isDef == "Y"
			items = append(items, it)
		}
	}
	return items
}

func (s *Service) resolveDefaultDocTypeID(clientID int64) int64 {
	var dtID int64
	_ = s.sqlDB().QueryRow(`
		SELECT c_doctype_id
		FROM c_doctype
		WHERE ($1 = 0 OR ad_client_id = $1) AND isactive = 'Y' AND docbasetype = 'ARR'
		ORDER BY isdefault DESC, c_doctype_id ASC
		LIMIT 1
	`, clientID).Scan(&dtID)
	return dtID
}

func (s *Service) GetModuleConfig(clientID ...int64) (*ARReceiptModuleStaticConfig, error) {
	var cid int64
	if len(clientID) > 0 {
		cid = clientID[0]
	}

	arReceiptModuleConfigMu.Lock()
	defer arReceiptModuleConfigMu.Unlock()

	cfg := defaultARReceiptModuleConfig()
	raw, err := os.ReadFile(arReceiptModuleConfigRelPath)
	if err != nil {
		if os.IsNotExist(err) {
			cfg.DefaultDocTypeID = s.resolveDefaultDocTypeID(cid)
			if name, _, _, ok := s.lookupDocType(cid, cfg.DefaultDocTypeID); ok {
				cfg.DefaultDocTypeName = name
			}
			_ = writeARReceiptModuleConfig(cfg)
			cfg.AvailableDocTypes = s.listARRDocTypes(cid)
			return &cfg, nil
		}
		return nil, err
	}
	if err := json.Unmarshal(raw, &cfg); err != nil {
		return &cfg, nil
	}
	if cfg.DefaultDocTypeID <= 0 {
		cfg.DefaultDocTypeID = s.resolveDefaultDocTypeID(cid)
	}
	if name, _, _, ok := s.lookupDocType(cid, cfg.DefaultDocTypeID); ok {
		cfg.DefaultDocTypeName = name
	}
	if cfg.ModuleName == "" {
		cfg.ModuleName = "AR Receipt"
	}
	if cfg.DocBaseType == "" {
		cfg.DocBaseType = "ARR"
	}
	if cfg.IsReceipt == "" {
		cfg.IsReceipt = "Y"
	}
	if cfg.DefaultCurrencyISO == "" {
		cfg.DefaultCurrencyISO = "IDR"
	}
	if cfg.DefaultPaymentRule == "" {
		cfg.DefaultPaymentRule = "T"
	}
	if cfg.DefaultPageLimit <= 0 {
		cfg.DefaultPageLimit = 10
	}
	if cfg.MaxAttachmentSizeMB <= 0 {
		cfg.MaxAttachmentSizeMB = 10
	}
	if cfg.MaxChatImageSizeMB <= 0 {
		cfg.MaxChatImageSizeMB = 5
	}
	cfg.FilePath = "backend/" + arReceiptModuleConfigRelPath
	cfg.AvailableDocTypes = s.listARRDocTypes(cid)
	return &cfg, nil
}

func (s *Service) SaveModuleConfig(clientID int64, in ARReceiptModuleStaticConfig) (*ARReceiptModuleStaticConfig, error) {
	arReceiptModuleConfigMu.Lock()
	defer arReceiptModuleConfigMu.Unlock()

	if in.ModuleName == "" {
		in.ModuleName = "AR Receipt"
	}
	if in.DefaultDocTypeID <= 0 {
		return nil, fmt.Errorf("Default AR Receipt Doc Type ID is required")
	}

	// Validate DefaultDocTypeID against C_DocType table
	dtName, dtBaseType, dtActive, found := s.lookupDocType(clientID, in.DefaultDocTypeID)
	if !found {
		return nil, fmt.Errorf("Document Type ID %d was not found in C_DocType for the active client", in.DefaultDocTypeID)
	}
	if dtActive != "Y" {
		return nil, fmt.Errorf("Document Type ID %d (%s) is inactive in C_DocType", in.DefaultDocTypeID, dtName)
	}
	if dtBaseType != "ARR" {
		return nil, fmt.Errorf("Document Type ID %d (%s) has DocBaseType '%s', expected 'ARR' (AR Receipt)", in.DefaultDocTypeID, dtName, dtBaseType)
	}
	in.DefaultDocTypeName = dtName

	if in.DocBaseType == "" {
		in.DocBaseType = "ARR"
	}
	if in.IsReceipt == "" {
		in.IsReceipt = "Y"
	}
	if in.DefaultCurrencyISO == "" {
		in.DefaultCurrencyISO = "IDR"
	}
	if in.DefaultPaymentRule == "" {
		in.DefaultPaymentRule = "T"
	}
	if in.DefaultPageLimit <= 0 {
		in.DefaultPageLimit = 10
	}
	if in.MaxAttachmentSizeMB <= 0 {
		in.MaxAttachmentSizeMB = 10
	}
	if in.MaxChatImageSizeMB <= 0 {
		in.MaxChatImageSizeMB = 5
	}
	if err := writeARReceiptModuleConfig(in); err != nil {
		return nil, err
	}
	in.FilePath = "backend/" + arReceiptModuleConfigRelPath
	in.UpdatedAt = time.Now().UTC()
	in.AvailableDocTypes = s.listARRDocTypes(clientID)
	return &in, nil
}

func (s *Service) GetReadiness(clientID int64) (*ARReceiptReadinessResponse, error) {
	type tblDef struct {
		name string
		role string
		keys []string
	}
	defs := []tblDef{
		{
			name: "c_payment",
			role: "AR Receipt Header (isreceipt = 'Y')",
			keys: []string{"c_payment_id", "documentno", "datetrx", "dateacct", "c_doctype_id", "c_bpartner_id", "c_bankaccount_id", "c_currency_id", "tendertype", "payamt", "docstatus", "isreceipt"},
		},
		{
			name: "c_paymentallocate",
			role: "AR Invoice Allocation Lines",
			keys: []string{"c_paymentallocate_id", "c_payment_id", "c_invoice_id", "invoiceamt", "amount", "discountamt", "writeoffamt", "overunderamt"},
		},
		{
			name: "c_invoice",
			role: "Open AR Invoices (issotrx = 'Y')",
			keys: []string{"c_invoice_id", "documentno", "dateinvoiced", "c_bpartner_id", "c_currency_id", "grandtotal", "docstatus", "issotrx"},
		},
		{
			name: "c_bpartner",
			role: "Customer Master (iscustomer = 'Y')",
			keys: []string{"c_bpartner_id", "value", "name", "iscustomer", "isactive"},
		},
		{
			name: "c_bankaccount",
			role: "Company Bank Accounts",
			keys: []string{"c_bankaccount_id", "c_bank_id", "accountno", "c_currency_id", "isdefault", "isactive"},
		},
		{
			name: "c_doctype",
			role: "AR Receipt Document Types (ARR)",
			keys: []string{"c_doctype_id", "name", "docbasetype", "isdefault", "isactive"},
		},
		{
			name: "c_allocationhdr",
			role: "Posted Payment Allocations",
			keys: []string{"c_allocationhdr_id", "documentno", "datetrx", "dateacct", "docstatus"},
		},
		{
			name: "fact_acct",
			role: "Accounting Journal Entries",
			keys: []string{"fact_acct_id", "ad_table_id", "record_id", "account_id", "amtacctdr", "amtacctcr", "description"},
		},
	}

	tables := make([]ARReceiptReadinessTable, 0, len(defs))
	readyCount := 0

	for _, d := range defs {
		item := ARReceiptReadinessTable{
			TableName:     d.name,
			Role:          d.role,
			KeyColumns:    d.keys,
			Columns:       make([]string, 0),
			CustomColumns: make([]string, 0),
		}

		var exists bool
		_ = s.sqlDB().QueryRow(`
			SELECT EXISTS(
				SELECT 1 FROM information_schema.tables
				WHERE table_schema = 'adempiere' AND table_name = $1
			)
		`, d.name).Scan(&exists)
		if !exists {
			_ = s.sqlDB().QueryRow(`
				SELECT EXISTS(
					SELECT 1 FROM information_schema.tables
					WHERE table_name = $1
				)
			`, d.name).Scan(&exists)
		}
		item.Exists = exists

		if exists {
			readyCount++
			colRows, err := s.sqlDB().Query(`
				SELECT column_name
				FROM information_schema.columns
				WHERE table_name = $1
				ORDER BY ordinal_position
			`, d.name)
			if err == nil {
				for colRows.Next() {
					var col string
					if colRows.Scan(&col) == nil {
						item.Columns = append(item.Columns, col)
						if len(col) >= 4 && col[:4] == "adw_" {
							item.CustomColumns = append(item.CustomColumns, col)
						}
					}
				}
				colRows.Close()
			}
		}

		tables = append(tables, item)
	}

	// Config health checks
	configs := make([]ARReceiptReadinessConfig, 0)

	var arrDocTypes int
	_ = s.sqlDB().QueryRow(`SELECT COUNT(*) FROM c_doctype WHERE ad_client_id = $1 AND docbasetype = 'ARR' AND isactive = 'Y'`, clientID).Scan(&arrDocTypes)
	configs = append(configs, ARReceiptReadinessConfig{
		Key:    "arr_doctypes",
		Label:  "AR Receipt DocTypes (ARR)",
		Detail: fmt.Sprintf("%d active ARR document type(s)", arrDocTypes),
		Status: statusIf(arrDocTypes > 0),
	})

	var activeCustomers int
	_ = s.sqlDB().QueryRow(`SELECT COUNT(*) FROM c_bpartner WHERE ad_client_id = $1 AND iscustomer = 'Y' AND isactive = 'Y'`, clientID).Scan(&activeCustomers)
	configs = append(configs, ARReceiptReadinessConfig{
		Key:    "customers",
		Label:  "Active Customers",
		Detail: fmt.Sprintf("%d active customer(s)", activeCustomers),
		Status: statusIf(activeCustomers > 0),
	})

	var bankAccounts int
	_ = s.sqlDB().QueryRow(`SELECT COUNT(*) FROM c_bankaccount WHERE ad_client_id = $1 AND isactive = 'Y'`, clientID).Scan(&bankAccounts)
	configs = append(configs, ARReceiptReadinessConfig{
		Key:    "bank_accounts",
		Label:  "Company Bank Accounts",
		Detail: fmt.Sprintf("%d active bank account(s)", bankAccounts),
		Status: statusIf(bankAccounts > 0),
	})

	var idrExists bool
	_ = s.sqlDB().QueryRow(`SELECT EXISTS(SELECT 1 FROM c_currency WHERE iso_code = 'IDR' AND isactive = 'Y')`).Scan(&idrExists)
	configs = append(configs, ARReceiptReadinessConfig{
		Key:    "idr_currency",
		Label:  "Default Currency (IDR)",
		Detail: map[bool]string{true: "IDR currency active", false: "IDR currency missing"}[idrExists],
		Status: statusIf(idrExists),
	})

	edges := []ARReceiptReadinessEdge{
		{From: "c_bpartner", To: "c_payment", Label: "c_bpartner_id"},
		{From: "c_bankaccount", To: "c_payment", Label: "c_bankaccount_id"},
		{From: "c_doctype", To: "c_payment", Label: "c_doctype_id"},
		{From: "c_payment", To: "c_paymentallocate", Label: "c_payment_id"},
		{From: "c_paymentallocate", To: "c_invoice", Label: "c_invoice_id"},
		{From: "c_payment", To: "c_allocationhdr", Label: "c_allocationline"},
		{From: "c_payment", To: "fact_acct", Label: "ad_table_id=335"},
		{From: "c_allocationhdr", To: "fact_acct", Label: "ad_table_id=735"},
	}

	return &ARReceiptReadinessResponse{
		Module:      "AR Receipt",
		CheckedAt:   time.Now().Format("2006-01-02 15:04:05"),
		AllReady:    readyCount == len(defs),
		TotalTables: len(defs),
		ReadyTables: readyCount,
		Tables:      tables,
		Edges:       edges,
		Configs:     configs,
	}, nil
}

func statusIf(ok bool) string {
	if ok {
		return "READY"
	}
	return "WARNING"
}
