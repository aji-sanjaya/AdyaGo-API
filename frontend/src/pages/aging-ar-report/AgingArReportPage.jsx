import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import * as XLSX from 'xlsx';
import { useTheme } from '../../context/ThemeContext';
import { agingArReportApi } from '../../api/agingArReport';
import { encryptDocumentId } from '../../utils/crypto';
import ModuleLayout from '../../layouts/ModuleLayout';
import PageLoader from '../../components/ui/PageLoader';
import AgingArReportFilterModal from './AgingArReportFilterModal';
import {
  RefreshCw,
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

export default function AgingArReportPage() {
  const navigate = useNavigate();
  const { isDark } = useTheme();

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filters, setFilters] = useState(() => ({
    as_of_date: todayISO(),
    bucket: 'all',
    customer_id: '',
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
    agingArReportApi.getOptions().then(setOptions).catch(() => {});
  }, []);

  const buildParams = useCallback(
    (extra = {}) => ({
      as_of_date: filters.as_of_date || todayISO(),
      search: debouncedSearch || undefined,
      bucket: filters.bucket !== 'all' ? filters.bucket : undefined,
      customer_id: filters.customer_id || undefined,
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
        const res = await agingArReportApi.getAging(buildParams({ page, per_page: perPage }));
        setRows(res.data || []);
        setTotal(res.total || 0);
        setTotalPages(res.total_pages || 1);
        if (res.summary) setSummary(res.summary);
        setLastUpdated(new Date().toLocaleTimeString('en-US', { hour12: true }));
      } catch (err) {
        console.error('Failed to load aging AR report:', err);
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
      const res = await agingArReportApi.getAging(buildParams({ export: 'true' }));
      const data = (res.data || []).map((r, idx) => ({
        No: idx + 1,
        'Invoice No': r.documentno,
        'PO Reference': r.poreference || '-',
        'VAT No': r.vatno || '-',
        Customer: r.customer_name,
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
      XLSX.utils.book_append_sheet(wb, ws, 'Aging AR Invoice');
      XLSX.writeFile(wb, `Aging-AR-Invoice-Report-${filters.as_of_date || todayISO()}.xlsx`);
    } catch (err) {
      console.error('Excel export failed:', err);
    } finally {
      setExporting(false);
    }
  };

  const activeFilterCount = [
    filters.bucket !== 'all',
    filters.customer_id,
    filters.currency_id,
  ].filter(Boolean).length;

  const handleResetFilters = () => {
    setFilters({
      as_of_date: todayISO(),
      bucket: 'all',
      customer_id: '',
      currency_id: '',
    });
    setSearch('');
    setPage(1);
  };

  const openInvoice = (id) => {
    if (!id) return;
    navigate(`/ar-invoice?documentID=${encodeURIComponent(encryptDocumentId(String(id)))}`);
  };

  const kpiCards = [
    {
      label: 'Total Open AR',
      value: formatNum(summary.total_open_amt, 0),
      sub: `${summary.total_invoices.toLocaleString('en-US')} open invoices`,
      Icon: Wallet,
      color: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60',
    },
    {
      label: 'Not Due (Current)',
      value: formatNum(summary.not_due_amt, 0),
      sub: 'Within payment term',
      Icon: CheckCircle2,
      color: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60',
    },
    {
      label: '1 - 60 Days Overdue',
      value: formatNum((summary.days_1_30_amt || 0) + (summary.days_31_60_amt || 0), 0),
      sub: `1-30: ${formatNum(summary.days_1_30_amt, 0)}`,
      Icon: Clock,
      color: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60',
    },
    {
      label: '> 60 Days Overdue',
      value: formatNum((summary.days_61_90_amt || 0) + (summary.over_90_amt || 0), 0),
      sub: `> 90d: ${formatNum(summary.over_90_amt, 0)}`,
      Icon: AlertTriangle,
      color: 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60',
    },
  ];

  return (
    <ModuleLayout title="Aging AR Invoice Report">
      <div className="max-w-[1600px] mx-auto space-y-5">
        {/* Top Header Card */}
        <div
          className={`rounded-3xl border px-5 sm:px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
            isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
          }`}
        >
          <div>
            <div className="flex items-center gap-2 text-[10px] font-mono font-bold tracking-widest uppercase text-cyan-500">
              <Wallet className="w-3.5 h-3.5" />
              <span>ACCOUNTS RECEIVABLE AGING</span>
            </div>
            <h1 className={`text-xl sm:text-2xl font-extrabold tracking-tight mt-0.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>
              Aging AR Invoice Report
            </h1>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Track open customer receivables across aging buckets as of {formatDateDisplay(filters.as_of_date)}.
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

        {/* 4 KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {kpiCards.map((card) => {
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
          <div className={`p-4 sm:p-5 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search invoice no, PO ref, VAT no, customer..."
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
              <PageLoader message="Loading Aging AR Invoice Report..." />
            </div>
          ) : rows.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <Wallet className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto" />
              <p className={`text-sm font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                No open AR invoices found
              </p>
              <p className="text-xs font-mono text-slate-400">
                Try adjusting the As-Of Date or filter criteria.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className={isDark ? 'bg-slate-950/70 text-slate-400' : 'bg-slate-50 text-slate-500'}>
                  <tr className={`border-b text-[10px] font-mono uppercase tracking-wider ${isDark ? 'border-slate-800' : 'border-slate-200/80'}`}>
                    <th className="text-left px-4 py-3 font-bold">Invoice No</th>
                    <th className="text-left px-3 py-3 font-bold">Customer</th>
                    <th className="text-center px-3 py-3 font-bold">Invoice Date</th>
                    <th className="text-center px-3 py-3 font-bold">Due Date</th>
                    <th className="text-center px-2 py-3 font-bold">Overdue</th>
                    <th className="text-center px-3 py-3 font-bold">Bucket</th>
                    <th className="text-right px-3 py-3 font-bold">Grand Total</th>
                    <th className="text-right px-4 py-3 font-bold">Open Balance</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isDark ? 'divide-slate-800/70' : 'divide-slate-100'}`}>
                  {rows.map((r) => (
                    <tr
                      key={r.c_invoice_id}
                      onClick={() => openInvoice(r.c_invoice_id)}
                      className={`cursor-pointer transition ${isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50/80'}`}
                    >
                      <td className="px-4 py-3 font-mono whitespace-nowrap">
                        <div className="font-bold text-blue-600 dark:text-cyan-400">{r.documentno}</div>
                        {(r.poreference || r.vatno) && (
                          <div className="text-[10px] text-slate-400 truncate max-w-[160px]">
                            {r.poreference ? `PO: ${r.poreference}` : r.vatno}
                          </div>
                        )}
                      </td>
                      <td
                        className={`px-3 py-3 font-mono font-semibold whitespace-nowrap ${isDark ? 'text-slate-200' : 'text-slate-800'}`}
                        title={r.customer_name || r.customer_value}
                      >
                        {r.customer_value || r.customer_name || '-'}
                      </td>
                      <td className="px-3 py-3 font-mono text-center whitespace-nowrap">
                        {formatDateDisplay(r.dateinvoiced)}
                      </td>
                      <td className="px-3 py-3 font-mono text-center whitespace-nowrap">
                        {formatDateDisplay(r.due_date)}
                      </td>
                      <td className="px-2 py-3 font-mono text-center font-bold">
                        <span className={r.days_overdue > 0 ? 'text-rose-500' : 'text-emerald-500'}>
                          {r.days_overdue > 0 ? `+${r.days_overdue}d` : `${r.days_overdue}d`}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-center whitespace-nowrap">
                        <BucketPill label={r.bucket_label} />
                      </td>
                      <td className="px-3 py-3 font-mono text-right whitespace-nowrap text-slate-500 dark:text-slate-400">
                        {r.currency_code} {formatNum(r.grand_total, r.currency_precision)}
                      </td>
                      <td className="px-4 py-3 font-mono text-right whitespace-nowrap font-bold text-slate-900 dark:text-white">
                        {r.currency_code} {formatNum(r.open_amt, r.currency_precision)}
                      </td>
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
                  <strong>{total.toLocaleString('en-US')}</strong> invoices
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

      <AgingArReportFilterModal
        isOpen={filterOpen}
        onClose={() => setFilterOpen(false)}
        filters={filters}
        onApply={(next) => {
          setFilters(next);
          setPage(1);
        }}
        onReset={handleResetFilters}
        options={options}
        isDark={isDark}
      />
    </ModuleLayout>
  );
}
