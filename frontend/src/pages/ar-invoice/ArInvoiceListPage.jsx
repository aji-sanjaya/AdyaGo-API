import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import Select from 'react-select';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { arInvoiceApi } from '../../api/arInvoice';
import { encryptDocumentId } from '../../utils/crypto';
import { generateArInvoicePdf } from '../../utils/arInvoicePdfGenerator';
import { getCustomSelectStyles } from '../../components/ui/selectStyles';
import ModuleLayout from '../../layouts/ModuleLayout';
import PageLoader from '../../components/ui/PageLoader';
import PdfJsViewer from '../../components/common/PdfJsViewer';
import ArInvoiceFilterModal from './components/ArInvoiceFilterModal';
import {
  RefreshCw,
  Plus,
  Search,
  Receipt,
  FileText,
  Clock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Building2,
  SlidersHorizontal,
  X,
  RotateCcw,
  Eye,
  Calendar,
  AlertCircle,
  ArrowUpDown,
  Printer,
  Loader2,
  Wallet,
} from 'lucide-react';

const FILTER_STORAGE_KEY = 'adyago_ar_invoice_filters';

const loadSavedFilters = () => {
  try {
    const raw = localStorage.getItem(FILTER_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

const formatDateDisplay = (dateStr) => {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

const formatMoney = (n, cur = 'IDR') =>
  `${cur} ${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function InvoiceStatusPill({ status, label }) {
  const styles = {
    CO: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
    CL: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
    IP: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400',
    DR: 'bg-purple-50 text-purple-600 dark:bg-purple-950/60 dark:text-purple-400',
    VO: 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400',
    RE: 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400',
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold ${
        styles[status] || styles.DR
      }`}
    >
      {label || status}
    </span>
  );
}

export default function ArInvoiceListPage() {
  const navigate = useNavigate();
  const { session } = useAuth();
  const { isDark } = useTheme();

  const clientId = session?.clientId || session?.client_id || 0;
  const orgId = session?.orgId || session?.org_id || 0;
  const roleId = session?.roleId || session?.role_id || 0;
  const userId = session?.user?.id || session?.user?.userId || session?.userId || 0;
  const isSuperUser = Number(roleId) === 1000000 || Number(userId) === 100;

  const saved = loadSavedFilters();
  const [search, setSearch] = useState(saved.search || '');
  const [debouncedSearch, setDebouncedSearch] = useState(saved.search || '');
  const [filters, setFilters] = useState({
    status: saved.status || 'all',
    c_bpartner_id: saved.c_bpartner_id || '',
    date_start: saved.date_start || '',
    date_end: saved.date_end || '',
    description: saved.description || '',
  });

  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(saved.perPage || 10);
  const [sortCol, setSortCol] = useState(saved.sortCol || 'dateinvoiced');
  const [sortDir, setSortDir] = useState(saved.sortDir || 'desc');

  const [invoices, setInvoices] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [stats, setStats] = useState({ all: 0, draft: 0, in_progress: 0, completed: 0 });
  const [options, setOptions] = useState(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState('');
  const [error, setError] = useState(null);
  const [filterOpen, setFilterOpen] = useState(false);

  // Print Preview Modal state
  const [printOpen, setPrintOpen] = useState(false);
  const [printDocData, setPrintDocData] = useState(null);
  const [printPdfUrl, setPrintPdfUrl] = useState('');
  const [printPdfDoc, setPrintPdfDoc] = useState(null);
  const [printLoading, setPrintLoading] = useState(false);
  const [printError, setPrintError] = useState(null);
  const printIframeRef = useRef(null);

  const customSelectStyles = useMemo(() => {
    const base = getCustomSelectStyles(isDark);
    return {
      ...base,
      menuPortal: (provided) => ({ ...provided, zIndex: 999999 }),
    };
  }, [isDark]);

  const perPageOptions = useMemo(
    () => [
      { value: 10, label: '10' },
      { value: 25, label: '25' },
      { value: 50, label: '50' },
    ],
    []
  );

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    try {
      localStorage.setItem(
        FILTER_STORAGE_KEY,
        JSON.stringify({ ...filters, search, perPage, sortCol, sortDir })
      );
    } catch {
      // ignore
    }
  }, [filters, search, perPage, sortCol, sortDir]);

  useEffect(() => {
    arInvoiceApi
      .getMasterOptions({ client_id: clientId })
      .then((res) => {
        if (res?.success) {
          setOptions(res.data);
          if (!saved.perPage && res.data?.module_config?.default_page_limit > 0) {
            setPerPage(res.data.module_config.default_page_limit);
          }
        }
      })
      .catch(() => {});
  }, [clientId]);

  const fetchInvoices = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await arInvoiceApi.getInvoices({
          client_id: clientId,
          org_id: orgId,
          search: debouncedSearch,
          status: filters.status && filters.status !== 'all' ? filters.status : undefined,
          c_bpartner_id: filters.c_bpartner_id || undefined,
          date_start: filters.date_start || undefined,
          date_end: filters.date_end || undefined,
          description: filters.description || undefined,
          sort_col: sortCol,
          sort_dir: sortDir,
          page,
          limit: perPage,
        });
        if (res?.success && res.data) {
          setInvoices(res.data.data || []);
          setTotal(res.data.total || 0);
          setTotalPages(res.data.total_pages || 1);
          setStats(res.data.stats || { all: 0, draft: 0, in_progress: 0, completed: 0 });
          setLastUpdated(
            new Date().toLocaleTimeString('en-GB', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            })
          );
        }
      } catch (err) {
        setError(err?.response?.data?.message || err.message || 'Failed to load AR invoices');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [clientId, orgId, debouncedSearch, filters, sortCol, sortDir, page, perPage]
  );

  useEffect(() => {
    fetchInvoices(false);
  }, [fetchInvoices]);

  const activeFilterCount =
    (filters.status && filters.status !== 'all' ? 1 : 0) +
    (filters.c_bpartner_id ? 1 : 0) +
    (filters.date_start || filters.date_end ? 1 : 0) +
    (filters.description ? 1 : 0);

  const handleSort = (col) => {
    if (sortCol === col) setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    else {
      setSortCol(col);
      setSortDir('asc');
    }
    setPage(1);
  };

  const handleResetFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setFilters({ status: 'all', c_bpartner_id: '', date_start: '', date_end: '', description: '' });
    setPage(1);
  };

  const handleOpenDetail = (id) => {
    const enc = encryptDocumentId(id);
    navigate(`/ar-invoice?documentID=${encodeURIComponent(enc)}`);
  };

  const handleOpenPrint = async (row) => {
    setPrintOpen(true);
    setPrintLoading(true);
    setPrintError(null);
    setPrintPdfUrl('');
    setPrintPdfDoc(null);
    try {
      const [detRes, linesRes, tplRes] = await Promise.all([
        arInvoiceApi.getDetail(row.c_invoice_id),
        arInvoiceApi.getLines(row.c_invoice_id, { page: 1, per_page: 500 }),
        arInvoiceApi.getPrintTemplates().catch(() => null),
      ]);
      const inv = detRes?.data || row;
      const lns = Array.isArray(linesRes?.data) ? linesRes.data : linesRes?.data?.data || [];
      const tpls = tplRes?.data?.templates || [];
      const defTpl = tpls.find((t) => t.is_default) || tpls[0] || null;
      if (!inv.logo_base64 && tplRes?.data?.logo_base64) {
        inv.logo_base64 = tplRes.data.logo_base64;
      }
      setPrintDocData({ invoice: inv, lines: lns });
      const doc = await generateArInvoicePdf(inv, lns, defTpl);
      const url = URL.createObjectURL(doc.output('blob'));
      setPrintPdfDoc(doc);
      setPrintPdfUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
    } catch (err) {
      setPrintError('Failed to generate PDF preview: ' + (err?.message || 'Unknown error'));
    } finally {
      setPrintLoading(false);
    }
  };

  const handleDownloadPrintPdf = () => {
    const docNo = printDocData?.invoice?.documentno || 'AR-Invoice';
    if (printPdfDoc) {
      printPdfDoc.save(`AR_Invoice_${docNo}.pdf`);
    }
  };

  const handlePrintPdf = () => {
    if (printIframeRef.current?.contentWindow) {
      try {
        printIframeRef.current.contentWindow.focus();
        printIframeRef.current.contentWindow.print();
      } catch {
        if (printPdfUrl) window.open(printPdfUrl, '_blank');
      }
    }
  };

  const kpiCards = [
    { label: 'Total Invoices', value: stats.all, Icon: Receipt, color: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60', filterVal: 'all' },
    { label: 'Completed', value: stats.completed, Icon: CheckCircle2, color: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60', filterVal: 'CO' },
    { label: 'In Progress', value: stats.in_progress, Icon: Clock, color: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60', filterVal: 'IP' },
    { label: 'Draft', value: stats.draft, Icon: FileText, color: 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800', filterVal: 'DR' },
  ];

  const getPageNumbers = () => {
    if (totalPages <= 5) return Array.from({ length: totalPages }, (_, i) => i + 1);
    if (page <= 3) return [1, 2, 3, 4, '...', totalPages];
    if (page >= totalPages - 2) return [1, '...', totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
    return [1, '...', page - 1, page, page + 1, '...', totalPages];
  };

  return (
    <ModuleLayout title="AR Invoices">
      <div className="max-w-[1600px] mx-auto space-y-5">
        {/* Top Header Card */}
        <motion.div
          initial={{ opacity: 0, y: 14, filter: 'blur(4px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
          className={`rounded-3xl border px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
          }`}
        >
          <div>
            <div className="flex items-center gap-2 text-[10px] font-mono font-bold tracking-widest uppercase text-emerald-500">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>LIVE ENTERPRISE STREAM CONNECTED</span>
            </div>
            <h1 className={`text-xl sm:text-2xl font-extrabold tracking-tight mt-0.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>
              AR Invoices
            </h1>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Create, manage, and bill Accounts Receivable sales invoices linked to Customer Shipments.
            </p>
          </div>

          <div className="flex items-center gap-2.5 self-start sm:self-center">
            {lastUpdated && (
              <span className="text-[11px] font-mono text-slate-400 hidden md:inline">
                Updated: {lastUpdated}
              </span>
            )}
            {isSuperUser && (
              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.96 }}
                type="button"
                onClick={() => navigate('/ar-invoice/readiness')}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-mono font-semibold transition cursor-pointer ${
                  isDark
                    ? 'bg-indigo-950/60 border-indigo-500/40 text-indigo-300 hover:bg-indigo-900/60'
                    : 'bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100'
                }`}
              >
                <span>Schema &amp; ERD Check</span>
              </motion.button>
            )}
            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
              type="button"
              onClick={() => fetchInvoices(true)}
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
        </motion.div>

        {/* 4 KPI Stat Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {kpiCards.map((card, idx) => {
            const Icon = card.Icon;
            const active = (filters.status || 'all') === card.filterVal;
            return (
              <motion.button
                key={card.label}
                type="button"
                initial={{ opacity: 0, y: 18, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.36, delay: 0.05 + idx * 0.05, ease: [0.22, 1, 0.36, 1] }}
                whileHover={{ y: -3, scale: 1.015 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => {
                  setFilters((prev) => ({ ...prev, status: card.filterVal }));
                  setPage(1);
                }}
                className={`p-4 rounded-2xl border text-left transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                  isDark
                    ? `bg-slate-900/90 ${active ? 'border-blue-500 shadow-lg shadow-blue-500/10' : 'border-slate-800 hover:border-slate-700'}`
                    : `bg-white ${active ? 'border-blue-400 ring-2 ring-blue-500/10 shadow-md' : 'border-slate-200/80 hover:border-blue-300'} shadow-sm`
                }`}
              >
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">{card.label}</p>
                  <p className={`text-2xl font-extrabold mt-0.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    {card.value}
                  </p>
                </div>
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${card.color}`}>
                  <Icon className="w-5 h-5" />
                </div>
              </motion.button>
            );
          })}
        </div>

        {/* Unified Table Card */}
        <motion.div
          initial={{ opacity: 0, y: 18, filter: 'blur(3px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ duration: 0.42, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
          className={`rounded-3xl border overflow-hidden ${
            isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
          }`}
        >
          <div className={`px-5 py-4 border-b space-y-3 ${isDark ? 'border-slate-800' : 'border-slate-200/70'}`}>
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-cyan-50 dark:bg-cyan-950/60 text-cyan-600 dark:text-cyan-400 flex items-center justify-center flex-shrink-0">
                  <Receipt className="w-4 h-4" />
                </div>
                <h2 className={`text-sm sm:text-base font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  AR Invoices
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 sm:flex-initial sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search invoice no, PO, VAT, customer..."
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
                      isDark
                        ? 'border-slate-800 text-slate-300 hover:bg-slate-800'
                        : 'border-slate-200 text-slate-500 hover:bg-slate-50'
                    }`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => navigate('/ar-invoice?documentID=new')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white shadow-sm transition-all cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New AR Invoice</span>
                </button>
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-mono">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </div>

          {loading ? (
            <div className="py-16">
              <PageLoader message="Loading AR Invoices..." />
            </div>
          ) : (
            <>
              {/* Mobile Card List (< md) */}
              <div className="md:hidden p-3 space-y-3">
                {invoices.length === 0 ? (
                  <div className="px-4 py-10 text-center text-xs font-mono text-slate-400">
                    No AR invoices found.
                  </div>
                ) : (
                  invoices.map((row) => (
                    <div
                      key={`mob-${row.c_invoice_id}`}
                      className={`p-3.5 rounded-2xl border space-y-2.5 transition ${
                        isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-slate-50/70 border-slate-200/90'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => handleOpenDetail(row.c_invoice_id)}
                            className="font-mono text-sm font-bold text-blue-600 dark:text-cyan-400 hover:underline text-left cursor-pointer"
                          >
                            {row.documentno || `#${row.c_invoice_id}`}
                          </button>
                          {(row.poreference || row.vatno) && (
                            <p className="text-[10px] font-mono text-slate-400 truncate mt-0.5">
                              {row.vatno ? `VAT: ${row.vatno}` : ''}
                              {row.vatno && row.poreference ? ' · ' : ''}
                              {row.poreference ? `PO: ${row.poreference}` : ''}
                            </p>
                          )}
                        </div>
                        <div className="flex-shrink-0">
                          <InvoiceStatusPill status={row.docstatus} label={row.status_label} />
                        </div>
                      </div>

                      {/* Key Metrics Grid */}
                      <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                        <div
                          className={`p-2.5 rounded-xl border flex flex-col gap-0.5 ${
                            isDark ? 'bg-slate-950/50 border-slate-800/80' : 'bg-white border-slate-200'
                          }`}
                        >
                          <span className="text-[10px] text-slate-400 uppercase tracking-wider flex items-center gap-1 font-semibold">
                            <Calendar className="w-3 h-3 text-cyan-400" />
                            <span>Invoice Date</span>
                          </span>
                          <span className={`font-bold text-xs ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                            {formatDateDisplay(row.dateinvoiced)}
                          </span>
                        </div>

                        <div
                          className={`p-2.5 rounded-xl border flex flex-col gap-0.5 ${
                            isDark ? 'bg-slate-950/50 border-slate-800/80' : 'bg-white border-slate-200'
                          }`}
                        >
                          <span className="text-[10px] text-slate-400 uppercase tracking-wider flex items-center gap-1 font-semibold">
                            <Wallet className="w-3 h-3 text-emerald-400" />
                            <span>Grand Total</span>
                          </span>
                          <span className="font-bold text-xs text-emerald-500 dark:text-emerald-400 truncate">
                            {formatMoney(row.grandtotal, row.currency_code)}
                          </span>
                        </div>
                      </div>

                      {/* Customer & DocType Box */}
                      <div
                        className={`text-xs font-mono p-2.5 rounded-xl border space-y-1 ${
                          isDark
                            ? 'bg-slate-950/30 border-slate-800/60 text-slate-300'
                            : 'bg-white border-slate-200 text-slate-600'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] text-slate-400 flex items-center gap-1">
                            <Building2 className="w-3 h-3 text-indigo-400" /> Customer:
                          </span>
                          <span className={`font-semibold truncate max-w-[190px] ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                            {row.customer_name || '-'}
                          </span>
                        </div>
                        {row.doctype_name && (
                          <div className={`flex items-center justify-between gap-2 border-t pt-1 ${isDark ? 'border-slate-800/30' : 'border-slate-100'}`}>
                            <span className="text-[10px] text-slate-400">Doc Type:</span>
                            <span className="text-slate-400 truncate max-w-[190px]">{row.doctype_name}</span>
                          </div>
                        )}
                      </div>

                      {/* Card Actions */}
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleOpenDetail(row.c_invoice_id)}
                          className="flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white text-xs font-mono font-bold shadow-md shadow-indigo-500/20 transition cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View Details</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenPrint(row)}
                          title="Print AR Invoice"
                          className={`p-2.5 rounded-xl border text-xs font-mono transition flex items-center justify-center cursor-pointer ${
                            isDark
                              ? 'border-slate-800 bg-slate-800/70 hover:bg-slate-800 text-amber-400'
                              : 'border-slate-200 bg-white hover:bg-slate-50 text-amber-600 shadow-xs'
                          }`}
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Desktop Table (>= md) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-xs">
                  <thead
                    className={`border-b ${
                      isDark ? 'border-slate-800 bg-slate-950/40 text-slate-400' : 'border-slate-200/70 bg-slate-50/50 text-slate-400'
                    }`}
                  >
                    <tr className="text-[10px] font-mono uppercase tracking-wider">
                      <th className="text-left px-5 py-3 font-semibold w-24">Action</th>
                      <th className="text-left px-4 py-3 font-semibold">
                        <button type="button" onClick={() => handleSort('documentno')} className="inline-flex items-center gap-1 cursor-pointer">
                          Document No <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="text-left px-4 py-3 font-semibold">
                        <button type="button" onClick={() => handleSort('dateinvoiced')} className="inline-flex items-center gap-1 cursor-pointer">
                          Invoice Date <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="text-left px-4 py-3 font-semibold">
                        <button type="button" onClick={() => handleSort('customer_name')} className="inline-flex items-center gap-1 cursor-pointer">
                          Customer <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="text-left px-4 py-3 font-semibold">PO / VAT Ref</th>
                      <th className="text-right px-4 py-3 font-semibold">
                        <button type="button" onClick={() => handleSort('grandtotal')} className="inline-flex items-center gap-1 cursor-pointer">
                          Grand Total <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="text-right px-5 py-3 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${isDark ? 'divide-slate-800/80' : 'divide-slate-100'}`}>
                    {invoices.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-5 py-10 text-center text-slate-400 font-mono">
                          No AR invoices found.
                        </td>
                      </tr>
                    ) : (
                      invoices.map((row) => (
                        <tr
                          key={row.c_invoice_id}
                          onClick={() => handleOpenDetail(row.c_invoice_id)}
                          className={`cursor-pointer transition-colors ${
                            isDark ? 'hover:bg-slate-800/60' : 'hover:bg-slate-50/80'
                          }`}
                        >
                          <td className="px-5 py-2.5 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenDetail(row.c_invoice_id)}
                                title="View AR Invoice"
                                className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                  isDark
                                    ? 'border-slate-800 bg-slate-800/70 text-indigo-400 hover:bg-slate-800'
                                    : 'border-slate-200 bg-white text-indigo-600 hover:bg-indigo-50'
                                }`}
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenPrint(row)}
                                title="Print AR Invoice"
                                className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                  isDark
                                    ? 'border-slate-800 bg-slate-800/70 text-amber-400 hover:bg-slate-800'
                                    : 'border-slate-200 bg-white text-amber-600 hover:bg-amber-50'
                                }`}
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                          <td className="px-4 py-2.5 font-mono font-bold text-blue-500 dark:text-cyan-400">
                            <div>{row.documentno || `#${row.c_invoice_id}`}</div>
                            {row.doctype_name && (
                              <span className="text-[10px] text-slate-400 block truncate max-w-[200px] font-normal">
                                {row.doctype_name}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 font-mono whitespace-nowrap text-slate-600 dark:text-slate-300">
                            <div className="flex items-center gap-1.5">
                              <Calendar className="w-3 h-3 text-cyan-500" />
                              <span>{formatDateDisplay(row.dateinvoiced)}</span>
                            </div>
                          </td>
                          <td className="px-4 py-2.5 font-mono text-slate-700 dark:text-slate-200">
                            <div className="flex items-center gap-1.5">
                              <Building2 className="w-3 h-3 text-indigo-400 shrink-0" />
                              <span className="truncate max-w-xs font-medium">{row.customer_name || '-'}</span>
                            </div>
                            {row.customer_code && (
                              <span className="text-[10px] text-slate-400 block truncate max-w-xs pl-4">
                                {row.customer_code}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-slate-500 dark:text-slate-400 text-[11px]">
                            <div>PO: {row.poreference || '-'}</div>
                            <div>VAT: {row.vatno || '-'}</div>
                          </td>
                          <td className="px-4 py-2.5 font-mono text-right font-bold whitespace-nowrap text-slate-800 dark:text-slate-100">
                            {formatMoney(row.grandtotal, row.currency_code)}
                          </td>
                          <td className="px-5 py-2.5 text-right whitespace-nowrap">
                            <InvoiceStatusPill status={row.docstatus} label={row.status_label} />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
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
                    <div className="w-20">
                      <Select
                        styles={customSelectStyles}
                        options={perPageOptions}
                        value={perPageOptions.find((o) => o.value === perPage) || perPageOptions[0]}
                        onChange={(opt) => {
                          if (opt) {
                            setPerPage(opt.value);
                            setPage(1);
                          }
                        }}
                        isSearchable={false}
                        menuPlacement="auto"
                        menuPortalTarget={document.body}
                        menuPosition="fixed"
                      />
                    </div>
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
                      <span key={`e-${idx}`} className="px-1.5 text-xs text-slate-400">...</span>
                    ) : (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setPage(num)}
                        className={`min-w-[28px] h-7 px-2 rounded-lg text-xs font-mono font-semibold cursor-pointer ${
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
        </motion.div>
      </div>

      <ArInvoiceFilterModal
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

      {/* PRINT PREVIEW MODAL (PDF.js style matching /requisitions & /customer-shipment) */}
      {printOpen &&
        createPortal(
          <div className="fixed inset-0 z-[99999] w-screen h-screen flex items-center justify-center p-2 sm:p-4 overflow-hidden">
            <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setPrintOpen(false)} />
            <div
              role="dialog"
              aria-modal="true"
              className={`relative z-10 w-full max-w-5xl h-[92vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden ${
                isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-800'
              }`}
            >
              <div
                className={`flex items-center justify-between px-5 py-3 border-b flex-shrink-0 ${
                  isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div className={`p-2 rounded-xl ${isDark ? 'bg-cyan-500/10 text-cyan-400' : 'bg-cyan-50 text-cyan-600'}`}>
                    <FileText className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold tracking-wide uppercase">Print Preview</h3>
                      <span
                        className={`px-2 py-0.5 rounded text-xs font-mono font-bold ${
                          isDark ? 'bg-slate-800 text-cyan-300 border border-slate-700' : 'bg-slate-100 text-cyan-700 border border-slate-300'
                        }`}
                      >
                        {printDocData?.invoice?.documentno || 'Draft'}
                      </span>
                    </div>
                    <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      AR Invoice • PDF Preview
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPrintOpen(false)}
                  className={`p-1.5 rounded-xl border transition cursor-pointer ${
                    isDark ? 'border-slate-700 text-slate-400 hover:text-white hover:bg-slate-800' : 'border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-100'
                  }`}
                  title="Close Preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 w-full h-full relative bg-slate-950 flex items-center justify-center overflow-hidden">
                {printLoading && (
                  <div className="flex flex-col items-center gap-3 text-slate-400">
                    <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
                    <p className="text-xs font-medium">Generating PDF preview...</p>
                  </div>
                )}
                {printError && !printLoading && (
                  <div className="flex flex-col items-center gap-3 text-rose-400 p-6 text-center max-w-md">
                    <AlertCircle className="w-10 h-10" />
                    <p className="text-sm font-semibold">{printError}</p>
                  </div>
                )}
                {!printLoading && !printError && printPdfUrl && (
                  <>
                    <PdfJsViewer
                      url={printPdfUrl}
                      fileName={`AR_Invoice_${printDocData?.invoice?.documentno || 'Draft'}.pdf`}
                      onPrint={handlePrintPdf}
                      onDownload={handleDownloadPrintPdf}
                    />
                    <iframe
                      ref={printIframeRef}
                      src={printPdfUrl}
                      title="AR Invoice Print Frame"
                      className="hidden"
                      style={{ display: 'none' }}
                    />
                  </>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </ModuleLayout>
  );
}
