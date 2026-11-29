import React from 'react';
import { motion } from 'framer-motion';
import { TrendingUp } from 'lucide-react';

export default function RevenueTrendChart({ revenueTrend, isDark, formatIDR }) {
  const maxRevenue = revenueTrend.reduce((max, cur) => Math.max(max, cur.total_revenue), 1);

  return (
    <div className={`p-6 rounded-3xl border backdrop-blur-xl transition-all duration-300 ${
      isDark
        ? 'bg-slate-900/80 border-slate-800/90 shadow-[0_8px_24px_rgba(8,11,20,0.6)]'
        : 'bg-white/95 border-slate-200/90 shadow-sm'
    }`}>
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <h3 className={`text-base font-bold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
              Monthly Revenue Trend
            </h3>
            <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Last 6 months cumulative sales transaction volume
            </p>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-xl text-[10px] font-mono font-bold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
          6 MONTHS
        </span>
      </div>

      <div className="space-y-4 pt-1">
        {revenueTrend.map((item, idx) => {
          const percent = Math.min(100, Math.max(8, (item.total_revenue / maxRevenue) * 100));
          return (
            <motion.div
              key={idx}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.35, delay: idx * 0.08 }}
              whileHover={{ x: 4, transition: { duration: 0.15 } }}
              className="space-y-1.5 p-1 rounded-xl transition-colors"
            >
              <div className="flex items-center justify-between text-xs font-mono">
                <span className={`font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                  {item.month_label}
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-slate-400">({item.so_count} Orders)</span>
                  <span className={`font-bold ${isDark ? 'text-cyan-400' : 'text-indigo-600'}`}>
                    {formatIDR(item.total_revenue)}
                  </span>
                </div>
              </div>
              <div className={`h-3 rounded-full overflow-hidden ${isDark ? 'bg-slate-800/80' : 'bg-slate-100'}`}>
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${percent}%` }}
                  transition={{ duration: 0.85, delay: 0.1 + idx * 0.1, ease: 'easeOut' }}
                  className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-indigo-400 to-cyan-400 shadow-sm"
                />
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
