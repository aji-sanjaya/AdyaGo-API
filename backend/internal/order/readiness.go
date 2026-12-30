package order

import (
	"archive/zip"
	"bytes"
	"encoding/xml"
	"fmt"
	"time"
)

// POReadinessReport summarizes live iDempiere schema, dictionary, and configuration readiness for /purchase-orders.
type POReadinessReport struct {
	Module         string           `json:"module"`
	CheckedAt      time.Time        `json:"checked_at"`
	OverallStatus  string           `json:"overall_status"` // READY | PARTIAL | NOT_READY
	ReadinessScore int              `json:"readiness_score"`
	Summary        ReadinessSummary `json:"summary"`
	Tables         []TableCheckDTO  `json:"tables"`
	Configs        []ConfigCheckDTO `json:"configs"`
	ERD            ERDDiagramDTO    `json:"erd"`
}

type ReadinessSummary struct {
	TotalTables     int `json:"total_tables"`
	ReadyTables     int `json:"ready_tables"`
	MissingTables   int `json:"missing_tables"`
	TotalColumns    int `json:"total_columns"`
	ReadyColumns    int `json:"ready_columns"`
	MissingColumns  int `json:"missing_columns"`
	TotalConfigs    int `json:"total_configs"`
	ReadyConfigs    int `json:"ready_configs"`
	MissingConfigs  int `json:"missing_configs"`
	SyncableMissing int `json:"syncable_missing"`
}

type TableCheckDTO struct {
	TableName    string           `json:"table_name"`
	DisplayName  string           `json:"display_name"`
	Category     string           `json:"category"`
	Description  string           `json:"description"`
	IsCustom     bool             `json:"is_custom"`
	ExistsInDB   bool             `json:"exists_in_db"`
	ExistsInDict bool             `json:"exists_in_dict"`
	Status       string           `json:"status"` // READY | MISSING_COLUMNS | MISSING_TABLE
	Columns      []ColumnCheckDTO `json:"columns"`
}

type ColumnCheckDTO struct {
	ColumnName   string `json:"column_name"`
	DisplayName  string `json:"display_name"`
	ExpectedType string `json:"expected_type"`
	ActualType   string `json:"actual_type,omitempty"`
	IsCustom     bool   `json:"is_custom"`
	IsPK         bool   `json:"is_pk,omitempty"`
	FKTarget     string `json:"fk_target,omitempty"`
	ExistsInDB   bool   `json:"exists_in_db"`
	ExistsInDict bool   `json:"exists_in_dict"`
	Status       string `json:"status"`
}

type ConfigCheckDTO struct {
	Key         string `json:"key"`
	Name        string `json:"name"`
	Category    string `json:"category"`
	Status      string `json:"status"`
	RecordCount int64  `json:"record_count"`
	Detail      string `json:"detail"`
	Remediation string `json:"remediation,omitempty"`
}

type ERDDiagramDTO struct {
	Nodes []ERDNodeDTO `json:"nodes"`
	Edges []ERDEdgeDTO `json:"edges"`
}

type ERDNodeDTO struct {
	ID          string `json:"id"`
	TableName   string `json:"table_name"`
	DisplayName string `json:"display_name"`
	Category    string `json:"category"`
	Status      string `json:"status"`
	IsCustom    bool   `json:"is_custom"`
	Col         int    `json:"col"`
	Row         int    `json:"row"`
}

type ERDEdgeDTO struct {
	From        string `json:"from"`
	To          string `json:"to"`
	FromColumn  string `json:"from_column"`
	Cardinality string `json:"cardinality"`
	IsCustom    bool   `json:"is_custom"`
}

type POSyncResultDTO struct {
	Success        bool            `json:"success"`
	Message        string          `json:"message"`
	Mode           string          `json:"mode"` // REST_SYNC | PACKIN_RECOMMENDED | ALREADY_READY
	Items          []POSyncItemDTO `json:"items"`
	PackInEndpoint string          `json:"packin_endpoint"`
}

type POSyncItemDTO struct {
	TargetType string `json:"target_type"`
	TableName  string `json:"table_name"`
	ColumnName string `json:"column_name,omitempty"`
	Status     string `json:"status"`
	Detail     string `json:"detail"`
}

type poTableSpec struct {
	tableName   string
	displayName string
	category    string
	description string
	isCustom    bool
	erdCol      int
	erdRow      int
	columns     []poColSpec
}

type poColSpec struct {
	name         string
	displayName  string
	expectedType string
	adRefID      int
	fieldLength  int
	isCustom     bool
	isPK         bool
	fkTarget     string
}

