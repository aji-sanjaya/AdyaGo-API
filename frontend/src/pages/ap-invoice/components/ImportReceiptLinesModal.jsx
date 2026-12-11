import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { apInvoiceApi } from '../../../api/apInvoice';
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

export default function ImportReceiptLinesModal({
  isOpen,
  onClose,
  isDark,
  clientId,
  vendorId,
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
  const [editingField, setEditingField] = useState(null);

  // Group flat receipt lines by parent Material Receipt (receipt_no)
  const receiptGroups = useMemo(() => {
    const map = new Map();
    rows.forEach((r) => {
      const key = r.receipt_no || `GR-${r.id}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          receipt_no: r.receipt_no || '-',
          movement_date: r.movement_date || '',
          po_no: r.po_no || '',
          lines: [],
        });
      }
      map.get(key).lines.push(r);
    });
    return Array.from(map.values());
  }, [rows]);

  const toggleGroup = (group) => {
    const allInGroupSelected = group.lines.every((l) => selected[l.id]);
    setSelected((prev) => {
      const next = { ...prev };
      group.lines.forEach((l) => {
        next[l.id] = !allInGroupSelected;
      });
      return next;
    });
  };

  const fetchLines = useCallback(async (q = '') => {
    if (!vendorId) {
      setRows([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apInvoiceApi.getReceiptLines({
        client_id: clientId || undefined,
        vendor_id: vendorId,
        invoice_id: invoiceId || undefined,
        search: q || undefined,
      });
      const list = res?.data || [];
      setRows(list);
      const nextQty = {};
      const nextPrice = {};
      list.forEach((r) => {
        nextQty[r.id] = Number(r.remaining_qty || r.qty || 1);
        nextPrice[r.id] = Number(r.unit_price || 0);
      });
      setQtyMap((prev) => ({ ...nextQty, ...prev }));
      setPriceMap((prev) => ({ ...nextPrice, ...prev }));
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to load Material Receipt lines.');
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [clientId, vendorId, invoiceId]);

  useEffect(() => {
    if (isOpen) {
      setSelected({});
      setSearch('');
      setError(null);
      fetchLines('');
    }
  }, [isOpen, fetchLines]);

  if (!isOpen) return null;

  const selectedRows = rows.filter((r) => selected[r.id]);
  const allSelected = rows.length > 0 && selectedRows.length === rows.length;

  const toggleAll = () => {
    if (allSelected) {
      setSelected({});
    } else {
      const next = {};
      rows.forEach((r) => {
        next[r.id] = true;
      });
      setSelected(next);
    }
  };

  const toggleRow = (id) => {
    setSelected((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleImport = async () => {
    if (selectedRows.length === 0) return;
    setImporting(true);
    setError(null);
    try {
      const payload = selectedRows.map((r) => ({
        inout_line_id: r.id,
        order_line_id: r.order_line_id || 0,
        product_id: r.product_id || 0,
        charge_id: r.charge_id || 0,
        qty: parseFormattedNum(qtyMap[r.id] ?? r.remaining_qty ?? 1),
        unit_price: parseFormattedNum(priceMap[r.id] ?? r.unit_price ?? 0),
        tax_id: r.po_tax_id || Number(defaultTaxId || 0),
        description: `Receipt ${r.receipt_no}${r.po_no ? ` / PO ${r.po_no}` : ''}`,
      }));
      await apInvoiceApi.importFromReceipt(invoiceId, payload);
      onImported(selectedRows.length);
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to import Material Receipt lines.');
    } finally {
      setImporting(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] w-screen h-screen flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-sm">
      <div
        className={`w-full max-w-5xl max-h-[90vh] rounded-2xl sm:rounded-3xl border shadow-2xl flex flex-col overflow-hidden ${
          isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        {/* Header */}
        <div
          className={`p-4 sm:p-6 border-b flex items-center justify-between flex-shrink-0 ${
            isDark ? 'border-slate-800 bg-slate-950/40' : 'border-slate-100 bg-slate-50/50'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-500 flex items-center justify-center flex-shrink-0">
              <PackagePlus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm sm:text-base tracking-tight">Import Lines from Material Receipt</h3>
              <p className={`text-[11px] sm:text-xs font-mono mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Select uninvoiced completed Material Receipt lines and adjust quantities or unit prices
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-2 rounded-xl border transition cursor-pointer ${
              isDark
                ? 'border-slate-800 hover:bg-slate-800 text-slate-400 hover:text-white'
                : 'border-slate-200 hover:bg-slate-100 text-slate-500'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search & Select-All Bar */}
        <div className={`px-4 sm:px-6 py-3 border-b flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && fetchLines(search)}
              placeholder="Search Receipt No, PO No, Product..."
              className={`w-full h-[38px] pl-9 pr-3 rounded-xl border text-xs font-mono outline-none transition ${
                isDark
                  ? 'bg-slate-950 border-slate-800 text-white focus:border-cyan-500'
                  : 'bg-slate-50 border-slate-200 text-slate-900 focus:bg-white focus:border-indigo-500'
              }`}
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fetchLines(search)}
              className={`h-[38px] px-4 rounded-xl border text-xs font-mono font-semibold cursor-pointer ${
                isDark
                  ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              Search
            </button>
            {rows.length > 0 && (
              <button
                type="button"
                onClick={toggleAll}
                className={`h-[38px] px-3.5 rounded-xl border text-xs font-mono font-semibold cursor-pointer ${
                  allSelected
                    ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-500'
                    : isDark
                      ? 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {allSelected ? 'Deselect All' : `Select All (${rows.length})`}
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="mx-4 sm:mx-6 mt-3 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs font-mono flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Scrollable Parent-Child Card List (Material Receipt Header -> Lines) */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[240px]">
          {loading ? (
            <div className="py-16 text-center text-xs font-mono text-slate-400 flex flex-col items-center justify-center gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-cyan-400" />
              <span>Loading uninvoiced Material Receipt lines...</span>
            </div>
          ) : receiptGroups.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <PackageCheck className="w-8 h-8 mx-auto text-slate-400 opacity-50" />
              <p className="text-xs font-mono text-slate-400">No uninvoiced Material Receipt lines found for this vendor.</p>
            </div>
          ) : (
            receiptGroups.map((group) => {
              const selectedInGroup = group.lines.filter((l) => selected[l.id]).length;
              const allInGroup = group.lines.length > 0 && selectedInGroup === group.lines.length;
              const someInGroup = selectedInGroup > 0 && !allInGroup;
              const isExpanded = expandedGroups[group.key] ?? true;

              return (
                <div
                  key={group.key}
                  className={`rounded-2xl border overflow-hidden transition-all ${
                    allInGroup
                      ? isDark
                        ? 'border-cyan-500/50 bg-slate-900/80'
                        : 'border-cyan-400 bg-white shadow-xs'
                      : isDark
                        ? 'border-slate-800 bg-slate-900/50'
                        : 'border-slate-200 bg-white shadow-xs'
                  }`}
                >
                  {/* Parent Header: Material Receipt */}
                  <div
                    onClick={() => toggleGroup(group)}
                    className={`px-4 py-3 flex items-center justify-between gap-3 cursor-pointer select-none ${
                      allInGroup
                        ? isDark
                          ? 'bg-cyan-500/10'
                          : 'bg-cyan-50/70'
                        : isDark
                          ? 'bg-slate-950/60 hover:bg-slate-800/60'
                          : 'bg-slate-50/80 hover:bg-slate-100/70'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={allInGroup}
                        ref={(el) => {
                          if (el) el.indeterminate = someInGroup;
                        }}
                        onChange={() => toggleGroup(group)}
                        onClick={(e) => e.stopPropagation()}
                        className="w-4 h-4 rounded accent-cyan-500 cursor-pointer flex-shrink-0"
                      />
                      <div className="w-8 h-8 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-500 flex items-center justify-center flex-shrink-0">
                        <PackageCheck className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs sm:text-sm font-bold text-blue-600 dark:text-cyan-400">
                            {group.receipt_no}
                          </span>
                          {group.po_no && (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-indigo-500/10 text-indigo-500 dark:text-indigo-300 border border-indigo-500/20">
                              PO: {group.po_no}
                            </span>
                          )}
                          {group.movement_date && (
                            <span className="text-[10px] font-mono text-slate-400">{group.movement_date}</span>
                          )}
                        </div>
                        <p className="text-[10px] font-mono text-slate-400 mt-0.5">
                          {group.lines.length} open line(s)
                          {selectedInGroup > 0 ? ` • ${selectedInGroup} selected` : ''}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setExpandedGroups((prev) => ({ ...prev, [group.key]: !isExpanded }));
                      }}
                      className={`p-1.5 rounded-lg border cursor-pointer flex-shrink-0 ${
                        isDark ? 'border-slate-700 hover:bg-slate-800 text-slate-300' : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-600'
                      }`}
                    >
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>

                  {/* Child Lines (No individual checkbox — shows Receipt Line No; selection controlled by Parent Header) */}
                  {isExpanded && (
                    <div className={`p-3 space-y-2 border-t ${isDark ? 'border-slate-800/80' : 'border-slate-100'}`}>
                      {group.lines.map((r, lineIdx) => {
                        const isSel = allInGroup;
                        const uomPrec = Number(r.uom_precision ?? 0);
                        const lineNum = r.line_no || (lineIdx + 1) * 10;
                        const selectParentGroup = () => {
                          if (!allInGroup) toggleGroup(group);
                        };
                        return (
                          <div
                            key={r.id}
                            className={`p-3 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                              isSel
                                ? isDark
                                  ? 'bg-cyan-500/10 border-cyan-500/40'
                                  : 'bg-cyan-50/50 border-cyan-300'
                                : isDark
                                  ? 'bg-slate-950/40 border-slate-800/80'
                                  : 'bg-slate-50/50 border-slate-200/80'
                            }`}
                          >
                            {/* Left: Receipt Line Number Badge + Product Info */}
                            <div className="flex items-start gap-2.5 min-w-0 flex-1 pl-1">
                              <span
                                className={`mt-0.5 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border flex-shrink-0 ${
                                  isSel
                                    ? 'bg-cyan-500/15 text-cyan-500 border-cyan-500/30'
                                    : isDark
                                      ? 'bg-slate-900 text-slate-400 border-slate-800'
                                      : 'bg-white text-slate-500 border-slate-200'
                                }`}
                              >
                                #{lineNum}
                              </span>
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <div className={`text-xs font-bold truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                                  {r.product_name}
                                </div>
                                <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono text-slate-400">
                                  {r.product_code && <span>{r.product_code}</span>}
                                  <span>
                                    Remaining:{' '}
                                    <strong className={isDark ? 'text-slate-200' : 'text-slate-700'}>
                                      {fmtNum(r.remaining_qty, uomPrec)} {r.uom_symbol}
                                    </strong>
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* Right: Qty & Unit Price Inputs */}
                            <div className="flex items-center gap-2.5 flex-shrink-0 pl-7 sm:pl-0">
                              <div>
                                <label className="block text-[9px] font-mono uppercase text-slate-400 mb-0.5 text-right">
                                  Qty ({r.uom_symbol || 'EA'})
                                </label>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={
                                    editingField === `qty-${r.id}`
                                      ? String(qtyMap[r.id] ?? r.remaining_qty)
                                      : fmtNum(parseFormattedNum(qtyMap[r.id] ?? r.remaining_qty), uomPrec)
                                  }
                                  onFocus={() => {
                                    setEditingField(`qty-${r.id}`);
                                    setQtyMap((prev) => ({
                                      ...prev,
                                      [r.id]: String(parseFormattedNum(prev[r.id] ?? r.remaining_qty)),
                                    }));
                                  }}
                                  onBlur={() => {
                                    setEditingField(null);
                                    const parsed = Math.min(
                                      Number(r.remaining_qty || 0),
                                      Math.max(0, parseFormattedNum(qtyMap[r.id] ?? r.remaining_qty))
                                    );
                                    setQtyMap((prev) => ({ ...prev, [r.id]: parsed }));
                                  }}
                                  onChange={(e) => {
                                    setQtyMap((prev) => ({ ...prev, [r.id]: e.target.value }));
                                    selectParentGroup();
                                  }}
                                  className={`w-24 px-2.5 py-1.5 rounded-xl border text-right text-xs font-mono outline-none ${
                                    isDark
                                      ? 'bg-slate-950 border-slate-700 text-white focus:border-cyan-500'
                                      : 'bg-white border-slate-200 text-slate-900 focus:border-indigo-500'
                                  }`}
                                />
                              </div>
                              <div>
                                <label className="block text-[9px] font-mono uppercase text-slate-400 mb-0.5 text-right">
                                  Unit Price ({currencyCode})
                                </label>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={
                                    editingField === `price-${r.id}`
                                      ? String(priceMap[r.id] ?? r.unit_price)
                                      : fmtNum(parseFormattedNum(priceMap[r.id] ?? r.unit_price), currencyPrecision)
                                  }
                                  onFocus={() => {
                                    setEditingField(`price-${r.id}`);
                                    setPriceMap((prev) => ({
                                      ...prev,
                                      [r.id]: String(parseFormattedNum(prev[r.id] ?? r.unit_price)),
                                    }));
                                  }}
                                  onBlur={() => {
                                    setEditingField(null);
                                    const parsed = parseFormattedNum(priceMap[r.id] ?? r.unit_price);
                                    setPriceMap((prev) => ({ ...prev, [r.id]: parsed }));
                                  }}
                                  onChange={(e) => {
                                    setPriceMap((prev) => ({ ...prev, [r.id]: e.target.value }));
                                    selectParentGroup();
                                  }}
                                  className={`w-32 px-2.5 py-1.5 rounded-xl border text-right text-xs font-mono outline-none ${
                                    isDark
                                      ? 'bg-slate-950 border-slate-700 text-white focus:border-cyan-500'
                                      : 'bg-white border-slate-200 text-slate-900 focus:border-indigo-500'
                                  }`}
                                />
                              </div>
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
          className={`p-4 sm:px-6 border-t flex flex-wrap items-center justify-between gap-3 flex-shrink-0 ${
            isDark ? 'border-slate-800 bg-slate-950/40' : 'border-slate-100 bg-slate-50/50'
          }`}
        >
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            Selected: <strong className={isDark ? 'text-white' : 'text-slate-900'}>{selectedRows.length}</strong> of {rows.length} line(s)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className={`px-4 py-2 rounded-xl border text-xs font-mono font-semibold cursor-pointer ${
                isDark ? 'border-slate-800 text-slate-300 hover:bg-slate-800' : 'border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={importing || selectedRows.length === 0}
              onClick={handleImport}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white text-xs font-mono font-bold shadow-md shadow-indigo-500/20 transition cursor-pointer disabled:opacity-50"
            >
              {importing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              <span>{importing ? 'Importing...' : `Import ${selectedRows.length > 0 ? `(${selectedRows.length})` : ''}`}</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
