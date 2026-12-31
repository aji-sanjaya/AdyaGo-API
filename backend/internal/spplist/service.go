package spplist

import (
	"database/sql"
	"fmt"
	"math"
	"strings"
	"time"

	"factoryhub-go/internal/database"
	"factoryhub-go/internal/idempiere"
)

type Service struct {
	db              *database.DBInstance
	idempiereClient *idempiere.Client
}

func NewService(db *database.DBInstance, idempiereClient *idempiere.Client) *Service {
	return &Service{db: db, idempiereClient: idempiereClient}
}

func (s *Service) sqlDB() *sql.DB {
	sqlDB, _ := s.db.DB.DB()
	return sqlDB
}

func (s *Service) GetOptions(clientID int64) (*OptionsResponse, error) {
	if clientID <= 0 {
		clientID = 1000000
	}

	rows, err := s.sqlDB().Query(`
		SELECT DISTINCT
			bp.c_bpartner_id,
			COALESCE(bp.value, ''),
			COALESCE(bp.name, '')
		FROM c_bpartner bp
		INNER JOIN m_inout io ON io.c_bpartner_id = bp.c_bpartner_id
		WHERE io.issotrx = 'Y'
		  AND io.movementtype = 'C-'
		  AND io.sppno IS NOT NULL
		  AND io.sppno <> ''
		  AND io.docstatus IN ('CO', 'CL')
		  AND io.ad_client_id = $1
		ORDER BY COALESCE(bp.name, '') ASC
	`, clientID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	customers := make([]CustomerOption, 0)
	for rows.Next() {
		var c CustomerOption
		if err := rows.Scan(&c.ID, &c.Value, &c.Name); err == nil {
			if c.Value != "" {
				c.Label = fmt.Sprintf("%s - %s", c.Value, c.Name)
			} else {
				c.Label = c.Name
			}
			customers = append(customers, c)
		}
	}

	return &OptionsResponse{Customers: customers}, nil
}

func (s *Service) List(
	clientID int64,
	search string,
	bpartnerID int64,
	dateStart string,
	dateEnd string,
	page int,
	perPage int,
) (*ListResponse, error) {
	if clientID <= 0 {
		clientID = 1000000
	}
	if page < 1 {
		page = 1
	}
	if perPage < 1 || perPage > 200 {
		perPage = 25
	}

	// Summary stats across all SPPs for client
	now := time.Now()
	startOfMonth := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, now.Location()).Format("2006-01-02")
	endOfMonth := time.Date(now.Year(), now.Month()+1, 0, 0, 0, 0, 0, now.Location()).Format("2006-01-02")

	var summary Summary
	_ = s.sqlDB().QueryRow(`
		WITH spps AS (
			SELECT
				io.sppno,
				COUNT(DISTINCT io.m_inout_id) AS total_docs,
				MAX(io.movementdate)::date AS max_date
			FROM m_inout io
			WHERE io.issotrx = 'Y'
			  AND io.movementtype = 'C-'
			  AND io.sppno IS NOT NULL
			  AND io.sppno <> ''
			  AND io.docstatus IN ('CO', 'CL')
			  AND io.ad_client_id = $1
			GROUP BY io.sppno
		)
		SELECT
			COUNT(*),
			COALESCE(SUM(total_docs), 0),
			COUNT(*) FILTER (WHERE max_date >= $2::date AND max_date <= $3::date)
		FROM spps
	`, clientID, startOfMonth, endOfMonth).Scan(&summary.TotalSpp, &summary.TotalShipments, &summary.ThisMonthSpp)

	// Filtered list
	args := []any{clientID}
	argIdx := 2
	var whereClauses []string

	if q := strings.TrimSpace(search); q != "" {
		whereClauses = append(whereClauses, fmt.Sprintf(`AND (
			io.sppno ILIKE $%d OR
			io.documentno ILIKE $%d OR
			COALESCE(bp.value, '') ILIKE $%d OR
			COALESCE(bp.name, '') ILIKE $%d
		)`, argIdx, argIdx, argIdx, argIdx))
		args = append(args, "%"+q+"%")
		argIdx++
	}
	if bpartnerID > 0 {
		whereClauses = append(whereClauses, fmt.Sprintf("AND io.c_bpartner_id = $%d", argIdx))
		args = append(args, bpartnerID)
		argIdx++
	}
	if ds := strings.TrimSpace(dateStart); ds != "" {
		whereClauses = append(whereClauses, fmt.Sprintf("AND io.movementdate::date >= $%d::date", argIdx))
		args = append(args, ds)
		argIdx++
	}
	if de := strings.TrimSpace(dateEnd); de != "" {
		whereClauses = append(whereClauses, fmt.Sprintf("AND io.movementdate::date <= $%d::date", argIdx))
		args = append(args, de)
		argIdx++
	}

	whereSQL := strings.Join(whereClauses, " ")

	var total int
	countSQL := fmt.Sprintf(`
		SELECT COUNT(DISTINCT io.sppno)
		FROM m_inout io
		LEFT JOIN c_bpartner bp ON bp.c_bpartner_id = io.c_bpartner_id
		WHERE io.issotrx = 'Y'
		  AND io.movementtype = 'C-'
		  AND io.sppno IS NOT NULL
		  AND io.sppno <> ''
		  AND io.docstatus IN ('CO', 'CL')
		  AND io.ad_client_id = $1
		  %s
	`, whereSQL)
	if err := s.sqlDB().QueryRow(countSQL, args...).Scan(&total); err != nil {
		return nil, err
	}

	totalPages := int(math.Ceil(float64(total) / float64(perPage)))
	if totalPages < 1 {
		totalPages = 1
	}
	if page > totalPages {
		page = totalPages
	}
	offset := (page - 1) * perPage

	listArgs := append(args, perPage, offset)
	listSQL := fmt.Sprintf(`
		SELECT
			io.sppno,
			COUNT(DISTINCT io.m_inout_id) AS total_shipments,
			COALESCE(TO_CHAR(MIN(io.movementdate), 'YYYY-MM-DD'), '') AS min_movement_date,
			COALESCE(TO_CHAR(MAX(io.movementdate), 'YYYY-MM-DD'), '') AS max_movement_date,
			COALESCE(STRING_AGG(DISTINCT io.documentno, ', ' ORDER BY io.documentno), '') AS shipment_numbers,
			COALESCE(STRING_AGG(DISTINCT bp.value, ', '), '') AS customer_values,
			COALESCE(STRING_AGG(DISTINCT bp.name, ', '), '') AS customer_names
		FROM m_inout io
		LEFT JOIN c_bpartner bp ON bp.c_bpartner_id = io.c_bpartner_id
		WHERE io.issotrx = 'Y'
		  AND io.movementtype = 'C-'
		  AND io.sppno IS NOT NULL
		  AND io.sppno <> ''
		  AND io.docstatus IN ('CO', 'CL')
		  AND io.ad_client_id = $1
		  %s
		GROUP BY io.sppno
		ORDER BY MAX(io.movementdate) DESC, io.sppno DESC
		LIMIT $%d OFFSET $%d
	`, whereSQL, argIdx, argIdx+1)

	rows, err := s.sqlDB().Query(listSQL, listArgs...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	data := make([]SppRow, 0)
	for rows.Next() {
		var r SppRow
		if err := rows.Scan(
			&r.SppNo,
			&r.TotalShipments,
			&r.MinMovementDate,
			&r.MaxMovementDate,
			&r.ShipmentNumbers,
			&r.CustomerValues,
			&r.CustomerNames,
		); err != nil {
			return nil, err
		}
		data = append(data, r)
	}

	return &ListResponse{
		Summary:    summary,
		Data:       data,
		Total:      total,
		Page:       page,
		PerPage:    perPage,
		TotalPages: totalPages,
	}, nil
}

func (s *Service) GetShipments(clientID int64, sppno string) ([]ShipmentItem, error) {
	if clientID <= 0 {
		clientID = 1000000
	}

	rows, err := s.sqlDB().Query(`
		SELECT
			io.m_inout_id,
			COALESCE(io.documentno, ''),
			COALESCE(TO_CHAR(io.movementdate, 'YYYY-MM-DD'), ''),
			COALESCE(io.docstatus, ''),
			COALESCE(io.description, ''),
			COALESCE(bp.name, ''),
			COALESCE(w.name, '')
		FROM m_inout io
		LEFT JOIN c_bpartner bp ON bp.c_bpartner_id = io.c_bpartner_id
		LEFT JOIN m_warehouse w ON w.m_warehouse_id = io.m_warehouse_id
		WHERE io.issotrx = 'Y'
		  AND io.movementtype = 'C-'
		  AND io.sppno = $1
		  AND io.docstatus IN ('CO', 'CL')
		  AND io.ad_client_id = $2
		ORDER BY io.documentno ASC
	`, sppno, clientID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := make([]ShipmentItem, 0)
	for rows.Next() {
		var it ShipmentItem
		if err := rows.Scan(
			&it.ID,
			&it.DocumentNo,
			&it.MovementDate,
			&it.DocStatus,
			&it.Description,
			&it.CustomerName,
			&it.WarehouseName,
		); err != nil {
			return nil, err
		}
		items = append(items, it)
	}
	return items, nil
}

func (s *Service) GetPrintData(clientID int64, sppno string, style string) (*PrintDataResponse, error) {
	if clientID <= 0 {
		clientID = 1000000
	}
	useOrderLinePoRef := style == "poreference-line"

	// 1. Fetch shipments header info
	var customerName, customerAddress, customerCity, warehouseName, lastDateStr string
	var totalShipments int
	err := s.sqlDB().QueryRow(`
		SELECT
			COUNT(DISTINCT io.m_inout_id),
			COALESCE(MAX(bp.name), ''),
			COALESCE(MAX(loc.address1), ''),
			COALESCE(MAX(loc.city), ''),
			COALESCE(MAX(w.name), ''),
			COALESCE(TO_CHAR(MAX(COALESCE(io.movementdaterev, io.movementdate)), 'DD Month'), '-')
		FROM m_inout io
		LEFT JOIN c_bpartner bp ON bp.c_bpartner_id = io.c_bpartner_id
		LEFT JOIN c_bpartner_location bpl ON bpl.c_bpartner_location_id = io.c_bpartner_location_id
		LEFT JOIN c_location loc ON loc.c_location_id = bpl.c_location_id
		LEFT JOIN m_warehouse w ON w.m_warehouse_id = io.m_warehouse_id
		WHERE io.issotrx = 'Y'
		  AND io.movementtype = 'C-'
		  AND io.sppno = $1
		  AND io.docstatus IN ('CO', 'CL')
		  AND io.ad_client_id = $2
	`, sppno, clientID).Scan(
		&totalShipments,
		&customerName,
		&customerAddress,
		&customerCity,
		&warehouseName,
		&lastDateStr,
	)
	if err != nil {
		return nil, err
	}
	if totalShipments == 0 {
		return nil, fmt.Errorf("no shipments found for SPP No: %s", sppno)
	}

	// 2. Fetch lines
	rows, err := s.sqlDB().Query(`
		SELECT
			iol.m_inoutline_id,
			iol.m_inout_id,
			COALESCE(iol.line, 0),
			COALESCE(p.m_product_id, 0),
			COALESCE(p.value, ''),
			COALESCE(bpp.vendorproductno, ''),
			COALESCE(NULLIF(TRIM(bpp.vendorproductno), ''), p.value, '') AS product_code,
			COALESCE(p.name, ''),
			COALESCE(iol.movementqty, 0),
			COALESCE(uom.uomsymbol, ''),
			COALESCE(iol.description, ''),
			COALESCE(iol.poreference, ''),
			COALESCE(ol.poreference, ''),
			COALESCE(o.poreference, ''),
			COALESCE(io.poreference, ''),
			COALESCE(io.documentno, ''),
			COALESCE(TO_CHAR(COALESCE(io.movementdaterev, io.movementdate), 'YYYY-MM-DD'), ''),
			COALESCE(ol.priceactual, 0),
			COALESCE(cur.iso_code, 'IDR')
		FROM m_inoutline iol
		INNER JOIN m_inout io ON io.m_inout_id = iol.m_inout_id
		LEFT JOIN m_product p ON p.m_product_id = iol.m_product_id
		LEFT JOIN c_bpartner_product bpp ON bpp.m_product_id = p.m_product_id AND bpp.c_bpartner_id = io.c_bpartner_id
		LEFT JOIN c_uom uom ON uom.c_uom_id = iol.c_uom_id
		LEFT JOIN c_orderline ol ON ol.c_orderline_id = iol.c_orderline_id
		LEFT JOIN c_order o ON o.c_order_id = ol.c_order_id
		LEFT JOIN c_currency cur ON cur.c_currency_id = o.c_currency_id
		WHERE io.issotrx = 'Y'
		  AND io.movementtype = 'C-'
		  AND io.sppno = $1
		  AND io.docstatus IN ('CO', 'CL')
		  AND io.ad_client_id = $2
		  AND iol.isactive = 'Y'
		ORDER BY
			COALESCE(NULLIF(TRIM(bpp.vendorproductno), ''), p.value, '') ASC,
			COALESCE(io.movementdaterev, io.movementdate) ASC,
			io.documentno ASC,
			iol.line ASC
	`, sppno, clientID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	lines := make([]PrintLine, 0)
	summaryMap := make(map[string]*PrintSummaryLine)
	summaryOrder := make([]string, 0)

	var totalQty, totalAmount float64

	for rows.Next() {
		var l PrintLine
		var linePoRef, olPoRef, oPoRef, ioPoRef string
		if err := rows.Scan(
			&l.InOutLineID,
			&l.InOutID,
			&l.Line,
			&l.ProductID,
			&l.ProductValue,
			&l.VendorProductNo,
			&l.ProductCode,
			&l.ProductName,
			&l.Qty,
			&l.UoMName,
			&l.LineDescription,
			&linePoRef,
			&olPoRef,
			&oPoRef,
			&ioPoRef,
			&l.DNNo,
			&l.DNDate,
			&l.Price,
			&l.Currency,
		); err != nil {
			return nil, err
		}

		if useOrderLinePoRef {
			if olPoRef != "" {
				l.PORef = olPoRef
			} else if oPoRef != "" {
				l.PORef = oPoRef
			} else {
				l.PORef = "-"
			}
		} else {
			if linePoRef != "" {
				l.PORef = linePoRef
			} else if olPoRef != "" {
				l.PORef = olPoRef
			} else if ioPoRef != "" {
				l.PORef = ioPoRef
			} else {
				l.PORef = "-"
			}
		}

		l.Total = l.Qty * l.Price
		totalQty += l.Qty
		totalAmount += l.Total
		lines = append(lines, l)

		key := fmt.Sprintf("%s||%s||%s||%.4f", l.ProductCode, l.ProductName, l.PORef, l.Price)
		if existing, ok := summaryMap[key]; ok {
			existing.Qty += l.Qty
			existing.Total += l.Total
		} else {
			summaryMap[key] = &PrintSummaryLine{
				ProductCode: l.ProductCode,
				ProductName: l.ProductName,
				PORef:       l.PORef,
				Price:       l.Price,
				Qty:         l.Qty,
				Total:       l.Total,
			}
			summaryOrder = append(summaryOrder, key)
		}
	}

	summaryLines := make([]PrintSummaryLine, 0, len(summaryOrder))
	for _, k := range summaryOrder {
		summaryLines = append(summaryLines, *summaryMap[k])
	}

	// 3. Find linked Invoice No if any
	var invoiceNo string
	_ = s.sqlDB().QueryRow(`
		SELECT COALESCE(i.documentno, '')
		FROM c_invoiceline inl
		INNER JOIN c_invoice i ON i.c_invoice_id = inl.c_invoice_id
		INNER JOIN m_inoutline iol ON iol.m_inoutline_id = inl.m_inoutline_id
		INNER JOIN m_inout io ON io.m_inout_id = iol.m_inout_id
		WHERE io.issotrx = 'Y'
		  AND io.movementtype = 'C-'
		  AND io.sppno = $1
		  AND io.docstatus IN ('CO', 'CL')
		  AND io.ad_client_id = $2
		  AND i.docstatus NOT IN ('VO', 'RE')
		LIMIT 1
	`, sppno, clientID).Scan(&invoiceNo)

	// VAT calculation (DPP Nilai Lain 11/12 and PPN 12%)
	dppNilaiLain := math.Round(totalAmount * (11.0 / 12.0))
	ppn12 := math.Round(dppNilaiLain * 0.12)
	grandTotal := totalAmount + ppn12

	return &PrintDataResponse{
		SppNo:               sppno,
		CustomerName:        customerName,
		CustomerAddress:     customerAddress,
		CustomerCity:        customerCity,
		WarehouseName:       warehouseName,
		InvoiceNo:           invoiceNo,
		LastDNDateFormatted: strings.TrimSpace(lastDateStr),
		TotalShipments:      totalShipments,
		Lines:               lines,
		SummaryLines:        summaryLines,
		TotalQty:            totalQty,
		TotalAmount:         totalAmount,
		DPPNilaiLain:        dppNilaiLain,
		PPN12:               ppn12,
		GrandTotal:          grandTotal,
	}, nil
}

func (s *Service) GetSyncPrices(clientID int64, sppno string, requestedVersions map[int64]int64) (*SyncPricesResponse, error) {
	if clientID <= 0 {
		clientID = 1000000
	}

	type rawLine struct {
		OrderLineID int64
		OrderID     int64
		LineNo      int
		SONo        string
		PriceListID int64
		ProductID   int64
		PartNum     string
		ProductName string
		SOPrice     float64
		Currency    string
	}

	rows, err := s.sqlDB().Query(`
		SELECT DISTINCT
			ol.c_orderline_id,
			ol.c_order_id,
			COALESCE(ol.line, 0),
			COALESCE(o.documentno, ''),
			COALESCE(o.m_pricelist_id, 0),
			ol.m_product_id,
			COALESCE(NULLIF(TRIM(bpp.vendorproductno), ''), p.value, '') AS part_num,
			COALESCE(p.name, ''),
			COALESCE(ol.priceactual, 0),
			COALESCE(cur.iso_code, 'IDR')
		FROM m_inoutline iol
		INNER JOIN m_inout io ON io.m_inout_id = iol.m_inout_id
		INNER JOIN c_orderline ol ON ol.c_orderline_id = iol.c_orderline_id
		INNER JOIN c_order o ON o.c_order_id = ol.c_order_id
		INNER JOIN m_product p ON p.m_product_id = ol.m_product_id
		LEFT JOIN c_bpartner_product bpp ON bpp.m_product_id = p.m_product_id AND bpp.c_bpartner_id = o.c_bpartner_id
		LEFT JOIN c_currency cur ON cur.c_currency_id = o.c_currency_id
		WHERE io.issotrx = 'Y'
		  AND io.movementtype = 'C-'
		  AND io.sppno = $1
		  AND io.docstatus IN ('CO', 'CL')
		  AND io.ad_client_id = $2
		  AND iol.isactive = 'Y'
		ORDER BY COALESCE(o.documentno, '') ASC, COALESCE(ol.line, 0) ASC
	`, sppno, clientID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var lines []rawLine
	plIDSet := make(map[int64]bool)
	var plIDs []int64
	for rows.Next() {
		var l rawLine
		if err := rows.Scan(
			&l.OrderLineID, &l.OrderID, &l.LineNo, &l.SONo,
			&l.PriceListID, &l.ProductID, &l.PartNum, &l.ProductName,
			&l.SOPrice, &l.Currency,
		); err != nil {
			return nil, err
		}
		lines = append(lines, l)
		if l.PriceListID > 0 && !plIDSet[l.PriceListID] {
			plIDSet[l.PriceListID] = true
			plIDs = append(plIDs, l.PriceListID)
		}
	}

	type verInfo struct {
		VersionID     int64
		VersionName   string
		PriceListName string
		Precision     int
	}
	selectedVerByPL := make(map[int64]verInfo)
	pricelists := make([]PricelistGroup, 0, len(plIDs))

	for _, plID := range plIDs {
		vRows, err := s.sqlDB().Query(`
			SELECT
				plv.m_pricelist_version_id,
				COALESCE(plv.name, ''),
				COALESCE(TO_CHAR(plv.validfrom, 'YYYY-MM-DD'), ''),
				COALESCE(TO_CHAR(plv.validfrom, 'DD Mon YYYY'), ''),
				COALESCE(pl.name, ''),
				COALESCE(pl.priceprecision, 0)
			FROM m_pricelist_version plv
			INNER JOIN m_pricelist pl ON pl.m_pricelist_id = plv.m_pricelist_id
			WHERE plv.m_pricelist_id = $1
			  AND plv.isactive = 'Y'
			ORDER BY plv.validfrom DESC, plv.m_pricelist_version_id DESC
		`, plID)
		if err != nil {
			continue
		}

		var opts []PricelistVersionOption
		var plName string
		var plPrec int
		for vRows.Next() {
			var opt PricelistVersionOption
			if err := vRows.Scan(&opt.VersionID, &opt.Name, &opt.ValidFrom, &opt.ValidFromFormatted, &plName, &plPrec); err == nil {
				opt.IsLatest = len(opts) == 0
				opts = append(opts, opt)
			}
		}
		vRows.Close()

		if len(opts) == 0 {
			continue
		}

		selOpt := opts[0]
		if reqVerID, ok := requestedVersions[plID]; ok && reqVerID > 0 {
			for _, o := range opts {
				if o.VersionID == reqVerID {
					selOpt = o
					break
				}
			}
		}

		selectedVerByPL[plID] = verInfo{
			VersionID:     selOpt.VersionID,
			VersionName:   selOpt.Name,
			PriceListName: plName,
			Precision:     plPrec,
		}
		pricelists = append(pricelists, PricelistGroup{
			PriceListID:       plID,
			PriceListName:     plName,
			SelectedVersionID: selOpt.VersionID,
			Versions:          opts,
		})
	}

	items := make([]SyncPriceItem, 0, len(lines))
	diffCount := 0

	for _, l := range lines {
		vi := selectedVerByPL[l.PriceListID]
		var plPrice float64
		if vi.VersionID > 0 {
			_ = s.sqlDB().QueryRow(`
				SELECT COALESCE(pricestd, 0)
				FROM m_productprice
				WHERE m_pricelist_version_id = $1
				  AND m_product_id = $2
				  AND isactive = 'Y'
				LIMIT 1
			`, vi.VersionID, l.ProductID).Scan(&plPrice)
		}

		hasDiff := math.Abs(l.SOPrice-plPrice) > 0.0001
		if hasDiff {
			diffCount++
		}

		items = append(items, SyncPriceItem{
			OrderLineID:        l.OrderLineID,
			OrderID:            l.OrderID,
			PriceListID:        l.PriceListID,
			PriceListVersionID: vi.VersionID,
			SONo:               l.SONo,
			LineNo:             l.LineNo,
			PartNum:            l.PartNum,
			ProductName:        l.ProductName,
			SOPrice:            l.SOPrice,
			PricelistPrice:     plPrice,
			PriceListName:      vi.PriceListName,
			VersionName:        vi.VersionName,
			HasDiff:            hasDiff,
			Currency:           l.Currency,
			Precision:          vi.Precision,
		})
	}

	return &SyncPricesResponse{
		SppNo:      sppno,
		Pricelists: pricelists,
		Items:      items,
		TotalItems: len(items),
		DiffCount:  diffCount,
	}, nil
}

func (s *Service) SyncPrice(token string, clientID int64, req SyncPriceRequest) (int, error) {
	if clientID <= 0 {
		clientID = 1000000
	}

	var lineIDs []int64
	if req.OrderLineID > 0 {
		lineIDs = []int64{req.OrderLineID}
	} else if len(req.OrderLineIDs) > 0 {
		lineIDs = req.OrderLineIDs
	} else if strings.TrimSpace(req.SppNo) != "" {
		rows, err := s.sqlDB().Query(`
			SELECT DISTINCT iol.c_orderline_id
			FROM m_inoutline iol
			INNER JOIN m_inout io ON io.m_inout_id = iol.m_inout_id
			WHERE io.issotrx = 'Y'
			  AND io.movementtype = 'C-'
			  AND io.sppno = $1
			  AND io.docstatus IN ('CO', 'CL')
			  AND io.ad_client_id = $2
			  AND iol.isactive = 'Y'
			  AND iol.c_orderline_id IS NOT NULL
		`, req.SppNo, clientID)
		if err != nil {
			return 0, err
		}
		for rows.Next() {
			var id int64
			if rows.Scan(&id) == nil && id > 0 {
				lineIDs = append(lineIDs, id)
			}
		}
		rows.Close()
	}

	if len(lineIDs) == 0 {
		return 0, fmt.Errorf("no order lines selected to synchronize")
	}

	updatedOrderIDs := make(map[int64]bool)
	synced := 0
	for _, olID := range lineIDs {
		var orderID, productID, plID int64
		var qtyOrdered, qtyEntered, whtRate, adwWhtRate float64
		var isWht, adwIsWht string
		err := s.sqlDB().QueryRow(`
			SELECT
				ol.c_order_id,
				ol.m_product_id,
				COALESCE(o.m_pricelist_id, 0),
				COALESCE(ol.qtyordered, 0),
				COALESCE(ol.qtyentered, 0),
				COALESCE(ol.iswithholding, 'N'),
				COALESCE(ol.adw_iswithholding, 'N'),
				COALESCE(ol.withholdingrate, 0),
				COALESCE(ol.adw_withholdingrate, 0)
			FROM c_orderline ol
			INNER JOIN c_order o ON o.c_order_id = ol.c_order_id
			WHERE ol.c_orderline_id = $1
		`, olID).Scan(
			&orderID, &productID, &plID, &qtyOrdered, &qtyEntered,
			&isWht, &adwIsWht, &whtRate, &adwWhtRate,
		)
		if err != nil || plID <= 0 {
			continue
		}

		// Resolve active pricelist version
		var verID int64
		reqVerID := req.Versions[plID]
		if reqVerID <= 0 {
			reqVerID = req.PriceListVersionID
		}
		if reqVerID > 0 {
			_ = s.sqlDB().QueryRow(`
				SELECT m_pricelist_version_id FROM m_pricelist_version
				WHERE m_pricelist_id = $1 AND m_pricelist_version_id = $2 AND isactive = 'Y'
			`, plID, reqVerID).Scan(&verID)
		} else {
			_ = s.sqlDB().QueryRow(`
				SELECT m_pricelist_version_id FROM m_pricelist_version
				WHERE m_pricelist_id = $1 AND isactive = 'Y'
				ORDER BY validfrom DESC, m_pricelist_version_id DESC
				LIMIT 1
			`, plID).Scan(&verID)
		}
		if verID <= 0 {
			continue
		}

		var priceStd, priceList float64
		err = s.sqlDB().QueryRow(`
			SELECT COALESCE(pricestd, 0), COALESCE(pricelist, 0)
			FROM m_productprice
			WHERE m_pricelist_version_id = $1 AND m_product_id = $2 AND isactive = 'Y'
			LIMIT 1
		`, verID, productID).Scan(&priceStd, &priceList)
		if err != nil {
			continue
		}

		if priceList <= 0 {
			priceList = priceStd
		}
		qty := qtyOrdered
		if qty <= 0 {
			qty = qtyEntered
		}
		if qty <= 0 {
			qty = 1
		}
		newNet := math.Round(qty*priceStd*100) / 100

		if isWht == "Y" || adwIsWht == "Y" {
			rate := adwWhtRate
			if rate == 0 {
				rate = whtRate
			}
			whtAmt := math.Round(newNet*rate) / 100.0
			_, err = s.sqlDB().Exec(`
				UPDATE c_orderline
				SET priceactual = $1,
				    priceentered = $1,
				    pricelist = $2,
				    linenetamt = $3,
				    adw_withholdingamount = $4,
				    withholdingamount = $4,
				    updated = NOW()
				WHERE c_orderline_id = $5
			`, priceStd, priceList, newNet, whtAmt, olID)
		} else {
			_, err = s.sqlDB().Exec(`
				UPDATE c_orderline
				SET priceactual = $1,
				    priceentered = $1,
				    pricelist = $2,
				    linenetamt = $3,
				    updated = NOW()
				WHERE c_orderline_id = $4
			`, priceStd, priceList, newNet, olID)
		}
		if err != nil {
			return synced, fmt.Errorf("failed to update order line %d: %w", olID, err)
		}

		updatedOrderIDs[orderID] = true
		synced++
	}

	// Recalculate totals for all affected Sales Orders
	for orderID := range updatedOrderIDs {
		var newTotalLines, newWithholding float64
		_ = s.sqlDB().QueryRow(`
			SELECT
				COALESCE(SUM(linenetamt), 0),
				COALESCE(SUM(COALESCE(adw_withholdingamount, withholdingamount, 0)), 0)
			FROM c_orderline
			WHERE c_order_id = $1
		`, orderID).Scan(&newTotalLines, &newWithholding)

		var taxRate float64
		_ = s.sqlDB().QueryRow(`
			SELECT COALESCE(t.rate, 0)
			FROM c_order o
			LEFT JOIN c_tax t ON t.c_tax_id = o.c_tax_id
			WHERE o.c_order_id = $1
		`, orderID).Scan(&taxRate)

		taxAmt := math.Round(newTotalLines*taxRate) / 100.0
		grandTotal := newTotalLines + taxAmt

		_, _ = s.sqlDB().Exec(`
			UPDATE c_order
			SET totallines = $1,
			    grandtotal = $2,
			    adw_withholdingamount = $3,
			    withholdingamount = $3,
			    updated = NOW()
			WHERE c_order_id = $4
		`, newTotalLines, grandTotal, newWithholding, orderID)
	}

	return synced, nil
}
