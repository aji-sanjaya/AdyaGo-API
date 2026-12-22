import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { apInvoiceApi } from '../../api/apInvoice';
import { encryptDocumentId } from '../../utils/crypto';
import ModuleLayout from '../../layouts/ModuleLayout';
import PageLoader from '../../components/ui/PageLoader';
import ApInvoiceFilterModal from './components/ApInvoiceFilterModal';
import ApInvoicePrintModal from './components/ApInvoicePrintModal';
import {
  RefreshCw,
  Plus,
  Search,
  Receipt,
  FileText,
  CheckCircle2,
  XCircle,
  ChevronLeft,
  ChevronRight,
  Building2,
  SlidersHorizontal,
  X,
  RotateCcw,
  Eye,
  Printer,
  Loader2,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Calendar,
  User,
  Wallet,
} from 'lucide-react';

const FILTER_STORAGE_KEY = 'adyago_ap_invoice_filters';

const loadSavedFilters = () => {
  try {
    const raw = localStorage.getItem(FILTER_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

function InvoiceStatusPill({ status, label }) {
  const s = (status || '').toUpperCase();
  const cls =
    s === 'CO' || s === 'CL'
      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
      : s === 'IP'
        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800'
        : s === 'VO' || s === 'RE'
          ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800'
          : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700';

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${cls}`}>
      {label || s || 'Draft'}
    </span>
  );
}

const formatAmount = (val, currency = 'IDR') => {
  const num = Number(val || 0);
  return `${currency} ${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

export default function ApInvoiceListPage() {
  const navigate = useNavigate();
  const { session } = useAuth();
  const { isDark } = useTheme();

  const clientId = session?.clientId || session?.client_id || 0;
  const orgId = session?.orgId || session?.org_id || 0;

  const saved = loadSavedFilters();
  const [invoices, setInvoices] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [stats, setStats] = useState(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(saved.limit || 10);
  const [search, setSearch] = useState(saved.search || '');
  const [status, setStatus] = useState(saved.status || '');
  const [vendorId, setVendorId] = useState(saved.vendorId || '');
  const [dateStart, setDateStart] = useState(saved.dateStart || '');
  const [dateEnd, setDateEnd] = useState(saved.dateEnd || '');
  const [sortBy, setSortBy] = useState(saved.sortBy || 'dateinvoiced');
  const [sortDir, setSortDir] = useState(saved.sortDir || 'desc');
  const [filterModalOpen, setFilterModalOpen] = useState(false);
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [printHeader, setPrintHeader] = useState(null);
  const [printLines, setPrintLines] = useState([]);
  const [printLoadingId, setPrintLoadingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastRefreshed, setLastRefreshed] = useState(new Date());

  const activeFilterCount =
    (status ? 1 : 0) + (vendorId ? 1 : 0) + (dateStart ? 1 : 0) + (dateEnd ? 1 : 0);

  useEffect(() => {
    apInvoiceApi
      .getMasterOptions(clientId ? { client_id: clientId } : {})
      .then((res) => setVendors(res?.data?.vendors || []))
      .catch(() => {});
  }, [clientId]);

  useEffect(() => {
    try {
      if (search || status || vendorId || dateStart || dateEnd || limit !== 10) {
        localStorage.setItem(
          FILTER_STORAGE_KEY,
          JSON.stringify({ search, status, vendorId, dateStart, dateEnd, limit, sortBy, sortDir })
        );
      } else {
        localStorage.removeItem(FILTER_STORAGE_KEY);
      }
    } catch {}
  }, [search, status, vendorId, dateStart, dateEnd, limit, sortBy, sortDir]);

  const fetchList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apInvoiceApi.getInvoices({
        client_id: clientId || undefined,
        org_id: orgId > 0 ? orgId : undefined,
        search: search.trim() || undefined,
        status: status || undefined,
        vendor_id: vendorId || undefined,
        date_start: dateStart || undefined,
        date_end: dateEnd || undefined,
        sort_by: sortBy,
        sort_dir: sortDir,
        page,
        limit,
      });
      const data = res?.data || {};
      setInvoices(data.invoices || []);
      setStats(data.stats || null);
      setTotal(data.total || 0);
      setLastRefreshed(new Date());
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to load AP Invoices.');
    } finally {
      setLoading(false);
    }
  }, [clientId, orgId, search, status, vendorId, dateStart, dateEnd, sortBy, sortDir, page, limit]);

  useEffect(() => {
    const t = setTimeout(() => {
      fetchList();
    }, 250);
    return () => clearTimeout(t);
  }, [fetchList]);

  const handleSort = (col) => {
    if (sortBy === col) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir('asc');
    }
    setPage(1);
  };

  const renderSortIcon = (col) => {
    if (sortBy !== col) return <ArrowUpDown className="w-3 h-3 opacity-40 inline ml-1" />;
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-indigo-500 dark:text-cyan-400 inline ml-1" />
    ) : (
      <ArrowDown className="w-3 h-3 text-indigo-500 dark:text-cyan-400 inline ml-1" />
    );
  };

  const handleResetFilters = () => {
    setSearch('');
    setStatus('');
    setVendorId('');
    setDateStart('');
    setDateEnd('');
    setLimit(10);
    setPage(1);
    try {
      localStorage.removeItem(FILTER_STORAGE_KEY);
    } catch {}
  };

  const handleApplyFilters = (f) => {
    setStatus(f.status || '');
    setVendorId(f.vendorId || '');
    setDateStart(f.dateStart || '');
    setDateEnd(f.dateEnd || '');
    setLimit(f.limit || 10);
    setPage(1);
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const startItem = total === 0 ? 0 : (page - 1) * limit + 1;
  const endItem = Math.min(page * limit, total);

  const getPageNumbers = () => {
    const pages = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else if (page <= 4) {
      pages.push(1, 2, 3, 4, 5, '...', totalPages);
    } else if (page >= totalPages - 3) {
      pages.push(1, '...', totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
    } else {
      pages.push(1, '...', page - 1, page, page + 1, '...', totalPages);
    }
    return pages;
  };

  const openDocument = (id) => {
    const enc = encryptDocumentId(id);
    navigate(`/ap-invoice?documentID=${enc}`);
  };

  const handlePrintInvoice = async (id) => {
    if (!id || printLoadingId) return;
    setPrintLoadingId(id);
    try {
      const res = await apInvoiceApi.getInvoiceDetail(id);
      const data = res?.data || {};
      if (data.header) {
        setPrintHeader(data.header);
        setPrintLines(data.lines || []);
        setPrintModalOpen(true);
      }
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to load AP Invoice for printing.');
    } finally {
      setPrintLoadingId(null);
    }
  };

  const selectedVendorObj = vendors.find((v) => String(v.id) === String(vendorId));

  return (
    <ModuleLayout pageTitle="AP Invoice" rootMenuId={1000000} rootMenuName="Procurement">
      {loading && invoices.length === 0 && !stats ? (
        <PageLoader
          message="Loading AP Invoices..."
          subtext="Authenticating records from Enterprise Core Engine"
        />
      ) : (
        <div className="space-y-5 w-full min-w-0 max-w-full">
          {/* Top Header Bar (matching /material-receipts) */}
          <div
            className={`p-4 sm:p-5 rounded-2xl sm:rounded-3xl border backdrop-blur-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              isDark
                ? 'bg-slate-900/80 border-slate-800/90 shadow-[0_8px_24px_rgba(8,11,20,0.6)]'
                : 'bg-white/95 border-slate-200/90 shadow-sm'
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                </span>
                <span className="text-[10px] sm:text-[11px] font-mono font-semibold uppercase tracking-wider text-emerald-500 dark:text-emerald-400">
                  Live Enterprise Stream Connected
                </span>
              </div>
              <h1 className={`text-xl sm:text-2xl font-black tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                AP Invoices
              </h1>
              <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Manage Accounts Payable vendor invoices, match Material Receipts, and process accounting documents.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 flex-shrink-0">
              <span className={`text-[10px] sm:text-[11px] font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Updated: {lastRefreshed.toLocaleTimeString()}
              </span>
              {Number(session?.roleId || session?.role_id) === 1000000 && (
                <motion.button
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.96 }}
                  type="button"
                  onClick={() => navigate('/ap-invoice/readiness')}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-mono font-semibold transition cursor-pointer ${
                    isDark
                      ? 'bg-indigo-950/60 border-indigo-500/40 text-indigo-300 hover:bg-indigo-900/60'
                      : 'bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100'
                  }`}
                  title="Inspect iDempiere AP Invoice tables, columns, ERD, and configurations (SuperUser only)"
                >
                  <span>Schema &amp; ERD Check</span>
                </motion.button>
              )}
              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.96 }}
                type="button"
                onClick={fetchList}
                disabled={loading}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-mono font-semibold transition cursor-pointer ${
                  isDark
                    ? 'bg-slate-800/90 hover:bg-slate-700 text-slate-200 border-slate-700'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                }`}
              >
                <RefreshCw className={`w-3.5 h-3.5 text-cyan-400 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </motion.button>
            </div>
          </div>

          {/* KPI Stat Cards */}
          {stats && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: 'Total Invoices (This Month)', value: stats.total, Icon: Receipt, color: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60', filterVal: '' },
                { label: 'Draft', value: stats.draft, Icon: FileText, color: 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800', filterVal: 'DR' },
                { label: 'Completed', value: stats.completed, Icon: CheckCircle2, color: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60', filterVal: 'CO' },
                { label: 'Voided / Reversed', value: stats.voided, Icon: XCircle, color: 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60', filterVal: 'VO' },
              ].map((card, idx) => {
                const Icon = card.Icon;
                const active = status === card.filterVal;
                return (
                  <motion.button
                    key={card.label}
                    type="button"
                    initial={{ opacity: 0, y: 18, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{
                      type: 'spring',
                      stiffness: 340,
                      damping: 26,
                      delay: 0.06 + idx * 0.055,
                    }}
                    whileHover={{ y: -3, scale: 1.015 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => {
                      setStatus(card.filterVal);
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
                      <p className="text-2xl font-extrabold mt-0.5">{card.value}</p>
                    </div>
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${card.color}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                  </motion.button>
                );
              })}
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-4 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {/* Unified Card: Title + Pill Search/Filter/New + Table (matching /material-receipts) */}
          <div
            className={`rounded-3xl border overflow-hidden ${
              isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
            }`}
          >
            {/* Card Header Toolbar */}
            <div className="px-5 py-4 border-b border-slate-200/70 dark:border-slate-800 space-y-3">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                {/* Left: Icon Badge + Title */}
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-cyan-50 dark:bg-cyan-950/60 text-cyan-600 dark:text-cyan-400 flex items-center justify-center flex-shrink-0">
                    <Receipt className="w-4 h-4" />
                  </div>
                  <h2 className={`text-sm sm:text-base font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    AP Invoices
                  </h2>
                </div>

                {/* Right: Pill Search + Pill Filter + Gradient + New Invoice */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 sm:flex-initial sm:w-64">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => {
                        setSearch(e.target.value);
                        setPage(1);
                      }}
                      placeholder="Search doc no, vendor, inv no..."
                      className={`w-full pl-9 pr-7 py-2 rounded-full border text-xs font-mono outline-none transition-colors ${
                        isDark
                          ? 'bg-slate-950 border-slate-800 text-white placeholder:text-slate-500 focus:border-cyan-500'
                          : 'bg-slate-50/70 border-slate-200 text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-blue-400'
                      }`}
                    />
                    {search && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearch('');
                          setPage(1);
                        }}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setFilterModalOpen(true)}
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
                    onClick={() => navigate('/ap-invoice/new')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white shadow-sm transition-all cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Invoice</span>
                  </button>
                </div>
              </div>

              {/* Active Filter Chips */}
              {activeFilterCount > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  {status && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                      Status: {status}
                      <button type="button" onClick={() => setStatus('')} className="cursor-pointer">
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  )}
                  {vendorId && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                      Vendor: {selectedVendorObj?.name || vendorId}
                      <button type="button" onClick={() => setVendorId('')} className="cursor-pointer">
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  )}
                  {(dateStart || dateEnd) && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                      Date: {dateStart || '...'} to {dateEnd || '...'}
                      <button
                        type="button"
                        onClick={() => {
                          setDateStart('');
                          setDateEnd('');
                        }}
                        className="cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Mobile Card List (< md, matching /material-receipts) */}
            <div className="md:hidden p-3 space-y-3">
              {invoices.length === 0 ? (
                <div className="px-4 py-10 text-center text-xs text-slate-400">
                  No AP invoices found.
                </div>
              ) : (
                invoices.map((inv) => (
                  <div
                    key={`mob-${inv.id}`}
                    className={`p-3.5 rounded-2xl border space-y-2.5 transition ${
                      isDark
                        ? 'bg-slate-900/70 border-slate-800'
                        : 'bg-slate-50/70 border-slate-200/90'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => openDocument(inv.id)}
                          className="font-mono text-sm font-bold text-blue-600 dark:text-cyan-400 hover:underline text-left cursor-pointer"
                        >
                          {inv.document_no || `#${inv.id}`}
                        </button>
                        {(inv.po_reference || inv.bp_invoice_no) && (
                          <p className="text-[10px] font-mono text-slate-400 truncate mt-0.5">
                            {inv.bp_invoice_no ? `Inv: ${inv.bp_invoice_no}` : ''}
                            {inv.bp_invoice_no && inv.po_reference ? ' · ' : ''}
                            {inv.po_reference ? `PO: ${inv.po_reference}` : ''}
                          </p>
                        )}
                      </div>
                      <div className="flex-shrink-0">
                        <InvoiceStatusPill status={inv.doc_status} label={inv.doc_status_name} />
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
                          {inv.date_invoiced
                            ? new Date(inv.date_invoiced).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
                            : '-'}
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
                          {formatAmount(inv.grand_total, inv.currency_code)}
                        </span>
                      </div>
                    </div>

                    {/* Vendor, VAT & Creator Box */}
                    <div
                      className={`text-xs font-mono p-2.5 rounded-xl border space-y-1 ${
                        isDark
                          ? 'bg-slate-950/30 border-slate-800/60 text-slate-300'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] text-slate-400 flex items-center gap-1">
                          <Building2 className="w-3 h-3 text-indigo-400" /> Vendor:
                        </span>
                        <span className={`font-semibold truncate max-w-[190px] ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                          {inv.vendor_name || '-'}
                        </span>
                      </div>
                      {inv.vat_no && (
                        <div className={`flex items-center justify-between gap-2 border-t pt-1 ${isDark ? 'border-slate-800/30' : 'border-slate-100'}`}>
                          <span className="text-[10px] text-slate-400">VAT No:</span>
                          <span className="text-slate-400 truncate max-w-[190px]">{inv.vat_no}</span>
                        </div>
                      )}
                      {inv.created_by_name && (
                        <div className={`flex items-center justify-between gap-2 border-t pt-1 ${isDark ? 'border-slate-800/30' : 'border-slate-100'}`}>
                          <span className="text-[10px] text-slate-400 flex items-center gap-1">
                            <User className="w-3 h-3 text-cyan-400" /> Creator:
                          </span>
                          <span className="text-slate-400 truncate max-w-[190px]">{inv.created_by_name}</span>
                        </div>
                      )}
                    </div>

                    {/* Card Actions Footer */}
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => openDocument(inv.id)}
                        className="flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white text-xs font-mono font-bold shadow-md shadow-indigo-500/20 transition active:scale-[0.98] cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View Details</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePrintInvoice(inv.id)}
                        disabled={printLoadingId === inv.id}
                        title="Print AP Invoice"
                        className={`p-2.5 rounded-xl border text-xs font-mono transition flex items-center justify-center cursor-pointer disabled:opacity-50 ${
                          isDark
                            ? 'border-slate-800 bg-slate-800/70 hover:bg-slate-800 text-amber-400'
                            : 'border-slate-200 bg-white hover:bg-slate-50 text-amber-600 shadow-xs'
                        }`}
                      >
                        {printLoadingId === inv.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Printer className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Desktop Table (>= md, matching /material-receipts) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-xs">
                <thead className={`border-b border-slate-200/70 dark:border-slate-800 ${isDark ? 'bg-slate-950/40 text-slate-400' : 'bg-slate-50/50 text-slate-400'}`}>
                  <tr className="text-[10px] font-mono uppercase tracking-wider">
                    <th className="text-left px-5 py-3 font-semibold w-20">Action</th>
                    <th
                      onClick={() => handleSort('documentno')}
                      className={`text-left px-4 py-3 font-semibold cursor-pointer select-none hover:text-indigo-500 transition-colors ${
                        sortBy === 'documentno' ? 'text-indigo-500 dark:text-cyan-400' : ''
                      }`}
                    >
                      Document No {renderSortIcon('documentno')}
                    </th>
                    <th
                      onClick={() => handleSort('dateinvoiced')}
                      className={`text-left px-4 py-3 font-semibold cursor-pointer select-none hover:text-indigo-500 transition-colors ${
                        sortBy === 'dateinvoiced' ? 'text-indigo-500 dark:text-cyan-400' : ''
                      }`}
                    >
                      Invoice Date {renderSortIcon('dateinvoiced')}
                    </th>
                    <th
                      onClick={() => handleSort('vendor')}
                      className={`text-left px-4 py-3 font-semibold cursor-pointer select-none hover:text-indigo-500 transition-colors ${
                        sortBy === 'vendor' ? 'text-indigo-500 dark:text-cyan-400' : ''
                      }`}
                    >
                      Vendor / Supplier {renderSortIcon('vendor')}
                    </th>
                    <th
                      onClick={() => handleSort('bpinvoiceno')}
                      className={`text-left px-4 py-3 font-semibold cursor-pointer select-none hover:text-indigo-500 transition-colors ${
                        sortBy === 'bpinvoiceno' ? 'text-indigo-500 dark:text-cyan-400' : ''
                      }`}
                    >
                      Vendor Inv / VAT {renderSortIcon('bpinvoiceno')}
                    </th>
                    <th
                      onClick={() => handleSort('grandtotal')}
                      className={`text-right px-4 py-3 font-semibold cursor-pointer select-none hover:text-indigo-500 transition-colors ${
                        sortBy === 'grandtotal' ? 'text-indigo-500 dark:text-cyan-400' : ''
                      }`}
                    >
                      Grand Total {renderSortIcon('grandtotal')}
                    </th>
                    <th
                      onClick={() => handleSort('docstatus')}
                      className={`text-right px-5 py-3 font-semibold cursor-pointer select-none hover:text-indigo-500 transition-colors ${
                        sortBy === 'docstatus' ? 'text-indigo-500 dark:text-cyan-400' : ''
                      }`}
                    >
                      Status {renderSortIcon('docstatus')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {invoices.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-10 text-center text-slate-400">
                        No AP invoices found.
                      </td>
                    </tr>
                  ) : (
                    invoices.map((inv, rowIdx) => (
                      <motion.tr
                        key={inv.id}
                        initial={{ opacity: 0, x: -8 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{
                          duration: 0.26,
                          delay: Math.min(rowIdx * 0.03, 0.25),
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        onClick={() => openDocument(inv.id)}
                        className={`cursor-pointer transition-colors ${
                          isDark ? 'hover:bg-slate-800/60' : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <td className="px-5 py-2 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openDocument(inv.id)}
                              title="View AP Invoice"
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
                              onClick={() => handlePrintInvoice(inv.id)}
                              disabled={printLoadingId === inv.id}
                              title="Print AP Invoice"
                              className={`p-1.5 rounded-lg border transition-colors cursor-pointer disabled:opacity-50 ${
                                isDark
                                  ? 'border-slate-800 bg-slate-800/70 text-amber-400 hover:bg-slate-800'
                                  : 'border-slate-200 bg-white text-amber-600 hover:bg-amber-50'
                              }`}
                            >
                              {printLoadingId === inv.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Printer className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </td>
                        <td className="px-4 py-2 font-mono font-bold text-blue-500 dark:text-cyan-400">
                          <div>{inv.document_no || `#${inv.id}`}</div>
                          {inv.po_reference && (
                            <span className="text-[10px] text-slate-500 block truncate max-w-xs font-normal">
                              PO: {inv.po_reference}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2 font-mono whitespace-nowrap text-slate-500 dark:text-slate-400">
                          <span>
                            {inv.date_invoiced
                              ? new Date(inv.date_invoiced).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
                              : '-'}
                          </span>
                          <span className="text-[10px] text-slate-400 block">
                            {inv.doc_type_name}
                          </span>
                        </td>
                        <td className="px-4 py-2 font-mono text-slate-600 dark:text-slate-300">
                          <span className="block truncate max-w-xs">{inv.vendor_name || '-'}</span>
                          {inv.description && (
                            <span className="text-[10px] text-slate-400 block truncate max-w-[220px]">
                              {inv.description}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          <div>{inv.bp_invoice_no || '-'}</div>
                          {inv.vat_no && <span className="text-[10px] text-slate-400 block">VAT: {inv.vat_no}</span>}
                        </td>
                        <td className="px-4 py-2 text-right font-mono font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                          {formatAmount(inv.grand_total, inv.currency_code)}
                        </td>
                        <td className="px-5 py-2 text-right whitespace-nowrap">
                          <InvoiceStatusPill status={inv.doc_status} label={inv.doc_status_name} />
                        </td>
                      </motion.tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer (matching /material-receipts) */}
            <div className="px-5 py-3 border-t border-slate-200/70 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-mono">
              <div className="flex items-center gap-3">
                <span className="text-slate-500 dark:text-slate-400">
                  Showing <strong className={isDark ? 'text-white' : 'text-slate-800'}>{startItem}</strong> –{' '}
                  <strong className={isDark ? 'text-white' : 'text-slate-800'}>{endItem}</strong> of{' '}
                  <strong className={isDark ? 'text-white' : 'text-slate-800'}>{total.toLocaleString()}</strong>
                </span>

                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-slate-500 hidden sm:inline">Rows:</span>
                  <select
                    value={limit}
                    onChange={(e) => {
                      setLimit(Number(e.target.value));
                      setPage(1);
                    }}
                    className={`px-2 py-1 rounded-lg border text-xs font-mono outline-none cursor-pointer ${
                      isDark
                        ? 'bg-slate-900 border-slate-700 text-slate-200'
                        : 'bg-white border-slate-200 text-slate-700'
                    }`}
                  >
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className={`p-1.5 rounded-lg border text-xs transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                    isDark
                      ? 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100 shadow-sm'
                  }`}
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>

                {getPageNumbers().map((p, idx) =>
                  p === '...' ? (
                    <span key={`dots-${idx}`} className="px-2 py-1 text-slate-500">
                      ...
                    </span>
                  ) : (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPage(p)}
                      className={`min-w-[28px] h-7 px-2 rounded-lg text-xs font-mono font-bold transition cursor-pointer ${
                        page === p
                          ? 'bg-gradient-to-r from-indigo-500 to-cyan-500 text-white shadow-sm'
                          : isDark
                            ? 'bg-slate-900 text-slate-400 hover:bg-slate-800 hover:text-white border border-slate-800'
                            : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
                      }`}
                    >
                      {p}
                    </button>
                  )
                )}

                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  className={`p-1.5 rounded-lg border text-xs transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                    isDark
                      ? 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100 shadow-sm'
                  }`}
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          <ApInvoiceFilterModal
            isOpen={filterModalOpen}
            onClose={() => setFilterModalOpen(false)}
            isDark={isDark}
            vendors={vendors}
            initialFilters={{ status, vendorId, dateStart, dateEnd, limit }}
            onApply={handleApplyFilters}
            onReset={handleResetFilters}
          />

          <ApInvoicePrintModal
            isOpen={printModalOpen}
            onClose={() => setPrintModalOpen(false)}
            header={printHeader}
            lines={printLines}
            companyName={session?.clientName || session?.client_name || 'PT. Adyawinsa Plastics Industry'}
            isDark={isDark}
          />
        </div>
      )}
    </ModuleLayout>
  );
}
