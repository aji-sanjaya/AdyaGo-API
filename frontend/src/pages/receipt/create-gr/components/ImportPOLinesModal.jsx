import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import Select from '../../../../components/ui/SmartSelect';
import { getCustomSelectStyles } from '../../../../components/ui/selectStyles';
import { receiptApi } from '../../../../api/receipt';
import {
  X,
  Search,
  Check,
  AlertCircle,
  Loader2,
  ListPlus,
  ShoppingCart,
  RotateCcw,
  Warehouse,
  Package,
} from 'lucide-react';

const formatNumberWithPrecision = (val, precision = 0) => {
  if (val === null || val === undefined || val === '') return '0';
  const num = Number(val);
  if (isNaN(num)) return '0';
  return num.toLocaleString('en-US', {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  });
};

const formatInputLive = (val, maxDecimals = 0) => {
  if (!val) return '';
  const clean = String(val).replace(/[^0-9.]/g, '');
  const parts = clean.split('.');
  const intPart = parts[0] ? Number(parts[0]).toLocaleString('en-US') : '0';

  if (parts.length > 1) {
    if (maxDecimals === 0) {
      return intPart;
    }
    const decPart = parts[1].slice(0, maxDecimals);
    return `${intPart}.${decPart}`;
  }
  return intPart;
};

const parseFormattedNumber = (val) => {
  if (!val) return 0;
  const clean = String(val).replace(/,/g, '');
  const num = parseFloat(clean);
  return isNaN(num) ? 0 : num;
};