func poRequiredSpecs() []poTableSpec {
	return []poTableSpec{
		{
			tableName:   "c_order",
			displayName: "C_Order",
			category:    "Core Transaction",
			description: "Purchase Order header document",
			erdCol:      1,
			erdRow:      0,
			columns: []poColSpec{
				{name: "c_order_id", displayName: "C_Order_ID", expectedType: "numeric", isPK: true},
				{name: "documentno", displayName: "DocumentNo", expectedType: "varchar"},
				{name: "dateordered", displayName: "DateOrdered", expectedType: "timestamp"},
				{name: "datepromised", displayName: "DatePromised", expectedType: "timestamp"},
				{name: "docstatus", displayName: "DocStatus", expectedType: "char"},
				{name: "issotrx", displayName: "IsSOTrx", expectedType: "char"},
				{name: "c_doctype_id", displayName: "C_DocType_ID", expectedType: "numeric"},
				{name: "c_bpartner_id", displayName: "C_BPartner_ID", expectedType: "numeric", fkTarget: "c_bpartner"},
				{name: "m_warehouse_id", displayName: "M_Warehouse_ID", expectedType: "numeric", fkTarget: "m_warehouse"},
				{name: "m_pricelist_id", displayName: "M_PriceList_ID", expectedType: "numeric", fkTarget: "m_pricelist"},
				{name: "c_paymentterm_id", displayName: "C_PaymentTerm_ID", expectedType: "numeric", fkTarget: "c_paymentterm"},
				{name: "grandtotal", displayName: "GrandTotal", expectedType: "numeric"},
				{name: "c_costcenter_id", displayName: "C_CostCenter_ID", expectedType: "numeric", adRefID: 19, fieldLength: 10, isCustom: true, fkTarget: "c_costcenter"},
				{name: "adw_ad_user_checked_id", displayName: "ADW_AD_User_Checked_ID", expectedType: "numeric", adRefID: 18, fieldLength: 10, isCustom: true},
				{name: "adw_ad_user_approved_id", displayName: "ADW_AD_User_Approved_ID", expectedType: "numeric", adRefID: 18, fieldLength: 10, isCustom: true},
				{name: "adw_checked_isapproved", displayName: "ADW_Checked_IsApproved", expectedType: "char", adRefID: 20, fieldLength: 1, isCustom: true},
				{name: "adw_checked_date", displayName: "ADW_Checked_Date", expectedType: "timestamp", adRefID: 16, fieldLength: 7, isCustom: true},
				{name: "adw_approve_isapproved", displayName: "ADW_Approve_IsApproved", expectedType: "char", adRefID: 20, fieldLength: 1, isCustom: true},
				{name: "adw_approved_date", displayName: "ADW_Approved_Date", expectedType: "timestamp", adRefID: 16, fieldLength: 7, isCustom: true},
				{name: "adw_withholdingamount", displayName: "ADW_WithholdingAmount", expectedType: "numeric", adRefID: 12, fieldLength: 22, isCustom: true},
			},
		},
		{
			tableName:   "c_orderline",
			displayName: "C_OrderLine",
			category:    "Core Transaction",
			description: "Purchase Order line items & withholding tax flags",
			erdCol:      1,
			erdRow:      1,
			columns: []poColSpec{
				{name: "c_orderline_id", displayName: "C_OrderLine_ID", expectedType: "numeric", isPK: true},
				{name: "c_order_id", displayName: "C_Order_ID", expectedType: "numeric", fkTarget: "c_order"},
				{name: "line", displayName: "Line", expectedType: "numeric"},
				{name: "m_product_id", displayName: "M_Product_ID", expectedType: "numeric", fkTarget: "m_product"},
				{name: "c_uom_id", displayName: "C_UOM_ID", expectedType: "numeric"},
				{name: "qtyordered", displayName: "QtyOrdered", expectedType: "numeric"},
				{name: "priceactual", displayName: "PriceActual", expectedType: "numeric"},
				{name: "linenetamt", displayName: "LineNetAmt", expectedType: "numeric"},
				{name: "c_tax_id", displayName: "C_Tax_ID", expectedType: "numeric", fkTarget: "c_tax"},
				{name: "adw_iswithholding", displayName: "ADW_IsWithholding", expectedType: "char", adRefID: 20, fieldLength: 1, isCustom: true},
				{name: "adw_withholdingrate", displayName: "ADW_WithholdingRate", expectedType: "numeric", adRefID: 22, fieldLength: 22, isCustom: true},
				{name: "adw_withholdingamount", displayName: "ADW_WithholdingAmount", expectedType: "numeric", adRefID: 12, fieldLength: 22, isCustom: true},
			},
		},
		{
			tableName:   "c_costcenter",
			displayName: "C_CostCenter",
			category:    "Custom Master",
			description: "Cost Center master table required by AdyaGo PO header",
			isCustom:    true,
			erdCol:      0,
			erdRow:      0,
			columns: []poColSpec{
				{name: "c_costcenter_id", displayName: "C_CostCenter_ID", expectedType: "numeric", adRefID: 13, fieldLength: 10, isCustom: true, isPK: true},
				{name: "ad_client_id", displayName: "AD_Client_ID", expectedType: "numeric", adRefID: 19, fieldLength: 10, isCustom: true},
				{name: "ad_org_id", displayName: "AD_Org_ID", expectedType: "numeric", adRefID: 19, fieldLength: 10, isCustom: true},
				{name: "isactive", displayName: "IsActive", expectedType: "char", adRefID: 20, fieldLength: 1, isCustom: true},
				{name: "value", displayName: "Value", expectedType: "varchar", adRefID: 10, fieldLength: 40, isCustom: true},
				{name: "name", displayName: "Name", expectedType: "varchar", adRefID: 10, fieldLength: 120, isCustom: true},
			},
		},
		{
			tableName:   "c_bpartner",
			displayName: "C_BPartner",
			category:    "Standard Master",
			description: "Vendor / Supplier master data",
			erdCol:      0,
			erdRow:      1,
			columns: []poColSpec{
				{name: "c_bpartner_id", displayName: "C_BPartner_ID", expectedType: "numeric", isPK: true},
				{name: "name", displayName: "Name", expectedType: "varchar"},
				{name: "isvendor", displayName: "IsVendor", expectedType: "char"},
			},
		},
		{
			tableName:   "c_paymentterm",
			displayName: "C_PaymentTerm",
			category:    "Standard Master",
			description: "Supplier payment terms",
			erdCol:      0,
			erdRow:      2,
			columns: []poColSpec{
				{name: "c_paymentterm_id", displayName: "C_PaymentTerm_ID", expectedType: "numeric", isPK: true},
				{name: "name", displayName: "Name", expectedType: "varchar"},
				{name: "isactive", displayName: "IsActive", expectedType: "char"},
			},
		},
		{
			tableName:   "m_warehouse",
			displayName: "M_Warehouse",
			category:    "Standard Master",
			description: "Receiving warehouse for Purchase Order",
			erdCol:      2,
			erdRow:      0,
			columns: []poColSpec{
				{name: "m_warehouse_id", displayName: "M_Warehouse_ID", expectedType: "numeric", isPK: true},
				{name: "name", displayName: "Name", expectedType: "varchar"},
				{name: "ad_org_id", displayName: "AD_Org_ID", expectedType: "numeric"},
			},
		},
		{
			tableName:   "m_pricelist",
			displayName: "M_PriceList",
			category:    "Standard Master",
			description: "Purchase price list & currency",
			erdCol:      2,
			erdRow:      1,
			columns: []poColSpec{
				{name: "m_pricelist_id", displayName: "M_PriceList_ID", expectedType: "numeric", isPK: true},
				{name: "name", displayName: "Name", expectedType: "varchar"},
				{name: "c_currency_id", displayName: "C_Currency_ID", expectedType: "numeric"},
				{name: "issopricelist", displayName: "IsSOPriceList", expectedType: "char"},
			},
		},
		{
			tableName:   "c_tax",
			displayName: "C_Tax",
			category:    "Standard Master",
			description: "VAT / Tax rate configuration for PO lines",
			erdCol:      2,
			erdRow:      2,
			columns: []poColSpec{
				{name: "c_tax_id", displayName: "C_Tax_ID", expectedType: "numeric", isPK: true},
				{name: "name", displayName: "Name", expectedType: "varchar"},
				{name: "rate", displayName: "Rate", expectedType: "numeric"},
			},
		},
		{
			tableName:   "m_product",
			displayName: "M_Product",
			category:    "Standard Master",
			description: "Product catalog for PO line items",
			erdCol:      2,
			erdRow:      3,
			columns: []poColSpec{
				{name: "m_product_id", displayName: "M_Product_ID", expectedType: "numeric", isPK: true},
				{name: "value", displayName: "Value", expectedType: "varchar"},
				{name: "name", displayName: "Name", expectedType: "varchar"},
				{name: "c_uom_id", displayName: "C_UOM_ID", expectedType: "numeric"},
			},
		},
		{
			tableName:   "ad_wf_process",
			displayName: "AD_WF_Process",
			category:    "Workflow",
			description: "Standard iDempiere Process_Order workflow for PO approval & PDF signatures",
			erdCol:      1,
			erdRow:      2,
			columns: []poColSpec{
				{name: "ad_wf_process_id", displayName: "AD_WF_Process_ID", expectedType: "numeric", isPK: true},
				{name: "ad_table_id", displayName: "AD_Table_ID", expectedType: "numeric"},
				{name: "record_id", displayName: "Record_ID", expectedType: "numeric"},
				{name: "wfstate", displayName: "WFState", expectedType: "char"},
			},
		},
	}
}

