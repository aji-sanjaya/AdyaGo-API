import React from 'react';
import { 
  LayoutDashboard, ShoppingCart, ShoppingBag, Briefcase, FolderKanban, 
  Banknote, CheckSquare, Calculator, Warehouse, ArrowRight,
  Boxes, ShieldCheck, TrendingUp, TrendingDown, Layers, ChevronRight,
  Truck, Factory, CalendarDays, Calendar, ClipboardCheck, ClipboardList,
  BarChart3, BarChart, PieChart, LineChart, FileText, Settings, Users,
  User, UserCheck, UserPlus, Package, PackageCheck, PackagePlus,
  PackageSearch, Wrench, Cpu, Database, Sparkles, Receipt, DollarSign,
  Coins, CreditCard, Wallet, Activity, Gauge, Archive, Inbox, Tag,
  ShieldAlert, Shield, Award, FileSpreadsheet, ScanBarcode, QrCode,
  Sliders, SlidersHorizontal, History, MessageSquare, Lock, Key,
  Globe, Search, RefreshCw, Send, HelpCircle, HardHat, Cog,
  Hammer, Flame, Workflow, Zap, Scale, Container, Ship, Plane,
  MapPin, Navigation, CheckCircle2, AlertTriangle, BadgeCheck,
  FileCheck, Clock, Timer, Handshake, Landmark, Printer, Download,
  Upload, Filter, Folder, FolderOpen, Mail, Phone, ExternalLink,
  ReceiptText, CircleDollarSign
} from 'lucide-react';

/**
 * Master Icon Dictionary mapping database strings to Lucide icon components.
 * Normalized to lowercase alphanumeric with hyphen (-).
 */
export const ICON_MAP = {
  // 1. Dashboards & Analytics
  'dashboard': LayoutDashboard,
  'layout-dashboard': LayoutDashboard,
  'chart': BarChart3,
  'bar-chart': BarChart3,
  'bar-chart-3': BarChart3,
  'pie-chart': PieChart,
  'line-chart': LineChart,
  'trending-up': TrendingUp,
  'trending-down': TrendingDown,
  'activity': Activity,
  'gauge': Gauge,

  // 2. Procurement & Purchasing
  'shopping-cart': ShoppingCart,
  'shop': ShoppingCart,
  'purchase': ShoppingCart,
  'procurement': ShoppingCart,
  'shopping-bag': ShoppingBag,
  'package': Package,
  'packages': Package,
  'package-check': PackageCheck,
  'package-plus': PackagePlus,
  'package-search': PackageSearch,
  'boxes': Boxes,
  'box': Boxes,
  'tag': Tag,
  'receipt': Receipt,
  'receipt-text': ReceiptText,
  'inbox': Inbox,
  'scale': Scale,

  // 3. Warehouse, Logistics & Supply Chain
  'warehouse': Warehouse,
  'wms': Warehouse,
  'delivery': Truck,
  'truck': Truck,
  'container': Container,
  'archive': Archive,
  'barcode': ScanBarcode,
  'scan-barcode': ScanBarcode,
  'qr-code': QrCode,
  'ship': Ship,
  'plane': Plane,
  'map-pin': MapPin,
  'navigation': Navigation,

  // 4. Approvals, Documents & Compliance
  'briefcase': Briefcase,
  'approval': Briefcase,
  'clipboard': ClipboardCheck,
  'clipboard-check': ClipboardCheck,
  'clipboard-list': ClipboardList,
  'quality': ShieldCheck,
  'shield-check': ShieldCheck,
  'shield': Shield,
  'shield-alert': ShieldAlert,
  'award': Award,
  'badge-check': BadgeCheck,
  'file-check': FileCheck,
  'file-text': FileText,
  'document': FileText,
  'file-spreadsheet': FileSpreadsheet,
  'history': History,
  'clock': Clock,
  'timer': Timer,
  'check-circle': CheckCircle2,
  'alert-triangle': AlertTriangle,

  // 5. Sales & Customer Relations
  'sales': TrendingUp,
  'task': CheckSquare,
  'tasks': CheckSquare,
  'check-square': CheckSquare,
  'users': Users,
  'user': User,
  'user-check': UserCheck,
  'user-plus': UserPlus,
  'handshake': Handshake,
  'mail': Mail,
  'phone': Phone,

  // 6. Finance & Accounting
  'finance': Banknote,
  'cash': Banknote,
  'banknote': Banknote,
  'dollar': DollarSign,
  'dollar-sign': DollarSign,
  'circle-dollar': CircleDollarSign,
  'coins': Coins,
  'credit-card': CreditCard,
  'wallet': Wallet,
  'calculator': Calculator,
  'calc': Calculator,
  'landmark': Landmark,

  // 7. Manufacturing, Engineering & Maintenance
  'production': Factory,
  'factory': Factory,
  'wrench': Wrench,
  'hammer': Hammer,
  'hardhat': HardHat,
  'hard-hat': HardHat,
  'cog': Cog,
  'cpu': Cpu,
  'workflow': Workflow,
  'flame': Flame,
  'zap': Zap,

  // 8. Planning, Schedule & Master Data
  'planning': CalendarDays,
  'calendar': Calendar,
  'calendar-days': CalendarDays,
  'database': Database,
  'settings': Settings,
  'sliders': Sliders,
  'sliders-horizontal': SlidersHorizontal,
  'filter': Filter,
  'layers': Layers,
  'lock': Lock,
  'key': Key,
  'globe': Globe,
  'search': Search,
  'refresh-cw': RefreshCw,
  'send': Send,
  'message-square': MessageSquare,
  'help-circle': HelpCircle,
  'printer': Printer,
  'download': Download,
  'upload': Upload,
  'external-link': ExternalLink,
  'sparkles': Sparkles,

  // 9. Folders & Reports
  'folders': FolderKanban,
  'folder': Folder,
  'folder-open': FolderOpen,
  'folder-kanban': FolderKanban,
  'report': FolderKanban,
  'reports': FolderKanban,
};

