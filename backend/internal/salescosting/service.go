package salescosting

import (
	"database/sql"
	"fmt"
	"math"
	"strings"

	"factoryhub-go/internal/database"
)

type Service struct {
	db *database.DBInstance
}

func NewService(db *database.DBInstance) *Service {
	return &Service{db: db}
}

func (s *Service) sqlDB() *sql.DB {
	db, _ := s.db.DB.DB()
	return db
}

func (s *Service) GetOptions(clientID int64) (*OptionsResponse, error) {
	if clientID <= 0 {
		clientID = 1000000
	}

	rows, err := s.sqlDB().Query(`
		SELECT bp.c_bpartner_id, COALESCE(bp.value, ''), COALESCE(bp.name, '')
		FROM c_bpartner bp
		WHERE bp.ad_client_id = $1
		  AND bp.isactive = 'Y'
		  AND (
			EXISTS (
				SELECT 1 FROM adw_sales_costing sc
				WHERE sc.c_bpartner_id = bp.c_bpartner_id
				  AND sc.ad_client_id = $1
				  AND sc.isactive = 'Y'
			)
			OR EXISTS (
				SELECT 1 FROM m_product p
				INNER JOIN m_product_category pc ON pc.m_product_category_id = p.m_product_category_id
				WHERE split_part(p.versionno, '-', 1) = bp.value
				  AND p.ad_client_id = $1
				  AND p.isactive = 'Y'
				  AND p.issold = 'Y'
				  AND pc.value IN ('FG', 'FG Inj')
			)
		  )
		ORDER BY bp.value ASC
	`, clientID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	customers := make([]CustomerOption, 0)
	for rows.Next() {
		var c CustomerOption
		if rows.Scan(&c.ID, &c.Value, &c.Name) == nil {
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

const sellingPriceSubquery = `(
	SELECT pp.pricestd
	FROM m_productprice pp
	INNER JOIN m_pricelist_version plv ON plv.m_pricelist_version_id = pp.m_pricelist_version_id
	INNER JOIN m_pricelist pl ON pl.m_pricelist_id = plv.m_pricelist_id
	WHERE pp.m_product_id = p.m_product_id
	  AND pl.ad_client_id = $1
	  AND pl.issopricelist = 'Y'
	  AND pp.isactive = 'Y'
	  AND plv.isactive = 'Y'
	  AND plv.validfrom <= NOW()
	ORDER BY plv.validfrom DESC, plv.m_pricelist_version_id DESC
	LIMIT 1
)`

const baseFromSQL = `
	FROM m_product p
	INNER JOIN m_product_category pc ON pc.m_product_category_id = p.m_product_category_id
	LEFT JOIN adw_sales_costing sc ON sc.m_product_id = p.m_product_id
		AND sc.ad_client_id = $1
		AND sc.isactive = 'Y'
		AND sc.version = (
			SELECT MAX(x.version)
			FROM adw_sales_costing x
			WHERE x.ad_client_id = sc.ad_client_id
			  AND x.m_product_id = sc.m_product_id
			  AND x.isactive = 'Y'
		)
	WHERE p.ad_client_id = $1
	  AND p.isactive = 'Y'
	  AND p.issold = 'Y'
	  AND pc.value IN ('FG', 'FG Inj')
`

func (s *Service) List(
	clientID int64,
	search string,
	bpartnerID int64,
	status string,
	page int,
	perPage int,
	exportAll bool,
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

	// 1. Stats
	var stats Stats
	statsSQL := fmt.Sprintf(`
		SELECT
			COUNT(*),
			COUNT(*) FILTER (WHERE sc.adw_sales_costing_id IS NOT NULL),
			COUNT(*) FILTER (WHERE sc.adw_sales_costing_id IS NOT NULL AND sc.totalprice - 0.5 > %s),
			COUNT(*) FILTER (WHERE sc.docstatus = 'DR')
		%s
	`, sellingPriceSubquery, baseFromSQL)
	_ = s.sqlDB().QueryRow(statsSQL, clientID).Scan(&stats.Total, &stats.Costed, &stats.Above, &stats.Draft)
	stats.None = stats.Total - stats.Costed

	// 2. Dynamic Filters
	args := []any{clientID}
	argIdx := 2
	var where []string

	switch strings.ToLower(strings.TrimSpace(status)) {
	case "costed":
		where = append(where, "AND sc.adw_sales_costing_id IS NOT NULL")
	case "none":
		where = append(where, "AND sc.adw_sales_costing_id IS NULL")
	case "draft":
		where = append(where, "AND sc.docstatus = 'DR'")
	case "approved":
		where = append(where, "AND sc.docstatus = 'AP'")
	case "above":
		where = append(where, fmt.Sprintf("AND sc.adw_sales_costing_id IS NOT NULL AND sc.totalprice - 0.5 > %s", sellingPriceSubquery))
	}

	if q := strings.TrimSpace(search); q != "" {
		where = append(where, fmt.Sprintf(`AND (
			p.value ILIKE $%d OR
			p.name ILIKE $%d OR
			split_part(p.versionno, '-', 1) ILIKE $%d OR
			COALESCE(bp.value, '') ILIKE $%d OR
			COALESCE(bp.name, '') ILIKE $%d
		)`, argIdx, argIdx, argIdx, argIdx, argIdx))
		args = append(args, "%"+q+"%")
		argIdx++
	}

	if bpartnerID > 0 {
		var bpVal string
		_ = s.sqlDB().QueryRow(`SELECT COALESCE(value, '') FROM c_bpartner WHERE c_bpartner_id = $1 AND ad_client_id = $2`, bpartnerID, clientID).Scan(&bpVal)
		if bpVal != "" {
			where = append(where, fmt.Sprintf("AND (sc.c_bpartner_id = $%d OR (sc.c_bpartner_id IS NULL AND split_part(p.versionno, '-', 1) = $%d))", argIdx, argIdx+1))
			args = append(args, bpartnerID, bpVal)
			argIdx += 2
		} else {
			where = append(where, fmt.Sprintf("AND sc.c_bpartner_id = $%d", argIdx))
			args = append(args, bpartnerID)
			argIdx++
		}
	}

	whereSQL := strings.Join(where, " ")

	// Count
	var total int
	countSQL := fmt.Sprintf(`
		SELECT COUNT(*)
		%s
		LEFT JOIN c_bpartner bp ON bp.c_bpartner_id = sc.c_bpartner_id
		%s
	`, baseFromSQL, whereSQL)
	// Note: baseFromSQL already has WHERE, so we place LEFT JOIN before WHERE in a clean query:
	fullFrom := `
		FROM m_product p
		INNER JOIN m_product_category pc ON pc.m_product_category_id = p.m_product_category_id
		LEFT JOIN adw_sales_costing sc ON sc.m_product_id = p.m_product_id
			AND sc.ad_client_id = $1
			AND sc.isactive = 'Y'
			AND sc.version = (
				SELECT MAX(x.version)
				FROM adw_sales_costing x
				WHERE x.ad_client_id = sc.ad_client_id
				  AND x.m_product_id = sc.m_product_id
				  AND x.isactive = 'Y'
			)
		LEFT JOIN c_bpartner bp ON bp.c_bpartner_id = sc.c_bpartner_id
		LEFT JOIN m_product rp ON rp.m_product_id = sc.resin_product_id
		WHERE p.ad_client_id = $1
		  AND p.isactive = 'Y'
		  AND p.issold = 'Y'
		  AND pc.value IN ('FG', 'FG Inj')
	`
	countSQL = fmt.Sprintf(`SELECT COUNT(*) %s %s`, fullFrom, whereSQL)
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

	limitClause := ""
	queryArgs := append([]any{}, args...)
	if exportAll {
		limitClause = " LIMIT 10000"
	} else {
		offset := (page - 1) * perPage
		limitClause = fmt.Sprintf(" LIMIT $%d OFFSET $%d", argIdx, argIdx+1)
		queryArgs = append(queryArgs, perPage, offset)
	}

	dataSQL := fmt.Sprintf(`
		SELECT
			sc.adw_sales_costing_id,
			p.m_product_id,
			COALESCE(p.value, ''),
			COALESCE(p.name, ''),
			COALESCE(NULLIF(bp.value, ''), NULLIF(split_part(p.versionno, '-', 1), ''), ''),
			COALESCE(bp.name, ''),
			COALESCE(rp.name, ''),
			sc.materialcost,
			sc.injectioncost,
			sc.totalexpensecost,
			sc.overhead,
			sc.profit,
			sc.totalprice,
			%s AS selling_price,
			sc.version,
			COALESCE(sc.docstatus, ''),
			COALESCE(TO_CHAR(sc.updated, 'YYYY-MM-DD'), ''),
			COALESCE(sc.description, ''),
			sc.partweight_gr,
			sc.runnerweight_gr,
			sc.cycletime,
			sc.cavity,
			COALESCE(p.partweight, 0),
			COALESCE(p.runnerweight, 0),
			COALESCE(p.cycletime, 0),
			COALESCE(p.cavity, 0)
		%s
		%s
		ORDER BY CASE WHEN sc.adw_sales_costing_id IS NULL THEN 1 ELSE 0 END ASC, sc.updated DESC NULLS LAST, p.value ASC
		%s
	`, sellingPriceSubquery, fullFrom, whereSQL, limitClause)

	rows, err := s.sqlDB().Query(dataSQL, queryArgs...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := make([]CostingRow, 0)
	for rows.Next() {
		var r CostingRow
		var costingID sql.NullInt64
		var matCost, injCost, expCost, overhead, profit, totalPrice, sellPrice sql.NullFloat64
		var partWt, runnerWt, cycleTime, cavity sql.NullFloat64
		var ver sql.NullInt64

		if err := rows.Scan(
			&costingID,
			&r.ProductID,
			&r.ProductValue,
			&r.ProductName,
			&r.CustomerCode,
			&r.CustomerName,
			&r.ResinName,
			&matCost,
			&injCost,
			&expCost,
			&overhead,
			&profit,
			&totalPrice,
			&sellPrice,
			&ver,
			&r.DocStatus,
			&r.Updated,
			&r.Description,
			&partWt,
			&runnerWt,
			&cycleTime,
			&cavity,
			&r.MasterPartWeight,
			&r.MasterRunnerWt,
			&r.MasterCycleTime,
			&r.MasterCavity,
		); err != nil {
			return nil, err
		}

		if costingID.Valid {
			v := costingID.Int64
			r.CostingID = &v
		}
		if matCost.Valid {
			v := matCost.Float64
			r.MaterialCost = &v
		}
		if injCost.Valid {
			v := injCost.Float64
			r.InjectionCost = &v
		}
		if expCost.Valid {
			v := expCost.Float64
			r.TotalExpenseCost = &v
		}
		if overhead.Valid {
			v := overhead.Float64
			r.Overhead = &v
		}
		if profit.Valid {
			v := profit.Float64
			r.Profit = &v
		}
		if totalPrice.Valid {
			v := totalPrice.Float64
			r.TotalPrice = &v
		}
		if sellPrice.Valid {
			v := sellPrice.Float64
			r.SellingPrice = &v
		}
		if ver.Valid {
			v := int(ver.Int64)
			r.Version = &v
		}
		if partWt.Valid {
			v := partWt.Float64
			r.PartWeight = &v
		}
		if runnerWt.Valid {
			v := runnerWt.Float64
			r.RunnerWeight = &v
		}
		if cycleTime.Valid {
			v := cycleTime.Float64
			r.CycleTime = &v
		}
		if cavity.Valid {
			v := cavity.Float64
			r.Cavity = &v
		}

		if r.TotalPrice != nil && r.SellingPrice != nil && *r.SellingPrice > 0 {
			diff := *r.TotalPrice - *r.SellingPrice
			pct := (diff / *r.SellingPrice) * 100
			r.Diff = &diff
			r.DiffPct = &pct
		}

		items = append(items, r)
	}

	return &ListResponse{
		Stats:      stats,
		Data:       items,
		Total:      total,
		Page:       page,
		PerPage:    perPage,
		TotalPages: totalPages,
	}, nil
}