func poERDEdges() []ERDEdgeDTO {
	return []ERDEdgeDTO{
		{From: "c_orderline", To: "c_order", FromColumn: "c_order_id", Cardinality: "N:1"},
		{From: "c_order", To: "c_costcenter", FromColumn: "c_costcenter_id", Cardinality: "N:1", IsCustom: true},
		{From: "c_order", To: "c_bpartner", FromColumn: "c_bpartner_id", Cardinality: "N:1"},
		{From: "c_order", To: "c_paymentterm", FromColumn: "c_paymentterm_id", Cardinality: "N:1"},
		{From: "c_order", To: "m_warehouse", FromColumn: "m_warehouse_id", Cardinality: "N:1"},
		{From: "c_order", To: "m_pricelist", FromColumn: "m_pricelist_id", Cardinality: "N:1"},
		{From: "c_orderline", To: "c_tax", FromColumn: "c_tax_id", Cardinality: "N:1"},
		{From: "c_orderline", To: "m_product", FromColumn: "m_product_id", Cardinality: "N:1"},
		{From: "ad_wf_process", To: "c_order", FromColumn: "record_id", Cardinality: "N:1"},
	}
}

// CheckPOReadiness performs strictly read-only SELECT checks on PostgreSQL & iDempiere Dictionary.
func (s *Service) CheckPOReadiness(clientID int) (*POReadinessReport, error) {
	specs := poRequiredSpecs()
	tableNames := make([]string, 0, len(specs))
	for _, sp := range specs {
		tableNames = append(tableNames, sp.tableName)
	}

	type dbColRow struct {
		TableName  string `gorm:"column:table_name"`
		ColumnName string `gorm:"column:column_name"`
		DataType   string `gorm:"column:data_type"`
	}
	var dbCols []dbColRow
	_ = s.db.DB.Raw(`
		SELECT LOWER(table_name) AS table_name, LOWER(column_name) AS column_name, data_type
		FROM information_schema.columns
		WHERE table_schema = 'adempiere' AND LOWER(table_name) IN ?
	`, tableNames).Scan(&dbCols).Error

	dbTableSet := make(map[string]bool)
	dbColMap := make(map[string]string)
	for _, r := range dbCols {
		dbTableSet[r.TableName] = true
		dbColMap[r.TableName+"."+r.ColumnName] = r.DataType
	}

	type dictTableRow struct {
		TableName string `gorm:"column:tablename"`
	}
	var dictTables []dictTableRow
	_ = s.db.DB.Raw(`
		SELECT LOWER(tablename) AS tablename
		FROM ad_table
		WHERE isactive = 'Y' AND LOWER(tablename) IN ?
	`, tableNames).Scan(&dictTables).Error

	dictTableSet := make(map[string]bool)
	for _, dt := range dictTables {
		dictTableSet[dt.TableName] = true
	}

	type dictColRow struct {
		TableName  string `gorm:"column:tablename"`
		ColumnName string `gorm:"column:columnname"`
	}
	var dictCols []dictColRow
	_ = s.db.DB.Raw(`
		SELECT LOWER(t.tablename) AS tablename, LOWER(c.columnname) AS columnname
		FROM ad_column c
		JOIN ad_table t ON t.ad_table_id = c.ad_table_id
		WHERE c.isactive = 'Y' AND LOWER(t.tablename) IN ?
	`, tableNames).Scan(&dictCols).Error

	dictColSet := make(map[string]bool)
	for _, dc := range dictCols {
		dictColSet[dc.TableName+"."+dc.ColumnName] = true
	}

	report := &POReadinessReport{
		Module:    "Purchase Order (/purchase-orders)",
		CheckedAt: time.Now(),
		Tables:    make([]TableCheckDTO, 0, len(specs)),
		Configs:   make([]ConfigCheckDTO, 0),
		ERD: ERDDiagramDTO{
			Nodes: make([]ERDNodeDTO, 0, len(specs)),
			Edges: poERDEdges(),
		},
	}

	for _, sp := range specs {
		existsDB := dbTableSet[sp.tableName]
		existsDict := dictTableSet[sp.tableName]

		tDTO := TableCheckDTO{
			TableName:    sp.tableName,
			DisplayName:  sp.displayName,
			Category:     sp.category,
			Description:  sp.description,
			IsCustom:     sp.isCustom,
			ExistsInDB:   existsDB,
			ExistsInDict: existsDict,
			Columns:      make([]ColumnCheckDTO, 0, len(sp.columns)),
		}

		missingInTable := 0
		for _, cs := range sp.columns {
			key := sp.tableName + "." + cs.name
			actualType, colDB := dbColMap[key]
			colDict := dictColSet[key]
			colStatus := "READY"
			if !colDB && !colDict {
				colStatus = "MISSING"
				missingInTable++
			} else if !colDB {
				colStatus = "MISSING_DB"
				missingInTable++
			} else if !colDict {
				colStatus = "MISSING_DICT"
				missingInTable++
			}

			report.Summary.TotalColumns++
			if colStatus == "READY" {
				report.Summary.ReadyColumns++
			} else {
				report.Summary.MissingColumns++
				if cs.isCustom && !sp.isCustom {
					report.Summary.SyncableMissing++
				}
			}

			tDTO.Columns = append(tDTO.Columns, ColumnCheckDTO{
				ColumnName:   cs.name,
				DisplayName:  cs.displayName,
				ExpectedType: cs.expectedType,
				ActualType:   actualType,
				IsCustom:     cs.isCustom,
				IsPK:         cs.isPK,
				FKTarget:     cs.fkTarget,
				ExistsInDB:   colDB,
				ExistsInDict: colDict,
				Status:       colStatus,
			})
		}

		report.Summary.TotalTables++
		if !existsDB {
			tDTO.Status = "MISSING_TABLE"
			report.Summary.MissingTables++
			if sp.isCustom {
				report.Summary.SyncableMissing++
			}
		} else if missingInTable > 0 {
			tDTO.Status = "MISSING_COLUMNS"
			report.Summary.MissingTables++
		} else {
			tDTO.Status = "READY"
			report.Summary.ReadyTables++
		}

		report.Tables = append(report.Tables, tDTO)
		report.ERD.Nodes = append(report.ERD.Nodes, ERDNodeDTO{
			ID:          sp.tableName,
			TableName:   sp.tableName,
			DisplayName: sp.displayName,
			Category:    sp.category,
			Status:      tDTO.Status,
			IsCustom:    sp.isCustom,
			Col:         sp.erdCol,
			Row:         sp.erdRow,
		})
	}

	report.Configs = s.checkPOConfigs(clientID, dbTableSet)
	for _, cfg := range report.Configs {
		report.Summary.TotalConfigs++
		if cfg.Status == "READY" {
			report.Summary.ReadyConfigs++
		} else {
			report.Summary.MissingConfigs++
		}
	}

	totalChecks := report.Summary.TotalColumns + report.Summary.TotalConfigs
	readyChecks := report.Summary.ReadyColumns + report.Summary.ReadyConfigs
	if totalChecks > 0 {
		report.ReadinessScore = (readyChecks * 100) / totalChecks
	}
	if report.Summary.MissingTables == 0 && report.Summary.MissingColumns == 0 && report.Summary.MissingConfigs == 0 {
		report.OverallStatus = "READY"
	} else if report.ReadinessScore >= 60 {
		report.OverallStatus = "PARTIAL"
	} else {
		report.OverallStatus = "NOT_READY"
	}

	return report, nil
}

