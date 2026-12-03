import React from 'react';
import * as LucideIcons from 'lucide-react';

const NON_ICON_EXPORTS = new Set([
  'default',
  '__esModule',
  'icons',
  'Icon',
  'createLucideIcon',
]);

function isValidLucideComponent(comp) {
  return (
    typeof comp === 'function' ||
    (typeof comp === 'object' && comp !== null && typeof comp.render === 'function')
  );
}

/**
 * Dynamic lookup index of all official Lucide icons and aliases bundled in `lucide-react`.
 * Keys are normalized to lowercase alphanumeric (e.g., "botmessagesquare", "barchart3").
 */
export const LUCIDE_ICON_LOOKUP = (() => {
  const map = Object.create(null);
  for (const [exportName, comp] of Object.entries(LucideIcons)) {
    if (NON_ICON_EXPORTS.has(exportName)) continue;
    if (exportName.startsWith('Lucide') || exportName.endsWith('Icon')) continue;
    if (!isValidLucideComponent(comp)) continue;
    map[exportName.toLowerCase()] = comp;
  }
  return map;
})();

/**
 * Custom domain aliases preserved for backward compatibility with existing iDempiere records.
 * Official Lucide icon names from https://lucide.dev/icons/ are resolved first via LUCIDE_ICON_LOOKUP.
 */
export const LEGACY_ICON_ALIASES = {
  dashboard: LucideIcons.LayoutDashboard,
  chart: LucideIcons.BarChart3,
  shop: LucideIcons.ShoppingCart,
  purchase: LucideIcons.ShoppingCart,
  procurement: LucideIcons.ShoppingCart,
  packages: LucideIcons.Package,
  wms: LucideIcons.Warehouse,
  delivery: LucideIcons.Truck,
  approval: LucideIcons.Briefcase,
  quality: LucideIcons.ShieldCheck,
  document: LucideIcons.FileText,
  sales: LucideIcons.TrendingUp,
  task: LucideIcons.CheckSquare,
  tasks: LucideIcons.CheckSquare,
  finance: LucideIcons.Banknote,
  cash: LucideIcons.Banknote,
  dollar: LucideIcons.DollarSign,
  'circle-dollar': LucideIcons.CircleDollarSign,
  calc: LucideIcons.Calculator,
  production: LucideIcons.Factory,
  planning: LucideIcons.CalendarDays,
  report: LucideIcons.FolderKanban,
  reports: LucideIcons.FolderKanban,
};

// Re-export for API backward compatibility.
export const ICON_MAP = LEGACY_ICON_ALIASES;

/**
 * Normalizes any Lucide icon value copied from https://lucide.dev/icons/ or database records.
 * Supports kebab-case ("bot-message-square"), PascalCase ("BotMessageSquare"),
 * JSX ("<Bot className=\"w-4 h-4\" />"), full lucide.dev URLs, and "lucide:" prefixes.
 */
