import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import * as XLSX from 'xlsx';
import { useTheme } from '../../context/ThemeContext';
import { poReportApi } from '../../api/poReport';
import { encryptDocumentId } from '../../utils/crypto';
import ModuleLayout from '../../layouts/ModuleLayout';
import PageLoader from '../../components/ui/PageLoader';
import PurchaseOrderReportFilterModal from './PurchaseOrderReportFilterModal';
import {
  RefreshCw,
  Download,
  Search,
  SlidersHorizontal,
  RotateCcw,
  X,
  ShoppingCart,
  PackageCheck,
  Receipt,
  Wallet,
  ChevronLeft,
  ChevronRight,
  Loader2,
  FileSpreadsheet,
} from 'lucide-react';

const formatDateISO = (d) => d.toISOString().slice(0, 10);

const getDefaultDateRange = () => {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - 7);
  return {
    date_start: formatDateISO(start),
    date_end: formatDateISO(end),
  };
};

const formatDateDisplay = (dateStr) => {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

const formatQty = (val, precision = 0) =>
  Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  });

const formatMoney = (val, code = 'IDR', precision = 2) => {
  const num = Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  });
  return `${code} ${num}`;
};

export default function PurchaseOrderReportPage() {
  const navigate = useNavigate();
  const { isDark } = useTheme();

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filters, setFilters] = useState(() => ({
    po_status: 'all',
    vendor_id: '',
    cost_center_id: '',
    buyer_id: '',
    ...getDefaultDateRange(),
  }));

  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [summary, setSummary] = useState({
    total_po_docs: 0,
    total_po_lines: 0,
    total_po_qty: 0,
    total_receipt_qty: 0,
    total_invoice_qty: 0,
    total_po_amount: 0,
  });

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);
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
    poReportApi.getOptions().then(setOptions).catch(() => {});
  }, []);

  const buildParams = useCallback(
    (extra = {}) => ({
      search: debouncedSearch || undefined,
      po_status: filters.po_status !== 'all' ? filters.po_status : undefined,
      vendor_id: filters.vendor_id || undefined,
      cost_center_id: filters.cost_center_id || undefined,
      buyer_id: filters.buyer_id || undefined,
      date_start: filters.date_start || undefined,
      date_end: filters.date_end || undefined,
      ...extra,
    }),
    [debouncedSearch, filters]
  );

  const fetchReport = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await poReportApi.getReport(buildParams({ page, per_page: perPage }));
        setRows(res.data || []);
        setTotal(res.total || 0);
        setTotalPages(res.total_pages || 1);
        if (res.summary) setSummary(res.summary);
        setLastUpdated(new Date().toLocaleTimeString('en-US', { hour12: true }));
      } catch (err) {
        console.error('Failed to load purchase order report:', err);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [buildParams, page, perPage]
  );

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const res = await poReportApi.getReport(buildParams({ export: 'true' }));
      const data = (res.data || []).map((r, idx) => ({
        No: idx + 1,
        'PO Document No': r.po_documentno,
        'PO Date': r.po_date,
        'Date Promised': r.date_promised,
        'PO Status': r.po_status_label,
        Vendor: r.vendor_name,
        'Cost Center': r.cost_center,
        Buyer: r.buyer_name,
        Line: r.line_no,
        'Product Code': r.product_code,
        'Product / Item': r.product_name,
        UOM: r.uom_symbol,
        'PO Qty': r.po_qty,
        Currency: r.currency_code,
        'Unit Price': r.price_actual,
        'Line Total': r.line_net_amt,
        'Receipt No': r.receipt_documentno || '-',
        'Qty Receipt': r.receipt_qty,
        'AP Invoice No': r.invoice_documentno || '-',
        'Qty Invoiced': r.invoice_qty,
      }));

      const ws = XLSX.utils.json_to_sheet(data);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Purchase Order Report');
      const stamp = new Date().toISOString().slice(0, 10);
      XLSX.writeFile(wb, `Purchase-Order-Report-${stamp}.xlsx`);
    } catch (err) {
      console.error('Excel export failed:', err);
    } finally {
      setExporting(false);
    }
  };

  const activeFilterCount = [
    filters.po_status !== 'all',
    filters.vendor_id,
    filters.cost_center_id,
    filters.buyer_id,
    filters.date_start,
    filters.date_end,
  ].filter(Boolean).length;

  const handleResetFilters = () => {
    setFilters({
      po_status: 'all',
      vendor_id: '',
      cost_center_id: '',
      buyer_id: '',
      ...getDefaultDateRange(),
    });
    setSearch('');
    setPage(1);
  };

  const openPO = (id) => {
    if (!id) return;
    navigate(`/purchase-orders?documentID=${encodeURIComponent(encryptDocumentId(String(id)))}`);
  };

  const openReceipt = (id) => {
    if (!id) return;
    navigate(`/material-receipts?documentID=${encodeURIComponent(encryptDocumentId(String(id)))}`);
  };

  const openInvoice = (id) => {
    if (!id) return;
    navigate(`/ap-invoice?documentID=${encodeURIComponent(encryptDocumentId(String(id)))}`);
  };

  const kpiCards = [
    {
      label: 'Total PO Line Items',
      value: summary.total_po_lines.toLocaleString('en-US'),
      sub: `${summary.total_po_docs.toLocaleString('en-US')} Purchase Orders`,
      Icon: ShoppingCart,
      color: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60',
    },
    {
      label: 'Total PO Amount',
      value: formatQty(summary.total_po_amount, 0),
      sub: 'Sum of line net amounts',
      Icon: Wallet,
      color: 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60',
    },
    {
      label: 'Qty Receipt / PO Qty',
      value: `${formatQty(summary.total_receipt_qty, 0)} / ${formatQty(summary.total_po_qty, 0)}`,
      sub: 'Received vs Ordered',
      Icon: PackageCheck,
      color: 'text-cyan-600 dark:text-cyan-400 bg-cyan-50 dark:bg-cyan-950/60',
    },
    {
      label: 'Qty Invoiced / PO Qty',
      value: `${formatQty(summary.total_invoice_qty, 0)} / ${formatQty(summary.total_po_qty, 0)}`,
      sub: 'Invoiced vs Ordered',
      Icon: Receipt,
      color: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60',
    },
  ];

  const getPageNumbers = () => {
    if (totalPages <= 5) return Array.from({ length: totalPages }, (_, i) => i + 1);
    if (page <= 3) return [1, 2, 3, 4, '...', totalPages];
    if (page >= totalPages - 2) return [1, '...', totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
    return [1, '...', page - 1, page, page + 1, '...', totalPages];
  };

  return (
    <ModuleLayout title="Purchase Order Report">
      <div className="max-w-[1600px] mx-auto space-y-5">
        {/* Top Header Card */}
        <div
          className={`rounded-3xl border px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
          }`}
        >
          <div>
            <div className="flex items-center gap-2 text-[10px] font-mono font-bold tracking-widest uppercase text-emerald-500">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>LIVE ENTERPRISE STREAM CONNECTED</span>
            </div>
            <h1 className={`text-xl sm:text-2xl font-extrabold tracking-tight mt-0.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>
              Purchase Order Report
            </h1>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Monitor Purchase Orders, line amounts, Material Receipts, and AP Invoice fulfillment.
            </p>
          </div>

          <div className="flex items-center gap-2.5 self-start sm:self-center">
            {lastUpdated && (
              <span className="text-[11px] font-mono text-slate-400 hidden md:inline">
                Updated: {lastUpdated}
              </span>
            )}
            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
              type="button"
              onClick={handleExportExcel}
              disabled={exporting || loading}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-mono font-bold text-white bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 shadow-sm transition cursor-pointer disabled:opacity-50"
            >
              {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              <span>{exporting ? 'Exporting...' : 'Export Excel'}</span>
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
              type="button"
              onClick={() => fetchReport(true)}
              disabled={refreshing || loading}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-mono font-semibold transition cursor-pointer ${
                isDark
                  ? 'bg-slate-800/90 hover:bg-slate-700 text-slate-200 border-slate-700'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 text-cyan-500 ${refreshing || loading ? 'animate-spin' : ''}`} />
              <span>Sync</span>
            </motion.button>
          </div>
        </div>

        {/* 4 KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {kpiCards.map((card) => {
            const Icon = card.Icon;
            return (
              <div
                key={card.label}
                className={`p-4 rounded-2xl border flex items-center justify-between gap-3 ${
                  isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium truncate">{card.label}</p>
                  <p className={`text-xl sm:text-2xl font-extrabold mt-0.5 truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    {card.value}
                  </p>
                  <p className="text-[11px] font-mono text-slate-400 mt-0.5">{card.sub}</p>
                </div>
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${card.color}`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>
            );
          })}
        </div>

        {/* Unified Report Table Card */}
        <div
          className={`rounded-3xl border overflow-hidden ${
            isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
          }`}
        >
          {/* Toolbar */}
          <div className="px-5 py-4 border-b border-slate-200/70 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-cyan-50 dark:bg-cyan-950/60 text-cyan-600 dark:text-cyan-400 flex items-center justify-center flex-shrink-0">
                <FileSpreadsheet className="w-4 h-4" />
              </div>
              <h2 className={`text-sm sm:text-base font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                Purchase Order Monitoring
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:flex-initial sm:w-72">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search PO no, receipt, invoice, product..."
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
                    isDark ? 'border-slate-800 text-slate-300 hover:bg-slate-800' : 'border-slate-200 text-slate-500 hover:bg-slate-50'
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {loading ? (
            <div className="py-16">
              <PageLoader message="Loading Purchase Order Report..." />
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-xs">
                  <thead
                    className={`border-b border-slate-200/70 dark:border-slate-800 ${
                      isDark ? 'bg-slate-950/40 text-slate-400' : 'bg-slate-50/50 text-slate-400'
                    }`}
                  >
                    <tr className="text-[10px] font-mono uppercase tracking-wider">
                      <th className="text-left px-4 py-3 font-semibold">PO No / Date</th>
                      <th className="text-left px-4 py-3 font-semibold">Vendor / Cost Center</th>
                      <th className="text-left px-4 py-3 font-semibold">Product / Item</th>
                      <th className="text-right px-4 py-3 font-semibold">PO Qty</th>
                      <th className="text-right px-4 py-3 font-semibold">Line Total</th>
                      <th className="text-left px-4 py-3 font-semibold">Receipt No / Qty</th>
                      <th className="text-left px-5 py-3 font-semibold">Invoice No / Qty</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {rows.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-5 py-12 text-center font-mono text-slate-400">
                          No purchase order records match the current filters.
                        </td>
                      </tr>
                    ) : (
                      rows.map((r, idx) => (
                        <tr
                          key={`${r.po_id}-${r.line_no}-${idx}`}
                          className={`transition-colors ${isDark ? 'hover:bg-slate-800/50' : 'hover:bg-slate-50/80'}`}
                        >
                          <td className="px-4 py-2.5 font-mono whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openPO(r.po_id)}
                              className="font-bold text-blue-600 dark:text-cyan-400 hover:underline cursor-pointer"
                            >
                              {r.po_documentno}
                            </button>
                            <div className="text-[10px] text-slate-400">
                              {formatDateDisplay(r.po_date)} • {r.po_status_label}
                            </div>
                          </td>
                          <td className="px-4 py-2.5 font-mono">
                            <div className={`truncate max-w-[200px] font-medium ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
                              {r.vendor_name || '-'}
                            </div>
                            <div className="text-[10px] text-slate-400 truncate max-w-[200px]">
                              {r.cost_center || r.buyer_name || '-'}
                            </div>
                          </td>
                          <td className="px-4 py-2.5 font-mono">
                            <div className={`font-semibold truncate max-w-[240px] ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>
                              {r.product_name || '-'}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {r.product_code ? `${r.product_code} • ` : ''}Line #{r.line_no}
                            </div>
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums whitespace-nowrap">
                            {formatQty(r.po_qty, r.uom_precision)}{' '}
                            <span className="text-[10px] font-normal text-slate-400">{r.uom_symbol}</span>
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                            {formatMoney(r.line_net_amt, r.currency_code, r.currency_precision)}
                          </td>
                          <td className="px-4 py-2.5 font-mono whitespace-nowrap">
                            {r.receipt_id > 0 ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openReceipt(r.receipt_id)}
                                  className="font-bold text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer"
                                >
                                  {r.receipt_documentno}
                                </button>
                                <div className="text-[10px] font-bold text-cyan-500">
                                  Qty: {formatQty(r.receipt_qty, r.uom_precision)} {r.uom_symbol}
                                </div>
                              </>
                            ) : (
                              <span className="text-slate-400 italic">-</span>
                            )}
                          </td>
                          <td className="px-5 py-2.5 font-mono whitespace-nowrap">
                            {r.invoice_id > 0 ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openInvoice(r.invoice_id)}
                                  className="font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                                >
                                  {r.invoice_documentno}
                                </button>
                                <div className="text-[10px] font-bold text-emerald-500">
                                  Qty: {formatQty(r.invoice_qty, r.uom_precision)} {r.uom_symbol}
                                </div>
                              </>
                            ) : (
                              <span className="text-slate-400 italic">-</span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards (< md) */}
              <div className="md:hidden p-3 space-y-3">
                {rows.length === 0 ? (
                  <div className="py-10 text-center text-xs font-mono text-slate-400">
                    No purchase order records found.
                  </div>
                ) : (
                  rows.map((r, idx) => (
                    <div
                      key={`mob-${r.po_id}-${r.line_no}-${idx}`}
                      className={`p-3.5 rounded-2xl border space-y-2.5 font-mono ${
                        isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-slate-50/70 border-slate-200/90'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <button
                            type="button"
                            onClick={() => openPO(r.po_id)}
                            className="text-sm font-bold text-blue-600 dark:text-cyan-400 hover:underline"
                          >
                            PO {r.po_documentno}
                          </button>
                          <div className="text-[10px] text-slate-400">
                            {formatDateDisplay(r.po_date)} • {r.vendor_name}
                          </div>
                        </div>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                          {r.po_status_label}
                        </span>
                      </div>

                      <div className={`text-xs font-bold ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>
                        {r.product_name}
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className={`p-2 rounded-xl border ${isDark ? 'bg-slate-950/50 border-slate-800' : 'bg-white border-slate-200'}`}>
                          <span className="text-[9px] text-slate-400 uppercase block">PO Qty</span>
                          <span className="font-bold">{formatQty(r.po_qty, r.uom_precision)} {r.uom_symbol}</span>
                        </div>
                        <div className={`p-2 rounded-xl border ${isDark ? 'bg-slate-950/50 border-slate-800' : 'bg-white border-slate-200'}`}>
                          <span className="text-[9px] text-slate-400 uppercase block">Line Total</span>
                          <span className="font-bold">{formatMoney(r.line_net_amt, r.currency_code, r.currency_precision)}</span>
                        </div>
                        <div className={`p-2 rounded-xl border ${isDark ? 'bg-slate-950/50 border-slate-800' : 'bg-white border-slate-200'}`}>
                          <span className="text-[9px] text-slate-400 uppercase block">Receipt</span>
                          {r.receipt_id > 0 ? (
                            <button type="button" onClick={() => openReceipt(r.receipt_id)} className="font-bold text-cyan-500 hover:underline truncate block">
                              {r.receipt_documentno} ({formatQty(r.receipt_qty, r.uom_precision)})
                            </button>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </div>
                        <div className={`p-2 rounded-xl border ${isDark ? 'bg-slate-950/50 border-slate-800' : 'bg-white border-slate-200'}`}>
                          <span className="text-[9px] text-slate-400 uppercase block">Invoice</span>
                          {r.invoice_id > 0 ? (
                            <button type="button" onClick={() => openInvoice(r.invoice_id)} className="font-bold text-emerald-500 hover:underline truncate block">
                              {r.invoice_documentno} ({formatQty(r.invoice_qty, r.uom_precision)})
                            </button>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Pagination Footer */}
              <div
                className={`flex flex-col sm:flex-row items-center justify-between gap-3 px-5 py-3.5 border-t ${
                  isDark ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-white'
                }`}
              >
                <div className="flex items-center gap-4 text-xs font-mono text-slate-500 dark:text-slate-400">
                  <span>
                    Showing <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>{total === 0 ? 0 : (page - 1) * perPage + 1}</strong> to{' '}
                    <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>{Math.min(page * perPage, total)}</strong> of{' '}
                    <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>{total}</strong> lines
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
                        isDark ? 'bg-slate-950 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      <option value={25}>25</option>
                      <option value={50}>50</option>
                      <option value={100}>100</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className={`w-7 h-7 flex items-center justify-center rounded-lg border text-xs disabled:opacity-40 cursor-pointer ${
                      isDark ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  {getPageNumbers().map((num, idx) =>
                    num === '...' ? (
                      <span key={`el-${idx}`} className="px-1.5 text-xs text-slate-400">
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
                      isDark ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <PurchaseOrderReportFilterModal
        isOpen={filterOpen}
        onClose={() => setFilterOpen(false)}
        filters={filters}
        onApply={(f) => {
          setFilters(f);
          setPage(1);
        }}
        onReset={handleResetFilters}
        options={options}
        isDark={isDark}
      />
    </ModuleLayout>
  );
}