/**
 * Dynamically resolves a Lucide icon component.
 * Fallback priority:
 * 1. Exact match in ICON_MAP (with sanitized lowercase/hyphen)
 * 2. Keyword heuristic on menu title
 * 3. Default LayoutDashboard icon
 */
export function resolveIconComponent(iconName = '', menuName = '') {
  const cleanIcon = (iconName || '').trim().toLowerCase().replace(/_/g, '-');
  if (ICON_MAP[cleanIcon]) {
    return ICON_MAP[cleanIcon];
  }

  // Keyword heuristic fallback based on title
  const title = (menuName || '').toLowerCase();
  if (title.includes('procure') || title.includes('purchas') || title.includes('pr') || title.includes('po')) return ShoppingCart;
  if (title.includes('approv')) return Briefcase;
  if (title.includes('report')) return FolderKanban;
  if (title.includes('finan') || title.includes('cash') || title.includes('bank') || title.includes('invoice')) return Banknote;
  if (title.includes('sale') || title.includes('cust')) return TrendingUp;
  if (title.includes('ware') || title.includes('wms') || title.includes('stock') || title.includes('invent')) return Warehouse;
  if (title.includes('deliv') || title.includes('ship') || title.includes('truck')) return Truck;
  if (title.includes('qual') || title.includes('qc') || title.includes('qa')) return ShieldCheck;
  if (title.includes('prod') || title.includes('mfg') || title.includes('work order')) return Factory;
  if (title.includes('plan') || title.includes('sched') || title.includes('cal')) return CalendarDays;
  if (title.includes('fa') || title.includes('asset') || title.includes('calc')) return Calculator;
  if (title.includes('user') || title.includes('role') || title.includes('employee')) return Users;
  if (title.includes('setting') || title.includes('config')) return Settings;

  return LayoutDashboard;
}

/**
 * Returns an icon element (JSX) with given classes.
 */
export function renderMenuIcon(iconName = '', menuName = '', className = 'w-4 h-4') {
  const IconComponent = resolveIconComponent(iconName, menuName);
  return React.createElement(IconComponent, { className });
}
