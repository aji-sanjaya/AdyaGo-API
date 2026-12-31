import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';
import { sppListApi } from '../../api/sppList';
import ModuleLayout from '../../layouts/ModuleLayout';
import PageLoader from '../../components/ui/PageLoader';
import SppListFilterModal from './SppListFilterModal';
import SppListPrintModal from './SppListPrintModal';
import SppShipmentsModal from './SppShipmentsModal';
import SppSyncPriceModal from './SppSyncPriceModal';
import {
  RefreshCw,
  Search,
  SlidersHorizontal,
  RotateCcw,
  X,
  FileText,
  Truck,
  Calendar,
  Printer,
  DollarSign,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  Package,
} from 'lucide-react';

const getDefaultFilters = () => ({
  c_bpartner_id: '',
  date_start: '',
  date_end: '',
});

const formatDateDisplay = (dateStr) => {
  if (!dateStr) return '-';
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

export default function SppListPage() {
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
    total_spp: 0,
    total_shipments: 0,
    this_month_spp: 0,
  });

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [lastUpdated, setLastUpdated] = useState('');
  const [options, setOptions] = useState(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [printSppNo, setPrintSppNo] = useState('');
  const [shipmentsSppNo, setShipmentsSppNo] = useState('');
  const [syncPriceSppNo, setSyncPriceSppNo] = useState('');

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    sppListApi.getOptions().then(setOptions).catch(() => {});
  }, []);

  const fetchList = useCallback(
    async (isManual = false) => {
      if (isManual) setRefreshing(true);
      else setLoading(true);
      setErrorMsg('');
      try {
        const res = await sppListApi.list({
          search: debouncedSearch || undefined,
          c_bpartner_id: filters.c_bpartner_id || undefined,
          date_start: filters.date_start || undefined,
          date_end: filters.date_end || undefined,
          page,
          per_page: perPage,
        });
        setRows(res?.data || []);
        setTotal(res?.total || 0);
        setTotalPages(res?.total_pages || 1);
        if (res?.summary) setSummary(res.summary);
        setLastUpdated(new Date().toLocaleTimeString('en-GB'));
      } catch (err) {
        setErrorMsg(err?.response?.data?.error || 'Failed to load SPP List.');
        setRows([]);
        setTotal(0);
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

  const handleApplyFilters = (next) => {
    setFilters(next);
    setPage(1);
  };

  const handleResetFilters = () => {
    setFilters(getDefaultFilters());
    setSearch('');
    setPage(1);
  };

  const selectedCustomerLabel = (options?.customers || []).find(
    (c) => String(c.id) === String(filters.c_bpartner_id)
  )?.label;

  const activeFilterCount = [
    filters.c_bpartner_id,
    filters.date_start,
    filters.date_end,
  ].filter(Boolean).length;

  return (
    <ModuleLayout title="SPP List">
      <div className="max-w-[1600px] mx-auto space-y-5">
        {/* Top Header Card */}
        <div
          className={`rounded-3xl border px-5 sm:px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
            isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
          }`}
        >
          <div>
            <div className="flex items-center gap-2 text-[10px] font-mono font-bold tracking-widest uppercase text-cyan-500">
              <FileText className="w-3.5 h-3.5" />
              <span>SALES &amp; BILLING REPORT</span>
            </div>
            <h1 className={`text-xl sm:text-2xl font-extrabold tracking-tight mt-0.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>
              SPP List
            </h1>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Manage Surat Pengantar Penagihan (SPP) grouped from completed customer shipments, inspect linked DNs, and preview SPP PDFs.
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

        {/* 3 KPI Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[
            {
              label: 'Total SPP',
              value: summary.total_spp.toLocaleString('en-US'),
              sub: 'Unique SPP documents',
              Icon: FileText,
              color: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60',
            },
            {
              label: 'Total Shipments',
              value: summary.total_shipments.toLocaleString('en-US'),
              sub: 'Completed/Closed DNs with SPP',
              Icon: Truck,
              color: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60',
            },
            {
              label: 'SPP This Month',
              value: summary.this_month_spp.toLocaleString('en-US'),
              sub: 'Latest movement in current month',
              Icon: Calendar,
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
          {/* Toolbar */}
          <div className={`p-4 sm:p-5 border-b space-y-3 ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search SPP No, Shipment No, or Customer..."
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

            {activeFilterCount > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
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
                {(filters.date_start || filters.date_end) && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cyan-50 dark:bg-cyan-950/50 text-cyan-700 dark:text-cyan-300 border border-cyan-200 dark:border-cyan-800">
                    Date: {filters.date_start ? formatDateDisplay(filters.date_start) : '...'} →{' '}
                    {filters.date_end ? formatDateDisplay(filters.date_end) : '...'}
                    <button
                      type="button"
                      onClick={() => setFilters((p) => ({ ...p, date_start: '', date_end: '' }))}
                      className="cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Data Table */}
          {loading ? (
            <div className="py-16">
              <PageLoader message="Loading SPP List..." />
            </div>
          ) : rows.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <Package className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto" />
              <p className={`text-sm font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                No SPP documents found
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
                    <th className="text-left px-4 py-3 font-bold">SPP No</th>
                    <th className="text-left px-3 py-3 font-bold">Customer</th>
                    <th className="text-center px-3 py-3 font-bold">Shipments</th>
                    <th className="text-center px-3 py-3 font-bold">Movement Date</th>
                    <th className="text-left px-3 py-3 font-bold">Shipment Numbers</th>
                    <th className="text-right px-4 py-3 font-bold">Actions</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isDark ? 'divide-slate-800/70' : 'divide-slate-100'}`}>
                  {rows.map((r) => (
                    <tr
                      key={r.sppno}
                      className={isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50/80'}
                    >
                      <td className="px-4 py-3 font-mono font-bold text-blue-600 dark:text-cyan-400 whitespace-nowrap">
                        {r.sppno}
                      </td>
                      <td
                        className={`px-3 py-3 font-mono font-semibold whitespace-nowrap ${isDark ? 'text-slate-200' : 'text-slate-800'}`}
                        title={r.customer_names || r.customer_values}
                      >
                        {r.customer_values || r.customer_names || '-'}
                      </td>
                      <td className="px-3 py-3 text-center">
                        <button
                          type="button"
                          onClick={() => setShipmentsSppNo(r.sppno)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-mono font-bold bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60 transition cursor-pointer"
                          title="View linked shipments"
                        >
                          <Truck className="w-3 h-3" />
                          <span>{r.total_shipments} DN</span>
                        </button>
                      </td>
                      <td className="px-3 py-3 font-mono text-center whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {r.min_movement_date === r.max_movement_date
                          ? formatDateDisplay(r.max_movement_date)
                          : `${formatDateDisplay(r.min_movement_date)} → ${formatDateDisplay(r.max_movement_date)}`}
                      </td>
                      <td className="px-3 py-3 font-mono text-[11px] text-slate-500 dark:text-slate-400 max-w-[320px] truncate" title={r.shipment_numbers}>
                        {r.shipment_numbers || '-'}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSyncPriceSppNo(r.sppno)}
                            title="Synchronize Price"
                            className={`p-2 rounded-xl border transition cursor-pointer ${
                              isDark
                                ? 'bg-amber-950/40 border-amber-800/60 text-amber-400 hover:bg-amber-900/50'
                                : 'bg-amber-50 border-amber-200 text-amber-600 hover:bg-amber-100'
                            }`}
                          >
                            <DollarSign className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPrintSppNo(r.sppno)}
                            title="PDF Preview"
                            className={`p-2 rounded-xl border transition cursor-pointer ${
                              isDark
                                ? 'bg-cyan-950/40 border-cyan-800/60 text-cyan-400 hover:bg-cyan-900/50'
                                : 'bg-blue-50 border-blue-200 text-blue-600 hover:bg-blue-100'
                            }`}
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                        </div>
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
                  <strong>{total.toLocaleString('en-US')}</strong> SPP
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

      <SppListFilterModal
        isOpen={filterOpen}
        onClose={() => setFilterOpen(false)}
        filters={filters}
        onApply={handleApplyFilters}
        onReset={handleResetFilters}
        options={options}
      />

      {printSppNo && (
        <SppListPrintModal sppno={printSppNo} onClose={() => setPrintSppNo('')} />
      )}

      {shipmentsSppNo && (
        <SppShipmentsModal sppno={shipmentsSppNo} onClose={() => setShipmentsSppNo('')} />
      )}

      {syncPriceSppNo && (
        <SppSyncPriceModal
          sppno={syncPriceSppNo}
          onClose={() => setSyncPriceSppNo('')}
          onSynced={() => fetchList(true)}
        />
      )}
    </ModuleLayout>
  );
}