func (s *Service) checkPOConfigs(clientID int, dbTableSet map[string]bool) []ConfigCheckDTO {
	out := make([]ConfigCheckDTO, 0, 7)

	var docTypeCnt int64
	_ = s.db.DB.Raw(`SELECT COUNT(1) FROM c_doctype WHERE isactive = 'Y' AND docbasetype = 'POO' AND (? = 0 OR ad_client_id = ?)`, clientID, clientID).Scan(&docTypeCnt)
	out = append(out, buildPOConfigCheck(
		"doctype_poo",
		"Purchase Order Document Type (POO)",
		"Document Setup",
		docTypeCnt,
		fmt.Sprintf("%d active POO document type(s) found", docTypeCnt),
		"Create an active C_DocType with DocBaseType = 'POO' in iDempiere.",
	))

	var wfCnt int64
	_ = s.db.DB.Raw(`SELECT COUNT(1) FROM ad_workflow WHERE isactive = 'Y' AND LOWER(value) LIKE '%order%'`).Scan(&wfCnt)
	out = append(out, buildPOConfigCheck(
		"workflow_po",
		"Order Approval Workflow (Process_Order)",
		"Workflow",
		wfCnt,
		fmt.Sprintf("%d active order workflow(s) found", wfCnt),
		"Ensure standard Process_Order workflow is active in iDempiere.",
	))

	var whCnt int64
	_ = s.db.DB.Raw(`SELECT COUNT(1) FROM m_warehouse WHERE isactive = 'Y' AND (? = 0 OR ad_client_id = ?)`, clientID, clientID).Scan(&whCnt)
	out = append(out, buildPOConfigCheck(
		"warehouses",
		"Active Warehouses (M_Warehouse)",
		"Master Data",
		whCnt,
		fmt.Sprintf("%d active warehouse(s) available", whCnt),
		"Create at least one active Warehouse in iDempiere.",
	))

	var plCnt int64
	_ = s.db.DB.Raw(`SELECT COUNT(1) FROM m_pricelist WHERE isactive = 'Y' AND issopricelist = 'N' AND (? = 0 OR ad_client_id = ?)`, clientID, clientID).Scan(&plCnt)
	out = append(out, buildPOConfigCheck(
		"purchase_pricelist",
		"Purchase Price Lists (M_PriceList)",
		"Master Data",
		plCnt,
		fmt.Sprintf("%d active purchase price list(s) available", plCnt),
		"Create at least one active Purchase Price List (IsSOPriceList = 'N').",
	))

	var ptCnt int64
	_ = s.db.DB.Raw(`SELECT COUNT(1) FROM c_paymentterm WHERE isactive = 'Y' AND (? = 0 OR ad_client_id = ?)`, clientID, clientID).Scan(&ptCnt)
	out = append(out, buildPOConfigCheck(
		"payment_terms",
		"Payment Terms (C_PaymentTerm)",
		"Master Data",
		ptCnt,
		fmt.Sprintf("%d active payment term(s) available", ptCnt),
		"Create at least one active Payment Term in iDempiere.",
	))

	var taxCnt int64
	_ = s.db.DB.Raw(`SELECT COUNT(1) FROM c_tax WHERE isactive = 'Y' AND (? = 0 OR ad_client_id = ?)`, clientID, clientID).Scan(&taxCnt)
	out = append(out, buildPOConfigCheck(
		"taxes",
		"Tax Rates (C_Tax)",
		"Master Data",
		taxCnt,
		fmt.Sprintf("%d active tax rate(s) available", taxCnt),
		"Create active Tax Rates in iDempiere.",
	))

	if dbTableSet["c_costcenter"] {
		var ccCnt int64
		_ = s.db.DB.Raw(`SELECT COUNT(1) FROM c_costcenter WHERE isactive = 'Y' AND (? = 0 OR ad_client_id = ?)`, clientID, clientID).Scan(&ccCnt)
		out = append(out, buildPOConfigCheck(
			"cost_centers",
			"Cost Centers (C_CostCenter)",
			"Custom Master",
			ccCnt,
			fmt.Sprintf("%d active cost center(s) available", ccCnt),
			"Populate active records in C_CostCenter window.",
		))
	} else {
		out = append(out, ConfigCheckDTO{
			Key:         "cost_centers",
			Name:        "Cost Centers (C_CostCenter)",
			Category:    "Custom Master",
			Status:      "MISSING",
			RecordCount: 0,
			Detail:      "Table c_costcenter does not exist in iDempiere database yet.",
			Remediation: "Use Sync Schema / 2Pack to install C_CostCenter via iDempiere Pack In.",
		})
	}

	return out
}