export default function ImportPOLinesModal({
  isOpen,
  onClose,
  isDark = true,
  orderId = 0,
  orderDocNo = '',
  locators = [],
  existingLines = [],
  importing = false,
  onConfirmImport,
}) {
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [lines, setLines] = useState([]);
  const [selectedMap, setSelectedMap] = useState({});
  const [qtyInputMap, setQtyInputMap] = useState({});
  const [locatorId, setLocatorId] = useState('');
  const [error, setError] = useState(null);

  const customSelectStyles = useMemo(() => getCustomSelectStyles(isDark), [isDark]);

  // Map how much quantity of each c_orderline_id is already in the current draft receipt
  const existingOrderLineQtyMap = useMemo(() => {
    const map = {};
    (existingLines || []).forEach((l) => {
      const olId = Number(l.c_orderline_id || 0);
      if (olId > 0) {
        map[olId] = (map[olId] || 0) + Number(l.movementqty ?? l.qtyentered ?? 0);
      }
    });
    return map;
  }, [existingLines]);

  useEffect(() => {
    if (locators.length > 0 && !locatorId) {
      setLocatorId(String(locators[0].value || locators[0].id || ''));
    } else if (
      locators.length > 0 &&
      !locators.some((l) => String(l.value || l.id) === String(locatorId))
    ) {
      setLocatorId(String(locators[0].value || locators[0].id || ''));
    }
  }, [locators, locatorId]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen && !importing) {
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, importing, onClose]);

  useEffect(() => {
    if (!isOpen) {
      setSelectedMap({});
      setQtyInputMap({});
      setSearch('');
      setError(null);
      return;
    }
    if (!orderId || Number(orderId) <= 0) {
      setLines([]);
      setError(
        'Please select a Purchase Order on the Header Details tab first before importing PO lines.'
      );
      return;
    }

    let mounted = true;
    setLoading(true);
    setError(null);
    receiptApi
      .getOpenPOLines(orderId)
      .then((res) => {
        if (!mounted) return;
        const fetched = res?.data || [];
        setLines(fetched);

        // Pre-populate default receive qty displays using remaining open qty
        const initialQtys = {};
        fetched.forEach((pl) => {
          const prec = Number(pl.uom_precision ?? 0);
          const alreadyInDoc = existingOrderLineQtyMap[pl.c_orderline_id] || 0;
          const suggested = Math.max(
            0,
            Number(pl.qty_remaining || 0) - alreadyInDoc
          );
          const fallbackQty = suggested > 0 ? suggested : Number(pl.qty_remaining || 0);
          initialQtys[pl.c_orderline_id] = formatNumberWithPrecision(fallbackQty, prec);
        });
        setQtyInputMap(initialQtys);
      })
      .catch((err) => {
        if (!mounted) return;
        setError(
          err?.response?.data?.message ||
            err?.response?.data?.error ||
            err?.message ||
            'Failed to load Purchase Order lines.'
        );
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [isOpen, orderId, existingOrderLineQtyMap]);

  const filteredLines = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return lines;
    return lines.filter(
      (pl) =>
        (pl.product_code || '').toLowerCase().includes(q) ||
        (pl.product_name || '').toLowerCase().includes(q) ||
        (pl.description || '').toLowerCase().includes(q) ||
        String(pl.line || '').includes(q)
    );
  }, [lines, search]);

  const selectableLines = useMemo(
    () => filteredLines.filter((pl) => Number(pl.qty_remaining || 0) > 0),
    [filteredLines]
  );

  const selectedIds = useMemo(
    () =>
      Object.keys(selectedMap)
        .filter((k) => selectedMap[k])
        .map(Number),
    [selectedMap]
  );
  const selectedCount = selectedIds.length;

  const isAllSelectableChecked = useMemo(() => {
    if (selectableLines.length === 0) return false;
    return selectableLines.every((pl) => Boolean(selectedMap[pl.c_orderline_id]));
  }, [selectableLines, selectedMap]);

  const toggleLine = (pl) => {
    if (Number(pl.qty_remaining || 0) <= 0) return;
    const id = pl.c_orderline_id;
    setSelectedMap((prev) => {
      const next = { ...prev };
      if (next[id]) {
        delete next[id];
      } else {
        next[id] = true;
      }
      return next;
    });
  };

  const handleToggleSelectAll = () => {
    if (isAllSelectableChecked) {
      setSelectedMap((prev) => {
        const next = { ...prev };
        selectableLines.forEach((pl) => {
          delete next[pl.c_orderline_id];
        });
        return next;
      });
    } else {
      setSelectedMap((prev) => {
        const next = { ...prev };
        selectableLines.forEach((pl) => {
          next[pl.c_orderline_id] = true;
        });
        return next;
      });
    }
  };

  const handleQtyChange = (pl, rawValue) => {
    const prec = Number(pl.uom_precision ?? 0);
    const formatted = formatInputLive(rawValue, prec);
    setQtyInputMap((prev) => ({
      ...prev,
      [pl.c_orderline_id]: formatted,
    }));
  };

  const handleQtyBlur = (pl) => {
    const id = pl.c_orderline_id;
    const prec = Number(pl.uom_precision ?? 0);
    const parsed = parseFormattedNumber(qtyInputMap[id]);
    const validQty = parsed > 0 ? parsed : Number(pl.qty_remaining || 0);
    setQtyInputMap((prev) => ({
      ...prev,
      [id]: formatNumberWithPrecision(validQty, prec),
    }));
  };

  const handleConfirm = () => {
    if (selectedCount === 0 || importing) return;
    setError(null);

    const selectedLinesPayload = [];
    for (const id of selectedIds) {
      const pl = lines.find((item) => Number(item.c_orderline_id) === Number(id));
      if (!pl) continue;
      const qtyNum = parseFormattedNumber(qtyInputMap[id]);
      const finalQty = qtyNum > 0 ? qtyNum : Number(pl.qty_remaining || 0);
      if (finalQty <= 0) {
        setError(`Quantity for line #${pl.line} (${pl.product_name}) must be greater than zero.`);
        return;
      }
      selectedLinesPayload.push({
        c_orderline_id: Number(id),
        qty_entered: finalQty,
      });
    }

    if (selectedLinesPayload.length === 0) return;

    onConfirmImport?.({
      locatorId: Number(locatorId) || 0,
      selectedLines: selectedLinesPayload,
    });
  };

  if (!isOpen) return null;

  const resolvedPoNumber =
    orderDocNo || lines?.[0]?.po_documentno || (orderId ? `#${orderId}` : '');

  return createPortal(
    <div className="fixed inset-0 z-[99999] w-screen h-screen flex items-center justify-center p-3 sm:p-5 overflow-hidden font-mono">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm transition-opacity cursor-pointer"
        onClick={() => !importing && onClose?.()}
      />

      {/* Dialog */}
      <div
        role="dialog"
        aria-modal="true"
        className={`relative z-10 w-full max-w-3xl max-h-[90vh] rounded-2xl sm:rounded-3xl border shadow-2xl flex flex-col overflow-hidden transition-all duration-200 ${
          isDark
            ? 'bg-slate-900 border-slate-800 text-slate-100 shadow-cyan-950/20'
            : 'bg-white border-slate-200 text-slate-800 shadow-slate-900/15'
        }`}
      >
        {/* Modal Header */}
        <div
          className={`flex items-center justify-between px-5 sm:px-6 py-4 border-b flex-shrink-0 ${
            isDark ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-white'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400 flex-shrink-0">
              <ListPlus className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-bold text-sm sm:text-base leading-tight">
                  Import Purchase Order Lines
                </h3>
                {resolvedPoNumber ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
                    <ShoppingCart className="w-3 h-3" />
                    <span>PO: {resolvedPoNumber}</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30">
                    <AlertCircle className="w-3 h-3" />
                    <span>No PO Selected on Header</span>
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                Check one or multiple items from the Purchase Order selected on Header
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={importing}
            aria-label="Close modal"
            className={`p-2 rounded-xl transition-colors cursor-pointer disabled:opacity-50 ${
              isDark
                ? 'hover:bg-slate-800 text-slate-400 hover:text-white'
                : 'hover:bg-slate-100 text-slate-500 hover:text-slate-900'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter & Target Locator Bar */}
        <div
          className={`p-4 border-b flex-shrink-0 ${
            isDark ? 'border-slate-800/60 bg-slate-950/30' : 'border-slate-100 bg-slate-50/60'
          }`}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Search Keyword */}
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Filter PO Items
              </label>
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-cyan-400" />
                <input
                  type="text"
                  placeholder="Search product code, name, desc..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className={`w-full h-[38px] pl-9 pr-7 rounded-xl border text-xs outline-none transition-all ${
                    isDark
                      ? 'bg-slate-800/80 border-slate-700 text-slate-200 placeholder:text-slate-500 focus:border-cyan-500'
                      : 'bg-white border-slate-200 text-slate-800 placeholder:text-slate-400 focus:border-indigo-500'
                  }`}
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    title="Reset filter"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Target Warehouse Locator */}
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1 flex items-center gap-1">
                <Warehouse className="w-3 h-3 text-indigo-400" />
                <span>Target Warehouse Locator</span>
              </label>
              <Select
                options={locators}
                value={
                  locators.find((l) => String(l.value) === String(locatorId)) ||
                  locators[0] ||
                  null
                }
                onChange={(opt) => setLocatorId(opt ? String(opt.value) : '')}
                placeholder="Select Warehouse Locator..."
                styles={customSelectStyles}
                menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                menuPosition="fixed"
              />
            </div>
          </div>
        </div>

        {/* Select All Bar */}
        <div
          className={`px-5 py-2.5 border-b flex items-center justify-between text-xs select-none flex-shrink-0 ${
            isDark
              ? 'border-slate-800/60 bg-slate-900/80 text-slate-300'
              : 'border-slate-100 bg-white text-slate-700'
          }`}
        >
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={isAllSelectableChecked}
              onChange={handleToggleSelectAll}
              disabled={selectableLines.length === 0 || importing}
              className="w-4 h-4 rounded text-cyan-500 focus:ring-cyan-500/20 cursor-pointer accent-cyan-500 disabled:opacity-40"
            />
            <span className="font-bold">
              {isAllSelectableChecked ? 'Deselect All Open Lines' : 'Select All Open Lines'}
            </span>
          </label>

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-slate-400">
              {selectableLines.length} open line{selectableLines.length === 1 ? '' : 's'}
            </span>
            {selectedCount > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
                {selectedCount} selected
              </span>
            )}
          </div>
        </div>

        {/* Scrollable Lines List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5 min-h-[240px]">
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="py-14 flex flex-col items-center justify-center text-slate-500 text-xs">
              <Loader2 className="w-6 h-6 animate-spin text-cyan-400 mb-2" />
              <span>Loading Purchase Order lines...</span>
            </div>
          ) : !orderId ? (
            <div className="py-14 text-center text-slate-400 text-xs space-y-1">
              <Package className="w-8 h-8 mx-auto mb-2 opacity-30" />
              <p className="font-bold text-slate-300">No Purchase Order linked yet.</p>
              <p className="text-[11px]">
                Select a Purchase Order on the Header Details tab and save, then click Import PO Lines.
              </p>
            </div>
          ) : filteredLines.length === 0 ? (
            <div className="py-14 text-center text-slate-400 text-xs space-y-1">
              <Package className="w-8 h-8 mx-auto mb-2 opacity-30" />
              <p className="font-bold text-slate-300">
                {search ? 'No PO lines matched your search.' : 'No Purchase Order lines found.'}
              </p>
            </div>
          ) : (
            filteredLines.map((pl) => {
              const id = pl.c_orderline_id;
              const prec = Number(pl.uom_precision ?? 0);
              const isSelected = Boolean(selectedMap[id]);
              const isFullyDelivered = Number(pl.qty_remaining || 0) <= 0;
              const alreadyInDoc = existingOrderLineQtyMap[id] || 0;

              return (
                <div
                  key={id}
                  onClick={() => !isFullyDelivered && toggleLine(pl)}
                  className={`p-3.5 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 select-none ${
                    isFullyDelivered
                      ? isDark
                        ? 'bg-slate-900/40 border-slate-800/60 opacity-55 cursor-not-allowed'
                        : 'bg-slate-50 border-slate-200 opacity-60 cursor-not-allowed'
                      : isSelected
                      ? isDark
                        ? 'bg-cyan-500/10 border-cyan-500/50 ring-1 ring-cyan-500/30 cursor-pointer'
                        : 'bg-cyan-50/70 border-cyan-300 ring-1 ring-cyan-300/40 cursor-pointer'
                      : isDark
                      ? 'bg-slate-800/50 border-slate-700/60 hover:bg-slate-800 hover:border-cyan-500/40 cursor-pointer'
                      : 'bg-white border-slate-200 hover:bg-slate-50 hover:border-indigo-300 shadow-xs cursor-pointer'
                  }`}
                >
                  {/* Left: Checkbox & Product Details */}
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="pt-0.5 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={isFullyDelivered || importing}
                        onChange={() => toggleLine(pl)}
                        className="w-4 h-4 rounded text-cyan-500 focus:ring-cyan-500/20 cursor-pointer accent-cyan-500 disabled:opacity-40"
                      />
                    </div>

                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 flex-shrink-0">
                          Line #{pl.line}
                        </span>
                        {pl.product_code && (
                          <span
                            className={`text-xs font-bold truncate ${
                              isDark ? 'text-slate-200' : 'text-slate-800'
                            }`}
                          >
                            {pl.product_code}
                          </span>
                        )}
                        {alreadyInDoc > 0 && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30">
                            In Receipt: {formatNumberWithPrecision(alreadyInDoc, prec)}{' '}
                            {pl.uom_name}
                          </span>
                        )}
                        {isFullyDelivered && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                            Fully Delivered
                          </span>
                        )}
                      </div>

                      <p
                        className={`text-xs font-semibold leading-snug ${
                          isDark ? 'text-slate-200' : 'text-slate-800'
                        }`}
                      >
                        {pl.product_name}
                      </p>

                      {pl.description && (
                        <p className="text-[11px] italic text-slate-400 truncate">
                          {pl.description}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400 pt-0.5">
                        <span>
                          Ordered:{' '}
                          <strong className={isDark ? 'text-slate-200' : 'text-slate-700'}>
                            {formatNumberWithPrecision(pl.qtyordered, prec)} {pl.uom_name}
                          </strong>
                        </span>
                        <span>·</span>
                        <span>
                          Delivered:{' '}
                          <strong className={isDark ? 'text-slate-300' : 'text-slate-700'}>
                            {formatNumberWithPrecision(pl.qtydelivered, prec)}
                          </strong>
                        </span>
                        <span>·</span>
                        <span>
                          Open:{' '}
                          <strong className="text-emerald-400">
                            {formatNumberWithPrecision(pl.qty_remaining, prec)} {pl.uom_name}
                          </strong>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Receive Quantity Input (when selected) or Open Qty Summary */}
                  <div
                    className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-2 pl-7 sm:pl-3 flex-shrink-0"
                    onClick={(e) => isSelected && e.stopPropagation()}
                  >
                    {isSelected ? (
                      <div className="w-36">
                        <label className="block text-[10px] text-cyan-400 font-bold uppercase tracking-wider mb-1 text-right">
                          Qty to Receive ({prec} dec)
                        </label>
                        <div className="relative">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={qtyInputMap[id] ?? ''}
                            onChange={(e) => handleQtyChange(pl, e.target.value)}
                            onBlur={() => handleQtyBlur(pl)}
                            disabled={importing}
                            className={`w-full h-[34px] pl-2.5 ${
                              pl.uom_name ? 'pr-11' : 'pr-2.5'
                            } text-xs font-bold text-right rounded-xl border outline-none transition ${
                              isDark
                                ? 'bg-slate-950 border-cyan-500/60 text-white focus:border-cyan-400'
                                : 'bg-white border-cyan-400 text-slate-900 focus:border-indigo-500'
                            }`}
                          />
                          {pl.uom_name && (
                            <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[9px] font-bold text-cyan-400 uppercase pointer-events-none">
                              {pl.uom_name}
                            </span>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="text-right">
                        <span
                          className={`text-xs font-bold block ${
                            isDark ? 'text-slate-100' : 'text-slate-900'
                          }`}
                        >
                          {formatNumberWithPrecision(pl.qty_remaining, prec)} {pl.uom_name}
                        </span>
                        <span className="text-[10px] text-slate-400 flex items-center justify-end gap-1 mt-1">
                          <span>{isFullyDelivered ? 'Closed' : 'Check to import'}</span>
                          {!isFullyDelivered && <Check className="w-3 h-3 opacity-40" />}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Modal Footer */}
        <div
          className={`px-5 sm:px-6 py-3.5 border-t flex flex-col sm:flex-row items-center justify-between gap-3 flex-shrink-0 ${
            isDark ? 'border-slate-800/80 bg-slate-900/90' : 'border-slate-100 bg-white'
          }`}
        >
          <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-start">
            <span className="text-xs">
              Selected:{' '}
              <strong className={isDark ? 'text-cyan-400' : 'text-indigo-600'}>
                {selectedCount}
              </strong>{' '}
              line item{selectedCount === 1 ? '' : 's'}
            </span>
            {selectedCount > 0 && !importing && (
              <button
                type="button"
                onClick={() => setSelectedMap({})}
                className="text-[11px] text-slate-400 hover:text-rose-400 transition underline cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={importing}
              className={`px-4 h-[38px] rounded-xl border text-xs font-bold transition cursor-pointer disabled:opacity-50 ${
                isDark
                  ? 'border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800'
                  : 'border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              Cancel
            </button>

            <button
              type="button"
              onClick={handleConfirm}
              disabled={selectedCount === 0 || importing}
              className="flex items-center gap-2 px-5 h-[38px] rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white text-xs font-bold shadow-md shadow-indigo-500/20 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {importing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Importing...</span>
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>
                    {selectedCount > 1
                      ? `Import Selected (${selectedCount} Lines)`
                      : selectedCount === 1
                      ? 'Import Selected Line'
                      : 'Select Lines to Import'}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
