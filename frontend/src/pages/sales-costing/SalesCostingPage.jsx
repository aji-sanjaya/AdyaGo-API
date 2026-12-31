import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import * as XLSX from 'xlsx';
import { useTheme } from '../../context/ThemeContext';
import { salesCostingApi } from '../../api/salesCosting';
import ModuleLayout from '../../layouts/ModuleLayout';
import PageLoader from '../../components/ui/PageLoader';
import SalesCostingFilterModal from './SalesCostingFilterModal';
import SalesCostingDetailModal from './SalesCostingDetailModal';
import {
  RefreshCw,
  Search,
  SlidersHorizontal,
  RotateCcw,
  X,
  Calculator,
  CheckCircle2,
  AlertTriangle,
  Package,
  ChevronLeft,
  ChevronRight,
  Loader2,
  FileSpreadsheet,
} from 'lucide-react';

const fmt = (val, dec = 0) =>
  val === null || val === undefined
    ? '-'
    : Number(val).toLocaleString('de-DE', { minimumFractionDigits: dec, maximumFractionDigits: dec });

const formatShortDate = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' });
};

function StatusBadge({ docstatus, hasCosting }) {
  if (!hasCosting) {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
        Not Costed
      </span>
    );
  }
  if (docstatus === 'AP') {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
        Approved
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
      Draft
    </span>
  );
}