function normalizeIconInput(raw = '') {
  let str = String(raw ?? '').trim();
  if (!str) {
    return { clean: '', compact: '' };
  }

  // Strip full https://lucide.dev/icons/... URLs along with query/hash/trailing slashes.
  if (/^https?:\/\/(?:www\.)?lucide\.dev\/icons\/?/i.test(str)) {
    str = str.replace(/^https?:\/\/(?:www\.)?lucide\.dev\/icons\/?/i, '');
    str = str.split(/[?#]/)[0].replace(/\/+$/, '').trim();
  }

  if (!str) {
    return { clean: '', compact: '' };
  }

  // Extract component name from JSX snippets like "<BotMessageSquare />" or "<Bot className='w-4 h-4' />".
  const jsxMatch = str.match(/^<\s*([A-Za-z][A-Za-z0-9_-]*)(?:\s+[\s\S]*?)?\/?>$/);
  if (jsxMatch) {
    str = jsxMatch[1];
  }

  // Strip optional "lucide:", "lucide-", "lucide_", or "lucide " prefixes.
  str = str.replace(/^lucide[:\-_\s]+/i, '').trim();

  const clean = str.toLowerCase().replace(/[\s_]+/g, '-');
  const compact = clean.replace(/[^a-z0-9]/g, '');

  return { clean, compact };
}

/**
 * Resolves an icon string directly against all official Lucide React icon components.
 */
function lookupLucideIcon(raw = '') {
  const { compact } = normalizeIconInput(raw);
  if (!compact) return null;

  if (LUCIDE_ICON_LOOKUP[compact]) {
    return LUCIDE_ICON_LOOKUP[compact];
  }

  const withoutPrefix = compact.replace(/^lucide/, '');
  if (withoutPrefix && LUCIDE_ICON_LOOKUP[withoutPrefix]) {
    return LUCIDE_ICON_LOOKUP[withoutPrefix];
  }

  const withoutSuffix = compact.replace(/icon$/, '');
  if (withoutSuffix && LUCIDE_ICON_LOOKUP[withoutSuffix]) {
    return LUCIDE_ICON_LOOKUP[withoutSuffix];
  }

  const withoutBoth = withoutPrefix.replace(/icon$/, '');
  if (withoutBoth && LUCIDE_ICON_LOOKUP[withoutBoth]) {
    return LUCIDE_ICON_LOOKUP[withoutBoth];
  }

  return null;
}

/**
 * Returns true if the given value matches any bundled official Lucide icon.
 */
export function hasLucideIcon(iconName = '') {
  return Boolean(lookupLucideIcon(iconName));
}

/**
 * Dynamically resolves a Lucide icon component.
 * Fallback priority:
 * 1. Direct official Lucide icon from https://lucide.dev/icons/ (all bundled icons & aliases)
 * 2. Legacy custom ERP domain aliases (LEGACY_ICON_ALIASES)
 * 3. Keyword heuristic on menu title
 * 4. Default LayoutDashboard icon
 */
export function resolveIconComponent(iconName = '', menuName = '') {
  const directLucide = lookupLucideIcon(iconName);
  if (directLucide) {
    return directLucide;
  }

  const { clean, compact } = normalizeIconInput(iconName);
  if (LEGACY_ICON_ALIASES[clean]) {
    return LEGACY_ICON_ALIASES[clean];
  }
  if (LEGACY_ICON_ALIASES[compact]) {
    return LEGACY_ICON_ALIASES[compact];
  }

  // Keyword heuristic fallback based on title
  const title = (menuName || '').toLowerCase();
  if (title.includes('procure') || title.includes('purchas') || title.includes('pr') || title.includes('po')) return LucideIcons.ShoppingCart;
  if (title.includes('approv')) return LucideIcons.Briefcase;
  if (title.includes('report')) return LucideIcons.FolderKanban;
  if (title.includes('finan') || title.includes('cash') || title.includes('bank') || title.includes('invoice')) return LucideIcons.Banknote;
  if (title.includes('sale') || title.includes('cust')) return LucideIcons.TrendingUp;
  if (title.includes('ware') || title.includes('wms') || title.includes('stock') || title.includes('invent')) return LucideIcons.Warehouse;
  if (title.includes('deliv') || title.includes('ship') || title.includes('truck')) return LucideIcons.Truck;
  if (title.includes('qual') || title.includes('qc') || title.includes('qa')) return LucideIcons.ShieldCheck;
  if (title.includes('prod') || title.includes('mfg') || title.includes('work order')) return LucideIcons.Factory;
  if (title.includes('plan') || title.includes('sched') || title.includes('cal')) return LucideIcons.CalendarDays;
  if (title.includes('fa') || title.includes('asset') || title.includes('calc')) return LucideIcons.Calculator;
  if (title.includes('user') || title.includes('role') || title.includes('employee')) return LucideIcons.Users;
  if (title.includes('setting') || title.includes('config')) return LucideIcons.Settings;
  if (
    title.includes('conversation') ||
    title.includes('assistant') ||
    /\bai\b/.test(title) ||
    /\bbot\b/.test(title)
  ) {
    return LucideIcons.Bot;
  }

  return LucideIcons.LayoutDashboard;
}

/**
 * Returns an icon element (JSX) with given classes.
 */
export function renderMenuIcon(iconName = '', menuName = '', className = 'w-4 h-4') {
  const IconComponent = resolveIconComponent(iconName, menuName);
  return React.createElement(IconComponent, { className });
}