func buildPOConfigCheck(key, name, category string, count int64, readyDetail, remediation string) ConfigCheckDTO {
	if count > 0 {
		return ConfigCheckDTO{
			Key:         key,
			Name:        name,
			Category:    category,
			Status:      "READY",
			RecordCount: count,
			Detail:      readyDetail,
		}
	}
	return ConfigCheckDTO{
		Key:         key,
		Name:        name,
		Category:    category,
		Status:      "MISSING",
		RecordCount: 0,
		Detail:      "No active records found for current tenant.",
		Remediation: remediation,
	}
}

// SyncPOMissingSchema attempts iDempiere-native REST synchronization (zero direct PostgreSQL DDL).
func (s *Service) SyncPOMissingSchema(token string, clientID int) (*POSyncResultDTO, error) {
	report, err := s.CheckPOReadiness(clientID)
	if err != nil {
		return nil, err
	}

	result := &POSyncResultDTO{
		Success:        true,
		Mode:           "ALREADY_READY",
		Items:          make([]POSyncItemDTO, 0),
		PackInEndpoint: "/api/v1/orders/readiness/sync-2pack",
	}

	if report.Summary.MissingTables == 0 && report.Summary.MissingColumns == 0 {
		result.Message = "All required tables and columns for /purchase-orders are already present and synchronized in iDempiere."
		return result, nil
	}

	syncedCount := 0
	packInNeeded := 0

	for _, tbl := range report.Tables {
		if !tbl.ExistsInDB {
			packInNeeded++
			result.Items = append(result.Items, POSyncItemDTO{
				TargetType: "TABLE",
				TableName:  tbl.DisplayName,
				Status:     "NEEDS_PACKIN",
				Detail:     "Missing table in iDempiere. Included in generated 2Pack ZIP for safe Pack In installation.",
			})
			continue
		}
		for _, col := range tbl.Columns {
			if col.Status == "READY" {
				continue
			}
			if token != "" && !col.ExistsInDict && col.IsCustom && s.idempiereClient != nil {
				var adTableID int
				_ = s.db.DB.Raw(`SELECT ad_table_id FROM ad_table WHERE LOWER(tablename) = ? LIMIT 1`, tbl.TableName).Scan(&adTableID)
				if adTableID > 0 {
					refID := 19
					fieldLen := 10
					if col.ExpectedType == "char" {
						refID = 20
						fieldLen = 1
					}
					_, restErr := s.idempiereClient.PostModel(token, "ad_column", map[string]interface{}{
						"AD_Table_ID":     adTableID,
						"ColumnName":      col.DisplayName,
						"Name":            col.DisplayName,
						"AD_Reference_ID": refID,
						"FieldLength":     fieldLen,
						"EntityType":      "U",
						"IsActive":        true,
					})
					if restErr == nil {
						syncedCount++
						result.Items = append(result.Items, POSyncItemDTO{
							TargetType: "COLUMN",
							TableName:  tbl.DisplayName,
							ColumnName: col.DisplayName,
							Status:     "SYNCED",
							Detail:     "Registered in AD_Column via iDempiere REST API.",
						})
						continue
					}
				}
			}

			packInNeeded++
			result.Items = append(result.Items, POSyncItemDTO{
				TargetType: "COLUMN",
				TableName:  tbl.DisplayName,
				ColumnName: col.DisplayName,
				Status:     "NEEDS_PACKIN",
				Detail:     fmt.Sprintf("Status: %s. Included in generated 2Pack ZIP for safe iDempiere Pack In.", col.Status),
			})
		}
	}

	if packInNeeded == 0 && syncedCount > 0 {
		result.Mode = "REST_SYNC"
		result.Message = fmt.Sprintf("Successfully registered %d missing item(s) via iDempiere REST API.", syncedCount)
	} else {
		result.Mode = "PACKIN_RECOMMENDED"
		result.Message = fmt.Sprintf(
			"Detected %d missing schema item(s). Download the generated iDempiere 2Pack ZIP and import it via Pack In (direct PostgreSQL DDL is disabled for safety).",
			packInNeeded,
		)
	}

	return result, nil
}

