import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import ThemeToggle from '../../components/ThemeToggle';
import { authApi } from '../../api/auth';
import ModuleCard, { getModuleTheme } from './components/ModuleCard';
import HomeSkeleton from './components/HomeSkeleton';
import SpotlightBackground from './components/SpotlightBackground';
import {
  RefreshCw, LogOut, Sparkles, Search, X, LayoutGrid,
  ListFilter, Building2, Shield, Network, Warehouse,
  Clock, CheckCircle2, ChevronRight, SearchX, UserCheck
} from 'lucide-react';

export default function HomePage() {
  const navigate = useNavigate();
  const { session, logout, prepareSwitchRole } = useAuth();
  const { isDark } = useTheme();

  const [menus, setMenus] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'
  const searchInputRef = useRef(null);

  const roleId = session?.roleId || session?.role_id;
  const user = session?.user;
  const context = session?.contextDetails;

  // Time-based greeting
  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  }, []);

  // Today's formatted date
  const todayFormatted = useMemo(() => {
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'long',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date());
  }, []);

  // User Initials
  const userInitials = useMemo(() => {
    const name = user?.name || user?.username || 'User';
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.substring(0, 2).toUpperCase();
  }, [user]);

  // Fetch authorized root menus
  useEffect(() => {
    if (!roleId) return;

    let isMounted = true;
    setLoading(true);
    setError(null);
    const startTime = Date.now();
    const MIN_LOAD_TIME = 400; // Smooth loading animation duration

    authApi.getWelcomeMenus(roleId)
      .then((res) => {
        if (!isMounted) return;
        setMenus(res.data || []);
      })
      .catch((err) => {
        if (!isMounted) return;
        console.error('Failed to load welcome menus:', err);
        setError('Failed to load main menu modules. Please check database connectivity or role authorization.');
      })
      .finally(() => {
        if (!isMounted) return;
        const elapsed = Date.now() - startTime;
        const remaining = Math.max(0, MIN_LOAD_TIME - elapsed);
        setTimeout(() => {
          if (isMounted) setLoading(false);
        }, remaining);
      });

    return () => { isMounted = false; };
  }, [roleId]);

  // Extract unique categories from menus for category filter pills
  const availableCategories = useMemo(() => {
    const cats = new Set(['All']);
    menus.forEach((m) => {
      const theme = getModuleTheme(m.name, m.icon);
      if (theme.category) cats.add(theme.category);
    });
    return Array.from(cats);
  }, [menus]);

  // Filtered menus based on search query & selected category
  const filteredMenus = useMemo(() => {
    return menus.filter((m) => {
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        m.name.toLowerCase().includes(q) ||
        (m.description && m.description.toLowerCase().includes(q));

      const theme = getModuleTheme(m.name, m.icon);
      const matchesCategory =
        selectedCategory === 'All' || theme.category === selectedCategory;

      return matchesSearch && matchesCategory;
    });
  }, [menus, searchQuery, selectedCategory]);

  const handleSwitchRole = () => {
    const success = prepareSwitchRole();
    if (success) {
      navigate('/select-role');
    } else {
      logout();
      navigate('/login');
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const handleOpenMenu = (menu) => {
    sessionStorage.setItem('selected_root_id', String(menu.id));
    sessionStorage.setItem('selected_root_name', menu.name);

    if (menu.path) {
      navigate(menu.path);
    } else {
      navigate('/procurement-dashboard');
    }
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    setSelectedCategory('All');
    if (searchInputRef.current) {
      searchInputRef.current.focus();
    }
  };

  if (loading) {
    return <HomeSkeleton />;
  }

  // Animation Container Variants
  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.05,
      },
    },
  };

  return (
    <div className="relative w-full min-h-screen">
      {/* Interactive Ambient Spotlight Background (Linear / Raycast Style) */}
      <SpotlightBackground isDark={isDark} />

      {/* Main Foreground Container */}
      <div className="relative z-10 w-full max-w-7xl mx-auto space-y-5 pb-24 sm:pb-8">
        {/* 1. Futuristic Top Bar */}
        <motion.header
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
          className={`relative overflow-hidden p-4 sm:p-5 rounded-3xl border backdrop-blur-2xl transition-all duration-300 ${
            isDark
              ? 'bg-slate-900/80 border-slate-800 shadow-[0_12px_32px_rgba(8,11,20,0.65)]'
              : 'bg-white/95 border-slate-200/90 shadow-md shadow-slate-200/50'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            {/* Logo & Brand Title */}
            <div className="flex items-center gap-3.5">
              <div className="relative inline-flex items-center justify-center w-12 h-12 rounded-2xl overflow-hidden shadow-lg shadow-indigo-500/25 flex-shrink-0 bg-white border border-slate-200/90 p-0.5 group">
                <img
                  src="/apple-touch-icon.png"
                  alt="AdyaGo Logo"
                  className="w-full h-full object-cover rounded-xl transition-transform duration-300 group-hover:scale-110"
                />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className={`text-xl font-black tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    AdyaGo <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-500 to-cyan-500">ERP</span>
                  </h1>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold tracking-wider uppercase border ${
                      isDark
                        ? 'bg-cyan-950/80 text-cyan-400 border-cyan-500/30'
                        : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                    }`}
                  >
                    ENTERPRISE
                  </span>
                </div>
                <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'} flex items-center gap-1.5 mt-0.5`}>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span>Autonomous Manufacturing Portal</span>
                </p>
              </div>
            </div>

            {/* Desktop Controls */}
            <div className="hidden sm:flex items-center gap-2.5">
              <ThemeToggle inline={true} />

              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleSwitchRole}
                className={`flex items-center gap-1.5 py-2 px-3 text-xs font-mono font-semibold rounded-xl border transition-all cursor-pointer ${
                  isDark
                    ? 'text-slate-300 bg-slate-800/80 hover:bg-slate-700 border-slate-700 hover:text-white'
                    : 'text-slate-700 bg-slate-100 hover:bg-slate-200 border-slate-200'
                }`}
                title="Switch Tenant, Role or Org"
              >
                <RefreshCw className="w-3.5 h-3.5 text-indigo-500" />
                <span>Switch Role</span>
              </motion.button>

              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleLogout}
                className={`flex items-center gap-1.5 py-2 px-3 text-xs font-mono font-semibold rounded-xl border transition-all cursor-pointer ${
                  isDark
                    ? 'text-rose-300 bg-rose-950/40 hover:bg-rose-900/60 border-rose-500/40'
                    : 'text-rose-700 bg-rose-50 hover:bg-rose-100 border-rose-200'
                }`}
                title="Sign Out from portal"
              >
                <LogOut className="w-3.5 h-3.5 text-rose-500" />
                <span>Sign Out</span>
              </motion.button>
            </div>
          </div>
        </motion.header>

        {/* 2. Enterprise Active Context Glance Bar (Horizontally scrollable on mobile) */}
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.05, ease: 'easeOut' }}
          className={`p-3 sm:p-3.5 rounded-2xl border backdrop-blur-xl transition-all duration-300 ${
            isDark
              ? 'bg-slate-900/60 border-slate-800/80 shadow-inner'
              : 'bg-white/80 border-slate-200/80 shadow-sm'
          }`}
        >
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar scroll-smooth py-0.5">
            <span
              className={`text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-1 rounded-lg flex items-center gap-1.5 flex-shrink-0 ${
                isDark ? 'bg-slate-800/80 text-slate-400' : 'bg-slate-100 text-slate-500'
              }`}
            >
              <UserCheck className="w-3 h-3 text-cyan-500" />
              <span>Context</span>
            </span>

            {/* Tenant Pill */}
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono font-semibold border flex-shrink-0 ${
                isDark
                  ? 'bg-slate-950/60 border-slate-800 text-slate-300'
                  : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}
            >
              <Building2 className="w-3.5 h-3.5 text-cyan-500 flex-shrink-0" />
              <span className="text-[10px] text-slate-500 uppercase">Tenant:</span>
              <span className="font-bold truncate max-w-[140px] sm:max-w-none">
                {context?.clientName || 'Adyawinsa'}
              </span>
            </div>

            {/* Role Pill */}
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono font-semibold border flex-shrink-0 ${
                isDark
                  ? 'bg-slate-950/60 border-slate-800 text-indigo-300'
                  : 'bg-indigo-50/60 border-indigo-200 text-indigo-700'
              }`}
            >
              <Shield className="w-3.5 h-3.5 text-indigo-500 flex-shrink-0" />
              <span className="text-[10px] opacity-75 uppercase">Role:</span>
              <span className="font-bold truncate max-w-[140px] sm:max-w-none">
                {context?.roleName || 'User'}
              </span>
            </div>

            {/* Org Pill */}
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono font-semibold border flex-shrink-0 ${
                isDark
                  ? 'bg-slate-950/60 border-slate-800 text-slate-300'
                  : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}
            >
              <Network className="w-3.5 h-3.5 text-cyan-500 flex-shrink-0" />
              <span className="text-[10px] text-slate-500 uppercase">Org:</span>
              <span className="font-bold truncate max-w-[140px] sm:max-w-none">
                {context?.orgName || '* (All)'}
              </span>
            </div>

            {/* Warehouse Pill */}
            {context?.warehouseName && context.warehouseName !== '-' && (
              <div
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono font-semibold border flex-shrink-0 ${
                  isDark
                    ? 'bg-slate-950/60 border-slate-800 text-slate-300'
                    : 'bg-slate-50 border-slate-200 text-slate-700'
                }`}
              >
                <Warehouse className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
                <span className="text-[10px] text-slate-500 uppercase">WH:</span>
                <span className="font-bold truncate max-w-[140px] sm:max-w-none">
                  {context.warehouseName}
                </span>
              </div>
            )}
          </div>
        </motion.div>

        {/* 3. Hero Welcome Greeting Banner */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38, delay: 0.1, ease: 'easeOut' }}
          className={`relative overflow-hidden p-5 sm:p-7 rounded-3xl border backdrop-blur-2xl transition-all duration-300 ${
            isDark
              ? 'bg-gradient-to-br from-slate-900/90 via-slate-900/60 to-slate-950/80 border-slate-800/90 shadow-[0_15px_35px_rgba(8,11,20,0.5)]'
              : 'bg-gradient-to-br from-white via-indigo-50/20 to-cyan-50/30 border-slate-200/90 shadow-sm'
          }`}
        >
          {/* Subtle Ambient Lighting Mesh */}
          <div className="absolute right-0 top-0 w-72 h-72 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none -z-10" />
          <div className="absolute -left-10 bottom-0 w-60 h-60 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none -z-10" />

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                </span>
                <span className={`text-[11px] font-mono font-bold tracking-wider uppercase ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}>
                  {todayFormatted} • Node Active
                </span>
              </div>

              <h2 className={`text-2xl sm:text-3xl font-extrabold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {greeting},{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-500 via-cyan-500 to-indigo-400">
                  {user?.name || user?.username || 'Operator'}
                </span>
              </h2>

              <p className={`text-xs sm:text-sm ${isDark ? 'text-slate-400' : 'text-slate-600'} max-w-xl leading-relaxed`}>
                Launch your authorized manufacturing modules below, or use the quick filter to instantly locate transactions.
              </p>
            </div>

            {/* User Profile Badge (Right Side) */}
            <motion.div
              whileHover={{ scale: 1.02 }}
              className="flex items-center gap-3 self-start md:self-auto p-2 sm:p-2.5 rounded-2xl border backdrop-blur-md bg-slate-500/5 border-slate-200/40 dark:border-slate-800/60"
            >
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-gradient-to-tr from-indigo-600 to-cyan-500 flex items-center justify-center text-white font-mono font-bold text-sm shadow-md shadow-indigo-500/20 flex-shrink-0">
                {userInitials}
              </div>
              <div className="min-w-0 pr-1">
                <div className={`text-xs font-bold truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  {user?.name || user?.username}
                </div>
                <div className={`text-[10px] font-mono truncate ${isDark ? 'text-cyan-400' : 'text-indigo-600'}`}>
                  {user?.email || 'Logged In'}
                </div>
              </div>
            </motion.div>
          </div>
        </motion.div>

        {/* 4. Instant Search Bar & Controls Header */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.15, ease: 'easeOut' }}
          className="space-y-3"
        >
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            {/* Quick Search Input */}
            <div className="relative flex-1 max-w-lg">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Escape') setSearchQuery(''); }}
                placeholder="Filter modules (e.g. Procurement, Approval, Sales)..."
                className={`w-full pl-10 pr-9 py-2.5 rounded-2xl text-xs sm:text-sm border transition-all duration-200 outline-none ${
                  isDark
                    ? 'bg-slate-900/90 border-slate-800 text-white placeholder-slate-500 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20'
                    : 'bg-white border-slate-200 text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 shadow-sm'
                }`}
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"
                  title="Clear filter"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Right Action: View Toggle & Module Count */}
            <div className="flex items-center justify-between sm:justify-end gap-2.5">
              <span className={`text-xs font-mono font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {filteredMenus.length} of {menus.length} modules
              </span>

              {/* View Mode Toggle: Grid vs List */}
              <div
                className={`flex items-center p-1 rounded-xl border ${
                  isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-slate-100 border-slate-200'
                }`}
              >
                <button
                  onClick={() => setViewMode('grid')}
                  className={`p-1.5 rounded-lg text-xs transition cursor-pointer ${
                    viewMode === 'grid'
                      ? isDark
                        ? 'bg-cyan-500/20 text-cyan-300 font-bold shadow-sm'
                        : 'bg-white text-indigo-600 font-bold shadow-sm'
                      : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
                  }`}
                  title="Bento Grid View"
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>

                <button
                  onClick={() => setViewMode('list')}
                  className={`p-1.5 rounded-lg text-xs transition cursor-pointer ${
                    viewMode === 'list'
                      ? isDark
                        ? 'bg-cyan-500/20 text-cyan-300 font-bold shadow-sm'
                        : 'bg-white text-indigo-600 font-bold shadow-sm'
                      : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
                }`}
                title="Compact List View"
              >
                <ListFilter className="w-4 h-4" />
              </button>
              </div>
            </div>
          </div>

          {/* Category Filter Pills (if multiple categories available) with animated layout */}
          {availableCategories.length > 2 && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1">
              {availableCategories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`relative px-3 py-1 rounded-xl text-xs font-mono font-semibold transition-all whitespace-nowrap cursor-pointer border ${
                    selectedCategory === cat
                      ? isDark
                        ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40 shadow-sm'
                        : 'bg-indigo-600 text-white border-indigo-600 shadow-sm shadow-indigo-500/20'
                      : isDark
                        ? 'bg-slate-900/60 text-slate-400 border-slate-800 hover:bg-slate-800 hover:text-white'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}
        </motion.div>

        {/* 5. Main Content: Animated Module Grid or List */}
        <section className="space-y-4">
          {error ? (
            <div
              className={`p-8 rounded-3xl border text-center ${
                isDark ? 'bg-rose-950/20 border-rose-500/30 text-rose-300' : 'bg-rose-50 border-rose-200 text-rose-700'
              }`}
            >
              <p className="text-sm font-semibold">{error}</p>
              <button
                onClick={() => window.location.reload()}
                className="mt-4 px-4 py-2 text-xs font-mono font-bold rounded-xl bg-rose-600 text-white hover:bg-rose-700 transition"
              >
                Retry Loading
              </button>
            </div>
          ) : filteredMenus.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className={`p-12 rounded-3xl border border-dashed text-center ${
                isDark ? 'border-slate-800 bg-slate-900/40' : 'border-slate-300 bg-white'
              }`}
            >
              <div className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center bg-slate-500/10 mb-3 text-slate-400">
                <SearchX className="w-6 h-6" />
              </div>
              <h4 className={`text-base font-bold ${isDark ? 'text-white' : 'text-slate-800'}`}>
                No matching modules found
              </h4>
              <p className={`text-xs mt-1 ${isDark ? 'text-slate-500' : 'text-slate-400'} max-w-sm mx-auto`}>
                No operational modules matched your filter query "{searchQuery}".
              </p>
              <button
                onClick={handleClearSearch}
                className={`mt-4 px-3.5 py-1.5 text-xs font-mono font-semibold rounded-xl border transition cursor-pointer ${
                  isDark
                    ? 'bg-slate-800 text-cyan-400 border-slate-700 hover:bg-slate-700'
                    : 'bg-slate-100 text-indigo-600 border-slate-200 hover:bg-slate-200'
                }`}
              >
                Clear Filters
              </button>
            </motion.div>
          ) : viewMode === 'list' ? (
            // Compact List View
            <motion.div
              variants={containerVariants}
              initial="hidden"
              animate="visible"
              className="flex flex-col gap-2.5 sm:gap-3"
            >
              <AnimatePresence mode="popLayout">
                {filteredMenus.map((menu) => (
                  <ModuleCard
                    key={menu.id}
                    menu={menu}
                    isDark={isDark}
                    onOpen={handleOpenMenu}
                    viewMode="list"
                  />
                ))}
              </AnimatePresence>
            </motion.div>
          ) : (
            // Modern Bento / App Launcher Grid View
            <motion.div
              variants={containerVariants}
              initial="hidden"
              animate="visible"
              className="grid gap-3.5 sm:gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
            >
              <AnimatePresence mode="popLayout">
                {filteredMenus.map((menu) => (
                  <ModuleCard
                    key={menu.id}
                    menu={menu}
                    isDark={isDark}
                    onOpen={handleOpenMenu}
                    viewMode="grid"
                  />
                ))}
              </AnimatePresence>
            </motion.div>
          )}
        </section>

        {/* 6. Mobile Floating Action Thumb Dock (Fixed at bottom on mobile screens) */}
        <div className="sm:hidden fixed bottom-3 left-3 right-3 z-50">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className={`flex items-center justify-between p-2 rounded-2xl border backdrop-blur-2xl shadow-2xl transition-all ${
              isDark
                ? 'bg-slate-900/95 border-slate-700/80 shadow-[0_10px_40px_rgba(0,0,0,0.8)]'
                : 'bg-white/95 border-slate-200/90 shadow-[0_10px_30px_rgba(99,102,241,0.15)]'
            }`}
          >
            {/* Switch Role */}
            <button
              onClick={handleSwitchRole}
              className={`flex items-center gap-1.5 py-2 px-3 text-xs font-mono font-semibold rounded-xl transition ${
                isDark ? 'text-slate-300 hover:text-white bg-slate-800/80' : 'text-slate-700 hover:text-slate-900 bg-slate-100'
              }`}
            >
              <RefreshCw className="w-3.5 h-3.5 text-indigo-500" />
              <span>Role</span>
            </button>

            {/* Toggle View Mode */}
            <button
              onClick={() => setViewMode(viewMode === 'grid' ? 'list' : 'grid')}
              className={`flex items-center gap-1.5 py-2 px-3 text-xs font-mono font-semibold rounded-xl transition ${
                isDark ? 'text-cyan-400 bg-cyan-950/40 border border-cyan-500/30' : 'text-indigo-600 bg-indigo-50 border border-indigo-200'
              }`}
            >
              {viewMode === 'grid' ? <ListFilter className="w-3.5 h-3.5" /> : <LayoutGrid className="w-3.5 h-3.5" />}
              <span className="capitalize">{viewMode === 'grid' ? 'List' : 'Grid'}</span>
            </button>

            {/* Theme Toggle */}
            <div className="p-1">
              <ThemeToggle inline={true} />
            </div>

            {/* Sign Out */}
            <button
              onClick={handleLogout}
              className={`flex items-center gap-1.5 py-2 px-3 text-xs font-mono font-semibold rounded-xl transition ${
                isDark ? 'text-rose-300 bg-rose-950/40' : 'text-rose-700 bg-rose-50'
              }`}
            >
              <LogOut className="w-3.5 h-3.5 text-rose-500" />
              <span>Exit</span>
            </button>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
