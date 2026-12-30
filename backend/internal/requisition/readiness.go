package requisition

import (
	"archive/zip"
	"bytes"
	"encoding/xml"
	"fmt"
	"time"
)

// PRReadinessReport summarizes live iDempiere schema, dictionary, and configuration readiness for /requisitions.
type PRReadinessReport struct {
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
	Category     string           `json:"category"` // Core Transaction | Custom Master | Standard Master | Workflow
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
	Status       string `json:"status"` // READY | MISSING_DB | MISSING_DICT | MISSING
}

type ConfigCheckDTO struct {
	Key         string `json:"key"`
	Name        string `json:"name"`
	Category    string `json:"category"`
	Status      string `json:"status"` // READY | MISSING | WARNING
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
	Col         int    `json:"col"` // layout column (0..2)
	Row         int    `json:"row"` // layout row
}

type ERDEdgeDTO struct {
	From        string `json:"from"`
	To          string `json:"to"`
	FromColumn  string `json:"from_column"`
	Cardinality string `json:"cardinality"`
	IsCustom    bool   `json:"is_custom"`
}

type PRSyncResultDTO struct {
	Success        bool              `json:"success"`
	Message        string            `json:"message"`
	Mode           string            `json:"mode"` // REST_SYNC | PACKIN_RECOMMENDED | ALREADY_READY
	Items          []PRSyncItemDTO   `json:"items"`
	PackInEndpoint string            `json:"packin_endpoint"`
}

type PRSyncItemDTO struct {
	TargetType string `json:"target_type"` // TABLE | COLUMN
	TableName  string `json:"table_name"`
	ColumnName string `json:"column_name,omitempty"`
	Status     string `json:"status"` // SYNCED | NEEDS_PACKIN | SKIPPED
	Detail     string `json:"detail"`
}

type tableSpec struct {
	tableName   string
	displayName string
	category    string
	description string
	isCustom    bool
	erdCol      int
	erdRow      int
	columns     []colSpec
}

type colSpec struct {
	name         string
	displayName  string
	expectedType string
	adRefID      int // 10=String, 11=Integer, 12=Amount, 15=Date, 19=TableDir, 20=YesNo, 29=Quantity
	fieldLength  int
	isCustom     bool
	isPK         bool
	fkTarget     string
}