// GeneratePOSync2PackZip builds an in-memory iDempiere 2Pack ZIP containing missing custom PO tables/columns.
func (s *Service) GeneratePOSync2PackZip(clientID int) ([]byte, string, error) {
	report, err := s.CheckPOReadiness(clientID)
	if err != nil {
		return nil, "", err
	}

	var xmlBuf bytes.Buffer
	xmlBuf.WriteString(`<?xml version="1.0" encoding="UTF-8"?>` + "\n")
	xmlBuf.WriteString(fmt.Sprintf(
		`<idempiere Name="AdyaGo_PO_Schema_Sync" Version="1.0.0" iDempiereVersion="13" DataBaseVersion="2026-12-07" Description="Auto-generated AdyaGo PO schema sync package (%s)" Author="AdyaGo" AuthorEmail="ict@adyawinsa.com" CreatedDate="%s" UpdatedDate="%s" PackOutVersion="100" Client="0-SYSTEM-System">`+"\n",
		report.OverallStatus,
		time.Now().UTC().Format("2006-01-02 15:04:05"),
		time.Now().UTC().Format("2006-01-02 15:04:05"),
	))

	escape := func(v string) string {
		var b bytes.Buffer
		_ = xml.EscapeText(&b, []byte(v))
		return b.String()
	}

	specs := poRequiredSpecs()
	specMap := make(map[string]poTableSpec, len(specs))
	for _, sp := range specs {
		specMap[sp.tableName] = sp
	}

	for _, tbl := range report.Tables {
		sp := specMap[tbl.TableName]
		if !tbl.ExistsInDB && tbl.IsCustom {
			xmlBuf.WriteString(`  <AD_Table type="table">` + "\n")
			xmlBuf.WriteString(fmt.Sprintf(`    <TableName>%s</TableName>`+"\n", escape(tbl.DisplayName)))
			xmlBuf.WriteString(fmt.Sprintf(`    <Name>%s</Name>`+"\n", escape(tbl.DisplayName)))
			xmlBuf.WriteString(`    <AccessLevel>3</AccessLevel>` + "\n")
			xmlBuf.WriteString(`    <EntityType>U</EntityType>` + "\n")
			xmlBuf.WriteString(`    <IsActive>Y</IsActive>` + "\n")
			for _, cs := range sp.columns {
				refID := cs.adRefID
				if refID == 0 {
					refID = 10
				}
				fl := cs.fieldLength
				if fl == 0 {
					fl = 60
				}
				xmlBuf.WriteString(`    <AD_Column type="table">` + "\n")
				xmlBuf.WriteString(fmt.Sprintf(`      <ColumnName>%s</ColumnName>`+"\n", escape(cs.displayName)))
				xmlBuf.WriteString(fmt.Sprintf(`      <Name>%s</Name>`+"\n", escape(cs.displayName)))
				xmlBuf.WriteString(fmt.Sprintf(`      <AD_Reference_ID>%d</AD_Reference_ID>`+"\n", refID))
				xmlBuf.WriteString(fmt.Sprintf(`      <FieldLength>%d</FieldLength>`+"\n", fl))
				xmlBuf.WriteString(`      <EntityType>U</EntityType>` + "\n")
				xmlBuf.WriteString(`      <IsActive>Y</IsActive>` + "\n")
				xmlBuf.WriteString(`    </AD_Column>` + "\n")
			}
			xmlBuf.WriteString(`  </AD_Table>` + "\n")
		} else if tbl.Status == "MISSING_COLUMNS" {
			for _, col := range tbl.Columns {
				if col.Status == "READY" || !col.IsCustom {
					continue
				}
				refID := 19
				fl := 10
				if col.ExpectedType == "char" {
					refID = 20
					fl = 1
				}
				xmlBuf.WriteString(`  <AD_Table type="table">` + "\n")
				xmlBuf.WriteString(fmt.Sprintf(`    <TableName>%s</TableName>`+"\n", escape(tbl.DisplayName)))
				xmlBuf.WriteString(`    <AD_Column type="table">` + "\n")
				xmlBuf.WriteString(fmt.Sprintf(`      <ColumnName>%s</ColumnName>`+"\n", escape(col.DisplayName)))
				xmlBuf.WriteString(fmt.Sprintf(`      <Name>%s</Name>`+"\n", escape(col.DisplayName)))
				xmlBuf.WriteString(fmt.Sprintf(`      <AD_Reference_ID>%d</AD_Reference_ID>`+"\n", refID))
				xmlBuf.WriteString(fmt.Sprintf(`      <FieldLength>%d</FieldLength>`+"\n", fl))
				xmlBuf.WriteString(`      <EntityType>U</EntityType>` + "\n")
				xmlBuf.WriteString(`      <IsActive>Y</IsActive>` + "\n")
				xmlBuf.WriteString(`    </AD_Column>` + "\n")
				xmlBuf.WriteString(`  </AD_Table>` + "\n")
			}
		}
	}

	xmlBuf.WriteString(`</idempiere>` + "\n")

	var zipBuf bytes.Buffer
	zw := zip.NewWriter(&zipBuf)
	f, err := zw.Create("dict/PackOut.xml")
	if err != nil {
		return nil, "", err
	}
	if _, err := f.Write(xmlBuf.Bytes()); err != nil {
		return nil, "", err
	}
	if err := zw.Close(); err != nil {
		return nil, "", err
	}

	filename := fmt.Sprintf("AdyaGo_PO_Schema_Sync_%s.zip", time.Now().Format("20060102"))
	return zipBuf.Bytes(), filename, nil
}
