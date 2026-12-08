import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  ShoppingBag,
  History,
  Loader2,
  ExternalLink,
  X,
  Search,
  RefreshCw,
  Clock,
  User,
  ArrowRight,
  FileText,
  List,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Calendar,
  Building2,
  Warehouse,
  Tag,
  AlertCircle,
} from 'lucide-react';
import { receiptApi } from '../../../../api/receipt';
import { encryptDocumentId } from '../../../../utils/crypto';
import { generateReceiptPdf } from '../../../../utils/receiptPdfGenerator';
import PdfJsViewer from '../../../../components/common/PdfJsViewer';

const PO_STATUS_MAP = {
  DR: {
    label: 'Draft',
    cls: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30',
  },
  IP: {
    label: 'In Progress',
    cls: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  },
  CO: {
    label: 'Completed',
    cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  },
  CL: {
    label: 'Closed',
    cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  },
  VO: {
    label: 'Voided',
    cls: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
  },
  RE: {
    label: 'Reversed',
    cls: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
  },
};

function renderPoStatusBadge(docStatus) {
  const code = (docStatus || 'CO').toUpperCase();
  const cfg = PO_STATUS_MAP[code] || {
    label: code,
    cls: 'bg-slate-500/15 text-slate-400 border-slate-500/30',
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold border ${cfg.cls}`}
    >
      {cfg.label}
    </span>
  );
}

export function LinkedOrdersTab({ receiptId, isDark, onTotalCountChange }) {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedOrders, setExpandedOrders] = useState({});

  const loadOrders = async () => {
    if (!receiptId) return;
    setLoading(true);
    try {
      const res = await receiptApi.getLinkedOrders(receiptId);
      const list = res?.data || [];
      setOrders(list);
      onTotalCountChange?.(list.length);

      const initialExpanded = {};
      list.forEach((po) => {
        initialExpanded[po.c_order_id] = true;
      });
      setExpandedOrders(initialExpanded);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, [receiptId]);

  const toggleExpand = (poId) => {
    setExpandedOrders((prev) => ({
      ...prev,
      [poId]: !prev[poId],
    }));
  };

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return orders;
    return orders
      .map((po) => {
        const headerMatch =
          (po.documentno || '').toLowerCase().includes(q) ||
          (po.vendor_name || '').toLowerCase().includes(q) ||
          (po.warehouse_name || '').toLowerCase().includes(q) ||
          (po.cost_center_name || '').toLowerCase().includes(q) ||
          (po.description || '').toLowerCase().includes(q) ||
          (po.docstatus || '').toLowerCase().includes(q);

        const matchingLines = (po.lines || []).filter(
          (l) =>
            (l.product_code || '').toLowerCase().includes(q) ||
            (l.product_name || '').toLowerCase().includes(q) ||
            (l.description || '').toLowerCase().includes(q)
        );

        if (headerMatch) return po;
        if (matchingLines.length > 0) {
          return { ...po, lines: matchingLines };
        }
        return null;
      })
      .filter(Boolean);
  }, [orders, searchQuery]);

  const formatDate = (val) => {
    if (!val) return '-';
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return String(val);
    return d.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  const formatQty = (qty, precision = 0) => {
    const n = Number(qty);
    if (Number.isNaN(n)) return '0';
    return n.toLocaleString('en-US', {
      minimumFractionDigits: 0,
      maximumFractionDigits: precision,
    });
  };

  const formatMoney = (val, currency = 'IDR') => {
    const n = Number(val) || 0;
    if ((currency || 'IDR').toUpperCase() === 'IDR') {
      return `Rp ${n.toLocaleString('en-US', {
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      })}`;
    }
    return `${currency} ${n.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  return (
    <div className="space-y-5 w-full font-mono">
      {/* Action / Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 flex items-center justify-center flex-shrink-0">
            <ShoppingBag className="w-4 h-4" />
          </div>
          <h3
            className={`text-sm sm:text-base font-bold tracking-tight ${
              isDark ? 'text-white' : 'text-slate-900'
            }`}
          >
            Linked Purchase Orders ({orders.length})
          </h3>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search PO, item code, name, desc..."
              className={`w-full h-[38px] pl-9 pr-7 rounded-xl text-xs border outline-none transition ${
                isDark
                  ? 'bg-slate-950/70 border-slate-800 text-slate-200 placeholder:text-slate-500 focus:border-cyan-500/60'
                  : 'bg-slate-50 border-slate-200 text-slate-800 placeholder:text-slate-400 focus:border-indigo-500'
              }`}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 text-xs font-bold cursor-pointer"
              >
                ×
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={loadOrders}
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
        <div
          className={`py-12 text-center text-xs rounded-xl border ${
            isDark
              ? 'bg-slate-900/60 border-slate-800 text-slate-400'
              : 'bg-white border-slate-200 text-slate-500'
          }`}
        >
          <Loader2 className="w-7 h-7 animate-spin mx-auto text-cyan-400 mb-2" />
          Loading linked Purchase Orders &amp; Order Lines...
        </div>
      ) : filteredOrders.length === 0 ? (
        <div
          className={`py-12 text-center text-xs border rounded-xl ${
            isDark
              ? 'border-slate-800 text-slate-500 bg-slate-900/30'
              : 'border-slate-200 text-slate-500 bg-white'
          }`}
        >
          <ShoppingBag className="w-8 h-8 mx-auto mb-2 opacity-30" />
          {orders.length === 0
            ? 'No linked Purchase Orders found for this receipt.'
            : 'No Purchase Orders or Order Lines match your search.'}
        </div>
      ) : (
        <div className="space-y-5">
          {filteredOrders.map((po) => {
            const isExpanded = expandedOrders[po.c_order_id] ?? true;
            const poLines = po.lines || [];
            const currency = po.currency_code || 'IDR';

            return (
              <div
                key={po.c_order_id}
                className={`rounded-2xl border overflow-hidden transition-all shadow-sm ${
                  isDark
                    ? 'bg-slate-900/80 border-slate-800'
                    : 'bg-white border-slate-200'
                }`}
              >
                {/* ORDER HEADER INFO ABOVE TABLE */}
                <div
                  onClick={() => toggleExpand(po.c_order_id)}
                  className={`p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 cursor-pointer select-none transition-colors ${
                    isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50/80'
                  }`}
                >
                  <div className="space-y-2.5 min-w-0 flex-1">
                    {/* Top Badges Row */}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(
                            `/purchase-orders?documentID=${encryptDocumentId(
                              po.c_order_id
                            )}`
                          );
                        }}
                        title="Open Purchase Order Detail"
                        className="inline-flex items-center gap-1.5 font-bold text-sm sm:text-base text-blue-600 dark:text-cyan-400 hover:underline cursor-pointer"
                      >
                        <ShoppingBag className="w-4 h-4 text-cyan-500 flex-shrink-0" />
                        <span>PO #{po.documentno}</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>

                      {renderPoStatusBadge(po.docstatus)}

                      <span className="text-[11px] bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/25 px-2.5 py-0.5 rounded-full font-bold">
                        {poLines.length} order line{poLines.length === 1 ? '' : 's'}
                      </span>

                      {Number(po.matched_lines) > 0 && (
                        <span className="text-[11px] bg-emerald-500/15 text-emerald-500 dark:text-emerald-400 border border-emerald-500/30 px-2.5 py-0.5 rounded-full font-bold">
                          {po.matched_lines} received in this GR
                        </span>
                      )}

                      {po.doctype_name && (
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded font-semibold ${
                            isDark
                              ? 'bg-slate-800 text-slate-300'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {po.doctype_name}
                        </span>
                      )}
                    </div>

                    {/* Header Metadata Grid */}
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-cyan-400 flex-shrink-0" />
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          Vendor:
                        </span>
                        <span
                          className={`font-bold ${
                            isDark ? 'text-slate-100' : 'text-slate-800'
                          }`}
                        >
                          {po.vendor_name || '-'}
                        </span>
                      </span>

                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-indigo-400 flex-shrink-0" />
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          Ordered:
                        </span>
                        <span>{formatDate(po.dateordered)}</span>
                      </span>

                      {po.datepromised && (
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            Promised:
                          </span>
                          <span>{formatDate(po.datepromised)}</span>
                        </span>
                      )}

                      {po.warehouse_name && (
                        <span className="inline-flex items-center gap-1.5">
                          <Warehouse className="w-3.5 h-3.5 text-cyan-400 flex-shrink-0" />
                          <span>{po.warehouse_name}</span>
                        </span>
                      )}

                      {po.org_name && po.org_name !== '-' && (
                        <span className="inline-flex items-center gap-1.5">
                          <Building2 className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                          <span>{po.org_name}</span>
                        </span>
                      )}

                      {po.cost_center_name && (
                        <span className="inline-flex items-center gap-1.5">
                          <Tag className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                          <span>CC: {po.cost_center_name}</span>
                        </span>
                      )}
                    </div>

                    {po.description && (
                      <p className="text-xs italic text-slate-500 dark:text-slate-300">
                        &ldquo;{po.description}&rdquo;
                      </p>
                    )}
                  </div>

                  {/* Right Side: Grand Total & Expand Button */}
                  <div
                    className={`flex items-center justify-between lg:justify-end gap-3 flex-shrink-0 pt-2.5 lg:pt-0 border-t lg:border-t-0 ${
                      isDark ? 'border-slate-800' : 'border-slate-100'
                    }`}
                  >
                    <div className="text-left lg:text-right">
                      <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-semibold">
                        Order Grand Total
                      </span>
                      <span
                        className={`text-sm font-bold ${
                          isDark ? 'text-emerald-400' : 'text-emerald-600'
                        }`}
                      >
                        {formatMoney(po.grandtotal, currency)}
                      </span>
                    </div>
                    <button
                      type="button"
                      aria-label={isExpanded ? 'Collapse order lines' : 'Expand order lines'}
                      className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                        isDark
                          ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                          : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      {isExpanded ? (
                        <ChevronUp className="w-5 h-5" />
                      ) : (
                        <ChevronDown className="w-5 h-5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* ORDER LINES TABLE / MOBILE CARDS */}
                {isExpanded && (
                  <div
                    className={`border-t p-3 sm:p-4 ${
                      isDark
                        ? 'border-slate-800/80 bg-slate-950/40'
                        : 'border-slate-100 bg-slate-50/60'
                    }`}
                  >
                    <div
                      className={`rounded-xl border overflow-hidden ${
                        isDark
                          ? 'border-slate-800 bg-slate-900/90'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      {/* Mobile Order Lines Card View (< md) */}
                      <div className="block md:hidden divide-y divide-slate-100 dark:divide-slate-800/60">
                        {poLines.length === 0 ? (
                          <div className="p-6 text-center text-xs text-slate-400">
                            No order lines found on this Purchase Order.
                          </div>
                        ) : (
                          poLines.map((l, idx) => {
                            const prec = Number(l.uom_precision ?? 0);
                            const isReceivedHere = Number(l.received_in_this_gr || 0) > 0;

                            return (
                              <div
                                key={l.c_orderline_id || idx}
                                className={`p-3.5 space-y-2.5 transition-colors ${
                                  isDark
                                    ? 'bg-slate-900/40 hover:bg-slate-800/40'
                                    : 'bg-white hover:bg-slate-50/80'
                                } ${isReceivedHere ? 'border-l-2 border-l-emerald-500' : ''}`}
                              >
                                {/* Mobile Card Top Row */}
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0 flex-1">
                                    <span className="px-2 py-0.5 rounded-lg bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 text-[10px] font-bold flex-shrink-0">
                                      Line #{l.line || (idx + 1) * 10}
                                    </span>
                                    {l.product_code && (
                                      <span className="text-xs font-semibold text-slate-400 truncate">
                                        {l.product_code}
                                      </span>
                                    )}
                                  </div>

                                  {isReceivedHere ? (
                                    <span className="inline-flex items-center gap-1 text-[10px] bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 px-2 py-0.5 rounded-full font-bold flex-shrink-0">
                                      {l.receipt_line_no
                                        ? `GR Line #${l.receipt_line_no}`
                                        : 'In This GR'}{' '}
                                      ({formatQty(l.received_in_this_gr, prec)} {l.uom_name})
                                    </span>
                                  ) : (
                                    <span className="text-[10px] text-slate-400 italic flex-shrink-0">
                                      Not in GR
                                    </span>
                                  )}
                                </div>

                                {/* Product Name & Description */}
                                <div>
                                  <h5
                                    className={`text-xs font-bold leading-snug ${
                                      isDark ? 'text-slate-100' : 'text-slate-900'
                                    }`}
                                  >
                                    {l.product_name || 'Order Item'}
                                  </h5>
                                  {l.description && (
                                    <p className="text-[11px] text-slate-400 italic mt-0.5">
                                      {l.description}
                                    </p>
                                  )}
                                </div>

                                {/* Metrics Grid */}
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                                  <div
                                    className={`p-2 rounded-xl border flex flex-col gap-0.5 ${
                                      isDark
                                        ? 'bg-slate-950/50 border-slate-800/80'
                                        : 'bg-slate-50/70 border-slate-200'
                                    }`}
                                  >
                                    <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">
                                      Ordered
                                    </span>
                                    <span
                                      className={`font-bold text-xs ${
                                        isDark ? 'text-slate-200' : 'text-slate-800'
                                      }`}
                                    >
                                      {formatQty(l.qtyordered, prec)}{' '}
                                      <span className="text-cyan-400">{l.uom_name}</span>
                                    </span>
                                  </div>

                                  <div
                                    className={`p-2 rounded-xl border flex flex-col gap-0.5 ${
                                      isDark
                                        ? 'bg-slate-950/50 border-slate-800/80'
                                        : 'bg-slate-50/70 border-slate-200'
                                    }`}
                                  >
                                    <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">
                                      Delivered / Open
                                    </span>
                                    <span
                                      className={`font-bold text-xs ${
                                        isDark ? 'text-slate-200' : 'text-slate-800'
                                      }`}
                                    >
                                      {formatQty(l.qtydelivered, prec)} /{' '}
                                      <span className="text-amber-400">
                                        {formatQty(l.qty_remaining, prec)}
                                      </span>
                                    </span>
                                  </div>

                                  <div
                                    className={`p-2 rounded-xl border flex flex-col gap-0.5 ${
                                      isDark
                                        ? 'bg-slate-950/50 border-slate-800/80'
                                        : 'bg-slate-50/70 border-slate-200'
                                    }`}
                                  >
                                    <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">
                                      Unit Price
                                    </span>
                                    <span
                                      className={`font-bold text-xs ${
                                        isDark ? 'text-slate-200' : 'text-slate-800'
                                      }`}
                                    >
                                      {formatMoney(l.priceactual, currency)}
                                    </span>
                                  </div>

                                  <div
                                    className={`p-2 rounded-xl border flex flex-col gap-0.5 ${
                                      isDark
                                        ? 'bg-slate-950/50 border-slate-800/80'
                                        : 'bg-slate-50/70 border-slate-200'
                                    }`}
                                  >
                                    <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">
                                      Line Total
                                    </span>
                                    <span className="font-bold text-xs text-emerald-400">
                                      {formatMoney(l.linenetamt, currency)}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>

                      {/* Desktop / Tablet Order Lines Table (md+) */}
                      <div className="hidden md:block overflow-x-auto w-full max-w-full touch-pan-x">
                        <table className="w-full text-left text-xs min-w-[780px]">
                          <thead>
                            <tr
                              className={`border-b text-[10px] uppercase tracking-wider font-semibold ${
                                isDark
                                  ? 'border-slate-800 text-slate-400 bg-slate-950/50'
                                  : 'border-slate-200 text-slate-500 bg-slate-50/80'
                              }`}
                            >
                              <th className="px-4 py-3 text-center w-14">Line</th>
                              <th className="px-4 py-3">Product / Description</th>
                              <th className="px-3 py-3 text-right w-24">Ordered</th>
                              <th className="px-3 py-3 text-right w-24">Delivered</th>
                              <th className="px-3 py-3 text-right w-24">Open Qty</th>
                              <th className="px-3 py-3 text-center w-16">UOM</th>
                              <th className="px-4 py-3 text-right w-32">Unit Price</th>
                              <th className="px-4 py-3 text-right w-32">Net Amount</th>
                              <th className="px-4 py-3 text-center w-40">Received in This GR</th>
                            </tr>
                          </thead>
                          <tbody
                            className={`divide-y ${
                              isDark ? 'divide-slate-800/60' : 'divide-slate-100'
                            }`}
                          >
                            {poLines.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={9}
                                  className="py-8 text-center text-slate-400"
                                >
                                  No order lines found on this Purchase Order.
                                </td>
                              </tr>
                            ) : (
                              poLines.map((l, idx) => {
                                const prec = Number(l.uom_precision ?? 0);
                                const isReceivedHere =
                                  Number(l.received_in_this_gr || 0) > 0;

                                return (
                                  <tr
                                    key={l.c_orderline_id || idx}
                                    className={`transition-colors ${
                                      isReceivedHere
                                        ? isDark
                                          ? 'bg-emerald-500/5 hover:bg-emerald-500/10'
                                          : 'bg-emerald-50/40 hover:bg-emerald-50/80'
                                        : isDark
                                        ? 'hover:bg-slate-800/50'
                                        : 'hover:bg-slate-50'
                                    }`}
                                  >
                                    <td className="px-4 py-2.5 text-center font-bold text-slate-400">
                                      {l.line || (idx + 1) * 10}
                                    </td>
                                    <td className="px-4 py-2.5">
                                      <div
                                        className={`font-semibold ${
                                          isDark ? 'text-slate-100' : 'text-slate-900'
                                        }`}
                                      >
                                        {l.product_name || 'Order Item'}
                                      </div>
                                      {l.product_code && (
                                        <span className="text-[10px] text-slate-400 block">
                                          {l.product_code}
                                        </span>
                                      )}
                                      {l.description && (
                                        <div className="text-[10px] text-slate-500 italic mt-0.5">
                                          {l.description}
                                        </div>
                                      )}
                                    </td>
                                    <td
                                      className={`px-3 py-2.5 text-right font-semibold ${
                                        isDark ? 'text-slate-200' : 'text-slate-800'
                                      }`}
                                    >
                                      {formatQty(l.qtyordered, prec)}
                                    </td>
                                    <td className="px-3 py-2.5 text-right text-slate-400">
                                      {formatQty(l.qtydelivered, prec)}
                                    </td>
                                    <td
                                      className={`px-3 py-2.5 text-right font-semibold ${
                                        Number(l.qty_remaining) > 0
                                          ? 'text-amber-500 dark:text-amber-400'
                                          : 'text-slate-400'
                                      }`}
                                    >
                                      {formatQty(l.qty_remaining, prec)}
                                    </td>
                                    <td className="px-3 py-2.5 text-center text-slate-400">
                                      {l.uom_name || '-'}
                                    </td>
                                    <td className="px-4 py-2.5 text-right text-slate-400">
                                      {formatMoney(l.priceactual, currency)}
                                    </td>
                                    <td
                                      className={`px-4 py-2.5 text-right font-semibold ${
                                        isDark ? 'text-slate-200' : 'text-slate-800'
                                      }`}
                                    >
                                      {formatMoney(l.linenetamt, currency)}
                                    </td>
                                    <td className="px-4 py-2.5 text-center">
                                      {isReceivedHere ? (
                                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-500 dark:text-emerald-400 border border-emerald-500/30">
                                          <span>
                                            {formatQty(l.received_in_this_gr, prec)}{' '}
                                            {l.uom_name}
                                          </span>
                                          {l.receipt_line_no ? (
                                            <span className="opacity-75 font-normal">
                                              (GR #{l.receipt_line_no})
                                            </span>
                                          ) : null}
                                        </span>
                                      ) : (
                                        <span className="text-[11px] text-slate-400 italic">
                                          -
                                        </span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export { default as ReceiptChatTab } from './ReceiptChatTab';

export function ReceiptChangeLogTab({ receiptId, isDark, onTotalLogsChange }) {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const limit = 10;

  const loadChangeLogs = async () => {
    if (!receiptId) return;
    setLoading(true);
    try {
      const res = await receiptApi.getChangeLogs(receiptId);
      const list = res?.data || [];
      setLogs(list);
      onTotalLogsChange?.(list.length);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadChangeLogs();
  }, [receiptId]);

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
      for (
        let i = Math.max(2, page - 1);
        i <= Math.min(totalPages - 1, page + 1);
        i += 1
      ) {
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
          <h3
            className={`text-sm sm:text-base font-bold tracking-tight ${
              isDark ? 'text-white' : 'text-slate-900'
            }`}
          >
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
        <div
          className={`py-12 text-center text-xs rounded-xl border ${
            isDark
              ? 'bg-slate-900/60 border-slate-800 text-slate-400'
              : 'bg-white border-slate-200 text-slate-500'
          }`}
        >
          <Loader2 className="w-7 h-7 animate-spin mx-auto text-cyan-400 mb-2" />
          Loading audit trail...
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
          {/* Mobile Card View (< md) — matching Receipt Lines Card style */}
          <div className="block md:hidden divide-y divide-slate-100 dark:divide-slate-800/40">
            {paginatedLogs.map((l, idx) => (
              <div
                key={l.ad_changelog_id || idx}
                className={`p-4 transition-colors space-y-3 ${
                  isDark
                    ? 'bg-slate-900/30 hover:bg-slate-900/70'
                    : 'bg-white hover:bg-slate-50/80'
                }`}
              >
                {/* Card Header: Scope Badge + Column Name & Timestamp */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    {getScopeBadge(l.table_name)}
                    <div className="min-w-0 flex-1">
                      <span
                        className={`text-xs sm:text-sm font-bold truncate block ${
                          isDark ? 'text-slate-100' : 'text-slate-900'
                        }`}
                      >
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

                {/* User Row */}
                <div className="flex items-center gap-1.5 text-[11px]">
                  <User className="w-3.5 h-3.5 text-cyan-400 flex-shrink-0" />
                  <span className="text-slate-400">User:</span>
                  <span
                    className={`font-semibold truncate ${
                      isDark ? 'text-slate-200' : 'text-slate-800'
                    }`}
                  >
                    {l.user_name || 'System'}
                  </span>
                </div>

                {/* Old Value vs New Value Boxes */}
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div
                    className={`p-2.5 rounded-xl border flex flex-col gap-0.5 ${
                      isDark
                        ? 'bg-rose-950/20 border-rose-900/40'
                        : 'bg-rose-50/70 border-rose-200'
                    }`}
                  >
                    <span className="text-[10px] text-rose-500/80 dark:text-rose-400/80 uppercase tracking-wider font-semibold">
                      Old Value
                    </span>
                    <span className="font-bold text-xs text-rose-500 dark:text-rose-400 break-all">
                      {l.old_value ? (
                        l.old_value
                      ) : (
                        <span className="italic text-slate-400 font-normal">null</span>
                      )}
                    </span>
                  </div>

                  <div
                    className={`p-2.5 rounded-xl border flex flex-col gap-0.5 ${
                      isDark
                        ? 'bg-emerald-950/20 border-emerald-900/40'
                        : 'bg-emerald-50/70 border-emerald-200'
                    }`}
                  >
                    <span className="text-[10px] text-emerald-500/80 dark:text-emerald-400/80 uppercase tracking-wider font-semibold">
                      New Value
                    </span>
                    <span className="font-bold text-xs text-emerald-600 dark:text-emerald-400 break-all">
                      {l.new_value ? (
                        l.new_value
                      ) : (
                        <span className="italic text-slate-400 font-normal">null</span>
                      )}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop / Tablet Table View (md+) */}
          <div className="hidden md:block overflow-x-auto w-full max-w-full touch-pan-x">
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
              <tbody
                className={`divide-y ${
                  isDark ? 'divide-slate-800/60' : 'divide-slate-100'
                }`}
              >
                {paginatedLogs.map((l, idx) => (
                  <tr
                    key={l.ad_changelog_id || idx}
                    className={`transition-colors ${
                      isDark
                        ? 'hover:bg-slate-800/60'
                        : 'hover:bg-[rgb(238_242_255_/_0.7)]'
                    }`}
                  >
                    <td className="px-4 py-2.5 text-slate-400 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                        <span>{l.created || '-'}</span>
                      </div>
                    </td>
                    <td
                      className={`px-4 py-2.5 font-semibold whitespace-nowrap ${
                        isDark ? 'text-slate-200' : 'text-slate-800'
                      }`}
                    >
                      <div className="inline-flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                        <span className="truncate max-w-[130px]">
                          {l.user_name || 'System'}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      {getScopeBadge(l.table_name)}
                    </td>
                    <td className="px-4 py-2.5">
                      <div
                        className={`font-semibold ${
                          isDark ? 'text-slate-200' : 'text-slate-800'
                        }`}
                      >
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
              isDark
                ? 'border-slate-800 bg-slate-950/40 text-slate-400'
                : 'border-slate-200 bg-white text-slate-600'
            }`}
          >
            <div>
              Showing{' '}
              <strong className={isDark ? 'text-white' : 'text-slate-900'}>
                {totalRows === 0 ? 0 : (page - 1) * limit + 1}
              </strong>{' '}
              to{' '}
              <strong className={isDark ? 'text-white' : 'text-slate-900'}>
                {Math.min(page * limit, totalRows)}
              </strong>{' '}
              of{' '}
              <strong className={isDark ? 'text-white' : 'text-slate-900'}>
                {totalRows}
              </strong>{' '}
              changes
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className={`p-1.5 rounded-lg border text-xs transition cursor-pointer disabled:opacity-30 ${
                  isDark
                    ? 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              {getPageNumbers().map((p, idx) =>
                p === '...' ? (
                  <span key={`adots-${idx}`} className="px-2 py-1 text-slate-500">
                    ...
                  </span>
                ) : (
                  <button
                    key={`apage-${p}`}
                    type="button"
                    onClick={() => setPage(p)}
                    className={`min-w-[28px] h-7 px-2 rounded-lg text-xs font-bold transition cursor-pointer ${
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
                className={`p-1.5 rounded-lg border text-xs transition cursor-pointer disabled:opacity-30 ${
                  isDark
                    ? 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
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

export function ReceiptPrintModal({
  isOpen,
  onClose,
  header,
  lines = [],
  authorizers = null,
  options = {},
  isDark = true,
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [pdfUrl, setPdfUrl] = useState(null);
  const [pdfDoc, setPdfDoc] = useState(null);
  const iframeRef = useRef(null);

  const docNo = header?.documentno || options?.documentno || 'Draft';

  useEffect(() => {
    let cancelled = false;
    let currentBlobUrl = null;

    if (isOpen && header) {
      setLoading(true);
      setError(null);

      const targetReceiptId = header?.m_inout_id || header?.id;

      const fetchAuthorizers = async () => {
        if (authorizers && Array.isArray(authorizers) && authorizers.length > 0) {
          return authorizers;
        }
        if (
          options?.authorizers &&
          Array.isArray(options.authorizers) &&
          options.authorizers.length > 0
        ) {
          return options.authorizers;
        }
        if (targetReceiptId) {
          try {
            const res = await receiptApi.getAuthorizers(targetReceiptId);
            if (res && res.data) {
              return res.data;
            }
          } catch (e) {
            console.warn(
              'Failed to load receipt authorizers for print preview:',
              e
            );
          }
        }
        return [];
      };

      fetchAuthorizers()
        .then((authList) => {
          if (cancelled) return null;
          return generateReceiptPdf(header, lines, {
            ...options,
            authorizers: authList,
          });
        })
        .then((result) => {
          if (!result) return;
          const { doc, blob, blobUrl } = result;
          const url = blobUrl || (blob ? URL.createObjectURL(blob) : null);
          if (cancelled) {
            if (url) URL.revokeObjectURL(url);
            return;
          }
          currentBlobUrl = url;
          setPdfDoc(doc);
          setPdfUrl(url);
          setLoading(false);
        })
        .catch((err) => {
          if (cancelled) return;
          console.error('Error generating Material Receipt PDF:', err);
          setError(
            'Failed to generate PDF document preview: ' +
              (err?.message || 'Unknown error')
          );
          setLoading(false);
        });
    }

    return () => {
      cancelled = true;
      if (currentBlobUrl) {
        URL.revokeObjectURL(currentBlobUrl);
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, header]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !header) return null;

  const handleDownload = () => {
    if (pdfDoc) {
      pdfDoc.save(`Material_Receipt_${docNo}.pdf`);
    } else if (pdfUrl) {
      const a = document.createElement('a');
      a.href = pdfUrl;
      a.download = `Material_Receipt_${docNo}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  };

  const handlePrint = () => {
    if (iframeRef.current && iframeRef.current.contentWindow) {
      try {
        iframeRef.current.contentWindow.focus();
        iframeRef.current.contentWindow.print();
      } catch {
        if (pdfUrl) {
          const printWindow = window.open(pdfUrl, '_blank');
          if (printWindow) {
            printWindow.onload = () => printWindow.print();
          }
        }
      }
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[99999] w-screen h-screen flex items-center justify-center p-2 sm:p-4 overflow-hidden">
      <div
        className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-modal="true"
        className={`relative z-10 w-full max-w-5xl h-[92vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden transition-all duration-200 ${
          isDark
            ? 'bg-slate-900 border-slate-700 text-white'
            : 'bg-white border-slate-200 text-slate-800'
        }`}
      >
        <div
          className={`flex items-center justify-between px-5 py-3 border-b flex-shrink-0 ${
            isDark
              ? 'bg-slate-950/70 border-slate-800'
              : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/10 text-cyan-400 flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold leading-tight">
                Material Receipt Print Preview
              </h3>
              <p className="text-xs text-slate-400">
                Document No:{' '}
                <span className="font-mono font-medium text-cyan-400">
                  {docNo}
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
              isDark
                ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 relative bg-slate-950/40 overflow-hidden flex items-center justify-center">
          {loading && (
            <div className="flex flex-col items-center gap-3 text-slate-400">
              <Loader2 className="w-8 h-8 text-cyan-400 animate-spin" />
              <p className="text-xs font-medium">
                Generating Material Receipt PDF...
              </p>
            </div>
          )}

          {error && !loading && (
            <div className="flex flex-col items-center gap-2 p-6 max-w-md text-center">
              <div className="w-10 h-10 rounded-full bg-rose-500/10 text-rose-400 flex items-center justify-center mb-1">
                <AlertCircle className="w-5 h-5" />
              </div>
              <h4 className="text-sm font-semibold text-rose-400">
                Preview Error
              </h4>
              <p className="text-xs text-slate-400">{error}</p>
            </div>
          )}

          {pdfUrl && !loading && !error && (
            <>
              <PdfJsViewer
                url={pdfUrl}
                fileName={`Material_Receipt_${docNo}.pdf`}
                onPrint={handlePrint}
                onDownload={handleDownload}
              />
              <iframe
                ref={iframeRef}
                src={pdfUrl}
                title={`Material Receipt ${docNo} Print Frame`}
                className="hidden"
                style={{ display: 'none' }}
              />
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
