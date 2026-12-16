import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import ThemeToggle from '../../components/ThemeToggle';
import { authApi } from '../../api/auth';
import { requisitionApi } from '../../api/requisition';
import { notificationApi } from '../../api/notification';
import { dashboardApi } from '../../api/dashboard';
import { resolveIconComponent } from '../../utils/iconResolver';
import HomeSkeleton from './components/HomeSkeleton';
import {
  Search,
  Bell,
  HelpCircle,
  ChevronDown,
  ChevronRight,
  ArrowRight,
  LayoutGrid,
  Clock,
  Megaphone,
  ClipboardList,
  CheckCircle2,
  FileText,
  Settings,
  RefreshCw,
  LogOut,
  Building2,
  Shield,
  Network,
  Warehouse,
  ShoppingCart,
  SearchX,
  Sparkles,
  X,
} from 'lucide-react';

// Rich per-card themes for horizontal Main Menu tiles (light & dark mode)
const MENU_CARD_THEMES = [
  {
    iconTile: 'from-sky-500 to-blue-600 shadow-blue-500/30',
    glowLight: 'from-blue-500/0 via-blue-500/5 to-sky-400/20',
    glowDark: 'from-sky-500/0 via-blue-600/10 to-sky-400/30',
    hoverBorderLight: 'hover:border-blue-300',
    hoverBorderDark: 'hover:border-sky-400/50',
  },
  {
    iconTile: 'from-indigo-500 to-violet-600 shadow-violet-500/30',
    glowLight: 'from-violet-500/0 via-violet-500/5 to-indigo-400/20',
    glowDark: 'from-violet-500/0 via-indigo-600/10 to-violet-400/30',
    hoverBorderLight: 'hover:border-violet-300',
    hoverBorderDark: 'hover:border-violet-400/50',
  },
  {
    iconTile: 'from-cyan-500 to-teal-600 shadow-cyan-500/30',
    glowLight: 'from-cyan-500/0 via-cyan-500/5 to-teal-400/20',
    glowDark: 'from-cyan-500/0 via-teal-600/10 to-cyan-400/30',
    hoverBorderLight: 'hover:border-cyan-300',
    hoverBorderDark: 'hover:border-cyan-400/50',
  },
  {
    iconTile: 'from-purple-500 to-fuchsia-600 shadow-purple-500/30',
    glowLight: 'from-purple-500/0 via-purple-500/5 to-fuchsia-400/20',
    glowDark: 'from-purple-500/0 via-fuchsia-600/10 to-purple-400/30',
    hoverBorderLight: 'hover:border-purple-300',
    hoverBorderDark: 'hover:border-purple-400/50',
  },
  {
    iconTile: 'from-teal-500 to-emerald-600 shadow-teal-500/30',
    glowLight: 'from-teal-500/0 via-teal-500/5 to-emerald-400/20',
    glowDark: 'from-teal-500/0 via-emerald-600/10 to-teal-400/30',
    hoverBorderLight: 'hover:border-teal-300',
    hoverBorderDark: 'hover:border-teal-400/50',
  },
  {
    iconTile: 'from-blue-600 to-indigo-600 shadow-blue-600/30',
    glowLight: 'from-blue-500/0 via-indigo-500/5 to-blue-400/20',
    glowDark: 'from-blue-500/0 via-indigo-600/10 to-blue-400/30',
    hoverBorderLight: 'hover:border-blue-300',
    hoverBorderDark: 'hover:border-blue-400/50',
  },
  {
    iconTile: 'from-violet-600 to-purple-600 shadow-violet-600/30',
    glowLight: 'from-violet-500/0 via-purple-500/5 to-violet-400/20',
    glowDark: 'from-violet-500/0 via-purple-600/10 to-violet-400/30',
    hoverBorderLight: 'hover:border-violet-300',
    hoverBorderDark: 'hover:border-violet-400/50',
  },
  {
    iconTile: 'from-emerald-500 to-cyan-600 shadow-emerald-500/30',
    glowLight: 'from-emerald-500/0 via-cyan-500/5 to-teal-400/20',
    glowDark: 'from-emerald-500/0 via-cyan-600/10 to-teal-400/30',
    hoverBorderLight: 'hover:border-emerald-300',
    hoverBorderDark: 'hover:border-emerald-400/50',
  },
];