func prRequiredSpecs() []tableSpec {
	return []tableSpec{
		{
			tableName:   "m_requisition",
			displayName: "M_Requisition",
			category:    "Core Transaction",
			description: "Purchase Requisition header document",
			erdCol:      1,
			erdRow:      0,
			columns: []colSpec{
				{name: "m_requisition_id", displayName: "M_Requisition_ID", expectedType: "numeric", isPK: true},
				{name: "ad_client_id", displayName: "AD_Client_ID", expectedType: "numeric"},
				{name: "ad_org_id", displayName: "AD_Org_ID", expectedType: "numeric"},
				{name: "c_doctype_id", displayName: "C_DocType_ID", expectedType: "numeric"},
				{name: "ad_user_id", displayName: "AD_User_ID", expectedType: "numeric"},
				{name: "documentno", displayName: "DocumentNo", expectedType: "varchar"},
				{name: "datedoc", displayName: "DateDoc", expectedType: "timestamp"},
				{name: "daterequired", displayName: "DateRequired", expectedType: "timestamp"},
				{name: "docstatus", displayName: "DocStatus", expectedType: "char"},
				{name: "isactive", displayName: "IsActive", expectedType: "char"},
				{name: "processed", displayName: "Processed", expectedType: "char"},
				{name: "created", displayName: "Created", expectedType: "timestamp"},
				{name: "createdby", displayName: "CreatedBy", expectedType: "numeric"},
				{name: "m_warehouse_id", displayName: "M_Warehouse_ID", expectedType: "numeric", fkTarget: "m_warehouse"},
				{name: "m_pricelist_id", displayName: "M_PriceList_ID", expectedType: "numeric", fkTarget: "m_pricelist"},
				{name: "priorityrule", displayName: "PriorityRule", expectedType: "char"},
				{name: "totallines", displayName: "TotalLines", expectedType: "numeric"},
				{name: "description", displayName: "Description", expectedType: "varchar"},
				{name: "c_costcenter_id", displayName: "C_CostCenter_ID", expectedType: "numeric", adRefID: 19, fieldLength: 10, isCustom: true, fkTarget: "c_costcenter"},
				{name: "c_department_id", displayName: "C_Department_ID", expectedType: "numeric", adRefID: 19, fieldLength: 10, isCustom: true, fkTarget: "c_department"},
				{name: "c_bpartner_id", displayName: "C_BPartner_ID", expectedType: "numeric", adRefID: 19, fieldLength: 10, isCustom: true, fkTarget: "c_bpartner"},
				{name: "c_period_id", displayName: "C_Period_ID", expectedType: "numeric", adRefID: 19, fieldLength: 10, isCustom: true, fkTarget: "c_period"},
			},
		},
		{
			tableName:   "m_requisitionline",
			displayName: "M_RequisitionLine",
			category:    "Core Transaction",
			description: "Purchase Requisition line items",
			erdCol:      1,
			erdRow:      1,
			columns: []colSpec{
				{name: "m_requisitionline_id", displayName: "M_RequisitionLine_ID", expectedType: "numeric", isPK: true},
				{name: "m_requisition_id", displayName: "M_Requisition_ID", expectedType: "numeric", fkTarget: "m_requisition"},
				{name: "line", displayName: "Line", expectedType: "numeric"},
				{name: "m_product_id", displayName: "M_Product_ID", expectedType: "numeric", fkTarget: "m_product"},
				{name: "c_charge_id", displayName: "C_Charge_ID", expectedType: "numeric"},
				{name: "c_uom_id", displayName: "C_UOM_ID", expectedType: "numeric"},
				{name: "c_orderline_id", displayName: "C_OrderLine_ID", expectedType: "numeric"},
				{name: "daterequired", displayName: "DateRequired", expectedType: "timestamp"},
				{name: "isactive", displayName: "IsActive", expectedType: "char"},
				{name: "qty", displayName: "Qty", expectedType: "numeric"},
				{name: "priceactual", displayName: "PriceActual", expectedType: "numeric"},
				{name: "linenetamt", displayName: "LineNetAmt", expectedType: "numeric"},
				{name: "description", displayName: "Description", expectedType: "varchar"},
			},
		},
		{
			tableName:   "c_costcenter",
			displayName: "C_CostCenter",
			category:    "Custom Master",
			description: "Cost Center master table required by AdyaGo PR header",
			isCustom:    true,
			erdCol:      0,
			erdRow:      0,
			columns: []colSpec{
				{name: "c_costcenter_id", displayName: "C_CostCenter_ID", expectedType: "numeric", adRefID: 13, fieldLength: 10, isCustom: true, isPK: true},
				{name: "ad_client_id", displayName: "AD_Client_ID", expectedType: "numeric", adRefID: 19, fieldLength: 10, isCustom: true},
				{name: "ad_org_id", displayName: "AD_Org_ID", expectedType: "numeric", adRefID: 19, fieldLength: 10, isCustom: true},
				{name: "isactive", displayName: "IsActive", expectedType: "char", adRefID: 20, fieldLength: 1, isCustom: true},
				{name: "value", displayName: "Value", expectedType: "varchar", adRefID: 10, fieldLength: 40, isCustom: true},
				{name: "name", displayName: "Name", expectedType: "varchar", adRefID: 10, fieldLength: 120, isCustom: true},
			},
		},
		{
			tableName:   "c_department",
			displayName: "C_Department",
			category:    "Custom Master",
			description: "Department master table required by AdyaGo PR header",
			isCustom:    true,
			erdCol:      0,
			erdRow:      1,
			columns: []colSpec{
				{name: "c_department_id", displayName: "C_Department_ID", expectedType: "numeric", adRefID: 13, fieldLength: 10, isCustom: true, isPK: true},
				{name: "ad_client_id", displayName: "AD_Client_ID", expectedType: "numeric", adRefID: 19, fieldLength: 10, isCustom: true},
				{name: "ad_org_id", displayName: "AD_Org_ID", expectedType: "numeric", adRefID: 19, fieldLength: 10, isCustom: true},
				{name: "isactive", displayName: "IsActive", expectedType: "char", adRefID: 20, fieldLength: 1, isCustom: true},
				{name: "value", displayName: "Value", expectedType: "varchar", adRefID: 10, fieldLength: 40, isCustom: true},
				{name: "name", displayName: "Name", expectedType: "varchar", adRefID: 10, fieldLength: 120, isCustom: true},
			},
		},
		{
			tableName:   "m_warehouse",
			displayName: "M_Warehouse",
			category:    "Standard Master",
			description: "Target warehouse for requisition delivery",
			erdCol:      2,
			erdRow:      0,
			columns: []colSpec{
				{name: "m_warehouse_id", displayName: "M_Warehouse_ID", expectedType: "numeric", isPK: true},
				{name: "name", displayName: "Name", expectedType: "varchar"},
				{name: "ad_org_id", displayName: "AD_Org_ID", expectedType: "numeric"},
			},
		},
		{
			tableName:   "m_pricelist",
			displayName: "M_PriceList",
			category:    "Standard Master",
			description: "Purchase price list & precision configuration",
			erdCol:      2,
			erdRow:      1,
			columns: []colSpec{
				{name: "m_pricelist_id", displayName: "M_PriceList_ID", expectedType: "numeric", isPK: true},
				{name: "name", displayName: "Name", expectedType: "varchar"},
				{name: "priceprecision", displayName: "PricePrecision", expectedType: "numeric"},
				{name: "issopricelist", displayName: "IsSOPriceList", expectedType: "char"},
			},
		},
		{
			tableName:   "m_product",
			displayName: "M_Product",
			category:    "Standard Master",
			description: "Product catalog for PR line item selection",
			erdCol:      2,
			erdRow:      2,
			columns: []colSpec{
				{name: "m_product_id", displayName: "M_Product_ID", expectedType: "numeric", isPK: true},
				{name: "value", displayName: "Value", expectedType: "varchar"},
				{name: "name", displayName: "Name", expectedType: "varchar"},
				{name: "c_uom_id", displayName: "C_UOM_ID", expectedType: "numeric"},
			},
		},
		{
			tableName:   "c_bpartner",
			displayName: "C_BPartner",
			category:    "Standard Master",
			description: "Customer / Business Partner reference on PR",
			erdCol:      0,
			erdRow:      2,
			columns: []colSpec{
				{name: "c_bpartner_id", displayName: "C_BPartner_ID", expectedType: "numeric", isPK: true},
				{name: "name", displayName: "Name", expectedType: "varchar"},
				{name: "isactive", displayName: "IsActive", expectedType: "char"},
			},
		},
		{
			tableName:   "c_period",
			displayName: "C_Period",
			category:    "Standard Master",
			description: "Accounting period linked to PR header",
			erdCol:      1,
			erdRow:      2,
			columns: []colSpec{
				{name: "c_period_id", displayName: "C_Period_ID", expectedType: "numeric", isPK: true},
				{name: "name", displayName: "Name", expectedType: "varchar"},
				{name: "startdate", displayName: "StartDate", expectedType: "timestamp"},
			},
		},
		{
			tableName:   "ad_wf_process",
			displayName: "AD_WF_Process",
			category:    "Workflow",
			description: "Standard iDempiere workflow execution for PR approval & PDF signatures",
			erdCol:      1,
			erdRow:      3,
			columns: []colSpec{
				{name: "ad_wf_process_id", displayName: "AD_WF_Process_ID", expectedType: "numeric", isPK: true},
				{name: "ad_table_id", displayName: "AD_Table_ID", expectedType: "numeric"},
				{name: "record_id", displayName: "Record_ID", expectedType: "numeric"},
				{name: "wfstate", displayName: "WFState", expectedType: "char"},
			},
		},
	}
}

