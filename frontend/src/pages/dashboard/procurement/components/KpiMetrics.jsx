import React from 'react';
import { motion } from 'framer-motion';
import { DollarSign, FileText, ShoppingCart, PackageCheck, TrendingUp, TrendingDown } from 'lucide-react';

export default function KpiMetrics({ kpis, loading, isDark, formatIDR }) {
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
      {/* Card 1: Monthly PO Spend */}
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
            <DollarSign className="w-5 h-5" />
          </div>
          {kpis && kpis.spend_change_pct !== 0 && (
            <div className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-mono font-bold ${
              kpis.spend_change_pct > 0
                ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
            }`}>
              {kpis.spend_change_pct > 0 ? (
                <TrendingUp className="w-3 h-3" />
              ) : (
                <TrendingDown className="w-3 h-3" />
              )}
              <span>{Math.abs(kpis.spend_change_pct)}% MoM</span>
            </div>
          )}
        </div>
        <div className="mt-4 relative z-10">
          <span className={`text-[11px] font-mono tracking-wider uppercase font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Monthly Spend (PO)
          </span>
          <p className={`text-xl sm:text-2xl font-black tracking-tight mt-1 transition-colors ${isDark ? 'text-white group-hover:text-indigo-300' : 'text-slate-900 group-hover:text-indigo-600'}`}>
            {loading ? '...' : formatIDR(kpis?.current_month_spend)}
          </p>
          <p className="text-[10px] font-mono text-slate-500 mt-1">
            Last Month: {loading ? '...' : formatIDR(kpis?.last_month_spend)}
          </p>
        </div>
      </motion.div>

      {/* Card 2: Requisitions (PR) */}
      <motion.div
        variants={cardVariants}
        whileHover={{ y: -5, transition: { duration: 0.2, ease: 'easeOut' } }}
        className={`group relative p-5 rounded-3xl border backdrop-blur-xl transition-all duration-300 overflow-hidden cursor-default ${
          isDark
            ? 'bg-slate-900/80 border-slate-800/90 hover:border-cyan-500/50 hover:shadow-[0_12px_30px_rgba(6,182,212,0.2)]'
            : 'bg-white/95 border-slate-200/90 hover:border-cyan-400 hover:shadow-xl hover:shadow-slate-200/60'
        }`}
      >
        <div className="absolute -right-6 -top-6 w-28 h-28 rounded-full bg-cyan-500/15 opacity-0 group-hover:opacity-100 blur-2xl transition-all duration-500 pointer-events-none group-hover:scale-125" />

        <div className="flex items-center justify-between relative z-10">
          <div className="w-11 h-11 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3">
            <FileText className="w-5 h-5" />
          </div>
          <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
            {loading ? '...' : (kpis?.pr_stats?.CO || 0)} Approved
          </span>
        </div>
        <div className="mt-4 relative z-10">
          <span className={`text-[11px] font-mono tracking-wider uppercase font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Requisitions (PR)
          </span>
          <p className={`text-xl sm:text-2xl font-black tracking-tight mt-1 transition-colors ${isDark ? 'text-white group-hover:text-cyan-300' : 'text-slate-900 group-hover:text-cyan-600'}`}>
            {loading ? '...' : Object.values(kpis?.pr_stats || {}).reduce((a, b) => a + b, 0)} Total
          </p>
          <p className="text-[10px] font-mono text-slate-500 mt-1">
            In Progress: {kpis?.pr_stats?.IP || 0} &bull; Draft: {kpis?.pr_stats?.DR || 0}
          </p>
        </div>
      </motion.div>

      {/* Card 3: Purchase Orders (PO) */}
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
            <ShoppingCart className="w-5 h-5" />
          </div>
          <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
            {loading ? '...' : (kpis?.po_stats?.CO || 0)} Completed
          </span>
        </div>
        <div className="mt-4 relative z-10">
          <span className={`text-[11px] font-mono tracking-wider uppercase font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Purchase Orders (PO)
          </span>
          <p className={`text-xl sm:text-2xl font-black tracking-tight mt-1 transition-colors ${isDark ? 'text-white group-hover:text-emerald-300' : 'text-slate-900 group-hover:text-emerald-600'}`}>
            {loading ? '...' : Object.values(kpis?.po_stats || {}).reduce((a, b) => a + b, 0)} Total
          </p>
          <p className="text-[10px] font-mono text-slate-500 mt-1">
            Pending Approval: {kpis?.po_stats?.IP || 0} POs
          </p>
        </div>
      </motion.div>

      {/* Card 4: Pending Delivery (GR) */}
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
            <PackageCheck className="w-5 h-5" />
          </div>
          <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30">
            Awaiting GR
          </span>
        </div>
        <div className="mt-4 relative z-10">
          <span className={`text-[11px] font-mono tracking-wider uppercase font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Pending Delivery (GR)
          </span>
          <p className={`text-xl sm:text-2xl font-black tracking-tight mt-1 transition-colors ${isDark ? 'text-white group-hover:text-amber-300' : 'text-slate-900 group-hover:text-amber-600'}`}>
            {loading ? '...' : kpis?.pending_delivery_count || 0}
          </p>
          <p className="text-[10px] font-mono text-slate-500 mt-1">
            POs with remaining delivery items
          </p>
        </div>
      </motion.div>
    </motion.div>
  );
}
