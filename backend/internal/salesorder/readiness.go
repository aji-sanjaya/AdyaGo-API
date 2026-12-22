package salesorder

import (
	"fmt"
	"math"
	"strings"
)

type ReadinessSummary struct {
	TotalTables  int `json:"total_tables"`
	ReadyTables  int `json:"ready_tables"`
	TotalColumns int `json:"total_columns"`
	ReadyColumns int `json:"ready_columns"`
	TotalConfigs int `json:"total_configs"`
	ReadyConfigs int `json:"ready_configs"`
}

type ReadinessColumnCheck struct {
	ColumnName string `json:"column_name"`
	DataType   string `json:"data_type"`
	Exists     bool   `json:"exists"`
	Status     string `json:"status"`
	Required   bool   `json:"required"`
	IsPK       bool   `json:"is_pk"`
	FKTarget   string `json:"fk_target,omitempty"`
	IsCustom   bool   `json:"is_custom"`
	Note       string `json:"note"`
}

type ReadinessTableCheck struct {
	TableName    string                 `json:"table_name"`
	DisplayName  string                 `json:"display_name"`
	Category     string                 `json:"category"`
	Description  string                 `json:"description"`
	Exists       bool                   `json:"exists"`
	ExistsInDB   bool                   `json:"exists_in_db"`
	ExistsInDict bool                   `json:"exists_in_dict"`
	Status       string                 `json:"status"`
	IsCustom     bool                   `json:"is_custom"`
	ColumnCount  int                    `json:"column_count"`
	Columns      []ReadinessColumnCheck `json:"columns"`
}

type ReadinessConfigCheck struct {
	Key    string `json:"key"`
	Label  string `json:"label"`
	Status string `json:"status"`
	Detail string `json:"detail"`
}

type ReadinessERDEdge struct {
	From        string `json:"from"`
	To          string `json:"to"`
	Label       string `json:"label"`
	Cardinality string `json:"cardinality"`
	IsCustom    bool   `json:"is_custom"`
}

type SalesOrderReadinessReport struct {
	OverallStatus  string                 `json:"overall_status"`
	ReadinessScore float64                `json:"readiness_score"`
	Summary        ReadinessSummary       `json:"summary"`
	Tables         []ReadinessTableCheck  `json:"tables"`
	Configs        []ReadinessConfigCheck `json:"configs"`
	ERD            []ReadinessERDEdge     `json:"erd"`
}

type colSpec struct {
	name     string
	req      bool
	isPK     bool
	fkTarget string
	isCustom bool
	note     string
}

type tableSpec struct {
	table       string
	displayName string
	category    string
	desc        string
	isCustom    bool
	cols        []colSpec
}