func prERDEdges() []ERDEdgeDTO {
	return []ERDEdgeDTO{
		{From: "m_requisitionline", To: "m_requisition", FromColumn: "m_requisition_id", Cardinality: "N:1"},
		{From: "m_requisition", To: "c_costcenter", FromColumn: "c_costcenter_id", Cardinality: "N:1", IsCustom: true},
		{From: "m_requisition", To: "c_department", FromColumn: "c_department_id", Cardinality: "N:1", IsCustom: true},
		{From: "m_requisition", To: "c_bpartner", FromColumn: "c_bpartner_id", Cardinality: "N:1", IsCustom: true},
		{From: "m_requisition", To: "c_period", FromColumn: "c_period_id", Cardinality: "N:1", IsCustom: true},
		{From: "m_requisition", To: "m_warehouse", FromColumn: "m_warehouse_id", Cardinality: "N:1"},
		{From: "m_requisition", To: "m_pricelist", FromColumn: "m_pricelist_id", Cardinality: "N:1"},
		{From: "m_requisitionline", To: "m_product", FromColumn: "m_product_id", Cardinality: "N:1"},
		{From: "ad_wf_process", To: "m_requisition", FromColumn: "record_id", Cardinality: "N:1"},
	}
}

// CheckPRReadiness performs strictly read-only SELECT checks on PostgreSQL & iDempiere Dictionary.
func (s *Service) CheckPRReadiness(clientID int) (*PRReadinessReport, error) {
	specs := prRequiredSpecs()
	tableNames := make([]string, 0, len(specs))
	for _, sp := range specs {
		tableNames = append(tableNames, sp.tableName)
	}

	// 1. Read existing tables & columns from information_schema (strictly SELECT)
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
	dbColMap := make(map[string]string) // "table.col" -> data_type
	for _, r := range dbCols {
		dbTableSet[r.TableName] = true
		dbColMap[r.TableName+"."+r.ColumnName] = r.DataType
	}

	// 2. Read iDempiere Application Dictionary (AD_Table & AD_Column)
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

	// 3. Evaluate tables, columns & build ERD nodes
	report := &PRReadinessReport{
		Module:    "Purchase Requisition (/requisitions)",
		CheckedAt: time.Now(),
		Tables:    make([]TableCheckDTO, 0, len(specs)),
		Configs:   make([]ConfigCheckDTO, 0),
		ERD: ERDDiagramDTO{
			Nodes: make([]ERDNodeDTO, 0, len(specs)),
			Edges: prERDEdges(),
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

	// 4. Evaluate iDempiere module configurations (strictly read-only SELECT)
	report.Configs = s.checkPRConfigs(clientID, dbTableSet)
	for _, cfg := range report.Configs {
		report.Summary.TotalConfigs++
		if cfg.Status == "READY" {
			report.Summary.ReadyConfigs++
		} else {
			report.Summary.MissingConfigs++
		}
	}

	// 5. Overall score & status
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

func (s *Service) checkPRConfigs(clientID int, dbTableSet map[string]bool) []ConfigCheckDTO {
	out := make([]ConfigCheckDTO, 0, 6)

	// 1. C_DocType (POR - Purchase Requisition)
	var docTypeCnt int64
	_ = s.db.DB.Raw(`SELECT COUNT(1) FROM c_doctype WHERE isactive = 'Y' AND docbasetype = 'POR' AND (? = 0 OR ad_client_id = ?)`, clientID, clientID).Scan(&docTypeCnt)
	out = append(out, buildConfigCheck(
		"doctype_por",
		"Purchase Requisition Document Type (POR)",
		"Document Setup",
		docTypeCnt,
		fmt.Sprintf("%d active POR document type(s) found", docTypeCnt),
		"Create an active C_DocType with DocBaseType = 'POR' in iDempiere Document Type window.",
	))

	// 2. Process_Requisition Workflow
	var wfCnt int64
	_ = s.db.DB.Raw(`SELECT COUNT(1) FROM ad_workflow WHERE isactive = 'Y' AND LOWER(value) LIKE '%requisition%'`).Scan(&wfCnt)
	out = append(out, buildConfigCheck(
		"workflow_pr",
		"Requisition Approval Workflow (Process_Requisition)",
		"Workflow",
		wfCnt,
		fmt.Sprintf("%d active requisition workflow(s) found", wfCnt),
		"Ensure standard Process_Requisition workflow is active in iDempiere Workflow window.",
	))

	// 3. Active Warehouses
	var whCnt int64
	_ = s.db.DB.Raw(`SELECT COUNT(1) FROM m_warehouse WHERE isactive = 'Y' AND (? = 0 OR ad_client_id = ?)`, clientID, clientID).Scan(&whCnt)
	out = append(out, buildConfigCheck(
		"warehouses",
		"Active Warehouses (M_Warehouse)",
		"Master Data",
		whCnt,
		fmt.Sprintf("%d active warehouse(s) available", whCnt),
		"Create at least one active Warehouse in iDempiere for this tenant.",
	))

	// 4. Active Purchase Price Lists
	var plCnt int64
	_ = s.db.DB.Raw(`SELECT COUNT(1) FROM m_pricelist WHERE isactive = 'Y' AND issopricelist = 'N' AND (? = 0 OR ad_client_id = ?)`, clientID, clientID).Scan(&plCnt)
	out = append(out, buildConfigCheck(
		"purchase_pricelist",
		"Purchase Price Lists (M_PriceList)",
		"Master Data",
		plCnt,
		fmt.Sprintf("%d active purchase price list(s) available", plCnt),
		"Create at least one active Purchase Price List (IsSOPriceList = 'N') in iDempiere.",
	))

	// 5. Active Cost Centers (guarded by table existence)
	if dbTableSet["c_costcenter"] {
		var ccCnt int64
		_ = s.db.DB.Raw(`SELECT COUNT(1) FROM c_costcenter WHERE isactive = 'Y' AND (? = 0 OR ad_client_id = ?)`, clientID, clientID).Scan(&ccCnt)
		out = append(out, buildConfigCheck(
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
			Remediation: "Use Synchronize / Download 2Pack ZIP to install C_CostCenter via iDempiere Pack In.",
		})
	}

	// 6. Active Departments (guarded by table existence)
	if dbTableSet["c_department"] {
		var deptCnt int64
		_ = s.db.DB.Raw(`SELECT COUNT(1) FROM c_department WHERE isactive = 'Y' AND (? = 0 OR ad_client_id = ?)`, clientID, clientID).Scan(&deptCnt)
		out = append(out, buildConfigCheck(
			"departments",
			"Departments (C_Department)",
			"Custom Master",
			deptCnt,
			fmt.Sprintf("%d active department(s) available", deptCnt),
			"Populate active records in C_Department window.",
		))
	} else {
		out = append(out, ConfigCheckDTO{
			Key:         "departments",
			Name:        "Departments (C_Department)",
			Category:    "Custom Master",
			Status:      "MISSING",
			RecordCount: 0,
			Detail:      "Table c_department does not exist in iDempiere database yet.",
			Remediation: "Use Synchronize / Download 2Pack ZIP to install C_Department via iDempiere Pack In.",
		})
	}

	return out
}

func buildConfigCheck(key, name, category string, count int64, readyDetail, remediation string) ConfigCheckDTO {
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

// SyncPRMissingSchema attempts iDempiere-native REST synchronization (zero direct PostgreSQL DDL)
// and provides a 2Pack ZIP download endpoint for any items requiring System Pack In.
func (s *Service) SyncPRMissingSchema(token string, clientID int) (*PRSyncResultDTO, error) {
	report, err := s.CheckPRReadiness(clientID)
	if err != nil {
		return nil, err
	}

	result := &PRSyncResultDTO{
		Success:        true,
		Mode:           "ALREADY_READY",
		Items:          make([]PRSyncItemDTO, 0),
		PackInEndpoint: "/api/v1/requisitions/readiness/sync-2pack",
	}

	if report.Summary.MissingTables == 0 && report.Summary.MissingColumns == 0 {
		result.Message = "All required tables and columns for /requisitions are already present and synchronized in iDempiere."
		return result, nil
	}

	// Collect missing custom tables & columns; never execute direct PostgreSQL DDL.
	syncedCount := 0
	packInNeeded := 0

	for _, tbl := range report.Tables {
		if !tbl.ExistsInDB {
			packInNeeded++
			result.Items = append(result.Items, PRSyncItemDTO{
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
			// Try registering missing dictionary column via iDempiere REST if token has System privileges
			if token != "" && !col.ExistsInDict && col.IsCustom && s.idempiereClient != nil {
				var adTableID int
				_ = s.db.DB.Raw(`SELECT ad_table_id FROM ad_table WHERE LOWER(tablename) = ? LIMIT 1`, tbl.TableName).Scan(&adTableID)
				if adTableID > 0 {
					_, restErr := s.idempiereClient.PostModel(token, "ad_column", map[string]interface{}{
						"AD_Table_ID":     adTableID,
						"ColumnName":      col.DisplayName,
						"Name":            col.DisplayName,
						"AD_Reference_ID": 19,
						"FieldLength":     10,
						"EntityType":      "U",
						"IsActive":        true,
					})
					if restErr == nil {
						syncedCount++
						result.Items = append(result.Items, PRSyncItemDTO{
							TargetType: "COLUMN",
							TableName:  tbl.DisplayName,
							ColumnName: col.DisplayName,
							Status:     "SYNCED",
							Detail:     "Registered in AD_Column via iDempiere REST API. Run Synchronize Column in iDempiere if DB column is still pending.",
						})
						continue
					}
				}
			}

			packInNeeded++
			result.Items = append(result.Items, PRSyncItemDTO{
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

// GeneratePRSync2PackZip builds a valid in-memory iDempiere 2Pack ZIP containing missing custom tables/columns.
func (s *Service) GeneratePRSync2PackZip(clientID int) ([]byte, string, error) {
	report, err := s.CheckPRReadiness(clientID)
	if err != nil {
		return nil, "", err
	}

	var xmlBuf bytes.Buffer
	xmlBuf.WriteString(`<?xml version="1.0" encoding="UTF-8"?>` + "\n")
	xmlBuf.WriteString(fmt.Sprintf(
		`<idempiere Name="AdyaGo_PR_Schema_Sync" Version="1.0.0" iDempiereVersion="13" DataBaseVersion="2026-12-07" Description="Auto-generated AdyaGo PR schema sync package (%s)" Author="AdyaGo" AuthorEmail="ict@adyawinsa.com" CreatedDate="%s" UpdatedDate="%s" PackOutVersion="100" Client="0-SYSTEM-System">`+"\n",
		report.OverallStatus,
		time.Now().UTC().Format("2006-01-02 15:04:05"),
		time.Now().UTC().Format("2006-01-02 15:04:05"),
	))

	escape := func(v string) string {
		var b bytes.Buffer
		_ = xml.EscapeText(&b, []byte(v))
		return b.String()
	}

	specs := prRequiredSpecs()
	specMap := make(map[string]tableSpec, len(specs))
	for _, sp := range specs {
		specMap[sp.tableName] = sp
	}

	for _, tbl := range report.Tables {
		sp := specMap[tbl.TableName]
		if !tbl.ExistsInDB && tbl.IsCustom {
			xmlBuf.WriteString(fmt.Sprintf(`  <AD_Table type="table">`+"\n"))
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
				xmlBuf.WriteString(`  <AD_Table type="table">` + "\n")
				xmlBuf.WriteString(fmt.Sprintf(`    <TableName>%s</TableName>`+"\n", escape(tbl.DisplayName)))
				xmlBuf.WriteString(`    <AD_Column type="table">` + "\n")
				xmlBuf.WriteString(fmt.Sprintf(`      <ColumnName>%s</ColumnName>`+"\n", escape(col.DisplayName)))
				xmlBuf.WriteString(fmt.Sprintf(`      <Name>%s</Name>`+"\n", escape(col.DisplayName)))
				xmlBuf.WriteString(`      <AD_Reference_ID>19</AD_Reference_ID>` + "\n")
				xmlBuf.WriteString(`      <FieldLength>10</FieldLength>` + "\n")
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

	filename := fmt.Sprintf("AdyaGo_PR_Schema_Sync_%s.zip", time.Now().Format("20060102"))
	return zipBuf.Bytes(), filename, nil
}
