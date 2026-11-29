import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../../../context/AuthContext';
import { useTheme } from '../../../context/ThemeContext';
import ModuleLayout from '../../../layouts/ModuleLayout';
import { dashboardApi } from '../../../api/dashboard';
import PageLoader from '../../../components/ui/PageLoader';
import KpiMetrics from './components/KpiMetrics';
import SpendTrendChart from './components/SpendTrendChart';
import TopSuppliersList from './components/TopSuppliersList';
import RecentOrdersTable from './components/RecentOrdersTable';
import { RefreshCw, AlertCircle, Sparkles } from 'lucide-react';

export default function ProcurementDashboardPage() {
  const { session } = useAuth();
  const { isDark } = useTheme();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [data, setData] = useState(null);
  const [lastRefreshed, setLastRefreshed] = useState(new Date());

  const clientId = session?.clientId || session?.client_id || 0;
  const orgId = session?.orgId || session?.org_id || 0;

  const fetchData = () => {
    setLoading(true);
    setError(null);

    dashboardApi.getProcurementDashboard(clientId, orgId)
      .then((res) => {
        setData(res.data);
        setLastRefreshed(new Date());
      })
      .catch((err) => {
        console.error('Failed to load procurement dashboard:', err);
        setError('Failed to fetch real-time procurement analytics from Enterprise Core.');
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchData();
  }, [clientId, orgId]);

  const formatIDR = (val) => {
    if (!val || isNaN(val)) return 'IDR 0';
    if (val >= 1_000_000_000) {
      return `IDR ${(val / 1_000_000_000).toFixed(2)}B`;
    }
    if (val >= 1_000_000) {
      return `IDR ${(val / 1_000_000).toFixed(2)}M`;
    }
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(val);
  };

  const kpis = data?.kpis;
  const spendTrend = data?.spend_trend || [];
  const topSuppliers = data?.top_suppliers || [];
  const recentOrders = data?.recent_orders || [];

  // Motion Variants for Staggered Orchestration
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

  const sectionVariants = {
    hidden: { opacity: 0, y: 16 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.35, ease: 'easeOut' },
    },
  };

  return (
    <ModuleLayout pageTitle="Procurement Dashboard" rootMenuId={1000030} rootMenuName="Dashboard">
      {loading && !data ? (
        <PageLoader
          message="Loading Procurement Intelligence..."
          subtext="Executing real-time analytics query on Enterprise Core Engine"
        />
      ) : (
        <motion.div
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          className="space-y-6"
        >
          {/* Top Header & Refresh Bar */}
          <motion.div
            variants={sectionVariants}
            className={`p-5 rounded-3xl border backdrop-blur-xl transition-all duration-300 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              isDark
                ? 'bg-slate-900/80 border-slate-800/90 shadow-[0_8px_24px_rgba(8,11,20,0.6)]'
                : 'bg-white/95 border-slate-200/90 shadow-sm'
            }`}
          >
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                </span>
                <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-emerald-500 dark:text-emerald-400">
                  Live Enterprise Stream Connected
                </span>
              </div>
              <h1 className={`text-2xl font-black tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                Procurement Intelligence
              </h1>
              <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Real-time purchasing overview, supplier distribution, and commitment tracking.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <span className={`text-[11px] font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Updated: {lastRefreshed.toLocaleTimeString()}
              </span>
              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.96 }}
                onClick={fetchData}
                disabled={loading}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-mono font-semibold transition cursor-pointer ${
                  isDark
                    ? 'bg-slate-800/90 hover:bg-slate-700 text-slate-200 border-slate-700 hover:text-white'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200 shadow-sm'
                }`}
              >
                <RefreshCw className={`w-3.5 h-3.5 text-cyan-400 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </motion.button>
            </div>
          </motion.div>

          {error && (
            <motion.div
              variants={sectionVariants}
              className="p-4 rounded-2xl border border-rose-500/40 bg-rose-950/20 text-rose-300 flex items-center gap-3 text-xs"
            >
              <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-400" />
              <span>{error}</span>
            </motion.div>
          )}

          {/* 4 Primary KPI Stat Cards */}
          <motion.div variants={sectionVariants}>
            <KpiMetrics
              kpis={kpis}
              loading={loading}
              isDark={isDark}
              formatIDR={formatIDR}
            />
          </motion.div>

          {/* Middle Section: Spend Trend & Top Suppliers */}
          <motion.div
            variants={sectionVariants}
            className="grid grid-cols-1 lg:grid-cols-3 gap-6"
          >
            <div className="lg:col-span-2">
              <SpendTrendChart
                spendTrend={spendTrend}
                isDark={isDark}
                formatIDR={formatIDR}
              />
            </div>
            <div>
              <TopSuppliersList
                topSuppliers={topSuppliers}
                isDark={isDark}
                formatIDR={formatIDR}
              />
            </div>
          </motion.div>

          {/* Bottom Section: Recent 10 Purchase Orders Table */}
          <motion.div variants={sectionVariants}>
            <RecentOrdersTable
              recentOrders={recentOrders}
              isDark={isDark}
              formatIDR={formatIDR}
            />
          </motion.div>
        </motion.div>
      )}
    </ModuleLayout>
  );
}
