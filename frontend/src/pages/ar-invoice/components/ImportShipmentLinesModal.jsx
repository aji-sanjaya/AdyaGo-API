import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { arInvoiceApi } from '../../../api/arInvoice';
import {
  X,
  PackagePlus,
  Search,
  Loader2,
  Check,
  AlertCircle,
  PackageCheck,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

const fmtNum = (val, precision = 0) => {
  const p = Math.max(0, Math.min(6, Number.isFinite(Number(precision)) ? Number(precision) : 0));
  return Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: p,
    maximumFractionDigits: p,
  });
};

const parseFormattedNum = (str) => {
  const cleaned = String(str ?? '').replace(/,/g, '').trim();
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? n : 0;
};

export default function ImportShipmentLinesModal({
  isOpen,
  onClose,
  isDark,
  invoiceId,
  defaultTaxId,
  currencyCode = 'IDR',
  currencyPrecision = 2,
  onImported,
}) {
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState({});
  const [expandedGroups, setExpandedGroups] = useState({});
  const [qtyMap, setQtyMap] = useState({});
  const [priceMap, setPriceMap] = useState({});

  const shipmentGroups = useMemo(() => {
    const map = new Map();
    rows.forEach((r) => {
      const key = r.shipment_docno || `SHP-${r.m_inout_id}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          shipment_docno: r.shipment_docno || '-',
          movementdate: r.movementdate || '',
          poreference: r.poreference || '',
          doreference: r.doreference || '',
          lines: [],
        });
      }
      map.get(key).lines.push(r);
    });
    return Array.from(map.values());
  }, [rows]);

  const fetchLines = useCallback(
    async (q = '') => {
      if (!invoiceId) {
        setRows([]);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const res = await arInvoiceApi.getShipmentLines(invoiceId, { q: q || undefined });
        const list = res?.data || [];
        setRows(list);
        const nextQty = {};
        const nextPrice = {};
        const nextExpanded = {};
        list.forEach((r) => {
          nextQty[r.m_inoutline_id] = fmtNum(r.remaining_qty || 1, r.uom_precision ?? 0);
          nextPrice[r.m_inoutline_id] = fmtNum(r.unit_price || 0, currencyPrecision);
          nextExpanded[r.shipment_docno || `SHP-${r.m_inout_id}`] = true;
        });
        setQtyMap(nextQty);
        setPriceMap(nextPrice);
        setExpandedGroups(nextExpanded);
      } catch (err) {
        setError(err?.response?.data?.message || 'Failed to load Completed Customer Shipment lines.');
        setRows([]);
      } finally {
        setLoading(false);
      }
    },
    [invoiceId, currencyPrecision]
  );

  useEffect(() => {
    if (isOpen) {
      setSelected({});
      setSearch('');
      setError(null);
      fetchLines('');
    }
  }, [isOpen, fetchLines]);

  if (!isOpen) return null;

  const selectedRows = rows.filter((r) => selected[r.m_inoutline_id]);
  const allSelected = rows.length > 0 && selectedRows.length === rows.length;

  const toggleAll = () => {
    if (allSelected) {
      setSelected({});
    } else {
      const next = {};
      rows.forEach((r) => {
        next[r.m_inoutline_id] = true;
      });
      setSelected(next);
    }
  };

  const toggleGroup = (group) => {
    const allInGroup = group.lines.every((l) => selected[l.m_inoutline_id]);
    setSelected((prev) => {
      const next = { ...prev };
      group.lines.forEach((l) => {
        next[l.m_inoutline_id] = !allInGroup;
      });
      return next;
    });
  };

  const selectedTotal = selectedRows.reduce((acc, r) => {
    const q = parseFormattedNum(qtyMap[r.m_inoutline_id] ?? r.remaining_qty);
    const p = parseFormattedNum(priceMap[r.m_inoutline_id] ?? r.unit_price);
    return acc + q * p;
  }, 0);

  const handleImport = async () => {
    if (selectedRows.length === 0) return;
    for (const sl of selectedRows) {
      const qty = parseFormattedNum(qtyMap[sl.m_inoutline_id] ?? sl.remaining_qty);
      if (qty <= 0) {
        setError(`Quantity for ${sl.product_code || sl.product_name} must be greater than 0.`);
        return;
      }
      if (qty > Number(sl.remaining_qty || 0)) {
        setError(
          `Quantity (${qty}) for ${sl.product_code || sl.product_name} cannot exceed remaining shipment qty (${sl.remaining_qty}).`
        );
        return;
      }
    }
    setImporting(true);
    setError(null);
    try {
      for (const sl of selectedRows) {
        const qty = parseFormattedNum(qtyMap[sl.m_inoutline_id] ?? sl.remaining_qty);
        const unitPrice = parseFormattedNum(priceMap[sl.m_inoutline_id] ?? sl.unit_price);
        await arInvoiceApi.createLine(invoiceId, {
          m_product_id: sl.m_product_id,
          c_uom_id: sl.c_uom_id,
          qty: qty > 0 ? qty : sl.remaining_qty,
          unit_price: unitPrice,
          c_tax_id: sl.c_tax_id || Number(defaultTaxId || 0),
          m_inoutline_id: sl.m_inoutline_id,
          c_orderline_id: sl.c_orderline_id,
          description: `Shipment ${sl.shipment_docno}`,
        });
      }
      onImported?.(selectedRows.length);
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to import selected shipment lines.');
    } finally {
      setImporting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      onClick={() => !importing && onClose()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-5xl max-h-[88vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden font-mono ${
          isDark ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        {/* Header */}
        <div
          className={`px-5 py-4 border-b flex items-center justify-between gap-3 ${
            isDark ? 'border-slate-800 bg-slate-950/60' : 'border-slate-100 bg-slate-50/70'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500/20 to-cyan-500/20 border border-cyan-500/30 text-cyan-400 flex items-center justify-center shrink-0">
              <PackagePlus className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold tracking-tight">Import Shipment Lines</h3>
              <p className="text-[11px] text-slate-400">
                Select un-invoiced lines from Completed Customer Shipments for this customer
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={importing}
            onClick={onClose}
            className={`p-1.5 rounded-xl border transition cursor-pointer ${
              isDark ? 'border-slate-700 text-slate-400 hover:text-white hover:bg-slate-800' : 'border-slate-200 text-slate-500 hover:bg-slate-100'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search & Select All Bar */}
        <div
          className={`px-5 py-3 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
            isDark ? 'border-slate-800 bg-slate-900/60' : 'border-slate-100 bg-white'
          }`}
        >
          <div className="flex items-center gap-2 flex-1">
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && fetchLines(search)}
                placeholder="Search shipment no, PO, DO, product..."
                className={`w-full h-[36px] pl-9 pr-3 rounded-xl border text-xs outline-none transition ${
                  isDark
                    ? 'bg-slate-950 border-slate-800 text-white placeholder:text-slate-500 focus:border-cyan-500'
                    : 'bg-slate-50 border-slate-200 text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-indigo-500'
                }`}
              />
            </div>
            <button
              type="button"
              onClick={() => fetchLines(search)}
              disabled={loading}
              className="h-[36px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Search</span>
            </button>
          </div>

          {rows.length > 0 && (
            <button
              type="button"
              onClick={toggleAll}
              className={`h-[34px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition ${
                allSelected
                  ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-400'
                  : isDark
                  ? 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-600'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span
                className={`w-4 h-4 rounded border flex items-center justify-center ${
                  allSelected
                    ? 'bg-gradient-to-br from-indigo-500 to-cyan-500 border-transparent text-white'
                    : isDark
                    ? 'border-slate-600'
                    : 'border-slate-300'
                }`}
              >
                {allSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
              </span>
              <span>Select All ({rows.length})</span>
            </button>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
          {error && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2.5 text-slate-400 text-xs">
              <Loader2 className="w-7 h-7 animate-spin text-cyan-400" />
              <span>Loading completed shipment lines...</span>
            </div>
          ) : shipmentGroups.length === 0 ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-400 text-xs text-center">
              <PackageCheck className="w-9 h-9 text-slate-500/60" />
              <p className="font-bold">No un-invoiced shipment lines found</p>
              <p className="text-[11px] text-slate-500 max-w-sm">
                Only Completed Customer Shipments for this customer with remaining un-invoiced quantity appear here.
              </p>
            </div>
          ) : (
            shipmentGroups.map((group) => {
              const allInGroup = group.lines.every((l) => selected[l.m_inoutline_id]);
              const someInGroup = group.lines.some((l) => selected[l.m_inoutline_id]);
              const isExpanded = expandedGroups[group.key] !== false;

              return (
                <div
                  key={group.key}
                  className={`rounded-2xl border overflow-hidden transition ${
                    isDark ? 'border-slate-800 bg-slate-950/40' : 'border-slate-200 bg-white shadow-xs'
                  }`}
                >
                  {/* Group Header */}
                  <div
                    className={`px-4 py-2.5 flex items-center justify-between gap-3 cursor-pointer ${
                      isDark ? 'bg-slate-900/80 hover:bg-slate-800/70' : 'bg-slate-50/90 hover:bg-slate-100/80'
                    }`}
                    onClick={() => setExpandedGroups((p) => ({ ...p, [group.key]: !isExpanded }))}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleGroup(group);
                        }}
                        className={`w-5 h-5 rounded-md border flex items-center justify-center transition cursor-pointer shrink-0 ${
                          allInGroup
                            ? 'bg-gradient-to-br from-indigo-500 to-cyan-500 border-transparent text-white'
                            : someInGroup
                            ? 'border-cyan-500 bg-cyan-500/20 text-cyan-400'
                            : isDark
                            ? 'border-slate-700 bg-slate-950'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {allInGroup && <Check className="w-3 h-3 stroke-[3]" />}
                      </button>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-cyan-500">{group.shipment_docno}</span>
                          {group.movementdate && (
                            <span className="text-[10px] text-slate-400">• {group.movementdate}</span>
                          )}
                          {group.poreference && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                              PO: {group.poreference}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 text-[10px] text-slate-400">
                      <span>{group.lines.length} line(s)</span>
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </div>
                  </div>

                  {/* Group Lines */}
                  {isExpanded && (
                    <div className={`divide-y ${isDark ? 'divide-slate-800/70' : 'divide-slate-100'}`}>
                      {group.lines.map((ln) => {
                        const isChecked = Boolean(selected[ln.m_inoutline_id]);
                        return (
                          <div
                            key={ln.m_inoutline_id}
                            onClick={() =>
                              setSelected((p) => ({ ...p, [ln.m_inoutline_id]: !isChecked }))
                            }
                            className={`px-4 py-2.5 grid grid-cols-1 md:grid-cols-12 gap-3 items-center cursor-pointer transition ${
                              isChecked
                                ? isDark
                                  ? 'bg-cyan-950/25'
                                  : 'bg-cyan-50/50'
                                : isDark
                                ? 'hover:bg-slate-900/50'
                                : 'hover:bg-slate-50/60'
                            }`}
                          >
                            <div className="md:col-span-6 flex items-start gap-3 min-w-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelected((p) => ({ ...p, [ln.m_inoutline_id]: !isChecked }));
                                }}
                                className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center transition cursor-pointer shrink-0 ${
                                  isChecked
                                    ? 'bg-gradient-to-br from-indigo-500 to-cyan-500 border-transparent text-white'
                                    : isDark
                                    ? 'border-slate-700 bg-slate-900'
                                    : 'border-slate-300 bg-white'
                                }`}
                              >
                                {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                              </button>
                              <div className="min-w-0">
                                <div className="text-xs font-bold truncate">{ln.product_name || ln.product_code}</div>
                                <div className="text-[10px] text-slate-400 truncate">
                                  {ln.product_code} • Remaining: <strong className="text-cyan-400">{fmtNum(ln.remaining_qty, ln.uom_precision ?? 0)} {ln.uom_name}</strong>
                                </div>
                              </div>
                            </div>

                            <div className="md:col-span-3 flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                              <div className="relative w-full">
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  title={`Quantity (${ln.uom_precision ?? 0} dec)`}
                                  value={qtyMap[ln.m_inoutline_id] ?? fmtNum(ln.remaining_qty, ln.uom_precision ?? 0)}
                                  onChange={(e) => {
                                    if (/^[\d,]*\.?\d*$/.test(e.target.value)) {
                                      setQtyMap((p) => ({ ...p, [ln.m_inoutline_id]: e.target.value }));
                                    }
                                  }}
                                  onBlur={() => {
                                    const uomPrec = Number(ln.uom_precision ?? 0);
                                    const raw = parseFormattedNum(qtyMap[ln.m_inoutline_id] ?? ln.remaining_qty);
                                    const maxQ = Number(ln.remaining_qty || 0);
                                    if (raw > maxQ) {
                                      setQtyMap((p) => ({ ...p, [ln.m_inoutline_id]: fmtNum(maxQ, uomPrec) }));
                                      setError(`Max allowed quantity for ${ln.product_code || ln.product_name} is ${fmtNum(maxQ, uomPrec)}.`);
                                    } else {
                                      setQtyMap((p) => ({ ...p, [ln.m_inoutline_id]: fmtNum(raw, uomPrec) }));
                                    }
                                  }}
                                  className={`w-full h-9 pl-2.5 pr-12 rounded-xl border text-xs text-right font-bold outline-none transition ${
                                    parseFormattedNum(qtyMap[ln.m_inoutline_id] ?? ln.remaining_qty) > Number(ln.remaining_qty || 0)
                                      ? 'border-rose-500 text-rose-500 bg-rose-500/10'
                                      : isDark
                                      ? 'bg-slate-900 border-slate-700 text-white focus:border-cyan-500'
                                      : 'bg-white border-slate-200 text-slate-800 focus:border-indigo-500'
                                  }`}
                                />
                                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-mono font-bold text-cyan-400 uppercase pointer-events-none select-none">
                                  {ln.uom_name || 'Each'}
                                </span>
                              </div>
                            </div>

                            <div className="md:col-span-3 flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                              <span className="text-[10px] text-slate-400">Price:</span>
                              <input
                                type="text"
                                inputMode="decimal"
                                value={priceMap[ln.m_inoutline_id] ?? fmtNum(ln.unit_price, currencyPrecision)}
                                onChange={(e) => {
                                  if (/^[\d,]*\.?\d*$/.test(e.target.value)) {
                                    setPriceMap((p) => ({ ...p, [ln.m_inoutline_id]: e.target.value }));
                                  }
                                }}
                                onBlur={() =>
                                  setPriceMap((p) => ({
                                    ...p,
                                    [ln.m_inoutline_id]: fmtNum(parseFormattedNum(p[ln.m_inoutline_id]), currencyPrecision),
                                  }))
                                }
                                className={`w-full h-8 px-2 rounded-lg border text-xs text-right font-bold outline-none ${
                                  isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-800'
                                }`}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div
          className={`px-5 py-3.5 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            isDark ? 'border-slate-800 bg-slate-950/60' : 'border-slate-100 bg-slate-50/70'
          }`}
        >
          <div className="text-xs text-slate-400">
            Selected: <strong className={isDark ? 'text-white' : 'text-slate-900'}>{selectedRows.length}</strong> line(s)
            {selectedRows.length > 0 && (
              <>
                {' '}• Est. Total:{' '}
                <strong className="text-emerald-500">
                  {currencyCode} {fmtNum(selectedTotal, currencyPrecision)}
                </strong>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 justify-end">
            <button
              type="button"
              disabled={importing}
              onClick={onClose}
              className={`px-4 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                isDark ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={selectedRows.length === 0 || importing}
              onClick={handleImport}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-40"
            >
              {importing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Import Selected ({selectedRows.length})</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
