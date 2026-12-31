import React from 'react';
import { createPortal } from 'react-dom';
import { useTheme } from '../../context/ThemeContext';
import { X, Calculator } from 'lucide-react';

const fmt = (val, dec = 0) =>
  val === null || val === undefined
    ? '-'
    : Number(val).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });

export default function SalesCostingDetailModal({ row, onClose }) {
  const { isDark } = useTheme();
  if (!row) return null;

  const costItems = [
    { label: 'Material Cost', value: row.materialcost },
    { label: 'Injection Cost', value: row.injectioncost },
    { label: 'Expense Cost', value: row.totalexpensecost },
    { label: 'Overhead', value: row.overhead },
    { label: 'Profit', value: row.profit },
  ];

  return createPortal(
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-2xl rounded-3xl border shadow-2xl overflow-hidden ${
          isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
        }`}
      >
        <div
          className={`px-6 py-4 border-b flex items-center justify-between ${
            isDark ? 'border-slate-800 bg-slate-950/40' : 'border-slate-100 bg-slate-50/70'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white flex items-center justify-center shrink-0">
              <Calculator className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className={`text-sm font-extrabold truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {row.product_value} — {row.product_name}
              </h2>
              <p className="text-[11px] font-mono text-slate-400">
                Customer: {row.customer_code || row.customer_name || '-'} · {row.version ? `v${row.version}` : 'Not Costed'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-2 rounded-xl transition cursor-pointer ${
              isDark ? 'text-slate-400 hover:bg-slate-800' : 'text-slate-500 hover:bg-slate-100'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 text-xs">
          {/* Cost Breakdown */}
          <div className={`rounded-2xl border p-4 space-y-2 ${isDark ? 'bg-slate-950/50 border-slate-800' : 'bg-slate-50 border-slate-200/80'}`}>
            <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400 mb-2">
              Cost Breakdown
            </p>
            {costItems.map((it) => (
              <div key={it.label} className="flex items-center justify-between font-mono">
                <span className="text-slate-500 dark:text-slate-400">{it.label}</span>
                <span className={isDark ? 'text-slate-200' : 'text-slate-800'}>{fmt(it.value, 0)}</span>
              </div>
            ))}
            <div className="pt-2 mt-2 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between font-mono font-bold">
              <span>Total Costing</span>
              <span className="text-blue-600 dark:text-cyan-400">{fmt(row.totalprice, 0)}</span>
            </div>
            <div className="flex items-center justify-between font-mono">
              <span className="text-slate-500 dark:text-slate-400">Active Selling Price</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">{fmt(row.selling_price, 0)}</span>
            </div>
            {row.diff !== null && row.diff !== undefined && (
              <div className="flex items-center justify-between font-mono font-bold">
                <span className="text-slate-500 dark:text-slate-400">Difference</span>
                <span className={row.diff > 0.5 ? 'text-rose-500' : 'text-emerald-500'}>
                  {row.diff > 0 ? '+' : ''}
                  {fmt(row.diff, 0)} ({row.diff_pct !== null ? `${row.diff_pct.toFixed(1)}%` : '-'})
                </span>
              </div>
            )}
          </div>

          {/* Technical Parameters */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            {[
              { label: 'Part Weight (gr)', val: row.partweight_gr ?? row.master_partweight },
              { label: 'Runner Wt (gr)', val: row.runnerweight_gr ?? row.master_runnerweight },
              { label: 'Cycle Time (s)', val: row.cycletime ?? row.master_cycletime },
              { label: 'Cavity', val: row.cavity ?? row.master_cavity },
            ].map((spec) => (
              <div
                key={spec.label}
                className={`p-3 rounded-xl border ${isDark ? 'bg-slate-950/50 border-slate-800' : 'bg-white border-slate-200'}`}
              >
                <p className="text-[10px] text-slate-400">{spec.label}</p>
                <p className={`text-sm font-bold mt-0.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  {fmt(spec.val, 2)}
                </p>
              </div>
            ))}
          </div>

          {row.resin_name && (
            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              Resin: <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>{row.resin_name}</strong>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
