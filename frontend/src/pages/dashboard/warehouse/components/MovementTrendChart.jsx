import React from 'react';
import { motion } from 'framer-motion';
import { ArrowLeftRight } from 'lucide-react';

export default function MovementTrendChart({ movementTrend, isDark }) {
  const maxMovement = movementTrend.reduce(
    (max, cur) => Math.max(max, cur.inbound_count, cur.outbound_count),
    1
  );

  return (
    <div className={`p-6 rounded-3xl border backdrop-blur-xl transition-all duration-300 ${
      isDark
        ? 'bg-slate-900/80 border-slate-800/90 shadow-[0_8px_24px_rgba(8,11,20,0.6)]'
        : 'bg-white/95 border-slate-200/90 shadow-sm'
    }`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
            <ArrowLeftRight className="w-5 h-5" />
          </div>
          <div>
            <h3 className={`text-base font-bold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
              Inbound vs Outbound Movement Trend
            </h3>
            <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Last 6 months material receipts vs customer dispatches
            </p>
          </div>
        </div>

        {/* Legend */}
        <div className="flex items-center gap-4 text-xs font-mono">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-sm shadow-emerald-400/50" />
            <span className={isDark ? 'text-slate-300' : 'text-slate-600'}>Inbound (Receipts)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shadow-sm shadow-amber-400/50" />
            <span className={isDark ? 'text-slate-300' : 'text-slate-600'}>Outbound (Shipments)</span>
          </div>
        </div>
      </div>

      <div className="space-y-4 pt-1">
        {movementTrend.map((item, idx) => {
          const inPct = Math.min(100, Math.max(6, (item.inbound_count / maxMovement) * 100));
          const outPct = Math.min(100, Math.max(6, (item.outbound_count / maxMovement) * 100));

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
                <div className="flex items-center gap-3">
                  <span className="text-emerald-400 font-bold">
                    IN: {item.inbound_count.toLocaleString()}
                  </span>
                  <span className="text-amber-400 font-bold">
                    OUT: {item.outbound_count.toLocaleString()}
                  </span>
                </div>
              </div>

              {/* Dual Bar Progress */}
              <div className="grid grid-cols-2 gap-2">
                {/* Inbound Bar */}
                <div className={`h-2.5 rounded-full overflow-hidden ${isDark ? 'bg-slate-800/80' : 'bg-slate-100'}`}>
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${inPct}%` }}
                    transition={{ duration: 0.85, delay: 0.1 + idx * 0.1, ease: 'easeOut' }}
                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 shadow-sm"
                  />
                </div>
                {/* Outbound Bar */}
                <div className={`h-2.5 rounded-full overflow-hidden ${isDark ? 'bg-slate-800/80' : 'bg-slate-100'}`}>
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${outPct}%` }}
                    transition={{ duration: 0.85, delay: 0.15 + idx * 0.1, ease: 'easeOut' }}
                    className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-400 shadow-sm"
                  />
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
