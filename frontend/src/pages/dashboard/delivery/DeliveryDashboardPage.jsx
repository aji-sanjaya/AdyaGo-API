import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../../../context/AuthContext';
import { useTheme } from '../../../context/ThemeContext';
import ModuleLayout from '../../../layouts/ModuleLayout';
import { dashboardApi } from '../../../api/dashboard';
import PageLoader from '../../../components/ui/PageLoader';
import DeliveryKpiMetrics from './components/DeliveryKpiMetrics';
import ShipmentTrendChart from './components/ShipmentTrendChart';
import TopDeliveryCustomersList from './components/TopDeliveryCustomersList';
import RecentShipmentsTable from './components/RecentShipmentsTable';
import { RefreshCw, AlertCircle } from 'lucide-react';

export default function DeliveryDashboardPage() {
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

    dashboardApi.getDeliveryDashboard(clientId, orgId)
      .then((res) => {
        setData(res.data);
        setLastRefreshed(new Date());
      })
      .catch((err) => {
        console.error('Failed to load delivery dashboard:', err);
        setError('Failed to fetch real-time delivery intelligence from Enterprise Core.');
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchData();
  }, [clientId, orgId]);

  const kpis = data?.kpis;
  const shipmentTrend = data?.shipment_trend || [];
  const topCustomers = data?.top_customers || [];
  const recentActivities = data?.recent_activities || [];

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
    <ModuleLayout pageTitle="Delivery Achievement Dashboard" rootMenuId={1000030} rootMenuName="Dashboard">
      {loading && !data ? (
        <PageLoader
          message="Loading Delivery Intelligence..."
          subtext="Executing real-time shipment queries on Enterprise Core Engine"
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
                Delivery Achievement
              </h1>
              <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Overview of outbound logistics performance, delivery rate, customer shipment share, and recent dispatches.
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
                <RefreshCw className={`w-3.5 h-3.5 text-blue-400 ${loading ? 'animate-spin' : ''}`} />
                <span>Sync</span>
              </motion.button>
            </div>
          </motion.div>

          {/* Error Banner */}
          {error && (
            <motion.div
              variants={sectionVariants}
              className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center gap-3 text-xs font-mono"
            >
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </motion.div>
          )}

          {/* KPI Metrics */}
          <motion.div variants={sectionVariants}>
            <DeliveryKpiMetrics kpis={kpis} loading={loading} isDark={isDark} />
          </motion.div>

          {/* Charts Row */}
          <motion.div
            variants={sectionVariants}
            className="grid grid-cols-1 lg:grid-cols-12 gap-6"
          >
            <div className="lg:col-span-8">
              <ShipmentTrendChart shipmentTrend={shipmentTrend} isDark={isDark} />
            </div>
            <div className="lg:col-span-4">
              <TopDeliveryCustomersList topCustomers={topCustomers} isDark={isDark} />
            </div>
          </motion.div>

          {/* Recent Shipments Table */}
          <motion.div variants={sectionVariants}>
            <RecentShipmentsTable recentActivities={recentActivities} isDark={isDark} />
          </motion.div>
        </motion.div>
      )}
    </ModuleLayout>
  );
}
