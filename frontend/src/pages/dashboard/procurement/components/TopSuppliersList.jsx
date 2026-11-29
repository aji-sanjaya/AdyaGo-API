import React from 'react';
import { motion } from 'framer-motion';
import { Award } from 'lucide-react';

export default function TopSuppliersList({ topSuppliers, isDark, formatIDR }) {
  return (
    <div className={`p-6 rounded-3xl border backdrop-blur-xl transition-all duration-300 flex flex-col justify-between h-full ${
      isDark
        ? 'bg-slate-900/80 border-slate-800/90 shadow-[0_8px_24px_rgba(8,11,20,0.6)]'
        : 'bg-white/95 border-slate-200/90 shadow-sm'
    }`}>
      <div>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <h3 className={`text-base font-bold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                Top 5 Suppliers
              </h3>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Highest spend allocation
              </p>
            </div>
          </div>
          <span className="text-[10px] font-mono text-slate-400 uppercase font-semibold">Current Year</span>
        </div>

        <div className="space-y-2.5 mt-2">
          {topSuppliers.map((supplier, idx) => (
            <motion.div
              key={idx}
              initial={{ opacity: 0, x: 14 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.35, delay: idx * 0.07 }}
              whileHover={{ x: 4, scale: 1.01, transition: { duration: 0.15 } }}
              className={`p-3 rounded-2xl border transition-all cursor-default ${
                isDark
                  ? 'bg-slate-950/60 border-slate-800/80 hover:border-slate-700 hover:bg-slate-900/80'
                  : 'bg-slate-50 border-slate-200 hover:border-slate-300 hover:bg-white hover:shadow-sm'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-mono font-bold flex-shrink-0 ${
                    idx === 0
                      ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40 shadow-sm'
                      : idx === 1
                      ? 'bg-slate-300/20 text-slate-300 border border-slate-400/30'
                      : idx === 2
                      ? 'bg-amber-700/20 text-amber-600 border border-amber-700/30'
                      : 'bg-slate-800 text-slate-400 border border-slate-700/40'
                  }`}>
                    {idx + 1}
                  </span>
                  <p className={`text-xs font-bold truncate ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                    {supplier.supplier_name}
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between text-[11px] font-mono mt-1.5 pl-7.5">
                <span className="text-slate-500">{supplier.po_count} Orders</span>
                <span className={`font-bold ${isDark ? 'text-cyan-400' : 'text-indigo-600'}`}>
                  {formatIDR(supplier.total_spend)}
                </span>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  );
}
