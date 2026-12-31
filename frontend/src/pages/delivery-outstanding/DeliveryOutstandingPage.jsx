import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import * as XLSX from 'xlsx';
import { useTheme } from '../../context/ThemeContext';
import { deliveryOutstandingApi } from '../../api/deliveryOutstanding';
import ModuleLayout from '../../layouts/ModuleLayout';
import PageLoader from '../../components/ui/PageLoader';
import DeliveryOutstandingFilterModal from './DeliveryOutstandingFilterModal';
import DeliveryOutstandingPrintModal from './DeliveryOutstandingPrintModal';
import {
  RefreshCw,
  Search,
  SlidersHorizontal,
  RotateCcw,
  X,
  Truck,
  Package,
  Clock,
  Users,
  ChevronLeft,
  ChevronRight,
  Loader2,
  FileSpreadsheet,
  FileText,
  AlertCircle,
} from 'lucide-react';

const formatDateISO = (d) => {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const getDefaultFilters = () => {
  const today = formatDateISO(new Date());
  return {
    c_bpartner_id: '',
    poreference: '',
    doreference: '',
    start_date: today,
    end_date: today,
  };
};

const formatDateDisplay = (dateStr) => {
  if (!dateStr) return '-';
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

const formatQty = (val) =>
  Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export default function DeliveryOutstandingPage() {
  const { isDark } = useTheme();

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filters, setFilters] = useState(getDefaultFilters);

  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [summary, setSummary] = useState({
    total_lines: 0,
    total_customers: 0,
    total_orders: 0,
    total_qty_ordered: 0,
    total_qty_delivered: 0,
    total_qty_minus: 0,
    total_unconfirmed: 0,
    total_in_transit: 0,
    working_days: 0,
  });

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [lastUpdated, setLastUpdated] = useState('');
  const [options, setOptions] = useState(null);
  const [filterOpen, setFilterOpen] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    deliveryOutstandingApi.getOptions().then(setOptions).catch(() => {});
  }, []);

  const buildParams = useCallback(
    (extra = {}) => ({
      search: debouncedSearch || undefined,
      c_bpartner_id: filters.c_bpartner_id || undefined,
      poreference: filters.poreference || undefined,
      doreference: filters.doreference || undefined,
      start_date: filters.start_date || undefined,
      end_date: filters.end_date || undefined,
      page,
      per_page: perPage,
      ...extra,
    }),
    [debouncedSearch, filters, page, perPage]
  );

  const fetchReport = useCallback(
    async (isManual = false) => {
      if (isManual) setRefreshing(true);
      else setLoading(true);
      setErrorMsg('');
      try {
        const res = await deliveryOutstandingApi.getReport(buildParams());
        setRows(res?.data || []);
        setTotal(res?.total || 0);
        setTotalPages(res?.total_pages || 1);
        if (res?.summary) setSummary(res.summary);
        setLastUpdated(new Date().toLocaleTimeString('en-GB'));
      } catch (err) {
        const msg = err?.response?.data?.error || 'Failed to load Delivery Outstanding report.';
        setErrorMsg(msg);
        setRows([]);
        setTotal(0);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [buildParams]
  );

  useEffect(() => {
    fetchReport(false);
  }, [fetchReport]);

  const handleApplyFilters = (next) => {
    setFilters(next);
    setPage(1);
  };

  const handleResetFilters = () => {
    setFilters(getDefaultFilters());
    setSearch('');
    setPage(1);
  };

  const handleExportExcel = async () => {
    setExportingExcel(true);
    try {
      const res = await deliveryOutstandingApi.getReport(buildParams({ export: 'true' }));
      const exportRows = (res?.data || []).map((r) => ({
        'Customer Name': r.customer_name || '-',
        'SO No': r.documentno || '-',
        'PO Reference': r.poreference || '-',
        'DO Reference': r.doreference || '-',
        'Date Ordered': formatDateDisplay(r.dateordered),
        'Date Promised': formatDateDisplay(r.datepromised),
        Line: r.line,
        'Product ID': r.product_id || '-',
        'Product Name': r.product_name || '-',
        'JO Number': r.jo_number || '',
        'Qty Ordered': Number(r.qtyordered || 0),
        'Qty Delivered': Number(r.qtydelivered || 0),
        'Qty Minus Delivery': Number(r.qtytodeliver2 || 0),
        'Qty Unconfirmed': Number(r.qtyunconfirmed || 0),
        'Qty In Transit': Number(r.qtyintransit || 0),
        UoM: r.uomsymbol || '',
      }));

      const ws = XLSX.utils.json_to_sheet(exportRows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Delivery Outstanding');
      const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
      XLSX.writeFile(wb, `SO_Delivery_Outstanding_${stamp}.xlsx`);
    } catch (err) {
      setErrorMsg(err?.response?.data?.error || 'Failed to export Excel.');
    } finally {
      setExportingExcel(false);
    }
  };

  const handleOpenPdfPreview = () => {
    setPrintOpen(true);
  };

  const selectedCustomerLabel = (options?.customers || []).find(
    (c) => String(c.id) === String(filters.c_bpartner_id)
  )?.label;

  const activeFilterCount = [
    filters.c_bpartner_id,
    filters.poreference,
    filters.doreference,
  ].filter(Boolean).length;

  return (
    <ModuleLayout title="Delivery Outstanding">
      <div className="max-w-[1600px] mx-auto space-y-5">
        {/* Top Header Card */}
        <div
          className={`rounded-3xl border px-5 sm:px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
            isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
          }`}
        >
          <div>
            <div className="flex items-center gap-2 text-[10px] font-mono font-bold tracking-widest uppercase text-cyan-500">
              <Truck className="w-3.5 h-3.5" />
              <span>SALES &amp; LOGISTICS REPORT</span>
            </div>
            <h1 className={`text-xl sm:text-2xl font-extrabold tracking-tight mt-0.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>
              Delivery Outstanding Report
            </h1>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Track open Sales Order delivery lines, unconfirmed shipments, and in-transit quantities by promised date (max 30 working days).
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
              disabled={exportingExcel || loading || total === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-mono font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm transition cursor-pointer disabled:opacity-50"
            >
              {exportingExcel ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSpreadsheet className="w-3.5 h-3.5" />}
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={handleOpenPdfPreview}
              disabled={loading || total === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-mono font-bold text-white bg-rose-600 hover:bg-rose-700 shadow-sm transition cursor-pointer disabled:opacity-50"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>PDF Preview</span>
            </button>
            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
              type="button"
              onClick={() => fetchReport(true)}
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

        {/* Error Alert */}
        {errorMsg && (
          <div className="rounded-2xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 flex items-center justify-between gap-3 text-xs font-mono text-rose-700 dark:text-rose-300">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button type="button" onClick={() => setErrorMsg('')} className="cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* 4 KPI Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              label: 'Outstanding Lines',
              value: summary.total_lines.toLocaleString('en-US'),
              sub: `${summary.total_orders} SO · ${summary.working_days} working days`,
              Icon: Package,
              color: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60',
            },
            {
              label: 'Customers Affected',
              value: summary.total_customers.toLocaleString('en-US'),
              sub: 'Active customers with open qty',
              Icon: Users,
              color: 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60',
            },
            {
              label: 'Qty Minus Delivery',
              value: formatQty(summary.total_qty_minus),
              sub: `Ordered: ${formatQty(summary.total_qty_ordered)}`,
              Icon: Clock,
              color: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60',
            },
            {
              label: 'Unconfirmed / In Transit',
              value: `${formatQty(summary.total_unconfirmed)} / ${formatQty(summary.total_in_transit)}`,
              sub: `Delivered: ${formatQty(summary.total_qty_delivered)}`,
              Icon: Truck,
              color: 'text-cyan-600 dark:text-cyan-400 bg-cyan-50 dark:bg-cyan-950/60',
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
                  <p className={`text-xl sm:text-2xl font-extrabold mt-0.5 truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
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
          {/* Toolbar */}
          <div className={`p-4 sm:p-5 border-b space-y-3 ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search customer, SO no, PO/DO ref, product..."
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

            {/* Active Filter Chips */}
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
              <span className={`px-2.5 py-1 rounded-lg border ${isDark ? 'bg-slate-950 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-600'}`}>
                Promised: <strong>{formatDateDisplay(filters.start_date)}</strong> → <strong>{formatDateDisplay(filters.end_date)}</strong>
              </span>
              {selectedCustomerLabel && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                  Customer: {selectedCustomerLabel}
                  <button
                    type="button"
                    onClick={() => setFilters((p) => ({ ...p, c_bpartner_id: '' }))}
                    className="cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              {filters.poreference && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cyan-50 dark:bg-cyan-950/50 text-cyan-700 dark:text-cyan-300 border border-cyan-200 dark:border-cyan-800">
                  PO Ref: {filters.poreference}
                  <button
                    type="button"
                    onClick={() => setFilters((p) => ({ ...p, poreference: '' }))}
                    className="cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              {filters.doreference && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                  DO Ref: {filters.doreference}
                  <button
                    type="button"
                    onClick={() => setFilters((p) => ({ ...p, doreference: '' }))}
                    className="cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
            </div>
          </div>

          {/* Data Table */}
          {loading ? (
            <div className="py-16">
              <PageLoader message="Loading Delivery Outstanding report..." />
            </div>
          ) : rows.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <Package className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto" />
              <p className={`text-sm font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                No outstanding delivery lines found
              </p>
              <p className="text-xs font-mono text-slate-400">
                Try adjusting the promised date range or filter criteria.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className={isDark ? 'bg-slate-950/70 text-slate-400' : 'bg-slate-50 text-slate-500'}>
                  <tr className={`border-b text-[10px] font-mono uppercase tracking-wider ${isDark ? 'border-slate-800' : 'border-slate-200/80'}`}>
                    <th className="text-left px-4 py-3 font-bold">Customer</th>
                    <th className="text-left px-3 py-3 font-bold">SO No</th>
                    <th className="text-left px-3 py-3 font-bold">PO / DO Ref</th>
                    <th className="text-center px-3 py-3 font-bold">Promised</th>
                    <th className="text-center px-2 py-3 font-bold">Line</th>
                    <th className="text-left px-3 py-3 font-bold">Product</th>
                    <th className="text-right px-3 py-3 font-bold">Ordered</th>
                    <th className="text-right px-3 py-3 font-bold">Delivered</th>
                    <th className="text-right px-3 py-3 font-bold">Minus Deliv</th>
                    <th className="text-right px-3 py-3 font-bold">Unconfirmed</th>
                    <th className="text-right px-3 py-3 font-bold">In Transit</th>
                    <th className="text-center px-3 py-3 font-bold">UoM</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isDark ? 'divide-slate-800/70' : 'divide-slate-100'}`}>
                  {rows.map((r, idx) => (
                    <tr
                      key={`${r.documentno}-${r.line}-${idx}`}
                      className={isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50/80'}
                    >
                      <td className={`px-4 py-3 font-mono font-semibold whitespace-nowrap ${isDark ? 'text-slate-200' : 'text-slate-800'}`} title={r.customer_name || r.customer_value}>
                        {r.customer_value || r.customer_name || '-'}
                      </td>
                      <td className="px-3 py-3 font-mono font-bold text-blue-600 dark:text-cyan-400 whitespace-nowrap">
                        {r.documentno}
                      </td>
                      <td className="px-3 py-3 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        <div className="truncate max-w-[140px]" title={r.poreference}>PO: {r.poreference || '-'}</div>
                        <div className="truncate max-w-[140px] text-slate-400" title={r.doreference}>DO: {r.doreference || '-'}</div>
                      </td>
                      <td className="px-3 py-3 font-mono text-center whitespace-nowrap">
                        <div>{formatDateDisplay(r.datepromised)}</div>
                        <div className="text-[10px] text-slate-400">Ord: {formatDateDisplay(r.dateordered)}</div>
                      </td>
                      <td className="px-2 py-3 font-mono text-center text-slate-400">{r.line}</td>
                      <td className="px-3 py-3 max-w-[240px]">
                        <div className="font-mono text-[11px] font-bold text-slate-700 dark:text-slate-200 truncate" title={r.product_id}>
                          {r.product_id}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate" title={r.product_name}>
                          {r.product_name}
                        </div>
                      </td>
                      <td className="px-3 py-3 font-mono text-right">{formatQty(r.qtyordered)}</td>
                      <td className="px-3 py-3 font-mono text-right text-emerald-600 dark:text-emerald-400">
                        {formatQty(r.qtydelivered)}
                      </td>
                      <td className="px-3 py-3 font-mono text-right font-bold text-amber-600 dark:text-amber-400">
                        {formatQty(r.qtytodeliver2)}
                      </td>
                      <td className="px-3 py-3 font-mono text-right text-slate-500 dark:text-slate-400">
                        {formatQty(r.qtyunconfirmed)}
                      </td>
                      <td className="px-3 py-3 font-mono text-right text-cyan-600 dark:text-cyan-400">
                        {formatQty(r.qtyintransit)}
                      </td>
                      <td className="px-3 py-3 font-mono text-center text-slate-400">{r.uomsymbol || '-'}</td>
                    </tr>
                  ))}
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
                  <strong>{total.toLocaleString('en-US')}</strong> lines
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

      <DeliveryOutstandingFilterModal
        isOpen={filterOpen}
        onClose={() => setFilterOpen(false)}
        filters={filters}
        onApply={handleApplyFilters}
        onReset={handleResetFilters}
        options={options}
      />

      {printOpen && (
        <DeliveryOutstandingPrintModal
          params={buildParams()}
          startDate={filters.start_date}
          endDate={filters.end_date}
          onClose={() => setPrintOpen(false)}
        />
      )}
    </ModuleLayout>
  );
}
