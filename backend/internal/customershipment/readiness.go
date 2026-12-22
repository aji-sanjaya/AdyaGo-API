package customershipment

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
}

type CustomerShipmentReadinessReport struct {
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
	note     string
}

type tableSpec struct {
	table       string
	displayName string
	category    string
	desc        string
	cols        []colSpec
}

func (s *Service) GetReadiness(clientID int) (*CustomerShipmentReadinessReport, error) {
	specs := []tableSpec{
		{
			table:       "m_inout",
			displayName: "M_InOut",
			category:    "Core Transaction",
			desc:        "Customer Shipment Header (IsSOTrx = 'Y')",
			cols: []colSpec{
				{"m_inout_id", true, true, "", "Primary Key"},
				{"documentno", true, false, "", "Shipment Document No"},
				{"movementdate", true, false, "", "Movement / Delivery Date"},
				{"c_doctype_id", true, false, "c_doctype", "Shipment Document Type (MMS)"},
				{"c_order_id", true, false, "c_order", "Source Sales Order / Delivery Schedule"},
				{"c_bpartner_id", true, false, "c_bpartner", "Customer"},
				{"c_bpartner_location_id", true, false, "c_bpartner_location", "Customer Delivery Location"},
				{"m_warehouse_id", true, false, "m_warehouse", "Source Warehouse"},
				{"issotrx", true, false, "", "Sales Transaction Flag ('Y')"},
				{"movementtype", true, false, "", "Movement Type ('C-')"},
				{"deliveryviarule", true, false, "", "Delivery Via Rule (Ref 152)"},
				{"freightcostrule", true, false, "", "Freight Cost Rule (Ref 153)"},
				{"docstatus", true, false, "", "Document Status"},
			},
		},
		{
			table:       "m_inoutline",
			displayName: "M_InOutLine",
			category:    "Core Transaction",
			desc:        "Customer Shipment Line Items",
			cols: []colSpec{
				{"m_inoutline_id", true, true, "", "Primary Key"},
				{"m_inout_id", true, false, "m_inout", "Parent Shipment"},
				{"line", true, false, "", "Line Sequence"},
				{"m_product_id", true, false, "m_product", "Shipped Product"},
				{"m_locator_id", true, false, "m_locator", "Warehouse Locator"},
				{"c_orderline_id", false, false, "c_orderline", "Source Sales Order Line"},
				{"movementqty", true, false, "", "Movement Quantity"},
				{"qtyentered", true, false, "", "Entered Quantity"},
			},
		},
		{
			table:       "c_order",
			displayName: "C_Order",
			category:    "Source Document",
			desc:        "Source Sales Order / Delivery Schedule",
			cols: []colSpec{
				{"c_order_id", true, true, "", "Primary Key"},
				{"documentno", true, false, "", "Order Document No"},
				{"c_bpartner_id", true, false, "c_bpartner", "Customer"},
				{"docstatus", true, false, "", "Document Status ('CO')"},
			},
		},
		{
			table:       "c_bpartner",
			displayName: "C_BPartner",
			category:    "Master Data",
			desc:        "Customers (IsCustomer = 'Y')",
			cols: []colSpec{
				{"c_bpartner_id", true, true, "", "Primary Key"},
				{"value", true, false, "", "Customer Code"},
				{"name", true, false, "", "Customer Name"},
				{"iscustomer", true, false, "", "Customer Flag"},
			},
		},
		{
			table:       "m_warehouse",
			displayName: "M_Warehouse",
			category:    "Master Data",
			desc:        "Warehouses",
			cols: []colSpec{
				{"m_warehouse_id", true, true, "", "Primary Key"},
				{"name", true, false, "", "Warehouse Name"},
			},
		},
		{
			table:       "m_locator",
			displayName: "M_Locator",
			category:    "Master Data",
			desc:        "Warehouse Storage Locators",
			cols: []colSpec{
				{"m_locator_id", true, true, "", "Primary Key"},
				{"m_warehouse_id", true, false, "m_warehouse", "Parent Warehouse"},
				{"value", true, false, "", "Locator Code"},
			},
		},
		{
			table:       "m_product",
			displayName: "M_Product",
			category:    "Master Data",
			desc:        "Sold Products",
			cols: []colSpec{
				{"m_product_id", true, true, "", "Primary Key"},
				{"value", true, false, "", "Product Code"},
				{"name", true, false, "", "Product Name"},
			},
		},
	}

	report := &CustomerShipmentReadinessReport{
		Tables:  make([]ReadinessTableCheck, 0, len(specs)),
		Configs: make([]ReadinessConfigCheck, 0),
		ERD: []ReadinessERDEdge{
			{From: "m_inout", To: "m_inoutline", Label: "m_inout_id", Cardinality: "1 : N"},
			{From: "c_bpartner", To: "m_inout", Label: "c_bpartner_id", Cardinality: "1 : N"},
			{From: "c_order", To: "m_inout", Label: "c_order_id", Cardinality: "1 : N"},
			{From: "m_warehouse", To: "m_inout", Label: "m_warehouse_id", Cardinality: "1 : N"},
			{From: "m_warehouse", To: "m_locator", Label: "m_warehouse_id", Cardinality: "1 : N"},
			{From: "m_locator", To: "m_inoutline", Label: "m_locator_id", Cardinality: "1 : N"},
			{From: "m_product", To: "m_inoutline", Label: "m_product_id", Cardinality: "1 : N"},
		},
	}

	for _, sp := range specs {
		var existsInDB, existsInDict bool
		_ = s.db.QueryRow(`SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND LOWER(table_name) = LOWER($1))`, sp.table).Scan(&existsInDB)
		_ = s.db.QueryRow(`SELECT EXISTS (SELECT 1 FROM ad_table WHERE LOWER(tablename) = LOWER($1))`, sp.table).Scan(&existsInDict)

		colTypes := map[string]string{}
		if existsInDB {
			rows, err := s.db.Query(`SELECT LOWER(column_name), data_type FROM information_schema.columns WHERE table_schema = current_schema() AND LOWER(table_name) = LOWER($1)`, sp.table)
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
			ColumnCount:  len(colTypes),
			Columns:      colChecks,
		})
	}

	var mmsDocTypes int
	_ = s.db.QueryRow(`SELECT COUNT(*) FROM c_doctype WHERE docbasetype = 'MMS' AND isactive = 'Y'`).Scan(&mmsDocTypes)
	report.Configs = append(report.Configs, ReadinessConfigCheck{
		Key:    "mms_doc_types",
		Label:  "Shipment Document Types (DocBaseType = 'MMS')",
		Status: condStatus(mmsDocTypes > 0, false),
		Detail: fmt.Sprintf("%d active shipment document type(s) found", mmsDocTypes),
	})

	var activeLocators int
	_ = s.db.QueryRow(`SELECT COUNT(*) FROM m_locator WHERE isactive = 'Y'`).Scan(&activeLocators)
	report.Configs = append(report.Configs, ReadinessConfigCheck{
		Key:    "active_locators",
		Label:  "Active Warehouse Locators",
		Status: condStatus(activeLocators > 0, false),
		Detail: fmt.Sprintf("%d active locator(s) available", activeLocators),
	})

	var deliveryRefs int
	_ = s.db.QueryRow(`SELECT COUNT(*) FROM ad_ref_list WHERE ad_reference_id IN (152, 153) AND isactive = 'Y'`).Scan(&deliveryRefs)
	report.Configs = append(report.Configs, ReadinessConfigCheck{
		Key:    "delivery_freight_refs",
		Label:  "Delivery Via & Freight Cost Reference Lists (152, 153)",
		Status: condStatus(deliveryRefs > 0, false),
		Detail: fmt.Sprintf("%d active reference list entries", deliveryRefs),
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
