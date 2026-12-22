import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { deliveryScheduleApi } from '../../api/deliverySchedule';
import { encryptDocumentId } from '../../utils/crypto';
import ModuleLayout from '../../layouts/ModuleLayout';
import PageLoader from '../../components/ui/PageLoader';
import SalesOrderFilterModal from './components/SalesOrderFilterModal';
import SalesOrderPrintModal from './components/SalesOrderPrintModal';
import {
  RefreshCw,
  Plus,
  Search,
  ShoppingCart,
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
  Printer,
  Copy,
  Calendar,
  Wallet,
  User,
  AlertCircle,
  ArrowUpDown,
} from 'lucide-react';

const FILTER_STORAGE_KEY = 'adyago_delivery_schedule_filters';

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

const formatCurrency = (amount, code = 'IDR', precision = 2) => {
  const num = Number(amount || 0);
  const formatted = num.toLocaleString('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: precision,
  });
  return code === 'IDR' ? `Rp ${formatted}` : `${code} ${formatted}`;
};

function OrderStatusPill({ status, label }) {
  const styles = {
    CO: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
    CL: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
    IP: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400',
    AP: 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400',
    DR: 'bg-purple-50 text-purple-600 dark:bg-purple-950/60 dark:text-purple-400',
    IN: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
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

export default function DeliveryScheduleListPage() {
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
    c_period_id: saved.c_period_id || '',
    c_doctypetarget_id: saved.c_doctypetarget_id || '',
    date_required_start: saved.date_required_start || '',
    date_required_end: saved.date_required_end || '',
    description: saved.description || '',
  });

  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(saved.perPage || 10);
  const [sortCol, setSortCol] = useState(saved.sortCol || 'dateordered');
  const [sortDir, setSortDir] = useState(saved.sortDir || 'desc');

  const [orders, setOrders] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [stats, setStats] = useState({ all: 0, draft: 0, in_progress: 0, completed: 0 });
  const [options, setOptions] = useState(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState('');
  const [error, setError] = useState(null);
  const [copyingId, setCopyingId] = useState(null);

  const [filterOpen, setFilterOpen] = useState(false);
  const [printOrderId, setPrintOrderId] = useState(null);
  const [copyConfirmOrderId, setCopyConfirmOrderId] = useState(null);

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
      // ignore storage errors
    }
  }, [filters, search, perPage, sortCol, sortDir]);

  useEffect(() => {
    deliveryScheduleApi
      .getMasterOptions({ client_id: clientId, role_id: roleId, org_id: orgId })
      .then((res) => {
        if (res?.success) setOptions(res.data);
      })
      .catch(() => {});
  }, [clientId, roleId, orgId]);

  const fetchOrders = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);

      try {
        const res = await deliveryScheduleApi.getSalesOrders({
          client_id: clientId,
          org_id: orgId,
          search: debouncedSearch,
          status: filters.status && filters.status !== 'all' ? filters.status : undefined,
          c_bpartner_id: filters.c_bpartner_id || undefined,
          c_period_id: filters.c_period_id || undefined,
          c_doctypetarget_id: filters.c_doctypetarget_id || undefined,
          date_required_start: filters.date_required_start || undefined,
          date_required_end: filters.date_required_end || undefined,
          description: filters.description || undefined,
          sort_col: sortCol,
          sort_dir: sortDir,
          page,
          limit: perPage,
        });

        if (res?.success && res.data) {
          setOrders(res.data.data || []);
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
        setError(err?.response?.data?.message || err.message || 'Failed to load delivery schedules');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [clientId, orgId, debouncedSearch, filters, sortCol, sortDir, page, perPage]
  );

  useEffect(() => {
    fetchOrders(false);
  }, [fetchOrders]);

  const activeFilterCount =
    (filters.status && filters.status !== 'all' ? 1 : 0) +
    (filters.c_bpartner_id ? 1 : 0) +
    (filters.c_period_id ? 1 : 0) +
    (filters.c_doctypetarget_id ? 1 : 0) +
    (filters.date_required_start || filters.date_required_end ? 1 : 0) +
    (filters.description ? 1 : 0);

  const handleSort = (col) => {
    if (sortCol === col) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(col);
      setSortDir('asc');
    }
    setPage(1);
  };

  const handleResetFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setFilters({
      status: 'all',
      c_bpartner_id: '',
      c_period_id: '',
      c_doctypetarget_id: '',
      date_required_start: '',
      date_required_end: '',
      description: '',
    });
    setPage(1);
  };

  const handleOpenDetail = (orderId) => {
    const enc = encryptDocumentId(orderId);
    navigate(`/delivery-schedule?documentID=${encodeURIComponent(enc)}`);
  };

  const handleCopyOrder = (e, orderId) => {
    e.stopPropagation();
    setCopyConfirmOrderId(orderId);
  };

  const executeCopyOrder = async () => {
    if (!copyConfirmOrderId) return;
    const targetId = copyConfirmOrderId;
    setCopyConfirmOrderId(null);
    setCopyingId(targetId);
    try {
      const res = await deliveryScheduleApi.copy(targetId, { client_id: clientId, user_id: userId });
      if (res?.success && res.data?.c_order_id) {
        handleOpenDetail(res.data.c_order_id);
      }
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to copy delivery schedule');
    } finally {
      setCopyingId(null);
    }
  };

  const kpiCards = [
    {
      label: 'Total Delivery Schedules',
      value: stats.all,
      Icon: ShoppingCart,
      color: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60',
      filterVal: 'all',
    },
    {
      label: 'Completed',
      value: stats.completed,
      Icon: CheckCircle2,
      color: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60',
      filterVal: 'CO',
    },
    {
      label: 'In Progress',
      value: stats.in_progress,
      Icon: Clock,
      color: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60',
      filterVal: 'IP',
    },
    {
      label: 'Draft',
      value: stats.draft,
      Icon: FileText,
      color: 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800',
      filterVal: 'DR',
    },
  ];

  const getPageNumbers = () => {
    if (totalPages <= 5) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages = [];
    if (page <= 3) {
      pages.push(1, 2, 3, 4, '...', totalPages);
    } else if (page >= totalPages - 2) {
      pages.push(1, '...', totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
    } else {
      pages.push(1, '...', page - 1, page, page + 1, '...', totalPages);
    }
    return pages;
  };

  const selectedCustomerObj = (options?.customers || []).find(
    (c) => String(c.id) === String(filters.c_bpartner_id)
  );
  const selectedDocTypeObj = (options?.doc_types || []).find(
    (d) => String(d.id) === String(filters.c_doctypetarget_id)
  );
  const selectedPeriodObj = (options?.periods || []).find(
    (p) => String(p.id) === String(filters.c_period_id)
  );

  return (
    <ModuleLayout title="Delivery Schedules">
      <div className="max-w-[1600px] mx-auto space-y-5">
        {/* Top Header Card (matching /ap-payment) */}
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
            <h1
              className={`text-xl sm:text-2xl font-extrabold tracking-tight mt-0.5 ${
                isDark ? 'text-white' : 'text-slate-900'
              }`}
            >
              Delivery Schedules
            </h1>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Create, monitor, and process customer delivery schedules, forecasts, and order lines.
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
                onClick={() => navigate('/delivery-schedule/readiness')}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-mono font-semibold transition cursor-pointer ${
                  isDark
                    ? 'bg-indigo-950/60 border-indigo-500/40 text-indigo-300 hover:bg-indigo-900/60'
                    : 'bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100'
                }`}
                title="Inspect iDempiere Delivery Schedule tables, columns, ERD, and configurations (SuperUser only)"
              >
                <span>Schema &amp; ERD Check</span>
              </motion.button>
            )}
            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
              type="button"
              onClick={() => fetchOrders(true)}
              disabled={refreshing || loading}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-mono font-semibold transition cursor-pointer ${
                isDark
                  ? 'bg-slate-800/90 hover:bg-slate-700 text-slate-200 border-slate-700'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-cyan-500 ${refreshing || loading ? 'animate-spin' : ''}`}
              />
              <span>Sync</span>
            </motion.button>
          </div>
        </motion.div>

        {/* 4 KPI Stat Cards (matching /ap-payment) */}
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
                transition={{
                  type: 'spring',
                  stiffness: 340,
                  damping: 26,
                  delay: 0.06 + idx * 0.055,
                }}
                whileHover={{ y: -3, scale: 1.015 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => {
                  setFilters((prev) => ({ ...prev, status: card.filterVal }));
                  setPage(1);
                }}
                className={`p-4 rounded-2xl border text-left transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                  isDark
                    ? `bg-slate-900/90 ${
                        active ? 'border-blue-500 shadow-lg shadow-blue-500/10' : 'border-slate-800 hover:border-slate-700'
                      }`
                    : `bg-white ${
                        active
                          ? 'border-blue-400 ring-2 ring-blue-500/10 shadow-md'
                          : 'border-slate-200/80 hover:border-blue-300'
                      } shadow-sm`
                }`}
              >
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                    {card.label}
                  </p>
                  <p
                    className={`text-2xl font-extrabold mt-0.5 ${
                      isDark ? 'text-white' : 'text-slate-900'
                    }`}
                  >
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

        {/* Unified Table Card (matching /ap-payment) */}
        <motion.div
          initial={{ opacity: 0, y: 18, filter: 'blur(3px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ duration: 0.42, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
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
                  <ShoppingCart className="w-4 h-4" />
                </div>
                <h2
                  className={`text-sm sm:text-base font-bold ${
                    isDark ? 'text-white' : 'text-slate-900'
                  }`}
                >
                  Delivery Schedules
                </h2>
              </div>

              {/* Right: Pill Search + Pill Filter + Gradient + New Delivery Schedule */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 sm:flex-initial sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search document no, customer, desc..."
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
                  onClick={() => navigate('/delivery-schedule?documentID=new')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white shadow-sm transition-all cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Delivery Schedule</span>
                </button>
              </div>
            </div>

            {/* Active Filter Chips */}
            {activeFilterCount > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {filters.status && filters.status !== 'all' && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                    Status: {filters.status}
                    <button
                      type="button"
                      onClick={() => setFilters((p) => ({ ...p, status: 'all' }))}
                      className="cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {filters.c_bpartner_id && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                    Customer: {selectedCustomerObj?.text || filters.c_bpartner_id}
                    <button
                      type="button"
                      onClick={() => setFilters((p) => ({ ...p, c_bpartner_id: '' }))}
                      className="cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {filters.c_doctypetarget_id && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                    Doc Type: {selectedDocTypeObj?.text || filters.c_doctypetarget_id}
                    <button
                      type="button"
                      onClick={() => setFilters((p) => ({ ...p, c_doctypetarget_id: '' }))}
                      className="cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {filters.c_period_id && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-cyan-50 dark:bg-cyan-950/50 text-cyan-700 dark:text-cyan-300 border border-cyan-200 dark:border-cyan-800">
                    Period: {selectedPeriodObj?.text || filters.c_period_id}
                    <button
                      type="button"
                      onClick={() => setFilters((p) => ({ ...p, c_period_id: '' }))}
                      className="cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {(filters.date_required_start || filters.date_required_end) && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                    Date: {filters.date_required_start || '...'} to {filters.date_required_end || '...'}
                    <button
                      type="button"
                      onClick={() =>
                        setFilters((p) => ({ ...p, date_required_start: '', date_required_end: '' }))
                      }
                      className="cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {filters.description && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                    Desc: {filters.description}
                    <button
                      type="button"
                      onClick={() => setFilters((p) => ({ ...p, description: '' }))}
                      className="cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
              </div>
            )}

            {error && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-mono">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </div>

          {loading ? (
            <div className="py-16">
              <PageLoader message="Loading Delivery Schedules..." />
            </div>
          ) : (
            <>
              {/* Mobile Card List (< md) */}
              <div className="md:hidden p-3 space-y-3">
                {orders.length === 0 ? (
                  <div className="px-4 py-10 text-center text-xs text-slate-400">
                    No delivery schedules found.
                  </div>
                ) : (
                  orders.map((row) => (
                    <div
                      key={`mob-${row.c_order_id}`}
                      className={`p-3.5 rounded-2xl border space-y-2.5 transition ${
                        isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-slate-50/70 border-slate-200/90'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => handleOpenDetail(row.c_order_id)}
                            className="font-mono text-sm font-bold text-blue-600 dark:text-cyan-400 hover:underline text-left cursor-pointer"
                          >
                            {row.documentno}
                          </button>
                          {row.description && (
                            <p className="text-[10px] font-mono text-slate-400 truncate mt-0.5">
                              {row.description}
                            </p>
                          )}
                        </div>
                        <OrderStatusPill status={row.docstatus} label={row.status_label} />
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                        <div
                          className={`p-2.5 rounded-xl border flex flex-col gap-0.5 ${
                            isDark ? 'bg-slate-950/50 border-slate-800/80' : 'bg-white border-slate-200'
                          }`}
                        >
                          <span className="text-[10px] text-slate-400 uppercase tracking-wider flex items-center gap-1 font-semibold">
                            <Calendar className="w-3 h-3 text-cyan-400" />
                            <span>Date Promised</span>
                          </span>
                          <span className={`font-bold text-xs ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                            {formatDateDisplay(row.datepromised)}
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
                            {formatCurrency(row.grandtotal, row.currency_code)}
                          </span>
                        </div>
                      </div>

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
                        <div className={`flex items-center justify-between gap-2 border-t pt-1 ${isDark ? 'border-slate-800/30' : 'border-slate-100'}`}>
                          <span className="text-[10px] text-slate-400 flex items-center gap-1">
                            <FileText className="w-3 h-3 text-cyan-400" /> Doc Type:
                          </span>
                          <span className="text-slate-400 truncate max-w-[190px]">{row.doctype_name || '-'}</span>
                        </div>
                        {row.created_by_name && (
                          <div className={`flex items-center justify-between gap-2 border-t pt-1 ${isDark ? 'border-slate-800/30' : 'border-slate-100'}`}>
                            <span className="text-[10px] text-slate-400 flex items-center gap-1">
                              <User className="w-3 h-3 text-cyan-400" /> Creator:
                            </span>
                            <span className="text-slate-400 truncate max-w-[190px]">{row.created_by_name}</span>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleOpenDetail(row.c_order_id)}
                          className="flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white text-xs font-mono font-bold shadow-md shadow-indigo-500/20 transition cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View Details</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleCopyOrder(e, row.c_order_id)}
                          disabled={copyingId === row.c_order_id}
                          title="Copy Delivery Schedule"
                          className={`p-2.5 rounded-xl border text-xs font-mono transition flex items-center justify-center cursor-pointer ${
                            isDark
                              ? 'border-slate-800 bg-slate-800/70 hover:bg-slate-800 text-cyan-400'
                              : 'border-slate-200 bg-white hover:bg-slate-50 text-cyan-600 shadow-xs'
                          }`}
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPrintOrderId(row.c_order_id)}
                          title="Print Delivery Schedule"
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

              {/* Desktop Table (>= md, matching /ap-payment) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-xs">
                  <thead
                    className={`border-b border-slate-200/70 dark:border-slate-800 ${
                      isDark ? 'bg-slate-950/40 text-slate-400' : 'bg-slate-50/50 text-slate-400'
                    }`}
                  >
                    <tr className="text-[10px] font-mono uppercase tracking-wider">
                      <th className="text-left px-5 py-3 font-semibold w-28">Action</th>
                      <th className="text-left px-4 py-3 font-semibold">
                        <button
                          type="button"
                          onClick={() => handleSort('documentno')}
                          className="inline-flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                        >
                          Document No <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="text-left px-4 py-3 font-semibold">
                        <button
                          type="button"
                          onClick={() => handleSort('datepromised')}
                          className="inline-flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                        >
                          Date Promised <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="text-left px-4 py-3 font-semibold">
                        <button
                          type="button"
                          onClick={() => handleSort('customer_name')}
                          className="inline-flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                        >
                          Customer <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="text-left px-4 py-3 font-semibold">
                        <button
                          type="button"
                          onClick={() => handleSort('period_name')}
                          className="inline-flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                        >
                          Period / Doc Type <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="text-right px-4 py-3 font-semibold">
                        <button
                          type="button"
                          onClick={() => handleSort('grandtotal')}
                          className="inline-flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                        >
                          Grand Total <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="text-right px-5 py-3 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {orders.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-5 py-10 text-center text-slate-400">
                          No delivery schedules found.
                        </td>
                      </tr>
                    ) : (
                      orders.map((row, rowIdx) => (
                        <motion.tr
                          key={row.c_order_id}
                          initial={{ opacity: 0, x: -8 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{
                            duration: 0.26,
                            delay: Math.min(rowIdx * 0.03, 0.25),
                            ease: [0.22, 1, 0.36, 1],
                          }}
                          onClick={() => handleOpenDetail(row.c_order_id)}
                          className={`cursor-pointer transition-colors ${
                            isDark ? 'hover:bg-slate-800/60' : 'hover:bg-slate-50/80'
                          }`}
                        >
                          <td className="px-5 py-2.5 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenDetail(row.c_order_id)}
                                title="View Delivery Schedule"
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
                                onClick={(e) => handleCopyOrder(e, row.c_order_id)}
                                disabled={copyingId === row.c_order_id}
                                title="Copy Delivery Schedule"
                                className={`p-1.5 rounded-lg border transition-colors cursor-pointer disabled:opacity-40 ${
                                  isDark
                                    ? 'border-slate-800 bg-slate-800/70 text-cyan-400 hover:bg-slate-800'
                                    : 'border-slate-200 bg-white text-cyan-600 hover:bg-cyan-50'
                                }`}
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setPrintOrderId(row.c_order_id)}
                                title="Print Delivery Schedule"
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
                            <div>{row.documentno || `#${row.c_order_id}`}</div>
                            {row.description && (
                              <span className="text-[10px] text-slate-400 block truncate max-w-[220px] font-normal">
                                {row.description}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 font-mono whitespace-nowrap text-slate-600 dark:text-slate-300">
                            <div>{formatDateDisplay(row.datepromised)}</div>
                            <span className="text-[10px] text-slate-400 block">
                              Ord: {formatDateDisplay(row.dateordered)}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 font-mono text-slate-700 dark:text-slate-200">
                            <span className="block truncate max-w-xs font-medium">
                              {row.customer_name || '-'}
                            </span>
                            {row.customer_code && (
                              <span className="text-[10px] text-slate-400 block truncate max-w-xs">
                                {row.customer_code}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            <div>{row.period_name || '-'}</div>
                            <span className="text-[10px] text-slate-400 block">
                              {row.doctype_name || '-'}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                            {formatCurrency(row.grandtotal, row.currency_code)}
                          </td>
                          <td className="px-5 py-2.5 text-right whitespace-nowrap">
                            <OrderStatusPill status={row.docstatus} label={row.status_label} />
                          </td>
                        </motion.tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination Footer (matching /ap-payment) */}
              <div
                className={`flex flex-col sm:flex-row items-center justify-between gap-3 px-5 py-3.5 border-t ${
                  isDark ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-white'
                }`}
              >
                <div className="flex items-center gap-4 text-xs font-mono text-slate-500 dark:text-slate-400">
                  <span>
                    Showing{' '}
                    <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>
                      {total === 0 ? 0 : (page - 1) * perPage + 1}
                    </strong>{' '}
                    to{' '}
                    <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>
                      {Math.min(page * perPage, total)}
                    </strong>{' '}
                    of <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>{total}</strong>{' '}
                    orders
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
                        isDark
                          ? 'bg-slate-950 border-slate-700 text-slate-200'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      <option value={10}>10</option>
                      <option value={25}>25</option>
                      <option value={50}>50</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className={`w-7 h-7 flex items-center justify-center rounded-lg border text-xs disabled:opacity-40 cursor-pointer ${
                      isDark
                        ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  {getPageNumbers().map((num, idx) =>
                    num === '...' ? (
                      <span key={`ellipsis-${idx}`} className="px-1.5 text-xs text-slate-400">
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
                      isDark
                        ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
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

      <SalesOrderFilterModal
        isOpen={filterOpen}
        onClose={() => setFilterOpen(false)}
        filters={filters}
        onApply={(newFilters) => {
          setFilters(newFilters);
          setPage(1);
        }}
        onReset={handleResetFilters}
        options={options}
        isDark={isDark}
      />

      {copyConfirmOrderId &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm"
            onClick={() => setCopyConfirmOrderId(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-md rounded-2xl sm:rounded-3xl border shadow-2xl p-6 font-mono space-y-4 ${
                isDark
                  ? 'bg-slate-900 border-slate-800 text-slate-100'
                  : 'bg-white border-slate-200 text-slate-900'
              }`}
            >
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0 bg-indigo-500/15 text-indigo-500 border border-indigo-500/30">
                  <Copy className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-bold">Copy Delivery Schedule?</h3>
                  <p className={`text-xs mt-1 leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    Copy this Delivery Schedule and all of its lines into a new draft?
                  </p>
                </div>
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setCopyConfirmOrderId(null)}
                  className={`px-4 py-2 rounded-xl border text-xs font-mono font-bold cursor-pointer ${
                    isDark
                      ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={executeCopyOrder}
                  className="px-5 py-2 rounded-xl text-xs font-mono font-bold text-white bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 shadow-sm cursor-pointer"
                >
                  Yes, Copy Order
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {printOrderId && (
        <SalesOrderPrintModal orderId={printOrderId} onClose={() => setPrintOrderId(null)} />
      )}
    </ModuleLayout>
  );
}
