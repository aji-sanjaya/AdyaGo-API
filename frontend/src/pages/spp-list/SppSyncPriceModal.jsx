import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import Select from 'react-select';
import { useTheme } from '../../context/ThemeContext';
import { getCustomSelectStyles } from '../../components/ui/selectStyles';
import { sppListApi } from '../../api/sppList';
import { X, RefreshCw, CheckCircle2, AlertTriangle, Loader2, Tag } from 'lucide-react';

const fmtPrice = (val, prec = 2) =>
  Number(val || 0).toLocaleString('de-DE', {
    minimumFractionDigits: Math.max(2, prec),
    maximumFractionDigits: Math.max(2, prec),
  });

export default function SppSyncPriceModal({ sppno, onClose, onSynced }) {
  const { isDark } = useTheme();
  const [loading, setLoading] = useState(true);
  const [syncingId, setSyncingId] = useState(null);
  const [syncingAll, setSyncingAll] = useState(false);
  const [data, setData] = useState(null);
  const [versions, setVersions] = useState({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const customSelectStyles = useMemo(() => {
    const base = getCustomSelectStyles(isDark);
    return {
      ...base,
      control: (provided, state) => ({
        ...(base.control ? base.control(provided, state) : provided),
        minHeight: '34px',
        fontSize: '11px',
      }),
      singleValue: (provided, state) => ({
        ...(base.singleValue ? base.singleValue(provided, state) : provided),
        fontSize: '11px',
        whiteSpace: 'nowrap',
      }),
      option: (provided, state) => ({
        ...(base.option ? base.option(provided, state) : provided),
        fontSize: '11px',
        whiteSpace: 'nowrap',
      }),
      menuPortal: (provided) => ({ ...provided, zIndex: 999999 }),
    };
  }, [isDark]);

  const loadPrices = useCallback(
    async (verMap = {}) => {
      setLoading(true);
      setError('');
      try {
        const res = await sppListApi.getSyncPrices(sppno, verMap);
        setData(res);
        const nextMap = {};
        (res?.pricelists || []).forEach((pl) => {
          nextMap[pl.m_pricelist_id] = pl.selected_version_id;
        });
        setVersions(nextMap);
      } catch (err) {
        setError(err?.response?.data?.error || 'Failed to load pricelist comparison.');
      } finally {
        setLoading(false);
      }
    },
    [sppno]
  );

  useEffect(() => {
    loadPrices({});
  }, [loadPrices]);

  const handleVersionChange = (plId, verId) => {
    const next = { ...versions, [plId]: Number(verId) };
    setVersions(next);
    loadPrices(next);
  };

  const handleSyncSingle = async (item) => {
    setSyncingId(item.c_orderline_id);
    setError('');
    setNotice('');
    try {
      const res = await sppListApi.syncPrice({
        c_orderline_id: item.c_orderline_id,
        m_pricelist_version_id: item.m_pricelist_version_id,
        versions,
      });
      setNotice(res?.message || 'Price synchronized successfully.');
      await loadPrices(versions);
      if (onSynced) onSynced();
    } catch (err) {
      setError(err?.response?.data?.error || 'Failed to synchronize price.');
    } finally {
      setSyncingId(null);
    }
  };

  const handleSyncAll = async () => {
    const diffIds = (data?.items || []).filter((i) => i.has_diff).map((i) => i.c_orderline_id);
    if (diffIds.length === 0) return;
    setSyncingAll(true);
    setError('');
    setNotice('');
    try {
      const res = await sppListApi.syncPrice({
        sppno,
        c_orderline_ids: diffIds,
        versions,
      });
      setNotice(res?.message || `Synchronized ${diffIds.length} order line(s).`);
      await loadPrices(versions);
      if (onSynced) onSynced();
    } catch (err) {
      setError(err?.response?.data?.error || 'Failed to synchronize prices.');
    } finally {
      setSyncingAll(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-6xl h-[88vh] rounded-3xl border shadow-2xl flex flex-col overflow-hidden ${
          isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
        }`}
      >
        {/* Header */}
        <div
          className={`px-6 py-4 border-b flex flex-wrap items-center justify-between gap-3 ${
            isDark ? 'border-slate-800 bg-slate-900' : 'border-slate-100 bg-white'
          }`}
        >
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200/70 dark:border-amber-800/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <RefreshCw className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className={`text-base font-extrabold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  Synchronize Price
                </h2>
                {data && (
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                      data.diff_count > 0
                        ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                        : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                    }`}
                  >
                    {data.diff_count > 0 ? `${data.diff_count} Differences` : 'All Matched'}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                SPP No: <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>{sppno}</strong> · Compare and synchronize Sales Order line price with the selected Pricelist Version.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {data && data.diff_count > 0 && (
              <button
                type="button"
                onClick={handleSyncAll}
                disabled={syncingAll || loading}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 shadow-sm transition cursor-pointer disabled:opacity-50"
              >
                {syncingAll ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                <span>Sync All Differences</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className={`p-2 rounded-xl transition cursor-pointer ${
                isDark ? 'text-slate-400 hover:bg-slate-800' : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
              }`}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Fixed Top Area: Notices + Pricelist Version Bar */}
        <div className="px-6 pt-4 pb-3 space-y-3 shrink-0">
          {notice && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}
          {error && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-4 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Pricelist Version Bar */}
          {data?.pricelists && data.pricelists.length > 0 && (
            <div className="space-y-2.5">
              {data.pricelists.map((pl) => {
                const opts = (pl.versions || []).map((v) => ({
                  value: v.m_pricelist_version_id,
                  label: `${v.name}${v.validfrom_formatted ? ` (Valid: ${v.validfrom_formatted}${v.is_latest ? ' · Latest' : ''})` : ''}`,
                }));
                const currentVal = opts.find((o) => o.value === versions[pl.m_pricelist_id]) || opts[0];
                return (
                  <div
                    key={pl.m_pricelist_id}
                    className={`px-4 py-3 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isDark ? 'bg-slate-950/50 border-slate-800' : 'bg-slate-50/60 border-slate-200/80'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs font-bold">
                      <Tag className="w-4 h-4 text-amber-500 shrink-0" />
                      <span className={isDark ? 'text-slate-200' : 'text-slate-800'}>Pricelist Version:</span>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full sm:w-auto">
                      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {pl.pricelist_name}
                      </span>
                      <div className="w-full sm:w-[460px]">
                        <Select
                          styles={customSelectStyles}
                          menuPortalTarget={document.body}
                          menuPosition="fixed"
                          options={opts}
                          value={currentVal}
                          onChange={(opt) => opt && handleVersionChange(pl.m_pricelist_id, opt.value)}
                          isSearchable={false}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Scrollable Table Area with Sticky Header */}
        <div className="flex-1 min-h-0 px-6 pb-4 flex flex-col">
          {loading ? (
            <div className="py-16 flex flex-col items-center gap-2 text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-amber-500" />
              <span className="text-xs font-mono">Comparing SO prices with Pricelist...</span>
            </div>
          ) : !data || (data.items || []).length === 0 ? (
            <div className="py-14 text-center text-xs font-mono text-slate-400">
              No linked Sales Order lines found for this SPP.
            </div>
          ) : (
            <div className={`flex-1 min-h-0 overflow-auto rounded-2xl border ${isDark ? 'border-slate-800' : 'border-slate-200/80'}`}>
              <table className="w-full text-xs">
                <thead className={`sticky top-0 z-10 ${isDark ? 'bg-slate-950 text-slate-400' : 'bg-slate-50 text-slate-500'}`}>
                  <tr className={`border-b text-[11px] font-semibold ${isDark ? 'border-slate-800' : 'border-slate-200/80'}`}>
                    <th className="text-left px-4 py-3 w-12">No</th>
                    <th className="text-left px-3 py-3">SO No</th>
                    <th className="text-left px-3 py-3">Part Num</th>
                    <th className="text-left px-3 py-3">Name</th>
                    <th className="text-right px-3 py-3 whitespace-nowrap">SO Price</th>
                    <th className="text-right px-3 py-3 whitespace-nowrap">Pricelist Price</th>
                    <th className="text-center px-3 py-3">Status</th>
                    <th className="text-center px-4 py-3">Action</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isDark ? 'divide-slate-800/70' : 'divide-slate-100'}`}>
                  {(data.items || []).map((it, idx) => (
                    <tr
                      key={it.c_orderline_id}
                      className={
                        it.has_diff
                          ? isDark
                            ? 'bg-amber-950/15 hover:bg-amber-950/25'
                            : 'bg-amber-50/35 hover:bg-amber-50/60'
                          : isDark
                            ? 'hover:bg-slate-800/40'
                            : 'hover:bg-slate-50/60'
                      }
                    >
                      <td className="px-4 py-3 text-slate-400 font-mono">{idx + 1}</td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <div className={`font-bold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>{it.so_no}</div>
                        <div className="text-[11px] text-slate-400">Line #{it.line_no}</div>
                      </td>
                      <td className={`px-3 py-3 font-mono font-medium max-w-[140px] break-words ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                        {it.part_num}
                      </td>
                      <td className={`px-3 py-3 font-medium ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                        {it.product_name}
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap font-mono">
                        <span className="text-slate-400 text-[11px] mr-1">{it.currency}</span>
                        <span className={`font-semibold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                          {fmtPrice(it.so_price, it.precision)}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <div className="font-mono">
                          <span className="text-slate-400 text-[11px] mr-1">{it.currency}</span>
                          <span className={`font-semibold ${it.has_diff ? 'text-amber-600 dark:text-amber-400' : isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                            {fmtPrice(it.pricelist_price, it.precision)}
                          </span>
                        </div>
                        {it.version_name && (
                          <div className="text-[10px] text-slate-400 mt-0.5">{it.version_name}</div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-center">
                        {it.has_diff ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                            Different
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                            Matched
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleSyncSingle(it)}
                          disabled={syncingId === it.c_orderline_id || syncingAll}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer disabled:opacity-40 ${
                            it.has_diff
                              ? 'text-amber-600 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-950/50'
                              : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800'
                          }`}
                        >
                          {syncingId === it.c_orderline_id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="w-3.5 h-3.5" />
                          )}
                          <span>Sync</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className={`px-6 py-3.5 border-t flex items-center justify-between gap-3 ${
            isDark ? 'border-slate-800 bg-slate-900' : 'border-slate-100 bg-white'
          }`}
        >
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Total Lines: <strong className={isDark ? 'text-white' : 'text-slate-900'}>{data?.total_items ?? 0}</strong>
            <span className="mx-2 text-slate-300 dark:text-slate-700">|</span>
            Differences:{' '}
            <strong className={data?.diff_count > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}>
              {data?.diff_count ?? 0}
            </strong>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`px-4 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
              isDark
                ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
