import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';
import { approvalPrApi } from '../../api/approvalPr';
import { encryptDocumentId } from '../../utils/crypto';
import ModuleLayout from '../../layouts/ModuleLayout';
import PageLoader from '../../components/ui/PageLoader';
import ApprovalPrFilterModal from './ApprovalPrFilterModal';
import ApprovalPrDetailPage from './ApprovalPrDetailPage';
import {
  RefreshCw,
  Search,
  SlidersHorizontal,
  RotateCcw,
  X,
  ClipboardCheck,
  Clock,
  CheckCircle2,
  XCircle,
  Bell,
  ChevronLeft,
  ChevronRight,
  Package,
} from 'lucide-react';

const formatDateDisplay = (dateStr) => {
  if (!dateStr) return '-';
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

const fmt = (val) =>
  Number(val || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function StatusBadge({ docstatus, isMyApproval }) {
  const map = {
    IP: { label: 'In Progress', cls: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400' },
    CO: { label: 'Completed', cls: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400' },
    CL: { label: 'Closed', cls: 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400' },
    VO: { label: 'Voided', cls: 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400' },
    RE: { label: 'Reversed', cls: 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400' },
    NA: { label: 'Not Approved', cls: 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400' },
  };
  const cfg = map[docstatus] || { label: docstatus || '-', cls: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400' };
  return (
    <div className="inline-flex flex-col items-center gap-1">
      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${cfg.cls}`}>
        {cfg.label}
      </span>
      {isMyApproval && (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-cyan-500/15 text-cyan-600 dark:text-cyan-400">
          <Bell className="w-2.5 h-2.5" /> Action Needed
        </span>
      )}
    </div>
  );
}

export default function ApprovalPrPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const documentID = searchParams.get('documentID');
  const { isDark } = useTheme();

  if (documentID) {
    return <ApprovalPrDetailPage documentIdParam={documentID} />;
  }

  return <ApprovalPrListView navigate={navigate} isDark={isDark} />;
}

function ApprovalPrListView({ navigate, isDark }) {

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filters, setFilters] = useState({ status: 'my_approval', c_bpartner_id: '', c_costcenter_id: '' });

  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [stats, setStats] = useState({ pending: 0, approved: 0, rejected: 0, all: 0, my_approval: 0 });

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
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
    approvalPrApi.getOptions().then(setOptions).catch(() => {});
  }, []);

  const fetchList = useCallback(
    async (isManual = false) => {
      if (isManual) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await approvalPrApi.list({
          status: filters.status || 'all',
          search: debouncedSearch || undefined,
          c_bpartner_id: filters.c_bpartner_id || undefined,
          c_costcenter_id: filters.c_costcenter_id || undefined,
          page,
          per_page: perPage,
        });
        setRows(res?.data || []);
        setTotal(res?.total || 0);
        setTotalPages(res?.total_pages || 1);
        if (res?.stats) setStats(res.stats);
        setLastUpdated(new Date().toLocaleTimeString('en-GB'));
      } catch (err) {
        console.error('Failed to load PR approvals:', err);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [debouncedSearch, filters, page, perPage]
  );

  useEffect(() => {
    fetchList(false);
  }, [fetchList]);

  const handleResetFilters = () => {
    setFilters({ status: 'my_approval', c_bpartner_id: '', c_costcenter_id: '' });
    setSearch('');
    setPage(1);
  };

  const activeFilterCount = [
    filters.status !== 'my_approval',
    filters.c_bpartner_id,
    filters.c_costcenter_id,
  ].filter(Boolean).length;

  return (
    <ModuleLayout title="PR Approval">
      <div className="max-w-[1600px] mx-auto space-y-5">
        {/* Top Header Card */}
        <div
          className={`rounded-3xl border px-5 sm:px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
            isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
          }`}
        >
          <div>
            <div className="flex items-center gap-2 text-[10px] font-mono font-bold tracking-widest uppercase text-cyan-500">
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>PROCUREMENT WORKFLOW APPROVAL</span>
            </div>
            <h1 className={`text-xl sm:text-2xl font-extrabold tracking-tight mt-0.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>
              Purchase Requisition Approval
            </h1>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Review and approve or reject Purchase Requisitions assigned to your iDempiere workflow role.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {lastUpdated && (
              <span className="text-[11px] font-mono text-slate-400 mr-1 hidden sm:inline">
                Updated {lastUpdated}
              </span>
            )}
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
              id: 'my_approval',
              label: 'Pending My Approval',
              value: stats.my_approval.toLocaleString('en-US'),
              sub: 'Waiting for your role',
              Icon: Bell,
              color: 'text-cyan-600 dark:text-cyan-400 bg-cyan-50 dark:bg-cyan-950/60',
              onClick: () => {
                setFilters((p) => ({ ...p, status: 'my_approval' }));
                setPage(1);
              },
            },
            {
              id: 'pending',
              label: 'All Pending',
              value: stats.pending.toLocaleString('en-US'),
              sub: 'All pending requisitions',
              Icon: Clock,
              color: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60',
              onClick: () => {
                setFilters((p) => ({ ...p, status: 'pending' }));
                setPage(1);
              },
            },
            {
              id: 'approved',
              label: 'Approved (This Month)',
              value: stats.approved.toLocaleString('en-US'),
              sub: 'Completed / Closed',
              Icon: CheckCircle2,
              color: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60',
              onClick: () => {
                setFilters((p) => ({ ...p, status: 'approved' }));
                setPage(1);
              },
            },
            {
              id: 'rejected',
              label: 'Rejected (This Month)',
              value: stats.rejected.toLocaleString('en-US'),
              sub: 'Voided / Not Approved',
              Icon: XCircle,
              color: 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60',
              onClick: () => {
                setFilters((p) => ({ ...p, status: 'rejected' }));
                setPage(1);
              },
            },
          ].map((card) => {
            const Icon = card.Icon;
            const isSelected = filters.status === card.id;
            return (
              <button
                key={card.label}
                type="button"
                onClick={card.onClick}
                className={`text-left p-4 rounded-2xl border flex items-center justify-between gap-3 transition cursor-pointer ${
                  isSelected
                    ? isDark
                      ? 'bg-slate-900 border-cyan-500 ring-1 ring-cyan-500/40'
                      : 'bg-white border-cyan-500 ring-1 ring-cyan-500/30 shadow-sm'
                    : isDark
                      ? 'bg-slate-900/90 border-slate-800 hover:border-slate-700'
                      : 'bg-white border-slate-200/80 shadow-sm hover:border-slate-300'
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
              </button>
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
                placeholder="Search PR no, description, supplier..."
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
              <PageLoader message="Loading PR Approvals..." />
            </div>
          ) : rows.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <Package className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto" />
              <p className={`text-sm font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                No requisitions found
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
                    <th className="text-left px-4 py-3 font-bold">PR No</th>
                    <th className="text-center px-3 py-3 font-bold">Date Doc</th>
                    <th className="text-left px-3 py-3 font-bold">Cost Center</th>
                    <th className="text-left px-3 py-3 font-bold">Supplier</th>
                    <th className="text-left px-3 py-3 font-bold">Requester</th>
                    <th className="text-right px-3 py-3 font-bold">Total</th>
                    <th className="text-center px-4 py-3 font-bold">Status</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isDark ? 'divide-slate-800/70' : 'divide-slate-100'}`}>
                  {rows.map((r) => (
                    <tr
                      key={r.m_requisition_id}
                      onClick={() =>
                        navigate(`/approval-pr?documentID=${encodeURIComponent(encryptDocumentId(String(r.m_requisition_id)))}`)
                      }
                      className={`h-14 cursor-pointer transition ${
                        r.is_my_approval
                          ? isDark
                            ? 'bg-yellow-950/30 hover:bg-yellow-950/50'
                            : 'bg-yellow-50/90 hover:bg-yellow-100/80'
                          : isDark
                            ? 'hover:bg-slate-800/40'
                            : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="px-4 py-2.5 font-mono whitespace-nowrap align-middle">
                        <div className="font-bold text-blue-600 dark:text-cyan-400 leading-tight">{r.documentno}</div>
                        <div className="text-[10px] text-slate-400 truncate max-w-[200px] leading-tight mt-0.5" title={r.description || ''}>
                          {r.description || '—'}
                        </div>
                      </td>
                      <td className="px-3 py-3 font-mono text-center whitespace-nowrap">
                        {formatDateDisplay(r.datedoc)}
                      </td>
                      <td className={`px-3 py-3 font-medium ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                        {r.cost_center_name || '-'}
                      </td>
                      <td className="px-3 py-3 text-slate-500 dark:text-slate-400 max-w-[180px] truncate" title={r.bpartner_name}>
                        {r.bpartner_name || '-'}
                      </td>
                      <td className="px-3 py-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {r.requester_name || '-'}
                      </td>
                      <td className="px-3 py-3 font-mono text-right font-bold whitespace-nowrap">
                        {fmt(r.totallines)}
                      </td>
                      <td className="px-4 py-3 text-center whitespace-nowrap">
                        <StatusBadge docstatus={r.docstatus} isMyApproval={r.is_my_approval} />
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
                  <strong>{total.toLocaleString('en-US')}</strong> requisitions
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
                  {[10, 25, 50, 100].map((n) => (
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

      <ApprovalPrFilterModal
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
    </ModuleLayout>
  );
}
