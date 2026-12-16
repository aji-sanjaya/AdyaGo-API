import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { apPaymentApi } from '../../../api/apPayment';
import { X, Search, Loader2, Plus, FileText, CheckCircle2 } from 'lucide-react';

const formatNum = (val, precision = 2) =>
  Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  });

const parseFormattedNum = (val) => {
  if (typeof val === 'number') return val;
  const cleaned = String(val || '').replace(/,/g, '').trim();
  const n = parseFloat(cleaned);
  return Number.isNaN(n) ? 0 : n;
};

export default function OpenInvoiceModal({
  isOpen,
  onClose,
  paymentId,
  currencyCode = 'IDR',
  currencyPrecision = 2,
  isDark,
  onAllocated,
}) {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(false);
  const [allocatingId, setAllocatingId] = useState(null);
  const [amounts, setAmounts] = useState({});
  const [error, setError] = useState('');

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  const fetchOpenInvoices = useCallback(async () => {
    if (!isOpen || !paymentId) return;
    setLoading(true);
    setError('');
    try {
      const res = await apPaymentApi.getOpenInvoices(paymentId, {
        q: debouncedSearch,
        page: 1,
        per_page: 30,
      });
      const list = res.data || [];
      setInvoices(list);
      const initAmts = {};
      list.forEach((inv) => {
        initAmts[inv.c_invoice_id] = formatNum(inv.open_amt ?? 0, currencyPrecision);
      });
      setAmounts(initAmts);
    } catch (err) {
      setError(err?.response?.data?.error || 'Failed to load open invoices');
    } finally {
      setLoading(false);
    }
  }, [isOpen, paymentId, debouncedSearch]);

  useEffect(() => {
    fetchOpenInvoices();
  }, [fetchOpenInvoices]);

  const handleAllocate = async (inv) => {
    const payAmount = parseFormattedNum(amounts[inv.c_invoice_id]);
    if (payAmount <= 0) {
      setError('Allocation amount must be greater than 0');
      return;
    }
    setAllocatingId(inv.c_invoice_id);
    setError('');
    try {
      const openAmt = Number(inv.open_amt || 0);
      const overUnder = openAmt - payAmount;
      await apPaymentApi.storeAllocation(paymentId, {
        c_invoice_id: inv.c_invoice_id,
        invoice_amt: openAmt,
        amount: payAmount,
        discount_amt: 0,
        writeoff_amt: 0,
        overunder_amt: overUnder,
      });
      await fetchOpenInvoices();
      if (onAllocated) onAllocated();
    } catch (err) {
      setError(err?.response?.data?.error || 'Failed to allocate invoice');
    } finally {
      setAllocatingId(null);
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
      <div
        className={`w-full max-w-3xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[85vh] ${
          isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div
          className={`flex items-center justify-between px-6 py-4 border-b ${
            isDark ? 'border-slate-800' : 'border-slate-100'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/10 text-cyan-500 flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold">Allocate Open AP Invoices</h3>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Select completed vendor invoices with remaining open balance ({currencyCode})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-2 rounded-xl ${isDark ? 'hover:bg-slate-800 text-slate-400' : 'hover:bg-slate-100 text-slate-500'}`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className={`px-6 py-3 border-b ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by Invoice No or BP Invoice No..."
              className={`w-full pl-10 pr-4 py-2 rounded-xl text-sm border outline-none ${
                isDark
                  ? 'bg-slate-950 border-slate-700 text-slate-100 focus:border-cyan-500'
                  : 'bg-slate-50 border-slate-200 text-slate-900 focus:bg-white focus:border-cyan-500'
              }`}
            />
          </div>
          {error && (
            <div className="mt-2 text-xs font-medium text-rose-500 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2">
              {error}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-3">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-cyan-500" />
              <span className="text-sm">Loading open invoices...</span>
            </div>
          ) : invoices.length === 0 ? (
            <div className="py-12 text-center">
              <CheckCircle2 className={`w-10 h-10 mx-auto mb-2 ${isDark ? 'text-slate-600' : 'text-slate-300'}`} />
              <p className={`text-sm font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                No open invoices available
              </p>
              <p className={`text-xs mt-1 ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                All completed invoices for this vendor and currency are fully allocated.
              </p>
            </div>
          ) : (
            invoices.map((inv) => (
              <div
                key={inv.c_invoice_id}
                className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  isDark ? 'bg-slate-800/40 border-slate-700/80' : 'bg-slate-50/70 border-slate-200'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-cyan-500">{inv.documentno}</span>
                    {inv.bpinvoiceno && (
                      <span className={`text-xs px-2 py-0.5 rounded-md ${isDark ? 'bg-slate-800 text-slate-300' : 'bg-white border border-slate-200 text-slate-600'}`}>
                        {inv.bpinvoiceno}
                      </span>
                    )}
                    <span className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      {inv.dateinvoiced}
                    </span>
                  </div>
                  <div className={`text-xs flex flex-wrap gap-x-4 gap-y-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    <span>
                      Grand Total: <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>{currencyCode} {formatNum(inv.grandtotal, currencyPrecision)}</strong>
                    </span>
                    <span>
                      Open Balance: <strong className="text-emerald-500">{currencyCode} {formatNum(inv.open_amt, currencyPrecision)}</strong>
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={amounts[inv.c_invoice_id] ?? ''}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (/^-?[\d,]*\.?\d*$/.test(raw)) {
                        setAmounts((prev) => ({ ...prev, [inv.c_invoice_id]: raw }));
                      }
                    }}
                    onBlur={() => {
                      setAmounts((prev) => ({
                        ...prev,
                        [inv.c_invoice_id]: formatNum(parseFormattedNum(prev[inv.c_invoice_id]), currencyPrecision),
                      }));
                    }}
                    className={`w-40 px-3 py-2 rounded-xl text-xs font-mono text-right font-bold border outline-none ${
                      isDark
                        ? 'bg-slate-950 border-slate-700 text-white focus:border-cyan-500'
                        : 'bg-white border-slate-300 text-slate-900 focus:border-cyan-500'
                    }`}
                  />
                  <button
                    type="button"
                    disabled={allocatingId === inv.c_invoice_id}
                    onClick={() => handleAllocate(inv)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50"
                  >
                    {allocatingId === inv.c_invoice_id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" />
                    )}
                    Allocate
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div
          className={`flex items-center justify-end px-6 py-3.5 border-t ${
            isDark ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-slate-50/70'
          }`}
        >
          <button
            type="button"
            onClick={onClose}
            className={`px-4 py-2 rounded-xl text-sm font-semibold ${
              isDark ? 'bg-slate-800 text-slate-200 hover:bg-slate-700' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            Done
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
