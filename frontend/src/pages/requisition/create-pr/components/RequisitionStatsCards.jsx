import React from 'react';
import { motion } from 'framer-motion';
import { FileText, CheckCircle2, Clock, FileEdit } from 'lucide-react';

export default function RequisitionStatsCards({ stats, loading, isDark, activeStatus, onSelectStatus }) {
  const cards = [
    {
      key: 'ALL',
      label: 'All Documents (This Month)',
      count: stats?.total_month || 0,
      Icon: FileText,
      iconClass: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60',
    },
    {
      key: 'CO',
      label: 'Completed',
      count: stats?.completed || 0,
      Icon: CheckCircle2,
      iconClass: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60',
    },
    {
      key: 'IP',
      label: 'In Progress',
      count: stats?.in_progress || 0,
      Icon: Clock,
      iconClass: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60',
    },
    {
      key: 'DR',
      label: 'Draft',
      count: stats?.draft || 0,
      Icon: FileEdit,
      iconClass: 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800',
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 w-full">
      {cards.map((card, idx) => {
        const Icon = card.Icon;
        const isActive = activeStatus === card.key || (card.key === 'ALL' && !activeStatus);
        return (
          <motion.button
            key={card.key}
            type="button"
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{
              type: 'spring',
              stiffness: 340,
              damping: 26,
              delay: 0.06 + idx * 0.055,
            }}
            whileHover={{ y: -3, scale: 1.015 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => onSelectStatus(activeStatus === card.key ? '' : card.key)}
            className={`p-4 rounded-2xl border text-left transition-colors cursor-pointer flex items-center justify-between gap-3 ${
              isDark
                ? `bg-slate-900/90 ${
                    isActive ? 'border-blue-500 ring-2 ring-blue-500/20 shadow-lg shadow-blue-500/10' : 'border-slate-800 hover:border-slate-700'
                  }`
                : `bg-white ${
                    isActive ? 'border-blue-400 ring-2 ring-blue-500/10 shadow-md' : 'border-slate-200/80 hover:border-blue-300'
                  } shadow-sm`
            }`}
          >
            <div className="min-w-0">
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium truncate">
                {card.label}
              </p>
              <p className={`text-2xl font-extrabold mt-0.5 leading-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {loading ? '...' : card.count.toLocaleString()}
              </p>
            </div>
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${card.iconClass}`}>
              <Icon className="w-5 h-5" />
            </div>
          </motion.button>
        );
      })}
    </div>
  );
}
