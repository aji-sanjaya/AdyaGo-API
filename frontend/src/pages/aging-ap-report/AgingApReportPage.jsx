import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import * as XLSX from 'xlsx';
import { useTheme } from '../../context/ThemeContext';
import { agingApReportApi } from '../../api/agingApReport';
import { encryptDocumentId } from '../../utils/crypto';
import ModuleLayout from '../../layouts/ModuleLayout';
import PageLoader from '../../components/ui/PageLoader';
import AgingApReportFilterModal from './AgingApReportFilterModal';
import {
  RefreshCw,
  Download,
  Search,
  SlidersHorizontal,
  RotateCcw,
  X,
  Wallet,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Loader2,
  FileSpreadsheet,
} from 'lucide-react';

const todayISO = () => new Date().toISOString().slice(0, 10);

const formatDateDisplay = (dateStr) => {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

const formatNum = (val, precision = 2) =>
  Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  });

function BucketPill({ label }) {
  const styles = {
    'Not Due': 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
    '1-30 Days': 'bg-cyan-50 text-cyan-600 dark:bg-cyan-950/60 dark:text-cyan-400',
    '31-60 Days': 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400',
    '61-90 Days': 'bg-orange-50 text-orange-600 dark:bg-orange-950/60 dark:text-orange-400',
    '> 90 Days': 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400',
  };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold ${styles[label] || styles['Not Due']}`}>
      {label}
    </span>
  );
}

export default function AgingApReportPage() {
  const navigate = useNavigate();
  const { isDark } = useTheme();

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filters, setFilters] = useState(() => ({
    as_of_date: todayISO(),
    bucket: 'all',
    vendor_id: '',
    currency_id: '',
  }));

  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [summary, setSummary] = useState({
    total_invoices: 0,
    total_open_amt: 0,
    not_due_amt: 0,
    days_1_30_amt: 0,
    days_31_60_amt: 0,
    days_61_90_amt: 0,
    over_90_amt: 0,
  });

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);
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
    agingApReportApi.getOptions().then(setOptions).catch(() => {});
  }, []);

  const buildParams = useCallback(
    (extra = {}) => ({
      as_of_date: filters.as_of_date || todayISO(),
      search: debouncedSearch || undefined,
      bucket: filters.bucket !== 'all' ? filters.bucket : undefined,
      vendor_id: filters.vendor_id || undefined,
      currency_id: filters.currency_id || undefined,
      ...extra,
    }),
    [debouncedSearch, filters]
  );

  const fetchReport = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await agingApReportApi.getAging(buildParams({ page, per_page: perPage }));
        setRows(res.data || []);
        setTotal(res.total || 0);
        setTotalPages(res.total_pages || 1);
        if (res.summary) setSummary(res.summary);
        setLastUpdated(new Date().toLocaleTimeString('en-US', { hour12: true }));
      } catch (err) {
        console.error('Failed to load aging AP report:', err);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [buildParams, page, perPage]
  );

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const res = await agingApReportApi.getAging(buildParams({ export: 'true' }));
      const data = (res.data || []).map((r, idx) => ({
        No: idx + 1,
        'Invoice No': r.documentno,
        'Vendor Inv No': r.bpinvoiceno || '-',
        Vendor: r.vendor_name,
        'Invoice Date': r.dateinvoiced,
        'Due Date': r.due_date,
        'Payment Term': r.payment_term || '-',
        Currency: r.currency_code,
        'Grand Total': r.grand_total,
        'Open Balance': r.open_amt,
        'Days Overdue': r.days_overdue,
        'Aging Bucket': r.bucket_label,
        'Not Due': r.not_due_amt,
        '1-30 Days': r.days_1_30_amt,
        '31-60 Days': r.days_31_60_amt,
        '61-90 Days': r.days_61_90_amt,
        '> 90 Days': r.over_90_amt,
      }));

      const ws = XLSX.utils.json_to_sheet(data);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Aging AP Invoice');
      XLSX.writeFile(wb, `Aging-AP-Invoice-Report-${filters.as_of_date || todayISO()}.xlsx`);
    } catch (err) {
      console.error('Excel export failed:', err);
    } finally {
      setExporting(false);
    }
  };

  const activeFilterCount = [
    filters.bucket !== 'all',
    filters.vendor_id,
    filters.currency_id,
  ].filter(Boolean).length;

  const handleResetFilters = () => {
    setFilters({
      as_of_date: todayISO(),
      bucket: 'all',
      vendor_id: '',
      currency_id: '',
    });
    setSearch('');
    setPage(1);
  };

  const openInvoice = (id) => {
    if (!id) return;
    navigate(`/ap-invoice?documentID=${encodeURIComponent(encryptDocumentId(String(id)))}`);
  };

  const kpiCards = [
    {
      label: 'Total Open AP',
      value: formatNum(summary.total_open_amt, 0),
      sub: `${summary.total_invoices.toLocaleString('en-US')} Open Invoices`,
      Icon: Wallet,
      color: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60',
      bucket: 'all',
    },
    {
      label: 'Not Due (Current)',
      value: formatNum(summary.not_due_amt, 0),
      sub: 'Within payment terms',
      Icon: CheckCircle2,
      color: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60',
      bucket: 'current',
    },
    {
      label: 'Overdue 1 - 60 Days',
      value: formatNum((summary.days_1_30_amt || 0) + (summary.days_31_60_amt || 0), 0),
      sub: `1-30d: ${formatNum(summary.days_1_30_amt, 0)}`,
      Icon: Clock,
      color: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60',
      bucket: '1_30',
    },
    {
      label: 'Overdue > 60 Days',
      value: formatNum((summary.days_61_90_amt || 0) + (summary.over_90_amt || 0), 0),
      sub: `>90d: ${formatNum(summary.over_90_amt, 0)}`,
      Icon: AlertTriangle,
      color: 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60',
      bucket: 'over_90',
    },
  ];

  const getPageNumbers = () => {
    if (totalPages <= 5) return Array.from({ length: totalPages }, (_, i) => i + 1);
    if (page <= 3) return [1, 2, 3, 4, '...', totalPages];
    if (page >= totalPages - 2) return [1, '...', totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
    return [1, '...', page - 1, page, page + 1, '...', totalPages];
  };

  return (
    <ModuleLayout title="Aging AP Invoice Report">
      <div className="max-w-[1600px] mx-auto space-y-5">
        {/* Top Header Card */}
        <div
          className={`rounded-3xl border px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
          }`}
        >
          <div>
            <div className="flex items-center gap-2 text-[10px] font-mono font-bold tracking-widest uppercase text-emerald-500">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>LIVE ENTERPRISE STREAM CONNECTED • AS OF {formatDateDisplay(filters.as_of_date)}</span>
            </div>
            <h1 className={`text-xl sm:text-2xl font-extrabold tracking-tight mt-0.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>
              Aging AP Invoice Report
            </h1>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Track unpaid vendor invoices by due date and overdue aging buckets (Current, 1-30, 31-60, 61-90, &gt;90 days).
            </p>
          </div>

          <div className="flex items-center gap-2.5 self-start sm:self-center">
            {lastUpdated && (
              <span className="text-[11px] font-mono text-slate-400 hidden md:inline">
                Updated: {lastUpdated}
              </span>
            )}
            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
              type="button"
              onClick={handleExportExcel}
              disabled={exporting || loading}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-mono font-bold text-white bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 shadow-sm transition cursor-pointer disabled:opacity-50"
            >
              {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              <span>{exporting ? 'Exporting...' : 'Export Excel'}</span>
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
              type="button"
              onClick={() => fetchReport(true)}
              disabled={refreshing || loading}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-mono font-semibold transition cursor-pointer ${
                isDark
                  ? 'bg-slate-800/90 hover:bg-slate-700 text-slate-200 border-slate-700'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 text-cyan-500 ${refreshing || loading ? 'animate-spin' : ''}`} />
              <span>Sync</span>
            </motion.button>
          </div>
        </div>

        {/* 4 KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {kpiCards.map((card) => {
            const Icon = card.Icon;
            const active = filters.bucket === card.bucket;
            return (
              <button
                key={card.label}
                type="button"
                onClick={() => {
                  setFilters((p) => ({ ...p, bucket: card.bucket }));
                  setPage(1);
                }}
                className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between gap-3 ${
                  isDark
                    ? `bg-slate-900/90 ${active ? 'border-blue-500' : 'border-slate-800 hover:border-slate-700'}`
                    : `bg-white ${active ? 'border-blue-400 ring-2 ring-blue-500/10' : 'border-slate-200/80 hover:border-blue-300'} shadow-sm`
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium truncate">{card.label}</p>
                  <p className={`text-xl sm:text-2xl font-extrabold mt-0.5 truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    {card.value}
                  </p>
                  <p className="text-[11px] font-mono text-slate-400 mt-0.5 truncate">{card.sub}</p>
                </div>
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${card.color}`}>
                  <Icon className="w-5 h-5" />
                </div>
              </button>
            );
          })}
        </div>

        {/* Unified Report Table Card */}
        <div
          className={`rounded-3xl border overflow-hidden ${
            isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
          }`}
        >
          {/* Toolbar */}
          <div className="px-5 py-4 border-b border-slate-200/70 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-cyan-50 dark:bg-cyan-950/60 text-cyan-600 dark:text-cyan-400 flex items-center justify-center flex-shrink-0">
                <FileSpreadsheet className="w-4 h-4" />
              </div>
              <h2 className={`text-sm sm:text-base font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                Open AP Invoice Aging
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:flex-initial sm:w-72">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search invoice no, vendor inv, vendor..."
                  className={`w-full pl-9 pr-7 py-2 rounded-full border text-xs font-mono outline-none transition-colors ${
                    isDark
                      ? 'bg-slate-950 border-slate-800 text-white placeholder:text-slate-500 focus:border-cyan-500'
                      : 'bg-slate-50/70 border-slate-200 text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-blue-400'
                  }`}
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setFilterOpen(true)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-mono font-semibold transition-colors cursor-pointer ${
                  activeFilterCount > 0
                    ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-300'
                    : isDark
                    ? 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Filter</span>
                {activeFilterCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-blue-600 text-white">
                    {activeFilterCount}
                  </span>
                )}
              </button>

              {(activeFilterCount > 0 || search) && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  title="Reset filters"
                  className={`p-2 rounded-full border text-xs cursor-pointer ${
                    isDark ? 'border-slate-800 text-slate-300 hover:bg-slate-800' : 'border-slate-200 text-slate-500 hover:bg-slate-50'
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {loading ? (
            <div className="py-16">
              <PageLoader message="Calculating AP Aging..." />
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-xs">
                  <thead
                    className={`border-b border-slate-200/70 dark:border-slate-800 ${
                      isDark ? 'bg-slate-950/40 text-slate-400' : 'bg-slate-50/50 text-slate-400'
                    }`}
                  >
                    <tr className="text-[10px] font-mono uppercase tracking-wider">
                      <th className="text-left px-4 py-3 font-semibold">Invoice No</th>
                      <th className="text-left px-4 py-3 font-semibold">Vendor</th>
                      <th className="text-left px-4 py-3 font-semibold">Inv / Due Date</th>
                      <th className="text-right px-4 py-3 font-semibold">Open Balance</th>
                      <th className="text-center px-3 py-3 font-semibold">Overdue</th>
                      <th className="text-right px-5 py-3 font-semibold">Aging Bucket</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {rows.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-5 py-12 text-center font-mono text-slate-400">
                          No open AP invoices found.
                        </td>
                      </tr>
                    ) : (
                      rows.map((r) => (
                        <tr
                          key={r.c_invoice_id}
                          className={`transition-colors ${isDark ? 'hover:bg-slate-800/50' : 'hover:bg-slate-50/80'}`}
                        >
                          <td className="px-4 py-2.5 font-mono whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openInvoice(r.c_invoice_id)}
                              className="font-bold text-blue-600 dark:text-cyan-400 hover:underline cursor-pointer"
                            >
                              {r.documentno}
                            </button>
                            {r.bpinvoiceno && (
                              <div className="text-[10px] text-slate-400 truncate max-w-[160px]">{r.bpinvoiceno}</div>
                            )}
                          </td>
                          <td className="px-4 py-2.5 font-mono">
                            <div className={`font-medium truncate max-w-[240px] ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                              {r.vendor_name || '-'}
                            </div>
                            <div className="text-[10px] text-slate-400">{r.payment_term || '-'}</div>
                          </td>
                          <td className="px-4 py-2.5 font-mono whitespace-nowrap">
                            <div className="text-slate-600 dark:text-slate-300">{formatDateDisplay(r.dateinvoiced)}</div>
                            <div className="text-[10px] text-slate-400">Due: {formatDateDisplay(r.due_date)}</div>
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums whitespace-nowrap">
                            <div>
                              {r.currency_code} {formatNum(r.open_amt, r.currency_precision)}
                            </div>
                            <div className="text-[10px] font-normal text-slate-400">
                              Total: {formatNum(r.grand_total, r.currency_precision)}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-center font-mono font-bold whitespace-nowrap">
                            <span className={r.days_overdue > 0 ? 'text-rose-500' : 'text-emerald-500'}>
                              {r.days_overdue > 0 ? `+${r.days_overdue}d` : `${r.days_overdue}d`}
                            </span>
                          </td>
                          <td className="px-5 py-2.5 text-right whitespace-nowrap">
                            <BucketPill label={r.bucket_label} />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards (< md) */}
              <div className="md:hidden p-3 space-y-3">
                {rows.length === 0 ? (
                  <div className="py-10 text-center text-xs font-mono text-slate-400">No open AP invoices found.</div>
                ) : (
                  rows.map((r) => (
                    <div
                      key={`mob-${r.c_invoice_id}`}
                      className={`p-3.5 rounded-2xl border space-y-2.5 font-mono ${
                        isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-slate-50/70 border-slate-200/90'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <button
                            type="button"
                            onClick={() => openInvoice(r.c_invoice_id)}
                            className="text-sm font-bold text-blue-600 dark:text-cyan-400 hover:underline"
                          >
                            {r.documentno}
                          </button>
                          <div className="text-[10px] text-slate-400">{r.vendor_name}</div>
                        </div>
                        <BucketPill label={r.bucket_label} />
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className={`p-2 rounded-xl border ${isDark ? 'bg-slate-950/50 border-slate-800' : 'bg-white border-slate-200'}`}>
                          <span className="text-[9px] text-slate-400 uppercase block">Due Date</span>
                          <span className="font-bold">{formatDateDisplay(r.due_date)}</span>
                        </div>
                        <div className={`p-2 rounded-xl border ${isDark ? 'bg-slate-950/50 border-slate-800' : 'bg-white border-slate-200'}`}>
                          <span className="text-[9px] text-slate-400 uppercase block">Open Balance</span>
                          <span className="font-bold text-rose-500">
                            {r.currency_code} {formatNum(r.open_amt, r.currency_precision)}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Pagination Footer */}
              <div
                className={`flex flex-col sm:flex-row items-center justify-between gap-3 px-5 py-3.5 border-t ${
                  isDark ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-white'
                }`}
              >
                <div className="flex items-center gap-4 text-xs font-mono text-slate-500 dark:text-slate-400">
                  <span>
                    Showing <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>{total === 0 ? 0 : (page - 1) * perPage + 1}</strong> to{' '}
                    <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>{Math.min(page * perPage, total)}</strong> of{' '}
                    <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>{total}</strong> invoices
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span>Rows:</span>
                    <select
                      value={perPage}
                      onChange={(e) => {
                        setPerPage(Number(e.target.value));
                        setPage(1);
                      }}
                      className={`px-2 py-1 rounded-lg border text-xs font-mono outline-none ${
                        isDark ? 'bg-slate-950 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      <option value={25}>25</option>
                      <option value={50}>50</option>
                      <option value={100}>100</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className={`w-7 h-7 flex items-center justify-center rounded-lg border text-xs disabled:opacity-40 cursor-pointer ${
                      isDark ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  {getPageNumbers().map((num, idx) =>
                    num === '...' ? (
                      <span key={`el-${idx}`} className="px-1.5 text-xs text-slate-400">
                        ...
                      </span>
                    ) : (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setPage(num)}
                        className={`min-w-[28px] h-7 px-2 rounded-lg text-xs font-mono font-semibold transition-all cursor-pointer ${
                          num === page
                            ? 'bg-blue-600 text-white shadow-sm'
                            : isDark
                            ? 'text-slate-300 hover:bg-slate-800'
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {num}
                      </button>
                    )
                  )}
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className={`w-7 h-7 flex items-center justify-center rounded-lg border text-xs disabled:opacity-40 cursor-pointer ${
                      isDark ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <AgingApReportFilterModal
        isOpen={filterOpen}
        onClose={() => setFilterOpen(false)}
        filters={filters}
        onApply={(f) => {
          setFilters(f);
          setPage(1);
        }}
        onReset={handleResetFilters}
        options={options}
        isDark={isDark}
      />
    </ModuleLayout>
  );
}