export default function SalesCostingPage() {
  const { isDark } = useTheme();

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filters, setFilters] = useState({ c_bpartner_id: '', status: 'all' });

  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [stats, setStats] = useState({ total: 0, costed: 0, none: 0, above: 0, draft: 0 });

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [lastUpdated, setLastUpdated] = useState('');
  const [options, setOptions] = useState(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [selectedRow, setSelectedRow] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    salesCostingApi.getOptions().then(setOptions).catch(() => {});
  }, []);

  const buildParams = useCallback(
    (extra = {}) => ({
      search: debouncedSearch || undefined,
      c_bpartner_id: filters.c_bpartner_id || undefined,
      status: filters.status !== 'all' ? filters.status : undefined,
      page,
      per_page: perPage,
      ...extra,
    }),
    [debouncedSearch, filters, page, perPage]
  );

  const fetchList = useCallback(
    async (isManual = false) => {
      if (isManual) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await salesCostingApi.list(buildParams());
        setRows(res?.data || []);
        setTotal(res?.total || 0);
        setTotalPages(res?.total_pages || 1);
        if (res?.stats) setStats(res.stats);
        setLastUpdated(new Date().toLocaleTimeString('en-GB'));
      } catch (err) {
        console.error('Failed to load sales costing:', err);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [buildParams]
  );

  useEffect(() => {
    fetchList(false);
  }, [fetchList]);

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const res = await salesCostingApi.list(buildParams({ export: 'true' }));
      const exportRows = (res?.data || []).map((r) => ({
        'Part No': r.product_value,
        'Part Name': r.product_name,
        Customer: r.customer_code || r.customer_name || '-',
        Resin: r.resin_name || '-',
        'Material Cost': r.materialcost ?? '',
        'Injection Cost': r.injectioncost ?? '',
        'Expense Cost': r.totalexpensecost ?? '',
        Overhead: r.overhead ?? '',
        Profit: r.profit ?? '',
        'Total Costing': r.totalprice ?? '',
        'Active Selling Price': r.selling_price ?? '',
        Difference: r.diff ?? '',
        'Diff %': r.diff_pct !== null && r.diff_pct !== undefined ? Number(r.diff_pct.toFixed(2)) : '',
        Version: r.version ? `v${r.version}` : '',
        Updated: r.updated || '',
        Status: !r.adw_sales_costing_id ? 'Not Costed' : r.docstatus === 'AP' ? 'Approved' : 'Draft',
      }));
      const ws = XLSX.utils.json_to_sheet(exportRows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Sales Costing');
      XLSX.writeFile(wb, `Sales-Costing-${new Date().toISOString().slice(0, 10)}.xlsx`);
    } catch (err) {
      console.error('Excel export failed:', err);
    } finally {
      setExporting(false);
    }
  };

  const handleResetFilters = () => {
    setFilters({ c_bpartner_id: '', status: 'all' });
    setSearch('');
    setPage(1);
  };

  const activeFilterCount = [filters.c_bpartner_id, filters.status !== 'all'].filter(Boolean).length;

  return (
    <ModuleLayout title="Sales Costing">
      <div className="max-w-[1600px] mx-auto space-y-5">
        {/* Top Header Card */}
        <div
          className={`rounded-3xl border px-5 sm:px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
            isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
          }`}
        >
          <div>
            <div className="flex items-center gap-2 text-[10px] font-mono font-bold tracking-widest uppercase text-cyan-500">
              <Calculator className="w-3.5 h-3.5" />
              <span>SALES COSTING &amp; MARGIN ANALYSIS</span>
            </div>
            <h1 className={`text-xl sm:text-2xl font-extrabold tracking-tight mt-0.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>
              Sales Costing
            </h1>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Compare FG part costing (Material, Injection, Expense, Overhead, Profit) against active selling prices.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {lastUpdated && (
              <span className="text-[11px] font-mono text-slate-400 mr-1 hidden sm:inline">
                Updated {lastUpdated}
              </span>
            )}
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={exporting || loading || total === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-mono font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm transition cursor-pointer disabled:opacity-50"
            >
              {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSpreadsheet className="w-3.5 h-3.5" />}
              <span>Export Excel</span>
            </button>
            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
              type="button"
              onClick={() => fetchList(true)}
              disabled={refreshing || loading}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-mono font-semibold transition cursor-pointer ${
                isDark
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 text-cyan-500 ${refreshing || loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </motion.button>
          </div>
        </div>

        {/* 4 KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              label: 'Total FG Parts',
              value: stats.total.toLocaleString('en-US'),
              sub: `${stats.none} not yet costed`,
              Icon: Package,
              color: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60',
            },
            {
              label: 'Costed Parts',
              value: stats.costed.toLocaleString('en-US'),
              sub: `${stats.draft} in draft status`,
              Icon: CheckCircle2,
              color: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60',
            },
            {
              label: 'Above Selling Price',
              value: stats.above.toLocaleString('en-US'),
              sub: 'Costing exceeds active price',
              Icon: AlertTriangle,
              color: 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60',
            },
            {
              label: 'Not Costed',
              value: stats.none.toLocaleString('en-US'),
              sub: 'Pending initial costing',
              Icon: Calculator,
              color: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60',
            },
          ].map((card) => {
            const Icon = card.Icon;
            return (
              <div
                key={card.label}
                className={`p-4 rounded-2xl border flex items-center justify-between gap-3 ${
                  isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">{card.label}</p>
                  <p className={`text-2xl font-extrabold mt-0.5 truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    {card.value}
                  </p>
                  <p className="text-[11px] font-mono text-slate-400 mt-0.5 truncate">{card.sub}</p>
                </div>
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${card.color}`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>
            );
          })}
        </div>

        {/* Main Table Card */}
        <div
          className={`rounded-3xl border overflow-hidden ${
            isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
          }`}
        >
          <div className={`p-4 sm:p-5 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search part no, part name, customer..."
                className={`w-full pl-10 pr-9 py-2 rounded-xl border text-xs font-mono outline-none transition ${
                  isDark
                    ? 'bg-slate-950 border-slate-800 text-slate-200 focus:border-cyan-500/70'
                    : 'bg-slate-50 border-slate-200 text-slate-800 focus:border-blue-500'
                }`}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setFilterOpen(true)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-mono font-semibold transition cursor-pointer ${
                  activeFilterCount > 0
                    ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-300'
                    : isDark
                      ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Filters</span>
                {activeFilterCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-600 text-white">
                    {activeFilterCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={handleResetFilters}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-mono font-semibold transition cursor-pointer ${
                  isDark
                    ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          {loading ? (
            <div className="py-16">
              <PageLoader message="Loading Sales Costing..." />
            </div>
          ) : rows.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <Calculator className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto" />
              <p className={`text-sm font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                No parts found
              </p>
              <p className="text-xs font-mono text-slate-400">
                Try adjusting your search or filter criteria.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className={isDark ? 'bg-slate-950/70 text-slate-400' : 'bg-slate-50 text-slate-500'}>
                  <tr className={`border-b text-[10px] font-mono uppercase tracking-wider ${isDark ? 'border-slate-800' : 'border-slate-200/80'}`}>
                    <th className="text-left px-4 py-3 font-bold">Part No / Name</th>
                    <th className="text-left px-3 py-3 font-bold">Customer</th>
                    <th className="text-left px-3 py-3 font-bold">Resin</th>
                    <th className="text-right px-3 py-3 font-bold">Material</th>
                    <th className="text-right px-3 py-3 font-bold">Injection</th>
                    <th className="text-right px-3 py-3 font-bold">Expense</th>
                    <th className="text-right px-3 py-3 font-bold">O/H+P</th>
                    <th className="text-right px-3 py-3 font-bold">Total Cost</th>
                    <th className="text-right px-3 py-3 font-bold whitespace-nowrap">Selling Price / Diff</th>
                    <th className="text-center px-4 py-3 font-bold">Status</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isDark ? 'divide-slate-800/70' : 'divide-slate-100'}`}>
                  {rows.map((r) => {
                    const hasCosting = Boolean(r.adw_sales_costing_id);
                    const ohp = hasCosting ? Number(r.overhead || 0) + Number(r.profit || 0) : null;
                    const diffAbove = r.diff !== null && r.diff !== undefined && r.diff > 0.5;
                    const diffBelow = r.diff !== null && r.diff !== undefined && r.diff < -0.5;
                    return (
                      <tr
                        key={r.m_product_id}
                        onClick={() => setSelectedRow(r)}
                        className={`cursor-pointer transition ${isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50/80'}`}
                      >
                        <td className="px-4 py-3 max-w-[230px]">
                          <div className="font-mono font-bold text-blue-600 dark:text-cyan-400 truncate">
                            {r.product_value}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate" title={r.product_name}>
                            {r.product_name}
                          </div>
                        </td>
                        <td
                          className={`px-3 py-3 font-mono font-semibold whitespace-nowrap ${isDark ? 'text-slate-200' : 'text-slate-800'}`}
                          title={r.customer_name || r.customer_code}
                        >
                          {r.customer_code || r.customer_name || '-'}
                        </td>
                        <td className="px-3 py-3 text-[11px] text-slate-600 dark:text-slate-300 max-w-[180px] truncate" title={r.resin_name}>
                          {r.resin_name || '-'}
                        </td>
                        <td className="px-3 py-3 font-mono text-right whitespace-nowrap text-slate-600 dark:text-slate-300">
                          {fmt(r.materialcost, 0)}
                        </td>
                        <td className="px-3 py-3 font-mono text-right whitespace-nowrap text-slate-600 dark:text-slate-300">
                          {fmt(r.injectioncost, 0)}
                        </td>
                        <td className="px-3 py-3 font-mono text-right whitespace-nowrap text-slate-600 dark:text-slate-300">
                          {fmt(r.totalexpensecost, 0)}
                        </td>
                        <td className="px-3 py-3 font-mono text-right whitespace-nowrap text-slate-600 dark:text-slate-300">
                          {fmt(ohp, 0)}
                        </td>
                        <td className={`px-3 py-3 font-mono text-right font-extrabold whitespace-nowrap ${isDark ? 'text-white' : 'text-slate-900'}`}>
                          {fmt(r.totalprice, 0)}
                        </td>
                        <td className="px-3 py-3 font-mono text-right whitespace-nowrap">
                          <div className={`font-semibold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                            {fmt(r.selling_price, 0)}
                          </div>
                          {r.diff !== null && r.diff !== undefined && (
                            <div className="mt-0.5">
                              <span
                                className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                  diffAbove
                                    ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400'
                                    : diffBelow
                                      ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400'
                                      : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                                }`}
                              >
                                {r.diff > 0 ? '+' : ''}
                                {fmt(r.diff, 0)} ({r.diff_pct !== null ? `${r.diff_pct.toFixed(1)}%` : '0.0%'})
                              </span>
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center whitespace-nowrap">
                          <StatusBadge docstatus={r.docstatus} hasCosting={hasCosting} />
                          {hasCosting && (
                            <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                              {r.version ? `v${r.version}` : ''}
                              {r.version && r.updated ? ' · ' : ''}
                              {r.updated ? formatShortDate(r.updated) : ''}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {!loading && total > 0 && (
            <div
              className={`px-5 py-3.5 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-mono ${
                isDark ? 'border-slate-800 text-slate-400' : 'border-slate-100 text-slate-500'
              }`}
            >
              <div className="flex items-center gap-3">
                <span>
                  Showing <strong>{(page - 1) * perPage + 1}</strong>–<strong>{Math.min(page * perPage, total)}</strong> of{' '}
                  <strong>{total.toLocaleString('en-US')}</strong> parts
                </span>
                <select
                  value={perPage}
                  onChange={(e) => {
                    setPerPage(Number(e.target.value));
                    setPage(1);
                  }}
                  className={`px-2 py-1 rounded-lg border text-xs outline-none ${
                    isDark ? 'bg-slate-950 border-slate-800 text-slate-200' : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  {[25, 50, 100].map((n) => (
                    <option key={n} value={n}>
                      {n} / page
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className={`p-1.5 rounded-lg border transition cursor-pointer disabled:opacity-40 ${
                    isDark ? 'border-slate-800 hover:bg-slate-800' : 'border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-2">
                  Page <strong>{page}</strong> / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className={`p-1.5 rounded-lg border transition cursor-pointer disabled:opacity-40 ${
                    isDark ? 'border-slate-800 hover:bg-slate-800' : 'border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <SalesCostingFilterModal
        isOpen={filterOpen}
        onClose={() => setFilterOpen(false)}
        filters={filters}
        onApply={(next) => {
          setFilters(next);
          setPage(1);
        }}
        onReset={handleResetFilters}
        options={options}
      />

      {selectedRow && (
        <SalesCostingDetailModal row={selectedRow} onClose={() => setSelectedRow(null)} />
      )}
    </ModuleLayout>
  );
}