func (s *Service) GetReadiness(clientID int) (*SalesOrderReadinessReport, error) {
	specs := []tableSpec{
		{
			table:       "c_order",
			displayName: "C_Order",
			category:    "Core Transaction",
			desc:        "Sales Order Header (IsSOTrx = 'Y')",
			cols: []colSpec{
				{"c_order_id", true, true, "", false, "Primary Key"},
				{"documentno", true, false, "", false, "Sales Order Document Number"},
				{"dateordered", true, false, "", false, "Order Date"},
				{"datepromised", true, false, "", false, "Date Promised"},
				{"c_doctypetarget_id", true, false, "c_doctype", false, "Target Document Type (1000071/72/73)"},
				{"c_bpartner_id", true, false, "c_bpartner", false, "Customer / Business Partner"},
				{"c_bpartner_location_id", true, false, "c_bpartner_location", false, "Customer Ship-To Location"},
				{"bill_bpartner_id", true, false, "c_bpartner", false, "Bill-To Customer (Synced)"},
				{"bill_location_id", true, false, "c_bpartner_location", false, "Bill-To Location"},
				{"m_warehouse_id", true, false, "m_warehouse", false, "Warehouse"},
				{"m_pricelist_id", true, false, "m_pricelist", false, "Sales Price List"},
				{"c_period_id", false, false, "c_period", false, "Accounting Period"},
				{"c_tax_id", false, false, "c_tax", false, "Default Tax"},
				{"issotrx", true, false, "", false, "Sales Transaction Flag ('Y')"},
				{"docstatus", true, false, "", false, "Document Status (DR/IP/CO/CL/VO)"},
				{"totallines", true, false, "", false, "Total Lines Amount"},
				{"grandtotal", true, false, "", false, "Grand Total Amount"},
			},
		},
		{
			table:       "c_orderline",
			displayName: "C_OrderLine",
			category:    "Core Transaction",
			desc:        "Sales Order Line Items",
			cols: []colSpec{
				{"c_orderline_id", true, true, "", false, "Primary Key"},
				{"c_order_id", true, false, "c_order", false, "Parent Sales Order"},
				{"line", true, false, "", false, "Line Sequence Number"},
				{"m_product_id", true, false, "m_product", false, "Sold Product"},
				{"c_uom_id", true, false, "c_uom", false, "Unit of Measure"},
				{"qtyentered", true, false, "", false, "Entered Quantity"},
				{"qtyordered", true, false, "", false, "Ordered Quantity"},
				{"qtydelivered", true, false, "", false, "Delivered Quantity"},
				{"priceactual", true, false, "", false, "Actual Unit Price"},
				{"linenetamt", true, false, "", false, "Line Net Amount"},
				{"datepromised", false, false, "", false, "Line Date Promised"},
			},
		},
		{
			table:       "c_bpartner",
			displayName: "C_BPartner",
			category:    "Master Data",
			desc:        "Customers (IsCustomer = 'Y')",
			cols: []colSpec{
				{"c_bpartner_id", true, true, "", false, "Primary Key"},
				{"value", true, false, "", false, "Customer Code"},
				{"name", true, false, "", false, "Customer Name"},
				{"iscustomer", true, false, "", false, "Customer Flag"},
				{"m_pricelist_id", false, false, "m_pricelist", false, "Default Sales Price List"},
			},
		},
		{
			table:       "c_bpartner_location",
			displayName: "C_BPartner_Location",
			category:    "Master Data",
			desc:        "Customer & Bill-To Addresses",
			cols: []colSpec{
				{"c_bpartner_location_id", true, true, "", false, "Primary Key"},
				{"c_bpartner_id", true, false, "c_bpartner", false, "Parent Customer"},
				{"name", true, false, "", false, "Location Name"},
				{"isactive", true, false, "", false, "Active Flag"},
			},
		},
		{
			table:       "m_product",
			displayName: "M_Product",
			category:    "Master Data",
			desc:        "Sold Products & Categories",
			cols: []colSpec{
				{"m_product_id", true, true, "", false, "Primary Key"},
				{"value", true, false, "", false, "Product SKU / Code"},
				{"name", true, false, "", false, "Product Name"},
				{"c_uom_id", true, false, "c_uom", false, "Default UOM"},
				{"issold", true, false, "", false, "Sold Flag ('Y')"},
			},
		},
		{
			table:       "m_pricelist",
			displayName: "M_PriceList",
			category:    "Master Data",
			desc:        "Sales Price Lists (IsSOPriceList = 'Y')",
			cols: []colSpec{
				{"m_pricelist_id", true, true, "", false, "Primary Key"},
				{"name", true, false, "", false, "Price List Name"},
				{"issopricelist", true, false, "", false, "Sales Price List Flag"},
				{"priceprecision", true, false, "", false, "Price Decimal Precision"},
			},
		},
		{
			table:       "m_warehouse",
			displayName: "M_Warehouse",
			category:    "Master Data",
			desc:        "Organization Warehouses",
			cols: []colSpec{
				{"m_warehouse_id", true, true, "", false, "Primary Key"},
				{"ad_org_id", true, false, "ad_org", false, "Organization"},
				{"name", true, false, "", false, "Warehouse Name"},
			},
		},
		{
			table:       "c_period",
			displayName: "C_Period",
			category:    "Master Data",
			desc:        "Accounting Periods",
			cols: []colSpec{
				{"c_period_id", true, true, "", false, "Primary Key"},
				{"name", true, false, "", false, "Period Name"},
				{"startdate", true, false, "", false, "Period Start Date"},
			},
		},
	}

	report := &SalesOrderReadinessReport{
		Tables:  make([]ReadinessTableCheck, 0, len(specs)),
		Configs: make([]ReadinessConfigCheck, 0),
		ERD: []ReadinessERDEdge{
			{From: "c_order", To: "c_orderline", Label: "c_order_id", Cardinality: "1 : N"},
			{From: "c_bpartner", To: "c_order", Label: "c_bpartner_id", Cardinality: "1 : N"},
			{From: "c_bpartner", To: "c_bpartner_location", Label: "c_bpartner_id", Cardinality: "1 : N"},
			{From: "c_bpartner_location", To: "c_order", Label: "c_bpartner_location_id", Cardinality: "1 : N"},
			{From: "m_pricelist", To: "c_order", Label: "m_pricelist_id", Cardinality: "1 : N"},
			{From: "m_warehouse", To: "c_order", Label: "m_warehouse_id", Cardinality: "1 : N"},
			{From: "c_period", To: "c_order", Label: "c_period_id", Cardinality: "1 : N"},
			{From: "m_product", To: "c_orderline", Label: "m_product_id", Cardinality: "1 : N"},
		},
	}

	for _, sp := range specs {
		var existsInDB bool
		_ = s.db.QueryRow(`
			SELECT EXISTS (
				SELECT 1 FROM information_schema.tables
				WHERE table_schema = current_schema() AND LOWER(table_name) = LOWER($1)
			)
		`, sp.table).Scan(&existsInDB)

		var existsInDict bool
		_ = s.db.QueryRow(`
			SELECT EXISTS (
				SELECT 1 FROM ad_table WHERE LOWER(tablename) = LOWER($1)
			)
		`, sp.table).Scan(&existsInDict)

		// Fetch columns map from information_schema (no expensive SELECT COUNT(*) on data rows)
		colTypes := map[string]string{}
		if existsInDB {
			rows, err := s.db.Query(`
				SELECT LOWER(column_name), data_type
				FROM information_schema.columns
				WHERE table_schema = current_schema() AND LOWER(table_name) = LOWER($1)
			`, sp.table)
			if err == nil {
				for rows.Next() {
					var cn, dt string
					if rows.Scan(&cn, &dt) == nil {
						colTypes[cn] = dt
					}
				}
				rows.Close()
			}
		}

		colChecks := make([]ReadinessColumnCheck, 0, len(sp.cols))
		missingReq := 0
		for _, c := range sp.cols {
			dt, ok := colTypes[strings.ToLower(c.name)]
			st := "READY"
			if !ok {
				if c.req {
					st = "MISSING"
					missingReq++
				} else {
					st = "WARNING"
				}
			}
			colChecks = append(colChecks, ReadinessColumnCheck{
				ColumnName: c.name,
				DataType:   dt,
				Exists:     ok,
				Status:     st,
				Required:   c.req,
				IsPK:       c.isPK,
				FKTarget:   c.fkTarget,
				IsCustom:   c.isCustom,
				Note:       c.note,
			})
			report.Summary.TotalColumns++
			if ok {
				report.Summary.ReadyColumns++
			}
		}

		tblStatus := "READY"
		if !existsInDB {
			tblStatus = "MISSING_DB"
		} else if !existsInDict {
			tblStatus = "MISSING_DICT"
		} else if missingReq > 0 {
			tblStatus = "MISSING_COLUMNS"
		}

		report.Summary.TotalTables++
		if tblStatus == "READY" {
			report.Summary.ReadyTables++
		}

		report.Tables = append(report.Tables, ReadinessTableCheck{
			TableName:    sp.table,
			DisplayName:  sp.displayName,
			Category:     sp.category,
			Description:  sp.desc,
			Exists:       existsInDB,
			ExistsInDB:   existsInDB,
			ExistsInDict: existsInDict,
			Status:       tblStatus,
			IsCustom:     sp.isCustom,
			ColumnCount:  len(colTypes),
			Columns:      colChecks,
		})
	}

	// System Config Checks
	var docTypesCount int
	_ = s.db.QueryRow(`SELECT COUNT(*) FROM c_doctype WHERE c_doctype_id IN (1000071, 1000072, 1000073) AND isactive = 'Y'`).Scan(&docTypesCount)
	report.Configs = append(report.Configs, ReadinessConfigCheck{
		Key:    "sales_order_doc_types",
		Label:  "Sales Order Document Types (1000071, 1000072, 1000073)",
		Status: condStatus(docTypesCount == 3, docTypesCount > 0),
		Detail: fmt.Sprintf("%d / 3 configured document types active", docTypesCount),
	})

	var soPriceLists int
	if clientID > 0 {
		_ = s.db.QueryRow(`SELECT COUNT(*) FROM m_pricelist WHERE ad_client_id = $1 AND issopricelist = 'Y' AND isactive = 'Y'`, clientID).Scan(&soPriceLists)
	} else {
		_ = s.db.QueryRow(`SELECT COUNT(*) FROM m_pricelist WHERE issopricelist = 'Y' AND isactive = 'Y'`).Scan(&soPriceLists)
	}
	report.Configs = append(report.Configs, ReadinessConfigCheck{
		Key:    "sales_price_lists",
		Label:  "Active Sales Price Lists (IsSOPriceList = 'Y')",
		Status: condStatus(soPriceLists > 0, false),
		Detail: fmt.Sprintf("%d active sales price list(s) found", soPriceLists),
	})

	var customersCount int
	if clientID > 0 {
		_ = s.db.QueryRow(`SELECT COUNT(*) FROM c_bpartner WHERE ad_client_id = $1 AND iscustomer = 'Y' AND isemployee = 'N' AND isactive = 'Y'`, clientID).Scan(&customersCount)
	} else {
		_ = s.db.QueryRow(`SELECT COUNT(*) FROM c_bpartner WHERE iscustomer = 'Y' AND isemployee = 'N' AND isactive = 'Y'`).Scan(&customersCount)
	}
	report.Configs = append(report.Configs, ReadinessConfigCheck{
		Key:    "active_customers",
		Label:  "Active Customers (IsCustomer = 'Y')",
		Status: condStatus(customersCount > 0, false),
		Detail: fmt.Sprintf("%d active customer(s) available", customersCount),
	})

	var soldProducts int
	if clientID > 0 {
		_ = s.db.QueryRow(`
			SELECT COUNT(*)
			FROM m_product p
			JOIN m_product_category mpc ON p.m_product_category_id = mpc.m_product_category_id
			WHERE p.ad_client_id = $1 AND p.isactive = 'Y' AND p.issummary = 'N' AND p.issold = 'Y'
			  AND mpc.value IN ('FG', 'FG Inj', 'RM', 'RMP', 'PL', 'WIP', 'WIP NI')
		`, clientID).Scan(&soldProducts)
	} else {
		_ = s.db.QueryRow(`
			SELECT COUNT(*)
			FROM m_product p
			JOIN m_product_category mpc ON p.m_product_category_id = mpc.m_product_category_id
			WHERE p.isactive = 'Y' AND p.issummary = 'N' AND p.issold = 'Y'
			  AND mpc.value IN ('FG', 'FG Inj', 'RM', 'RMP', 'PL', 'WIP', 'WIP NI')
		`).Scan(&soldProducts)
	}
	report.Configs = append(report.Configs, ReadinessConfigCheck{
		Key:    "sold_products",
		Label:  "Active Sold Products (Allowed Categories)",
		Status: condStatus(soldProducts > 0, false),
		Detail: fmt.Sprintf("%d active sold product(s) available", soldProducts),
	})

	var activePeriods int
	if clientID > 0 {
		_ = s.db.QueryRow(`SELECT COUNT(*) FROM c_period WHERE ad_client_id = $1 AND isactive = 'Y'`, clientID).Scan(&activePeriods)
	} else {
		_ = s.db.QueryRow(`SELECT COUNT(*) FROM c_period WHERE isactive = 'Y'`).Scan(&activePeriods)
	}
	report.Configs = append(report.Configs, ReadinessConfigCheck{
		Key:    "active_periods",
		Label:  "Active Accounting Periods",
		Status: condStatus(activePeriods > 0, false),
		Detail: fmt.Sprintf("%d active period(s) configured", activePeriods),
	})

	report.Summary.TotalConfigs = len(report.Configs)
	for _, cfg := range report.Configs {
		if cfg.Status == "READY" {
			report.Summary.ReadyConfigs++
		}
	}

	totalChecks := report.Summary.TotalTables + report.Summary.TotalColumns + report.Summary.TotalConfigs
	readyChecks := report.Summary.ReadyTables + report.Summary.ReadyColumns + report.Summary.ReadyConfigs
	if totalChecks > 0 {
		report.ReadinessScore = math.Round((float64(readyChecks)/float64(totalChecks))*1000) / 10
	}

	if report.ReadinessScore >= 99.9 {
		report.OverallStatus = "READY"
	} else if report.ReadinessScore >= 70 {
		report.OverallStatus = "PARTIAL"
	} else {
		report.OverallStatus = "NOT_READY"
	}

	return report, nil
}

func condStatus(ready, partial bool) string {
	if ready {
		return "READY"
	}
	if partial {
		return "PARTIAL"
	}
	return "MISSING"
}
