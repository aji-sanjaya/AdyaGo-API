import React from 'react';
import { motion } from 'framer-motion';
import { 
  LayoutDashboard, ShoppingCart, Briefcase, FolderKanban, 
  Banknote, CheckSquare, Calculator, Warehouse, ArrowRight,
  Boxes, ShieldCheck, TrendingUp, Layers, ChevronRight,
  Truck, Factory, CalendarDays, ClipboardCheck, BarChart3,
  PieChart, FileText, Settings, Users, Package, Wrench,
  Cpu, Database, Sparkles, Receipt, DollarSign, Activity,
  Gauge, Archive, Inbox, Tag, ShieldAlert, Award
} from 'lucide-react';

// Comprehensive Lucide & ERP Icon Dictionary
export const ICON_MAP = {
  // Standard & Legacy ERP Aliases
  'dashboard': LayoutDashboard,
  'layout-dashboard': LayoutDashboard,
  'shopping-cart': ShoppingCart,
  'shop': ShoppingCart,
  'purchase': ShoppingCart,
  'procurement': ShoppingCart,
  'briefcase': Briefcase,
  'approval': Briefcase,
  'folders': FolderKanban,
  'folder': FolderKanban,
  'folder-kanban': FolderKanban,
  'report': FolderKanban,
  'reports': FolderKanban,
  'cash': Banknote,
  'finance': Banknote,
  'banknote': Banknote,
  'dollar': DollarSign,
  'receipt': Receipt,
  'calculator': Calculator,
  'calc': Calculator,
  'task': CheckSquare,
  'tasks': CheckSquare,
  'check-square': CheckSquare,
  'delivery': Truck,
  'truck': Truck,
  'wms': Warehouse,
  'warehouse': Warehouse,
  'production': Factory,
  'factory': Factory,
  'quality': ShieldCheck,
  'shield-check': ShieldCheck,
  'shield': ShieldCheck,
  'planning': CalendarDays,
  'calendar': CalendarDays,
  'calendar-days': CalendarDays,
  'sales': TrendingUp,
  'trending-up': TrendingUp,
  'package': Package,
  'packages': Package,
  'boxes': Boxes,
  'box': Boxes,
  'file-text': FileText,
  'document': FileText,
  'clipboard': ClipboardCheck,
  'clipboard-check': ClipboardCheck,
  'chart': BarChart3,
  'bar-chart': BarChart3,
  'bar-chart-3': BarChart3,
  'pie-chart': PieChart,
  'settings': Settings,
  'users': Users,
  'user': Users,
  'wrench': Wrench,
  'database': Database,
  'cpu': Cpu,
  'activity': Activity,
  'gauge': Gauge,
  'archive': Archive,
  'inbox': Inbox,
  'tag': Tag,
  'award': Award,
};

// Resolve Icon Component from icon name or menu title
export const resolveIconComponent = (iconName = '', menuName = '') => {
  const cleanIcon = (iconName || '').trim().toLowerCase().replace(/_/g, '-');
  if (ICON_MAP[cleanIcon]) {
    return ICON_MAP[cleanIcon];
  }

  // Fallback keyword matching on title
  const title = (menuName || '').toLowerCase();
  if (title.includes('procure') || title.includes('purchas')) return ShoppingCart;
  if (title.includes('approv')) return Briefcase;
  if (title.includes('report')) return FolderKanban;
  if (title.includes('finan') || title.includes('cash') || title.includes('bank')) return Banknote;
  if (title.includes('sale')) return TrendingUp;
  if (title.includes('ware') || title.includes('wms') || title.includes('pick')) return Warehouse;
  if (title.includes('deliv') || title.includes('ship')) return Truck;
  if (title.includes('qual') || title.includes('qc') || title.includes('qa')) return ShieldCheck;
  if (title.includes('prod') || title.includes('mfg') || title.includes('plant')) return Factory;
  if (title.includes('plan') || title.includes('sched')) return CalendarDays;
  if (title.includes('fa') || title.includes('asset') || title.includes('calc')) return Calculator;

  return LayoutDashboard;
};

