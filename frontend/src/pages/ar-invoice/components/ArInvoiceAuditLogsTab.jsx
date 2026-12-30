import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { arInvoiceApi } from '../../../api/arInvoice';
import PageLoader from '../../../components/ui/PageLoader';
import {
  History,
  Search,
  RefreshCw,
  FileText,
  List,
  Clock,
  User,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

export default function ArInvoiceAuditLogsTab({ invoiceId, isDark, onTotalLogsChange }) {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const limit = 10;

  const onTotalRef = useRef(onTotalLogsChange);
  onTotalRef.current = onTotalLogsChange;

  const loadChangeLogs = useCallback(async () => {
    if (!invoiceId) return;
    setLoading(true);
    try {
      const res = await arInvoiceApi.getAuditLogs(invoiceId);
      const list = res?.data || [];
      setLogs(list);
      onTotalRef.current?.(list.length);
    } catch {
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, [invoiceId]);

  useEffect(() => {
    loadChangeLogs();
  }, [loadChangeLogs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (l) =>
        (l.column_name || '').toLowerCase().includes(q) ||
        (l.user_name || '').toLowerCase().includes(q) ||
        (l.old_value || '').toLowerCase().includes(q) ||
        (l.new_value || '').toLowerCase().includes(q) ||
        (l.table_name || '').toLowerCase().includes(q)
    );
  }, [logs, searchQuery]);

  const totalRows = filteredLogs.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / limit));
  const paginatedLogs = useMemo(() => {
    const start = (page - 1) * limit;
    return filteredLogs.slice(start, start + limit);
  }, [filteredLogs, page]);

  const getScopeBadge = (tableName) => {
    const isLine = (tableName || '').toLowerCase().includes('line');
    if (isLine) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-purple-500/15 text-purple-400 border border-purple-500/30 flex-shrink-0">
          <List className="w-3 h-3" />
          <span>Line</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 flex-shrink-0">
        <FileText className="w-3 h-3" />
        <span>Header</span>
      </span>
    );
  };

  const getPageNumbers = () => {
    const pages = [];
    if (totalPages <= 5) {
      for (let i = 1; i <= totalPages; i += 1) pages.push(i);
    } else {
      pages.push(1);
      if (page > 3) pages.push('...');
      for (let i = Math.max(2, page - 1); i <= Math.min(totalPages - 1, page + 1); i += 1) {
        pages.push(i);
      }
      if (page < totalPages - 2) pages.push('...');
      pages.push(totalPages);
    }
    return pages;
  };

  return (
    <div className="space-y-5 w-full font-mono">
      {/* Action / Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 flex items-center justify-center flex-shrink-0">
            <History className="w-4 h-4" />
          </div>
          <h3 className={`text-sm sm:text-base font-bold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
            Audit Change Logs ({logs.length})
          </h3>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search field, value, user..."
              className={`w-full h-[38px] pl-9 pr-7 rounded-xl text-xs border outline-none transition ${
                isDark
                  ? 'bg-slate-950/70 border-slate-800 text-slate-200 placeholder:text-slate-500 focus:border-cyan-500/60'
                  : 'bg-slate-50 border-slate-200 text-slate-800 placeholder:text-slate-400 focus:border-indigo-500'
              }`}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setPage(1);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 text-xs font-bold cursor-pointer"
              >
                ×
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={loadChangeLogs}
            disabled={loading}
            className={`h-[38px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50 ${
              isDark
                ? 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800 hover:text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Content Container */}
      {loading ? (
        <div className="py-12">
          <PageLoader message="Loading audit trail..." />
        </div>
      ) : filteredLogs.length === 0 ? (
        <div
          className={`py-12 text-center text-xs border rounded-xl ${
            isDark
              ? 'border-slate-800 text-slate-500 bg-slate-900/30'
              : 'border-slate-200 text-slate-500 bg-white'
          }`}
        >
          <History className="w-8 h-8 mx-auto mb-2 opacity-30" />
          {logs.length === 0
            ? 'No audit change logs recorded yet.'
            : 'No audit records match your search.'}
        </div>
      ) : (
        <div
          className={`rounded-xl border transition-all duration-300 overflow-hidden w-full min-w-0 max-w-full ${
            isDark
              ? 'bg-slate-900/80 border-slate-800'
              : 'bg-white border-slate-200 shadow-sm'
          }`}
        >
          {/* Mobile Card View (< md) */}
          <div className="block md:hidden divide-y divide-slate-100 dark:divide-slate-800/40">
            {paginatedLogs.map((l, idx) => (
              <div
                key={l.ad_changelog_id || idx}
                className={`p-4 transition-colors space-y-3 ${
                  isDark ? 'bg-slate-900/30 hover:bg-slate-900/70' : 'bg-white hover:bg-slate-50/80'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    {getScopeBadge(l.table_name)}
                    <div className="min-w-0 flex-1">
                      <span className={`text-xs sm:text-sm font-bold truncate block ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                        {l.column_name}
                      </span>
                      <span className="text-[10px] text-slate-400 block truncate">
                        {l.table_name}
                        {l.record_id ? ` #${l.record_id}` : ''}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 text-[10px] text-slate-400 whitespace-nowrap flex-shrink-0">
                    <Clock className="w-3 h-3 text-slate-400" />
                    <span>{l.created || '-'}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 text-[11px]">
                  <User className="w-3.5 h-3.5 text-cyan-400 flex-shrink-0" />
                  <span className="text-slate-400">User:</span>
                  <span className={`font-semibold truncate ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                    {l.user_name || 'System'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div
                    className={`p-2.5 rounded-xl border flex flex-col gap-0.5 ${
                      isDark ? 'bg-rose-950/20 border-rose-900/40' : 'bg-rose-50/70 border-rose-200'
                    }`}
                  >
                    <span className="text-[10px] text-rose-500/80 dark:text-rose-400/80 uppercase tracking-wider font-semibold">
                      Old Value
                    </span>
                    <span className="font-bold text-xs text-rose-500 dark:text-rose-400 break-all">
                      {l.old_value ? l.old_value : <span className="italic text-slate-400 font-normal">null</span>}
                    </span>
                  </div>

                  <div
                    className={`p-2.5 rounded-xl border flex flex-col gap-0.5 ${
                      isDark ? 'bg-emerald-950/20 border-emerald-900/40' : 'bg-emerald-50/70 border-emerald-200'
                    }`}
                  >
                    <span className="text-[10px] text-emerald-500/80 dark:text-emerald-400/80 uppercase tracking-wider font-semibold">
                      New Value
                    </span>
                    <span className="font-bold text-xs text-emerald-600 dark:text-emerald-400 break-all">
                      {l.new_value ? l.new_value : <span className="italic text-slate-400 font-normal">null</span>}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table (>= md) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[720px]">
              <thead>
                <tr
                  className={`border-b text-[10px] uppercase tracking-wider font-semibold ${
                    isDark
                      ? 'border-slate-800 text-slate-400 bg-slate-950/40'
                      : 'border-slate-200 text-slate-500 bg-slate-50/70'
                  }`}
                >
                  <th className="px-4 py-3.5 w-44">Timestamp</th>
                  <th className="px-4 py-3.5 w-36">User</th>
                  <th className="px-4 py-3.5 w-24">Scope</th>
                  <th className="px-4 py-3.5 w-48">Field / Column</th>
                  <th className="px-4 py-3.5">Old Value</th>
                  <th className="px-2 py-3.5 w-8 text-center" />
                  <th className="px-4 py-3.5">New Value</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isDark ? 'divide-slate-800/60' : 'divide-slate-100'}`}>
                {paginatedLogs.map((l, idx) => (
                  <tr
                    key={l.ad_changelog_id || idx}
                    className={`transition-colors ${
                      isDark ? 'hover:bg-slate-800/60' : 'hover:bg-[rgb(238_242_255_/_0.7)]'
                    }`}
                  >
                    <td className="px-4 py-2.5 text-slate-400 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                        <span>{l.created || '-'}</span>
                      </div>
                    </td>
                    <td className={`px-4 py-2.5 font-semibold whitespace-nowrap ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                      <div className="inline-flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                        <span className="truncate max-w-[130px]">{l.user_name || 'System'}</span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      {getScopeBadge(l.table_name)}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className={`font-semibold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                        {l.column_name}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {l.table_name}
                        {l.record_id ? ` #${l.record_id}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 max-w-[220px] break-all">
                      {l.old_value ? (
                        <span className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-500 dark:text-rose-400 border border-rose-500/20 text-[11px]">
                          {l.old_value}
                        </span>
                      ) : (
                        <span className="text-slate-400 italic">null</span>
                      )}
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 mx-auto" />
                    </td>
                    <td className="px-4 py-2.5 max-w-[220px] break-all">
                      {l.new_value ? (
                        <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-[11px] font-semibold">
                          {l.new_value}
                        </span>
                      ) : (
                        <span className="text-slate-400 italic">null</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div
            className={`px-4 py-3 border-t flex flex-col sm:flex-row items-center justify-between gap-3 text-xs ${
              isDark ? 'border-slate-800 bg-slate-950/40 text-slate-400' : 'border-slate-200 bg-white text-slate-600'
            }`}
          >
            <div>
              Showing <strong className={isDark ? 'text-white' : 'text-slate-900'}>{totalRows === 0 ? 0 : (page - 1) * limit + 1}</strong> to{' '}
              <strong className={isDark ? 'text-white' : 'text-slate-900'}>{Math.min(page * limit, totalRows)}</strong> of{' '}
              <strong className={isDark ? 'text-white' : 'text-slate-900'}>{totalRows}</strong> changes
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className={`p-1.5 rounded-lg border text-xs transition cursor-pointer disabled:opacity-30 ${
                  isDark ? 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              {getPageNumbers().map((p, idx) =>
                p === '...' ? (
                  <span key={`adots-${idx}`} className="px-2 py-1 text-slate-500">...</span>
                ) : (
                  <button
                    key={`apage-${p}`}
                    type="button"
                    onClick={() => setPage(p)}
                    className={`min-w-[28px] h-7 px-2 rounded-lg text-xs font-semibold cursor-pointer ${
                      p === page
                        ? 'bg-blue-600 text-white shadow-sm'
                        : isDark
                        ? 'text-slate-300 hover:bg-slate-800'
                        : 'text-slate-600 hover:bg-slate-100'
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
                className={`p-1.5 rounded-lg border text-xs transition cursor-pointer disabled:opacity-30 ${
                  isDark ? 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
