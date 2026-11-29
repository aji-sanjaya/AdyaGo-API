import React from 'react';
import { motion } from 'framer-motion';
import { Truck, CheckCircle2, Clock, ShieldCheck, TrendingUp, TrendingDown } from 'lucide-react';

export default function DeliveryKpiMetrics({ kpis, loading, isDark }) {
  const completionRate = kpis?.total_shipments
    ? Math.round((kpis.completed_shipments / kpis.total_shipments) * 1000) / 10
    : 0;

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.08,
      },
    },
  };

  const cardVariants = {
    hidden: { opacity: 0, y: 18, scale: 0.97 },
    visible: {
      opacity: 1,
      y: 0,
      scale: 1,
      transition: { duration: 0.35, ease: 'easeOut' },
    },
  };

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
    >
      {/* Card 1: Shipments This Month */}
      <motion.div
        variants={cardVariants}
        whileHover={{ y: -5, transition: { duration: 0.2, ease: 'easeOut' } }}
        className={`group relative p-5 rounded-3xl border backdrop-blur-xl transition-all duration-300 overflow-hidden cursor-default ${
          isDark
            ? 'bg-slate-900/80 border-slate-800/90 hover:border-blue-500/50 hover:shadow-[0_12px_30px_rgba(59,130,246,0.2)]'
            : 'bg-white/95 border-slate-200/90 hover:border-blue-400 hover:shadow-xl hover:shadow-slate-200/60'
        }`}
      >
        <div className="absolute -right-6 -top-6 w-28 h-28 rounded-full bg-blue-500/15 opacity-0 group-hover:opacity-100 blur-2xl transition-all duration-500 pointer-events-none group-hover:scale-125" />

        <div className="flex items-center justify-between relative z-10">
          <div className="w-11 h-11 rounded-2xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3">
            <Truck className="w-5 h-5" />
          </div>
          {kpis && kpis.shipment_change_pct !== 0 && (
            <div className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-mono font-bold ${
              kpis.shipment_change_pct > 0
                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
            }`}>
              {kpis.shipment_change_pct > 0 ? (
                <TrendingUp className="w-3 h-3" />
              ) : (
                <TrendingDown className="w-3 h-3" />
              )}
              <span>{Math.abs(kpis.shipment_change_pct)}% MoM</span>
            </div>
          )}
        </div>
        <div className="mt-4 relative z-10">
          <span className={`text-[11px] font-mono tracking-wider uppercase font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Shipments This Month
          </span>
          <p className={`text-xl sm:text-2xl font-black tracking-tight mt-1 transition-colors ${isDark ? 'text-white group-hover:text-blue-300' : 'text-slate-900 group-hover:text-blue-600'}`}>
            {loading ? '...' : (kpis?.shipments_current_month?.toLocaleString() || 0)}
          </p>
          <p className="text-[10px] font-mono text-slate-500 mt-1">
            Last Month: {loading ? '...' : (kpis?.shipments_last_month?.toLocaleString() || 0)}
          </p>
        </div>
      </motion.div>

      {/* Card 2: Completed Shipments */}
      <motion.div
        variants={cardVariants}
        whileHover={{ y: -5, transition: { duration: 0.2, ease: 'easeOut' } }}
        className={`group relative p-5 rounded-3xl border backdrop-blur-xl transition-all duration-300 overflow-hidden cursor-default ${
          isDark
            ? 'bg-slate-900/80 border-slate-800/90 hover:border-emerald-500/50 hover:shadow-[0_12px_30px_rgba(16,185,129,0.2)]'
            : 'bg-white/95 border-slate-200/90 hover:border-emerald-400 hover:shadow-xl hover:shadow-slate-200/60'
        }`}
      >
        <div className="absolute -right-6 -top-6 w-28 h-28 rounded-full bg-emerald-500/15 opacity-0 group-hover:opacity-100 blur-2xl transition-all duration-500 pointer-events-none group-hover:scale-125" />

        <div className="flex items-center justify-between relative z-10">
          <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
            {loading ? '...' : (kpis?.total_shipments?.toLocaleString() || 0)} Total
          </span>
        </div>
        <div className="mt-4 relative z-10">
          <span className={`text-[11px] font-mono tracking-wider uppercase font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Completed Shipments
          </span>
          <p className={`text-xl sm:text-2xl font-black tracking-tight mt-1 transition-colors ${isDark ? 'text-white group-hover:text-emerald-300' : 'text-slate-900 group-hover:text-emerald-600'}`}>
            {loading ? '...' : (kpis?.completed_shipments?.toLocaleString() || 0)}
          </p>
          <p className="text-[10px] font-mono text-slate-500 mt-1">
            All-time delivered goods
          </p>
        </div>
      </motion.div>

      {/* Card 3: Pending Deliveries */}
      <motion.div
        variants={cardVariants}
        whileHover={{ y: -5, transition: { duration: 0.2, ease: 'easeOut' } }}
        className={`group relative p-5 rounded-3xl border backdrop-blur-xl transition-all duration-300 overflow-hidden cursor-default ${
          isDark
            ? 'bg-slate-900/80 border-slate-800/90 hover:border-amber-500/50 hover:shadow-[0_12px_30px_rgba(245,158,11,0.2)]'
            : 'bg-white/95 border-slate-200/90 hover:border-amber-400 hover:shadow-xl hover:shadow-slate-200/60'
        }`}
      >
        <div className="absolute -right-6 -top-6 w-28 h-28 rounded-full bg-amber-500/15 opacity-0 group-hover:opacity-100 blur-2xl transition-all duration-500 pointer-events-none group-hover:scale-125" />

        <div className="flex items-center justify-between relative z-10">
          <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3">
            <Clock className="w-5 h-5" />
          </div>
          <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30">
            In Pipeline
          </span>
        </div>
        <div className="mt-4 relative z-10">
          <span className={`text-[11px] font-mono tracking-wider uppercase font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Pending Deliveries
          </span>
          <p className={`text-xl sm:text-2xl font-black tracking-tight mt-1 transition-colors ${isDark ? 'text-white group-hover:text-amber-300' : 'text-slate-900 group-hover:text-amber-600'}`}>
            {loading ? '...' : (kpis?.pending_deliveries?.toLocaleString() || 0)}
          </p>
          <p className="text-[10px] font-mono text-slate-500 mt-1">
            Draft or in-transit status
          </p>
        </div>
      </motion.div>

      {/* Card 4: Delivery Fulfillment Rate */}
      <motion.div
        variants={cardVariants}
        whileHover={{ y: -5, transition: { duration: 0.2, ease: 'easeOut' } }}
        className={`group relative p-5 rounded-3xl border backdrop-blur-xl transition-all duration-300 overflow-hidden cursor-default ${
          isDark
            ? 'bg-slate-900/80 border-slate-800/90 hover:border-indigo-500/50 hover:shadow-[0_12px_30px_rgba(99,102,241,0.2)]'
            : 'bg-white/95 border-slate-200/90 hover:border-indigo-400 hover:shadow-xl hover:shadow-slate-200/60'
        }`}
      >
        <div className="absolute -right-6 -top-6 w-28 h-28 rounded-full bg-indigo-500/15 opacity-0 group-hover:opacity-100 blur-2xl transition-all duration-500 pointer-events-none group-hover:scale-125" />

        <div className="flex items-center justify-between relative z-10">
          <div className="w-11 h-11 rounded-2xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <span className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold ${
            completionRate >= 90
              ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
              : 'bg-indigo-500/15 text-indigo-400 border border-indigo-500/30'
          }`}>
            Target 95%
          </span>
        </div>
        <div className="mt-4 relative z-10">
          <span className={`text-[11px] font-mono tracking-wider uppercase font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Fulfillment Rate
          </span>
          <p className={`text-xl sm:text-2xl font-black tracking-tight mt-1 transition-colors ${isDark ? 'text-white group-hover:text-indigo-300' : 'text-slate-900 group-hover:text-indigo-600'}`}>
            {loading ? '...' : `${completionRate}%`}
          </p>
          <p className="text-[10px] font-mono text-slate-500 mt-1">
            Completed vs total logged
          </p>
        </div>
      </motion.div>
    </motion.div>
  );
}