const ANNOUNCEMENTS = [
  {
    id: 1,
    title: 'System Update – AdyaGo',
    body: 'Planned maintenance on Sat, Dec 12, 2026 (20:00 – 23:00 WIB). Some services will be temporarily unavailable.',
    tag: 'Maintenance',
    icon: Settings,
  },
  {
    id: 2,
    title: 'AI Marketing Office is Live',
    body: 'Monitor Customer PO inbox triggers and collaborate with AI employees directly from the AdyaGo portal.',
    tag: 'New Feature',
    icon: Sparkles,
  },
  {
    id: 3,
    title: 'Standard iDempiere Approval Workflow',
    body: 'Purchase Requisition and Purchase Order approvals now sync natively with iDempiere workflow signatures and QR verification.',
    tag: 'Workflow',
    icon: CheckCircle2,
  },
];

function formatRelativeTime(dateInput) {
  if (!dateInput) return 'Recently';
  const dt = new Date(dateInput);
  if (Number.isNaN(dt.getTime())) return 'Recently';
  const diffSec = Math.max(0, Math.floor((Date.now() - dt.getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} minute${diffMin === 1 ? '' : 's'} ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hour${diffHr === 1 ? '' : 's'} ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay} day${diffDay === 1 ? '' : 's'} ago`;
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function mapDocStatusLabel(status) {
  switch ((status || '').toUpperCase()) {
    case 'CO':
      return 'Completed';
    case 'CL':
      return 'Closed';
    case 'IP':
      return 'Waiting Approval';
    case 'DR':
      return 'Draft';
    case 'IN':
      return 'Invalid';
    case 'VO':
    case 'RE':
      return 'Voided';
    default:
      return status || 'Submitted';
  }
}

export default function HomePage() {
  const navigate = useNavigate();
  const { session, logout, prepareSwitchRole } = useAuth();
  const { isDark } = useTheme();

  const [menus, setMenus] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // KPI & Recent Activities state
  const [kpiCounts, setKpiCounts] = useState({
    myRequest: 0,
    waitingApproval: 0,
    inProgress: 0,
    completed: 0,
  });
  const [recentActivities, setRecentActivities] = useState([]);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);

  // UI interactive state
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllApps, setShowAllApps] = useState(false);
  const [announcementIdx, setAnnouncementIdx] = useState(0);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [contextInfoOpen, setContextInfoOpen] = useState(false);

  const searchInputRef = useRef(null);
  const profileDropdownRef = useRef(null);
  const contextDropdownRef = useRef(null);

  const roleId = session?.roleId || session?.role_id;
  const clientId = session?.clientId || session?.client_id;
  const orgId = session?.orgId || session?.org_id;
  const user = session?.user;
  const context = session?.contextDetails;

  // Ctrl+K / Cmd+K shortcut for search bar
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Close dropdowns on outside click
  useEffect(() => {
    const onClickOutside = (e) => {
      if (profileDropdownRef.current && !profileDropdownRef.current.contains(e.target)) {
        setProfileMenuOpen(false);
      }
      if (contextDropdownRef.current && !contextDropdownRef.current.contains(e.target)) {
        setContextInfoOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  // Auto-cycle announcements every 7 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      setAnnouncementIdx((prev) => (prev + 1) % ANNOUNCEMENTS.length);
    }, 7000);
    return () => clearInterval(timer);
  }, []);

  // Fetch authorized root menus from ADW_Web_Portal_Menus
  useEffect(() => {
    if (!roleId) return;
    let isMounted = true;
    setLoading(true);
    setError(null);
    const startTime = Date.now();

    authApi
      .getWelcomeMenus(roleId)
      .then((res) => {
        if (!isMounted) return;
        setMenus(Array.isArray(res.data) ? res.data : []);
      })
      .catch((err) => {
        if (!isMounted) return;
        console.error('Failed to load welcome menus:', err);
        setError('Failed to load main menu modules. Please check database connectivity or role authorization.');
      })
      .finally(() => {
        if (!isMounted) return;
        const remaining = Math.max(0, 300 - (Date.now() - startTime));
        setTimeout(() => {
          if (isMounted) setLoading(false);
        }, remaining);
      });

    return () => {
      isMounted = false;
    };
  }, [roleId]);

  // Fetch KPI counts & top 3 Recent Activities
  useEffect(() => {
    let isMounted = true;
    const reqParams = {
      limit: 50,
      ...(clientId ? { client_id: clientId } : {}),
      ...(orgId && Number(orgId) > 0 ? { org_id: orgId } : {}),
    };
    const notifParams = {
      ...(clientId ? { client_id: clientId } : {}),
      ...(user?.id ? { user_id: user.id } : {}),
      ...(user?.username ? { username: user.username } : {}),
    };

    Promise.allSettled([
      requisitionApi.getRequisitions(reqParams),
      notificationApi.getNotifications(notifParams),
    ]).then(([reqRes, notifRes]) => {
      if (!isMounted) return;

      let reqList = [];
      if (reqRes.status === 'fulfilled') {
        const raw = reqRes.value;
        reqList = Array.isArray(raw) ? raw : raw?.data || raw?.records || raw?.requisitions || [];
      }

      let notifList = [];
      if (notifRes.status === 'fulfilled') {
        const raw = notifRes.value;
        notifList = Array.isArray(raw) ? raw : raw?.data || raw?.notifications || [];
      }

      const waiting = reqList.filter((r) => (r.docstatus || r.doc_status || '').toUpperCase() === 'IP').length;
      const inProgress = reqList.filter((r) => {
        const st = (r.docstatus || r.doc_status || '').toUpperCase();
        return st === 'DR' || st === 'IP';
      }).length;
      const completed = reqList.filter((r) => {
        const st = (r.docstatus || r.doc_status || '').toUpperCase();
        return st === 'CO' || st === 'CL';
      }).length;

      setKpiCounts({
        myRequest: reqList.length,
        waitingApproval: waiting,
        inProgress,
        completed,
      });

      setUnreadNotifCount(notifList.length);
    });

    return () => {
      isMounted = false;
    };
  }, [clientId, orgId, user?.id, user?.username]);

  // Fetch top 3 newest Recent Activities from AD_ChangeLog for logged-in user
  useEffect(() => {
    let isMounted = true;
    const uid = user?.id || session?.userId || session?.user_id;
    dashboardApi
      .getRecentActivities(uid ? { user_id: uid } : {})
      .then((actRes) => {
        if (!isMounted) return;
        const logs = actRes?.data || [];
        const tablePathMap = {
          M_Requisition: '/requisitions',
          M_RequisitionLine: '/requisitions',
          C_Order: '/purchase-orders',
          C_OrderLine: '/purchase-orders',
          M_InOut: '/material-receipts',
          M_InOutLine: '/material-receipts',
          C_Invoice: '/ap-invoice',
          C_InvoiceLine: '/ap-invoice',
          C_Payment: '/ap-payment',
          C_PaymentAllocate: '/ap-payment',
        };
        const eventLabelMap = { I: 'Created', U: 'Updated', D: 'Deleted' };
        const top3 = logs.slice(0, 3).map((log, idx) => ({
          id: log.id || `log-${idx}`,
          title: `${log.table_display || log.table_name}${log.column_name ? ` — ${log.column_name}` : ''}`,
          status: eventLabelMap[log.event_type] || 'Updated',
          timeText: formatRelativeTime(log.created),
          path: tablePathMap[log.table_name] || '/home',
          tone: log.event_type === 'I' ? 'emerald' : log.event_type === 'D' ? 'amber' : 'blue',
        }));
        setRecentActivities(top3);
      })
      .catch((err) => {
        console.error('Failed to load recent activities:', err);
        if (isMounted) setRecentActivities([]);
      });

    return () => {
      isMounted = false;
    };
  }, [user?.id, session?.userId, session?.user_id]);

  // Filtered menus from ADW_Web_Portal_Menus
  const filteredMenus = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return menus;
    return menus.filter(
      (m) =>
        (m.name || '').toLowerCase().includes(q) ||
        (m.description || '').toLowerCase().includes(q) ||
        (m.path || '').toLowerCase().includes(q)
    );
  }, [menus, searchQuery]);

  const displayedMenus = useMemo(() => {
    if (showAllApps || searchQuery.trim() !== '') return filteredMenus;
    return filteredMenus.slice(0, 8);
  }, [filteredMenus, showAllApps, searchQuery]);

  const handleOpenMenu = (menu) => {
    sessionStorage.setItem('selected_root_id', String(menu.id));
    sessionStorage.setItem('selected_root_name', menu.name);
    if (menu.path) {
      navigate(menu.path);
    } else {
      navigate('/procurement-dashboard');
    }
  };

  const handleSwitchRole = () => {
    setProfileMenuOpen(false);
    const success = prepareSwitchRole();
    if (success) {
      navigate('/select-role');
    } else {
      logout();
      navigate('/login');
    }
  };

  const handleLogout = () => {
    setProfileMenuOpen(false);
    logout();
    navigate('/login', { replace: true });
  };

  const userInitials = useMemo(() => {
    const name = user?.name || user?.username || 'User';
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return name.substring(0, 2).toUpperCase();
  }, [user]);

  const activeAnnouncement = ANNOUNCEMENTS[announcementIdx];
  const AnnouncementIcon = activeAnnouncement.icon;

  if (loading) {
    return <HomeSkeleton />;
  }

  const kpiCards = [
    {
      label: 'My Request',
      value: kpiCounts.myRequest,
      valueClass: isDark ? 'text-white' : 'text-slate-900',
      iconBg: isDark ? 'bg-blue-950/70 text-blue-400' : 'bg-blue-50 text-blue-600',
      Icon: ClipboardList,
      onClick: () => navigate('/requisitions'),
    },
    {
      label: 'Waiting Approval',
      value: kpiCounts.waitingApproval,
      valueClass: kpiCounts.waitingApproval > 0 ? 'text-rose-600 dark:text-rose-400' : isDark ? 'text-white' : 'text-slate-900',
      iconBg: isDark ? 'bg-violet-950/70 text-violet-400' : 'bg-violet-50 text-violet-600',
      Icon: CheckCircle2,
      onClick: () => navigate('/requisitions'),
    },
    {
      label: 'In Progress',
      value: kpiCounts.inProgress,
      valueClass: isDark ? 'text-white' : 'text-slate-900',
      iconBg: isDark ? 'bg-indigo-950/70 text-indigo-400' : 'bg-indigo-50 text-indigo-600',
      Icon: FileText,
      onClick: () => navigate('/requisitions'),
    },
    {
      label: 'Completed',
      value: kpiCounts.completed,
      valueClass: isDark ? 'text-white' : 'text-slate-900',
      iconBg: isDark ? 'bg-emerald-950/70 text-emerald-400' : 'bg-emerald-50 text-emerald-600',
      Icon: CheckCircle2,
      onClick: () => navigate('/requisitions'),
    },
  ];

  return (
    <div
      className={`min-h-screen w-full transition-colors duration-300 ${
        isDark ? 'bg-slate-950 text-slate-100' : 'bg-[#F5F7FB] text-slate-900'
      }`}
    >
      {/* Main Content Wrapper (Header + Hero Banner + Content share identical width) */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-3 pb-12">
        {/* 1. Top Navigation Header (matched to Hero Banner width) */}
        <header
          className={`sticky top-3 z-30 rounded-2xl border backdrop-blur-xl transition-colors shadow-sm ${
            isDark
              ? 'bg-slate-900/90 border-slate-800'
              : 'bg-white/95 border-slate-200/80'
          }`}
        >
          <div className="px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Search Input with Ctrl+K */}
          <div className="relative flex-1 max-w-xl">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search menu, request, or document..."
              className={`w-full pl-10 pr-20 py-2 rounded-xl border text-sm outline-none transition-all ${
                isDark
                  ? 'bg-slate-950 border-slate-800 text-white placeholder:text-slate-500 focus:border-blue-500'
                  : 'bg-slate-50/80 border-slate-200 text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-blue-400 focus:ring-2 focus:ring-blue-500/10'
              }`}
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-600 cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : (
              <span
                className={`hidden sm:inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                  isDark
                    ? 'bg-slate-900 border-slate-700 text-slate-400'
                    : 'bg-white border-slate-200 text-slate-400'
                }`}
              >
                Ctrl + K
              </span>
            )}
          </div>

          {/* Right Header Controls */}
          <div className="flex items-center gap-2 sm:gap-3">
            <ThemeToggle inline={true} />

            {/* Notification Bell */}
            <button
              type="button"
              onClick={() => navigate('/requisitions')}
              title="Notifications"
              className={`relative p-2 rounded-xl transition-colors cursor-pointer ${
                isDark
                  ? 'text-slate-300 hover:bg-slate-800'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Bell className="w-5 h-5" />
              {unreadNotifCount > 0 && (
                <span className="w-2 h-2 rounded-full bg-rose-500 absolute top-1.5 right-1.5 ring-2 ring-white dark:ring-slate-900" />
              )}
            </button>

            {/* Context Info / Help Popover */}
            <div className="relative" ref={contextDropdownRef}>
              <button
                type="button"
                onClick={() => setContextInfoOpen((v) => !v)}
                title="Session Context & Help"
                className={`p-2 rounded-xl transition-colors cursor-pointer ${
                  isDark
                    ? 'text-slate-300 hover:bg-slate-800'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <HelpCircle className="w-5 h-5" />
              </button>

              <AnimatePresence>
                {contextInfoOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    className={`absolute right-0 mt-2 w-72 rounded-2xl border p-4 shadow-xl z-40 space-y-2.5 text-xs ${
                      isDark
                        ? 'bg-slate-900 border-slate-800 text-slate-200'
                        : 'bg-white border-slate-200 text-slate-700'
                    }`}
                  >
                    <p className="font-semibold text-sm">Active Session Context</p>
                    <div className="space-y-1.5 pt-1">
                      <div className="flex items-center gap-2">
                        <Building2 className="w-3.5 h-3.5 text-blue-500" />
                        <span className="text-slate-400">Tenant:</span>
                        <span className="font-semibold truncate">{context?.clientName || 'Adyawinsa'}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Shield className="w-3.5 h-3.5 text-indigo-500" />
                        <span className="text-slate-400">Role:</span>
                        <span className="font-semibold truncate">{context?.roleName || 'User'}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Network className="w-3.5 h-3.5 text-cyan-500" />
                        <span className="text-slate-400">Org:</span>
                        <span className="font-semibold truncate">{context?.orgName || '* (All)'}</span>
                      </div>
                      {context?.warehouseName && context.warehouseName !== '-' && (
                        <div className="flex items-center gap-2">
                          <Warehouse className="w-3.5 h-3.5 text-emerald-500" />
                          <span className="text-slate-400">Warehouse:</span>
                          <span className="font-semibold truncate">{context.warehouseName}</span>
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div className={`h-6 w-px hidden sm:block ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />

            {/* User Profile Dropdown */}
            <div className="relative" ref={profileDropdownRef}>
              <button
                type="button"
                onClick={() => setProfileMenuOpen((v) => !v)}
                className={`flex items-center gap-2.5 pl-1.5 pr-2 py-1 rounded-xl transition-colors cursor-pointer ${
                  isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                }`}
              >
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-white font-bold text-xs flex items-center justify-center shadow-sm">
                  {userInitials}
                </div>
                <div className="hidden sm:block text-left leading-tight">
                  <p className={`text-sm font-semibold ${isDark ? 'text-white' : 'text-slate-800'}`}>
                    {user?.name || user?.username || 'User'}
                  </p>
                  <p className="text-[11px] text-slate-400 truncate max-w-[140px]">
                    {context?.roleName || 'Portal User'}
                  </p>
                </div>
                <ChevronDown className="w-4 h-4 text-slate-400 hidden sm:block" />
              </button>

              <AnimatePresence>
                {profileMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    className={`absolute right-0 mt-2 w-52 rounded-2xl border p-1.5 shadow-xl z-40 ${
                      isDark
                        ? 'bg-slate-900 border-slate-800'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={handleSwitchRole}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                        isDark
                          ? 'text-slate-200 hover:bg-slate-800'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <RefreshCw className="w-4 h-4 text-blue-500" />
                      <span>Switch Role / Context</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                        isDark
                          ? 'text-rose-400 hover:bg-rose-950/40'
                          : 'text-rose-600 hover:bg-rose-50'
                      }`}
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Sign Out</span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
          </div>
        </header>

        {/* Main Content Area */}
        <main>
          {/* 2. Hero Welcome Banner with Adyawinsa Building Image */}
          <section className="relative mt-4 rounded-3xl overflow-hidden shadow-sm border border-slate-200/70 dark:border-slate-800">
          <div className="relative min-h-[195px] sm:min-h-[220px] flex items-center">
            {/* Building Background Image on Right */}
            <img
              src="/images/adyawinsa-hero.jpg?v=20261208"
              alt="Adyawinsa Building"
              className="absolute inset-0 w-full h-full object-cover object-right"
            />

            {/* Soft Left-to-Right Blend Overlay */}
            <div
              className={`absolute inset-0 ${
                isDark
                  ? 'bg-gradient-to-r from-slate-950 via-slate-950/88 to-slate-950/25'
                  : 'bg-gradient-to-r from-[#EEF4FF] via-[#EEF4FF]/90 to-transparent'
              }`}
            />

            {/* Hero Copy */}
            <div className="relative z-10 px-6 sm:px-10 py-8 pb-14 max-w-xl">
              <motion.h1
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
                className={`text-3xl sm:text-4xl font-extrabold tracking-tight ${
                  isDark ? 'text-white' : 'text-slate-900'
                }`}
              >
                Welcome to{' '}
                <span className="text-blue-600 dark:text-blue-400">AdyaGo</span>
              </motion.h1>
              <motion.p
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.05 }}
                className={`mt-2 text-sm sm:text-base font-medium ${
                  isDark ? 'text-slate-300' : 'text-slate-600'
                }`}
              >
                One Platform for People, Process, and Productivity.
              </motion.p>
            </div>
          </div>
        </section>

        {/* 3. KPI Stat Cards (overlapping bottom of Hero Banner) */}
        <section className="relative z-20 -mt-9 px-1 sm:px-3">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
            {kpiCards.map((card, idx) => {
              const Icon = card.Icon;
              return (
                <motion.button
                  key={card.label}
                  type="button"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: idx * 0.04 }}
                  onClick={card.onClick}
                  className={`group flex items-center justify-between gap-3 p-4 rounded-2xl border text-left transition-all duration-200 cursor-pointer ${
                    isDark
                      ? 'bg-slate-900/95 border-slate-800 hover:border-slate-700 shadow-lg shadow-black/25'
                      : 'bg-white border-slate-200/80 hover:border-blue-300 shadow-[0_4px_16px_rgba(15,23,42,0.05)] hover:shadow-[0_8px_24px_rgba(37,99,235,0.10)]'
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className={`w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 ${card.iconBg}`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                        {card.label}
                      </p>
                      <p className={`text-2xl font-bold leading-tight mt-0.5 ${card.valueClass}`}>
                        {card.value}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-blue-500 group-hover:translate-x-0.5 transition-all flex-shrink-0" />
                </motion.button>
              );
            })}
          </div>
        </section>

        {/* 4. Main Menu (from ADW_Web_Portal_Menus) */}
        <section className="mt-8">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2">
              <LayoutGrid className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <h2 className={`text-lg font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                Main Menu
              </h2>
            </div>

            {filteredMenus.length > 8 && (
              <button
                type="button"
                onClick={() => setShowAllApps((v) => !v)}
                className="inline-flex items-center gap-1 text-sm font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 transition-colors cursor-pointer"
              >
                <span>{showAllApps ? 'Show Less' : 'View All Apps'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>

          {error ? (
            <div
              className={`rounded-2xl border p-6 text-center text-sm ${
                isDark
                  ? 'bg-rose-950/30 border-rose-500/30 text-rose-300'
                  : 'bg-rose-50 border-rose-200 text-rose-700'
              }`}
            >
              {error}
            </div>
          ) : displayedMenus.length === 0 ? (
            <div
              className={`rounded-2xl border p-8 text-center ${
                isDark
                  ? 'bg-slate-900/70 border-slate-800 text-slate-400'
                  : 'bg-white border-slate-200 text-slate-500'
              }`}
            >
              <SearchX className="w-8 h-8 mx-auto mb-2 opacity-60" />
              <p className="text-sm font-medium">No matching applications found.</p>
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="mt-3 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
                >
                  Clear Search
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {displayedMenus.map((menu, idx) => {
                const IconComp = resolveIconComponent(menu.icon, menu.name);
                const theme = MENU_CARD_THEMES[idx % MENU_CARD_THEMES.length];
                return (
                  <motion.button
                    key={menu.id || `${menu.name}-${idx}`}
                    type="button"
                    whileHover={{ y: -3 }}
                    whileTap={{ scale: 0.985 }}
                    onClick={() => handleOpenMenu(menu)}
                    title={menu.description || menu.name}
                    className={`group relative overflow-hidden flex items-center text-left gap-4 px-5 py-5 rounded-2xl border transition-all duration-200 cursor-pointer min-h-[118px] ${
                      isDark
                        ? `bg-slate-900/90 border-slate-700/80 ${theme.hoverBorderDark} shadow-lg shadow-black/25`
                        : `bg-white border-slate-200/85 ${theme.hoverBorderLight} shadow-[0_3px_14px_rgba(15,23,42,0.05)] hover:shadow-[0_10px_28px_rgba(37,99,235,0.12)]`
                    }`}
                  >
                    {/* Subtle bottom-right accent wave glow */}
                    <div
                      className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${
                        isDark ? theme.glowDark : theme.glowLight
                      } opacity-80 group-hover:opacity-100 transition-opacity`}
                    />

                    {/* Glossy Icon Tile */}
                    <div
                      className={`relative z-10 w-14 h-14 rounded-2xl bg-gradient-to-br ${theme.iconTile} shadow-lg flex items-center justify-center flex-shrink-0 transition-transform duration-200 group-hover:scale-105`}
                    >
                      <IconComp className="w-7 h-7 text-white stroke-[1.75]" />
                    </div>

                    {/* Title & Description */}
                    <div className="relative z-10 min-w-0 flex-1">
                      <h3
                        className={`text-sm sm:text-[15px] font-bold leading-snug line-clamp-2 ${
                          isDark ? 'text-white' : 'text-slate-900'
                        }`}
                      >
                        {menu.name}
                      </h3>
                      <p
                        className={`mt-1 text-xs leading-relaxed line-clamp-2 ${
                          isDark ? 'text-slate-300/85' : 'text-slate-500'
                        }`}
                      >
                        {menu.description || 'Open module workspace and operations'}
                      </p>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          )}
        </section>

        {/* 5. Bottom Two-Column Row: Recent Activities (Top 3) & Announcements */}
        <section className="mt-7 grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Left: Recent Activities (Strictly 3 Newest) */}
          <div
            className={`rounded-2xl border p-5 ${
              isDark
                ? 'bg-slate-900/90 border-slate-800'
                : 'bg-white border-slate-200/80 shadow-[0_2px_12px_rgba(15,23,42,0.04)]'
            }`}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Clock className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                <h2 className={`text-base font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  Recent Activities
                </h2>
              </div>
              <span className="text-[11px] font-medium text-slate-400">Latest 3</span>
            </div>

            {recentActivities.length === 0 ? (
              <div
                className={`rounded-xl border border-dashed p-8 text-center text-xs ${
                  isDark
                    ? 'border-slate-800 text-slate-400'
                    : 'border-slate-200 text-slate-500'
                }`}
              >
                No recent activities yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {recentActivities.slice(0, 3).map((act) => {
                  const toneMap = {
                    blue: isDark
                      ? 'bg-blue-950/60 text-blue-400'
                      : 'bg-blue-50 text-blue-600',
                    amber: isDark
                      ? 'bg-amber-950/60 text-amber-400'
                      : 'bg-amber-50 text-amber-600',
                    emerald: isDark
                      ? 'bg-emerald-950/60 text-emerald-400'
                      : 'bg-emerald-50 text-emerald-600',
                  };
                  const ActIcon =
                    act.tone === 'blue'
                      ? ShoppingCart
                      : act.tone === 'amber'
                      ? ClipboardList
                      : FileText;

                  return (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => navigate(act.path || '/requisitions')}
                      className={`w-full group flex items-center justify-between gap-3 p-3 rounded-xl transition-colors text-left cursor-pointer ${
                        isDark
                          ? 'hover:bg-slate-800/80'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
                            toneMap[act.tone] || toneMap.blue
                          }`}
                        >
                          <ActIcon className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <p
                            className={`text-sm font-semibold truncate ${
                              isDark ? 'text-slate-100' : 'text-slate-800'
                            }`}
                          >
                            {act.title}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                            {act.status} &middot; {act.timeText}
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-blue-500 group-hover:translate-x-0.5 transition-all flex-shrink-0" />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Announcements */}
          <div
            className={`rounded-2xl border p-5 flex flex-col justify-between ${
              isDark
                ? 'bg-slate-900/90 border-slate-800'
                : 'bg-white border-slate-200/80 shadow-[0_2px_12px_rgba(15,23,42,0.04)]'
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Megaphone className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                  <h2 className={`text-base font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    Announcements
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setAnnouncementIdx((prev) => (prev + 1) % ANNOUNCEMENTS.length)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-700 cursor-pointer"
                >
                  <span>Next</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={activeAnnouncement.id}
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  transition={{ duration: 0.22 }}
                  className={`relative overflow-hidden rounded-2xl p-5 border ${
                    isDark
                      ? 'bg-gradient-to-br from-slate-950 to-blue-950/40 border-slate-800'
                      : 'bg-gradient-to-br from-[#F4F8FF] to-[#EBF3FF] border-blue-100/80'
                  }`}
                >
                  <div className="flex items-start gap-4">
                    <div
                      className={`w-14 h-14 rounded-2xl flex items-center justify-center flex-shrink-0 ${
                        isDark
                          ? 'bg-blue-950/80 text-blue-400 border border-blue-500/20'
                          : 'bg-white text-blue-600 shadow-sm border border-blue-100'
                      }`}
                    >
                      <AnnouncementIcon className="w-7 h-7 stroke-[1.6]" />
                    </div>
                    <div className="min-w-0">
                      <h3
                        className={`text-base font-bold ${
                          isDark ? 'text-white' : 'text-slate-900'
                        }`}
                      >
                        {activeAnnouncement.title}
                      </h3>
                      <p
                        className={`mt-1.5 text-sm leading-relaxed ${
                          isDark ? 'text-slate-300' : 'text-slate-600'
                        }`}
                      >
                        {activeAnnouncement.body}
                      </p>
                    </div>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Carousel Dots */}
            <div className="flex items-center justify-center gap-2 mt-4">
              {ANNOUNCEMENTS.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setAnnouncementIdx(idx)}
                  aria-label={`View announcement ${idx + 1}`}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    idx === announcementIdx
                      ? 'w-5 bg-blue-600 dark:bg-blue-400'
                      : 'w-2 bg-slate-300 dark:bg-slate-700 hover:bg-slate-400'
                  }`}
                />
              ))}
            </div>
          </div>
        </section>
        </main>
      </div>
    </div>
  );
}