// Get visual theme & styling based on module name & icon
export const getModuleTheme = (menuName = '', iconName = '') => {
  const name = menuName.toLowerCase();
  const icon = (iconName || '').toLowerCase();
  const IconComponent = resolveIconComponent(iconName, menuName);

  if (name.includes('procurement') || name.includes('purchase') || icon.includes('shop') || icon === 'purchase') {
    return {
      gradient: 'from-indigo-500 via-indigo-600 to-violet-600',
      lightBg: 'bg-indigo-50/90 text-indigo-600 border-indigo-200/80',
      darkBg: 'bg-indigo-950/60 text-indigo-400 border-indigo-500/30',
      accentColor: 'indigo',
      badgeBgLight: 'bg-indigo-100 text-indigo-700',
      badgeBgDark: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30',
      glow: 'group-hover:shadow-[0_12px_30px_rgba(99,102,241,0.25)]',
      borderGlow: 'hover:border-indigo-500/50',
      Icon: IconComponent,
      category: 'Procurement',
    };
  }

  if (name.includes('approval') || icon.includes('briefcase') || icon === 'approval') {
    return {
      gradient: 'from-amber-500 via-orange-500 to-rose-500',
      lightBg: 'bg-amber-50/90 text-amber-600 border-amber-200/80',
      darkBg: 'bg-amber-950/60 text-amber-400 border-amber-500/30',
      accentColor: 'amber',
      badgeBgLight: 'bg-amber-100 text-amber-800',
      badgeBgDark: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
      glow: 'group-hover:shadow-[0_12px_30px_rgba(245,158,11,0.25)]',
      borderGlow: 'hover:border-amber-500/50',
      Icon: IconComponent,
      category: 'Approvals',
      pulseBadge: true,
    };
  }

  if (name.includes('report') || icon.includes('folder') || icon === 'folders') {
    return {
      gradient: 'from-purple-500 via-violet-600 to-fuchsia-600',
      lightBg: 'bg-purple-50/90 text-purple-600 border-purple-200/80',
      darkBg: 'bg-purple-950/60 text-purple-400 border-purple-500/30',
      accentColor: 'purple',
      badgeBgLight: 'bg-purple-100 text-purple-700',
      badgeBgDark: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
      glow: 'group-hover:shadow-[0_12px_30px_rgba(168,85,247,0.25)]',
      borderGlow: 'hover:border-purple-500/50',
      Icon: IconComponent,
      category: 'Reports',
    };
  }

  if (name.includes('finance') || icon.includes('cash') || icon.includes('bank') || icon === 'finance') {
    return {
      gradient: 'from-emerald-500 via-teal-600 to-green-600',
      lightBg: 'bg-emerald-50/90 text-emerald-600 border-emerald-200/80',
      darkBg: 'bg-emerald-950/60 text-emerald-400 border-emerald-500/30',
      accentColor: 'emerald',
      badgeBgLight: 'bg-emerald-100 text-emerald-700',
      badgeBgDark: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
      glow: 'group-hover:shadow-[0_12px_30px_rgba(16,185,129,0.25)]',
      borderGlow: 'hover:border-emerald-500/50',
      Icon: IconComponent,
      category: 'Finance',
    };
  }

  if (name.includes('sales') || icon.includes('task') || icon === 'sales') {
    return {
      gradient: 'from-sky-500 via-blue-600 to-indigo-600',
      lightBg: 'bg-sky-50/90 text-sky-600 border-sky-200/80',
      darkBg: 'bg-sky-950/60 text-sky-400 border-sky-500/30',
      accentColor: 'sky',
      badgeBgLight: 'bg-sky-100 text-sky-700',
      badgeBgDark: 'bg-sky-500/20 text-sky-300 border-sky-500/30',
      glow: 'group-hover:shadow-[0_12px_30px_rgba(14,165,233,0.25)]',
      borderGlow: 'hover:border-sky-500/50',
      Icon: IconComponent,
      category: 'Sales',
    };
  }

  if (name.includes('warehouse') || name.includes('pick') || icon.includes('ware') || icon === 'wms') {
    return {
      gradient: 'from-cyan-500 via-teal-600 to-emerald-600',
      lightBg: 'bg-cyan-50/90 text-cyan-600 border-cyan-200/80',
      darkBg: 'bg-cyan-950/60 text-cyan-400 border-cyan-500/30',
      accentColor: 'cyan',
      badgeBgLight: 'bg-cyan-100 text-cyan-700',
      badgeBgDark: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
      glow: 'group-hover:shadow-[0_12px_30px_rgba(6,182,212,0.25)]',
      borderGlow: 'hover:border-cyan-500/50',
      Icon: IconComponent,
      category: 'Warehouse',
    };
  }

  if (name.includes('fa') || name.includes('fixed') || icon.includes('calc') || icon === 'calculator') {
    return {
      gradient: 'from-rose-500 via-pink-600 to-rose-700',
      lightBg: 'bg-rose-50/90 text-rose-600 border-rose-200/80',
      darkBg: 'bg-rose-950/60 text-rose-400 border-rose-500/30',
      accentColor: 'rose',
      badgeBgLight: 'bg-rose-100 text-rose-700',
      badgeBgDark: 'bg-rose-500/20 text-rose-300 border-rose-500/30',
      glow: 'group-hover:shadow-[0_12px_30px_rgba(244,63,94,0.25)]',
      borderGlow: 'hover:border-rose-500/50',
      Icon: IconComponent,
      category: 'Fixed Assets',
    };
  }

  if (name.includes('production') || icon.includes('production') || icon === 'factory') {
    return {
      gradient: 'from-amber-600 via-orange-600 to-yellow-600',
      lightBg: 'bg-amber-50/90 text-amber-700 border-amber-200/80',
      darkBg: 'bg-amber-950/60 text-amber-400 border-amber-500/30',
      accentColor: 'amber',
      badgeBgLight: 'bg-amber-100 text-amber-800',
      badgeBgDark: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
      glow: 'group-hover:shadow-[0_12px_30px_rgba(217,119,6,0.25)]',
      borderGlow: 'hover:border-amber-500/50',
      Icon: IconComponent,
      category: 'Production',
    };
  }

  if (name.includes('quality') || icon.includes('quality') || icon === 'shield-check') {
    return {
      gradient: 'from-teal-500 via-emerald-600 to-cyan-600',
      lightBg: 'bg-teal-50/90 text-teal-600 border-teal-200/80',
      darkBg: 'bg-teal-950/60 text-teal-400 border-teal-500/30',
      accentColor: 'teal',
      badgeBgLight: 'bg-teal-100 text-teal-700',
      badgeBgDark: 'bg-teal-500/20 text-teal-300 border-teal-500/30',
      glow: 'group-hover:shadow-[0_12px_30px_rgba(20,184,166,0.25)]',
      borderGlow: 'hover:border-teal-500/50',
      Icon: IconComponent,
      category: 'Quality',
    };
  }

  if (name.includes('planning') || icon.includes('planning') || icon === 'calendar') {
    return {
      gradient: 'from-blue-600 via-indigo-600 to-sky-600',
      lightBg: 'bg-blue-50/90 text-blue-600 border-blue-200/80',
      darkBg: 'bg-blue-950/60 text-blue-400 border-blue-500/30',
      accentColor: 'blue',
      badgeBgLight: 'bg-blue-100 text-blue-700',
      badgeBgDark: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
      glow: 'group-hover:shadow-[0_12px_30px_rgba(37,99,235,0.25)]',
      borderGlow: 'hover:border-blue-500/50',
      Icon: IconComponent,
      category: 'Planning',
    };
  }

  if (name.includes('delivery') || icon.includes('delivery') || icon === 'truck') {
    return {
      gradient: 'from-orange-500 via-amber-600 to-yellow-500',
      lightBg: 'bg-orange-50/90 text-orange-600 border-orange-200/80',
      darkBg: 'bg-orange-950/60 text-orange-400 border-orange-500/30',
      accentColor: 'orange',
      badgeBgLight: 'bg-orange-100 text-orange-700',
      badgeBgDark: 'bg-orange-500/20 text-orange-300 border-orange-500/30',
      glow: 'group-hover:shadow-[0_12px_30px_rgba(249,115,22,0.25)]',
      borderGlow: 'hover:border-orange-500/50',
      Icon: IconComponent,
      category: 'Delivery',
    };
  }

  // Default: Dashboard / Operational Module
  return {
    gradient: 'from-blue-500 via-indigo-600 to-cyan-500',
    lightBg: 'bg-blue-50/90 text-blue-600 border-blue-200/80',
    darkBg: 'bg-blue-950/60 text-blue-400 border-blue-500/30',
    accentColor: 'blue',
    badgeBgLight: 'bg-blue-100 text-blue-700',
    badgeBgDark: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
    glow: 'group-hover:shadow-[0_12px_30px_rgba(59,130,246,0.25)]',
    borderGlow: 'hover:border-blue-500/50',
    Icon: IconComponent,
    category: 'Dashboard',
  };
};

