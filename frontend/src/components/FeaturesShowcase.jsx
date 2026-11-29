import React from 'react';
import { motion } from 'framer-motion';
import { 
  FileCheck, ShoppingCart, TrendingUp, Warehouse, 
  Activity, Sparkles 
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

export default function FeaturesShowcase() {
  const { isDark } = useTheme();

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.08,
        delayChildren: 0.05,
      },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 15 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.4, ease: 'easeOut' },
    },
  };

  const cardVariants = {
    hidden: { opacity: 0, y: 16, scale: 0.98 },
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
      className="hidden lg:flex lg:col-span-7 flex-col justify-center space-y-7 pr-4"
    >
      {/* Futuristic Badge */}
      <motion.div variants={itemVariants}>
        <div
          className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-xs font-mono w-max backdrop-blur-md shadow-lg transition-colors ${
            isDark
              ? 'bg-slate-900/90 border-indigo-500/30 text-indigo-300 shadow-indigo-500/10'
              : 'bg-white/90 border-indigo-200 text-indigo-700 shadow-indigo-500/5'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 text-cyan-400 animate-spin" />
          <span>ADYAGO NEXT-GEN INDUSTRIAL ERP</span>
        </div>
      </motion.div>

      {/* Hero Typography */}
      <motion.div variants={itemVariants} className="space-y-3.5">
        <h1
          className={`text-4xl sm:text-5xl font-black tracking-tight leading-tight transition-colors ${
            isDark ? 'text-white' : 'text-slate-900'
          }`}
        >
          Intelligent Factory <br />
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-500 via-cyan-500 to-emerald-500">
            Operations &amp; Control
          </span>
        </h1>
        <p className={`text-sm sm:text-base max-w-lg leading-relaxed transition-colors ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
          Unified manufacturing execution system powered by high-speed Go engines and live enterprise core synchronization.
        </p>
      </motion.div>

      {/* Enterprise Modules & Features Grid */}
      <motion.div variants={itemVariants} className="grid grid-cols-2 gap-3.5 max-w-xl pt-1">
        {/* 1. Digital Approval */}
        <motion.div
          variants={cardVariants}
          whileHover={{ y: -4, transition: { duration: 0.2, ease: 'easeOut' } }}
          className={`group p-4 rounded-2xl border backdrop-blur-xl relative overflow-hidden transition-all cursor-default ${
            isDark
              ? 'bg-slate-900/60 border-slate-800/80 hover:border-emerald-500/40 hover:bg-slate-900/90 hover:shadow-[0_10px_25px_rgba(16,185,129,0.15)]'
              : 'bg-white/80 border-slate-200/80 shadow-md shadow-slate-100 hover:border-emerald-400 hover:bg-white hover:shadow-lg'
          }`}
        >
          <div className="absolute -right-6 -top-6 w-20 h-20 rounded-full bg-emerald-500/10 opacity-0 group-hover:opacity-100 blur-xl transition-all duration-300 pointer-events-none" />
          <div className="flex items-center justify-between mb-2 relative z-10">
            <span className={`text-[11px] font-mono flex items-center gap-1.5 uppercase font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              <FileCheck className="w-4 h-4 text-emerald-400" /> Digital Approval
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 font-bold">
              WORKFLOW
            </span>
          </div>
          <div className={`text-sm font-bold relative z-10 transition-colors ${isDark ? 'text-slate-100 group-hover:text-emerald-300' : 'text-slate-800 group-hover:text-emerald-600'}`}>
            Paperless Sign-off
          </div>
          <div className={`text-[11px] mt-1 leading-snug relative z-10 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Multi-tier hierarchical authorization &amp; instant document approvals
          </div>
        </motion.div>

        {/* 2. Procurement */}
        <motion.div
          variants={cardVariants}
          whileHover={{ y: -4, transition: { duration: 0.2, ease: 'easeOut' } }}
          className={`group p-4 rounded-2xl border backdrop-blur-xl relative overflow-hidden transition-all cursor-default ${
            isDark
              ? 'bg-slate-900/60 border-slate-800/80 hover:border-cyan-500/40 hover:bg-slate-900/90 hover:shadow-[0_10px_25px_rgba(6,182,212,0.15)]'
              : 'bg-white/80 border-slate-200/80 shadow-md shadow-slate-100 hover:border-cyan-400 hover:bg-white hover:shadow-lg'
          }`}
        >
          <div className="absolute -right-6 -top-6 w-20 h-20 rounded-full bg-cyan-500/10 opacity-0 group-hover:opacity-100 blur-xl transition-all duration-300 pointer-events-none" />
          <div className="flex items-center justify-between mb-2 relative z-10">
            <span className={`text-[11px] font-mono flex items-center gap-1.5 uppercase font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              <ShoppingCart className="w-4 h-4 text-cyan-400" /> Procurement
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-400 font-bold">
              PURCHASING
            </span>
          </div>
          <div className={`text-sm font-bold relative z-10 transition-colors ${isDark ? 'text-slate-100 group-hover:text-cyan-300' : 'text-slate-800 group-hover:text-cyan-600'}`}>
            End-to-End SCM
          </div>
          <div className={`text-[11px] mt-1 leading-snug relative z-10 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Requisition pipelines, purchase orders &amp; vendor performance tracking
          </div>
        </motion.div>

        {/* 3. Sales Management */}
        <motion.div
          variants={cardVariants}
          whileHover={{ y: -4, transition: { duration: 0.2, ease: 'easeOut' } }}
          className={`group p-4 rounded-2xl border backdrop-blur-xl relative overflow-hidden transition-all cursor-default ${
            isDark
              ? 'bg-slate-900/60 border-slate-800/80 hover:border-indigo-500/40 hover:bg-slate-900/90 hover:shadow-[0_10px_25px_rgba(99,102,241,0.15)]'
              : 'bg-white/80 border-slate-200/80 shadow-md shadow-slate-100 hover:border-indigo-400 hover:bg-white hover:shadow-lg'
          }`}
        >
          <div className="absolute -right-6 -top-6 w-20 h-20 rounded-full bg-indigo-500/10 opacity-0 group-hover:opacity-100 blur-xl transition-all duration-300 pointer-events-none" />
          <div className="flex items-center justify-between mb-2 relative z-10">
            <span className={`text-[11px] font-mono flex items-center gap-1.5 uppercase font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              <TrendingUp className="w-4 h-4 text-indigo-400" /> Sales Orders
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-400 font-bold">
              COMMERCE
            </span>
          </div>
          <div className={`text-sm font-bold relative z-10 transition-colors ${isDark ? 'text-slate-100 group-hover:text-indigo-300' : 'text-slate-800 group-hover:text-indigo-600'}`}>
            Order Fulfillment
          </div>
          <div className={`text-[11px] mt-1 leading-snug relative z-10 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Customer order lifecycles, delivery orders &amp; receivable monitoring
          </div>
        </motion.div>

        {/* 4. Warehouse & Inventory */}
        <motion.div
          variants={cardVariants}
          whileHover={{ y: -4, transition: { duration: 0.2, ease: 'easeOut' } }}
          className={`group p-4 rounded-2xl border backdrop-blur-xl relative overflow-hidden transition-all cursor-default ${
            isDark
              ? 'bg-slate-900/60 border-slate-800/80 hover:border-amber-500/40 hover:bg-slate-900/90 hover:shadow-[0_10px_25px_rgba(245,158,11,0.15)]'
              : 'bg-white/80 border-slate-200/80 shadow-md shadow-slate-100 hover:border-amber-400 hover:bg-white hover:shadow-lg'
          }`}
        >
          <div className="absolute -right-6 -top-6 w-20 h-20 rounded-full bg-amber-500/10 opacity-0 group-hover:opacity-100 blur-xl transition-all duration-300 pointer-events-none" />
          <div className="flex items-center justify-between mb-2 relative z-10">
            <span className={`text-[11px] font-mono flex items-center gap-1.5 uppercase font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              <Warehouse className="w-4 h-4 text-amber-400" /> Warehouse
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 font-bold">
              INVENTORY
            </span>
          </div>
          <div className={`text-sm font-bold relative z-10 transition-colors ${isDark ? 'text-slate-100 group-hover:text-amber-300' : 'text-slate-800 group-hover:text-amber-600'}`}>
            Multi-Locator Stock
          </div>
          <div className={`text-[11px] mt-1 leading-snug relative z-10 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Real-time balance, material movements, receipts &amp; stock opname
          </div>
        </motion.div>

        {/* 5. Production Realtime (Full-width showcase) */}
        <motion.div
          variants={cardVariants}
          whileHover={{ y: -4, transition: { duration: 0.2, ease: 'easeOut' } }}
          className={`col-span-2 group p-4 rounded-2xl border backdrop-blur-xl relative overflow-hidden transition-all cursor-default ${
            isDark
              ? 'bg-slate-900/60 border-slate-800/80 hover:border-rose-500/40 hover:bg-slate-900/90 hover:shadow-[0_10px_25px_rgba(244,63,94,0.15)]'
              : 'bg-white/80 border-slate-200/80 shadow-md shadow-slate-100 hover:border-rose-400 hover:bg-white hover:shadow-lg'
          }`}
        >
          <div className="absolute -right-6 -top-6 w-24 h-24 rounded-full bg-rose-500/10 opacity-0 group-hover:opacity-100 blur-xl transition-all duration-300 pointer-events-none" />
          <div className="flex items-center justify-between mb-2 relative z-10">
            <span className={`text-[11px] font-mono flex items-center gap-2 uppercase font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              <Activity className="w-4 h-4 text-rose-400 animate-pulse" /> Real-time Production
            </span>
            <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-rose-500/10 border border-rose-500/20 text-[10px] font-mono text-rose-400 font-bold">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-ping" />
              <span>LIVE SHOP FLOOR</span>
            </div>
          </div>
          <div className={`text-sm font-bold relative z-10 transition-colors ${isDark ? 'text-slate-100 group-hover:text-rose-300' : 'text-slate-800 group-hover:text-rose-600'}`}>
            Manufacturing Execution &amp; Work Orders
          </div>
          <div className={`text-[11px] mt-1 leading-snug relative z-10 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Live machine monitoring, work-in-progress (WIP) tracking &amp; automated output reporting
          </div>
        </motion.div>
      </motion.div>
    </motion.div>
  );
}