export default function ModuleCard({ menu, isDark, onOpen, viewMode = 'grid' }) {
  const theme = getModuleTheme(menu.name, menu.icon || '');
  const IconComponent = theme.Icon;

  // Render Compact List Item Mode
  if (viewMode === 'list') {
    return (
      <motion.div
        layout
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96 }}
        transition={{ duration: 0.2 }}
        whileHover={{ x: 3, transition: { duration: 0.15 } }}
        whileTap={{ scale: 0.985 }}
        onClick={() => onOpen(menu)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onOpen(menu); }}
        className={`group relative overflow-hidden rounded-2xl border p-3.5 sm:p-4 transition-colors cursor-pointer flex items-center justify-between gap-3 ${
          isDark
            ? `bg-slate-900/80 border-slate-800/80 ${theme.borderGlow} hover:bg-slate-850 hover:shadow-lg`
            : `bg-white border-slate-200/90 ${theme.borderGlow} hover:bg-slate-50/80 hover:shadow-md`
        }`}
      >
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          {/* Compact Icon */}
          <div
            className={`w-11 h-11 flex-shrink-0 rounded-xl border flex items-center justify-center transition-transform duration-200 group-hover:scale-105 ${
              isDark ? theme.darkBg : theme.lightBg
            }`}
          >
            <IconComponent className="w-5 h-5" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h4 className={`text-sm sm:text-base font-bold tracking-tight truncate ${
                isDark ? 'text-white group-hover:text-cyan-400' : 'text-slate-900 group-hover:text-indigo-600'
              } transition-colors`}>
                {menu.name}
              </h4>
              {theme.pulseBadge && (
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500" />
                </span>
              )}
            </div>
            {menu.description && (
              <p className={`text-xs truncate ${isDark ? 'text-slate-400' : 'text-slate-500'} mt-0.5`}>
                {menu.description}
              </p>
            )}
          </div>
        </div>

        {/* Right Info: Sub-items & Action */}
        <div className="flex items-center gap-2 flex-shrink-0">
          {menu.sub_items_count > 0 && (
            <span
              className={`hidden sm:inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-mono font-semibold border ${
                isDark ? theme.badgeBgDark : theme.badgeBgLight
              }`}
            >
              <Layers className="w-3 h-3 opacity-70" />
              {menu.sub_items_count} items
            </span>
          )}
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center border transition-all duration-200 group-hover:translate-x-0.5 ${
              isDark
                ? 'bg-slate-800/80 border-slate-700/60 text-slate-300 group-hover:bg-cyan-500/20 group-hover:text-cyan-300 group-hover:border-cyan-500/40'
                : 'bg-slate-100 border-slate-200 text-slate-600 group-hover:bg-indigo-50 group-hover:text-indigo-600 group-hover:border-indigo-200'
            }`}
          >
            <ChevronRight className="w-4 h-4" />
          </div>
        </div>
      </motion.div>
    );
  }

  // Render Modern App Launcher Grid Mode (Bento Style with Motion Physics)
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 15, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.92 }}
      transition={{ duration: 0.28, ease: 'easeOut' }}
      whileHover={{ y: -6, transition: { duration: 0.2, ease: 'easeOut' } }}
      whileTap={{ scale: 0.975 }}
      onClick={() => onOpen(menu)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onOpen(menu); }}
      className={`group relative overflow-hidden rounded-3xl border p-5 sm:p-6 transition-colors cursor-pointer flex flex-col justify-between ${
        isDark
          ? `bg-slate-900/80 border-slate-800/80 ${theme.borderGlow} hover:shadow-[0_16px_36px_rgba(8,11,20,0.85)]`
          : `bg-white border-slate-200/90 ${theme.borderGlow} hover:shadow-xl hover:shadow-slate-200/60`
      }`}
    >
      {/* Dynamic Ambient Background Glow */}
      <div
        className={`absolute -right-6 -top-6 w-36 h-36 rounded-full bg-gradient-to-br ${theme.gradient} opacity-0 group-hover:opacity-20 blur-2xl transition-all duration-500 pointer-events-none group-hover:scale-125`}
      />

      {/* Top Section: Icon & Badges */}
      <div>
        <div className="flex items-start justify-between gap-3 mb-4">
          {/* Glass Icon Squircle */}
          <div
            className={`relative flex h-13 w-13 sm:h-14 sm:w-14 flex-shrink-0 items-center justify-center rounded-2xl border transition-all duration-300 group-hover:scale-105 shadow-sm ${
              isDark ? theme.darkBg : theme.lightBg
            }`}
          >
            <IconComponent className="w-6 h-6 sm:w-7 sm:h-7 transition-transform duration-300 group-hover:rotate-3" />
            {theme.pulseBadge && (
              <span className="absolute -top-1 -right-1 flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-500 border-2 border-slate-900" />
              </span>
            )}
          </div>

          {/* Sub-items Counter Badge */}
          {menu.sub_items_count > 0 && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-mono font-semibold border transition-transform duration-200 group-hover:scale-105 ${
                isDark ? theme.badgeBgDark : theme.badgeBgLight
              }`}
            >
              <Layers className="w-3 h-3 opacity-70" />
              <span>{menu.sub_items_count} submenus</span>
            </span>
          )}
        </div>

        {/* Title & Description */}
        <div className="space-y-1.5">
          <h4
            className={`text-base sm:text-lg font-bold tracking-tight line-clamp-1 transition-colors ${
              isDark ? 'text-white group-hover:text-cyan-400' : 'text-slate-900 group-hover:text-indigo-600'
            }`}
          >
            {menu.name}
          </h4>
          <p
            className={`text-xs leading-relaxed line-clamp-2 ${
              isDark ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            {menu.description || 'Access authorized business transactions and reporting interfaces.'}
          </p>
        </div>
      </div>

      {/* Bottom Footer: Direct Launch Bar */}
      <div
        className={`mt-5 pt-3.5 border-t flex items-center justify-between text-xs font-mono font-semibold transition-colors ${
          isDark
            ? 'border-slate-800/80 text-slate-400 group-hover:text-cyan-400'
            : 'border-slate-100 text-slate-500 group-hover:text-indigo-600'
        }`}
      >
        <span className="text-[11px] uppercase tracking-wider opacity-80 group-hover:opacity-100">
          Open Module
        </span>
        <div
          className={`flex items-center justify-center w-6 h-6 rounded-lg transition-transform duration-300 group-hover:translate-x-1 ${
            isDark
              ? 'bg-slate-800/80 text-cyan-400'
              : 'bg-indigo-50 text-indigo-600'
          }`}
        >
          <ArrowRight className="w-3.5 h-3.5" />
        </div>
      </div>
    </motion.div>
  );
}
