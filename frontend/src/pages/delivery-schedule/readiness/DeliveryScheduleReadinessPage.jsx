import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../../../context/AuthContext';
import { useTheme } from '../../../context/ThemeContext';
import { deliveryScheduleApi } from '../../../api/deliverySchedule';
import ModuleLayout from '../../../layouts/ModuleLayout';
import PageLoader from '../../../components/ui/PageLoader';
import {
  ArrowLeft,
  RefreshCw,
  Database,
  Table2,
  Settings,
  GitBranch,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ShieldCheck,
  KeyRound,
  Link2,
  FileCode2,
  Loader2,
  Save,
} from 'lucide-react';

function StatusBadge({ status }) {
  const s = (status || '').toUpperCase();
  if (s === 'READY') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
        <CheckCircle2 className="w-3 h-3" />
        Ready
      </span>
    );
  }
  if (s === 'PARTIAL' || s === 'MISSING_COLUMNS' || s === 'MISSING_DICT' || s === 'WARNING') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
        <AlertTriangle className="w-3 h-3" />
        {s === 'MISSING_COLUMNS' ? 'Missing Columns' : s === 'MISSING_DICT' ? 'Missing Dict' : 'Partial'}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
      <XCircle className="w-3 h-3" />
      {s === 'MISSING_TABLE' ? 'Missing Table' : s === 'MISSING_DB' ? 'Missing DB' : 'Missing'}
    </span>
  );
}

function InteractiveSalesOrderERD({ tables = [], edges = [], selectedTable, onSelectTable, isDark }) {
  const tableMap = useMemo(() => {
    const m = {};
    tables.forEach((t) => {
      m[t.table_name] = t;
    });
    return m;
  }, [tables]);

  const positions = {
    c_bpartner:          { x: 25,  y: 20,  w: 255, h: 145 },
    c_bpartner_location: { x: 25,  y: 190, w: 255, h: 135 },
    m_pricelist:         { x: 25,  y: 350, w: 255, h: 135 },
    m_warehouse:         { x: 25,  y: 510, w: 255, h: 130 },
    c_order:             { x: 340, y: 80,  w: 290, h: 250 },
    c_period:            { x: 340, y: 370, w: 290, h: 135 },
    c_orderline:         { x: 690, y: 80,  w: 270, h: 220 },
    m_product:           { x: 690, y: 350, w: 270, h: 155 },
  };

  const getEdgePath = (edge) => {
    const a = positions[edge.from];
    const b = positions[edge.to];
    if (!a || !b) return null;
    const aCx = a.x + a.w / 2;
    const aCy = a.y + a.h / 2;
    const bCx = b.x + b.w / 2;
    const bCy = b.y + b.h / 2;
    if (Math.abs(aCx - bCx) > 100) {
      const x1 = aCx < bCx ? a.x + a.w : a.x;
      const x2 = aCx < bCx ? b.x : b.x + b.w;
      const midX = (x1 + x2) / 2;
      return {
        d: `M ${x1} ${aCy} C ${midX} ${aCy}, ${midX} ${bCy}, ${x2} ${bCy}`,
        lx: midX,
        ly: (aCy + bCy) / 2 - 6,
      };
    }
    return {
      d: `M ${aCx} ${aCy} L ${bCx} ${bCy}`,
      lx: aCx + 32,
      ly: (aCy + bCy) / 2,
    };
  };

  const dotPatternStyle = {
    backgroundImage: isDark
      ? 'radial-gradient(rgba(148, 163, 184, 0.1) 1px, transparent 1px)'
      : 'radial-gradient(rgba(100, 116, 139, 0.14) 1px, transparent 1px)',
    backgroundSize: '20px 20px',
  };

  return (
    <div
      className={`rounded-2xl border overflow-hidden transition-colors ${
        isDark
          ? 'bg-slate-950/90 border-slate-800/90 shadow-2xl shadow-black/40'
          : 'bg-slate-50/90 border-slate-200/90 shadow-lg shadow-slate-200/60'
      }`}
    >
      <div
        className={`px-5 py-3 border-b flex items-center justify-between text-xs font-mono ${
          isDark ? 'border-slate-800 bg-slate-900/60 text-slate-400' : 'border-slate-200 bg-white text-slate-500'
        }`}
      >
        <span className="font-bold uppercase tracking-wider">
          Interactive Delivery Schedule Entity Relationship Diagram
        </span>
        <span>Click any table node to inspect its columns</span>
      </div>

      <div className="overflow-x-auto p-4" style={dotPatternStyle}>
        <div className="relative" style={{ width: 990, height: 670 }}>
          <svg
            width={990}
            height={670}
            className="absolute inset-0 pointer-events-none"
          >
            {edges.map((edge, idx) => {
              const path = getEdgePath(edge);
              if (!path) return null;
              const isHighlighted =
                selectedTable === edge.from || selectedTable === edge.to;
              return (
                <g key={`${edge.from}-${edge.to}-${idx}`}>
                  <path
                    d={path.d}
                    fill="none"
                    stroke={
                      isHighlighted
                        ? isDark
                          ? '#22d3ee'
                          : '#4f46e5'
                        : isDark
                        ? '#334155'
                        : '#cbd5e1'
                    }
                    strokeWidth={isHighlighted ? 2.2 : 1.4}
                    strokeDasharray={edge.is_custom ? '5 4' : undefined}
                  />
                  <text
                    x={path.lx}
                    y={path.ly}
                    textAnchor="middle"
                    className="text-[9px] font-mono"
                    fill={isHighlighted ? (isDark ? '#67e8f9' : '#4338ca') : '#94a3b8'}
                  >
                    {edge.cardinality}
                  </text>
                </g>
              );
            })}
          </svg>

          {Object.entries(positions).map(([tblName, pos]) => {
            const tbl = tableMap[tblName];
            if (!tbl) return null;
            const isSelected = selectedTable === tblName;
            const isCore = tbl.category === 'Core Transaction';
            const previewCols = (tbl.columns || []).slice(0, tblName === 'c_order' ? 7 : tblName === 'c_orderline' ? 6 : 4);

            return (
              <button
                key={tblName}
                type="button"
                onClick={() => onSelectTable(tblName)}
                style={{ left: pos.x, top: pos.y, width: pos.w }}
                className={`absolute z-10 text-left rounded-xl border transition-all cursor-pointer overflow-hidden ${
                  isSelected
                    ? isDark
                      ? 'bg-slate-900 border-cyan-400 ring-2 ring-cyan-500/30 shadow-lg shadow-cyan-950/50'
                      : 'bg-white border-indigo-500 ring-2 ring-indigo-500/20 shadow-lg'
                    : isDark
                    ? 'bg-slate-900/95 border-slate-800 hover:border-slate-600'
                    : 'bg-white border-slate-200 hover:border-indigo-300 shadow-sm'
                }`}
              >
                <div
                  className={`px-3 py-2 border-b flex items-center justify-between gap-2 ${
                    isCore
                      ? isDark
                        ? 'bg-indigo-950/60 border-indigo-800/60'
                        : 'bg-indigo-50/80 border-indigo-100'
                      : isDark
                      ? 'bg-slate-950/60 border-slate-800'
                      : 'bg-slate-50 border-slate-100'
                  }`}
                >
                  <div className="min-w-0">
                    <div className={`text-xs font-mono font-bold truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                      {tbl.display_name}
                    </div>
                    <div className="text-[9px] font-mono text-slate-400">
                      {(tbl.column_count ?? tbl.columns?.length ?? 0).toLocaleString()} columns
                    </div>
                  </div>
                  <StatusBadge status={tbl.status} />
                </div>

                <div className="px-3 py-2 space-y-1 text-[10px] font-mono">
                  {previewCols.map((col) => (
                    <div key={col.column_name} className="flex items-center justify-between gap-1.5">
                      <span className="flex items-center gap-1 truncate text-slate-600 dark:text-slate-300">
                        {col.is_pk && <KeyRound className="w-2.5 h-2.5 text-amber-500 shrink-0" />}
                        {!col.is_pk && col.fk_target && (
                          <Link2 className="w-2.5 h-2.5 text-cyan-500 shrink-0" />
                        )}
                        <span className="truncate">{col.column_name}</span>
                      </span>
                      <span className={col.exists ? 'text-emerald-500' : 'text-rose-500'}>
                        {col.exists ? '✓' : '✗'}
                      </span>
                    </div>
                  ))}
                  {(tbl.columns?.length || 0) > previewCols.length && (
                    <div className="text-[9px] text-slate-400 pt-0.5">
                      +{tbl.columns.length - previewCols.length} more columns...
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function DeliveryScheduleReadinessPage() {
  const navigate = useNavigate();
  const { session } = useAuth();
  const { isDark } = useTheme();

  const clientId = session?.clientId || session?.client_id || 0;

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [report, setReport] = useState(null);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('erd');
  const [selectedTable, setSelectedTable] = useState('c_order');

  // Static JSON Module Config State
  const [moduleConfigMeta, setModuleConfigMeta] = useState(null);
  const [configForm, setConfigForm] = useState({
    default_target_doc_type_id: 1000074,
    allowed_doc_types: '1000074',
    allowed_product_categories: 'FG,FG Inj,RM,RMP,PL,WIP,WIP NI',
    default_page_limit: 10,
    default_line_increment: 10,
    default_price_precision: 2,
    max_attachment_size_mb: 10,
    allow_reactivate_completed: true,
    is_so_trx: 'Y',
    is_sales_price_list: 'Y',
    is_customer_only: true,
  });
  const [savingConfig, setSavingConfig] = useState(false);
  const [configToast, setConfigToast] = useState(null);

  const fetchReadiness = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await deliveryScheduleApi.getReadiness({ client_id: clientId });
        if (res?.success && res.data) {
          setReport(res.data);
        }
      } catch (err) {
        setError(err?.response?.data?.message || 'Failed to load readiness report');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [clientId]
  );

  useEffect(() => {
    fetchReadiness(false);
    deliveryScheduleApi
      .getModuleConfig()
      .then((res) => {
        if (res?.success && res.data) {
          setModuleConfigMeta(res.data);
          if (res.data.parameters) {
            setConfigForm(res.data.parameters);
          }
        }
      })
      .catch(() => {});
  }, [fetchReadiness]);

  const handleSaveModuleConfig = async (e) => {
    e.preventDefault();
    setSavingConfig(true);
    setConfigToast(null);
    try {
      const payload = {
        ...configForm,
        default_target_doc_type_id: Number(configForm.default_target_doc_type_id) || 1000074,
        default_page_limit: Number(configForm.default_page_limit) || 10,
        default_line_increment: Number(configForm.default_line_increment) || 10,
        default_price_precision: Number(configForm.default_price_precision) || 2,
        max_attachment_size_mb: Number(configForm.max_attachment_size_mb) || 10,
      };
      const res = await deliveryScheduleApi.saveModuleConfig(payload);
      if (res?.success && res.data) {
        setModuleConfigMeta(res.data);
        if (res.data.parameters) setConfigForm(res.data.parameters);
        setConfigToast({ type: 'success', msg: 'Static configuration saved to JSON file.' });
        setTimeout(() => setConfigToast(null), 4000);
      }
    } catch (err) {
      setConfigToast({
        type: 'error',
        msg: err?.response?.data?.message || 'Failed to save configuration',
      });
    } finally {
      setSavingConfig(false);
    }
  };

  const activeTableObj = useMemo(
    () => (report?.tables || []).find((t) => t.table_name === selectedTable) || report?.tables?.[0],
    [report, selectedTable]
  );

  return (
    <ModuleLayout title="Delivery Schedule — Schema & ERD Readiness">
      <div className="max-w-[1600px] mx-auto space-y-5">
        {/* Top Header */}
        <div
          className={`rounded-3xl border px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
          }`}
        >
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/delivery-schedule')}
              className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                isDark
                  ? 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="flex items-center gap-2 text-[10px] font-mono font-bold tracking-widest uppercase text-cyan-500">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>IDEMPIERE SCHEMA &amp; CONFIGURATION INSPECTOR</span>
              </div>
              <h1 className={`text-xl font-extrabold tracking-tight mt-0.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                Delivery Schedule Readiness
              </h1>
              <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Live read-only verification of iDempiere tables, columns, ERD relationships, and Delivery Schedule configs.
              </p>
            </div>
          </div>

          <motion.button
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            type="button"
            onClick={() => fetchReadiness(true)}
            disabled={refreshing || loading}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-xl border text-xs font-mono font-semibold transition cursor-pointer self-start sm:self-center ${
              isDark
                ? 'bg-slate-800/90 hover:bg-slate-700 text-slate-200 border-slate-700'
                : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 text-cyan-500 ${refreshing || loading ? 'animate-spin' : ''}`} />
            <span>Re-Check Schema</span>
          </motion.button>
        </div>

        {loading ? (
          <div className="py-20">
            <PageLoader message="Inspecting iDempiere Delivery Schedule schema..." />
          </div>
        ) : error ? (
          <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-mono">
            {error}
          </div>
        ) : report ? (
          <>
            {/* 4 KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  label: 'Readiness Score',
                  value: `${report.readiness_score}%`,
                  Icon: ShieldCheck,
                  color: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60',
                },
                {
                  label: 'Tables Ready',
                  value: `${report.summary.ready_tables} / ${report.summary.total_tables}`,
                  Icon: Database,
                  color: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60',
                },
                {
                  label: 'Columns Ready',
                  value: `${report.summary.ready_columns} / ${report.summary.total_columns}`,
                  Icon: Table2,
                  color: 'text-cyan-600 dark:text-cyan-400 bg-cyan-50 dark:bg-cyan-950/60',
                },
                {
                  label: 'Configs Ready',
                  value: `${report.summary.ready_configs} / ${report.summary.total_configs}`,
                  Icon: Settings,
                  color: 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60',
                },
              ].map((card) => {
                const Icon = card.Icon;
                return (
                  <div
                    key={card.label}
                    className={`p-4 rounded-2xl border flex items-center justify-between gap-3 ${
                      isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
                    }`}
                  >
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">{card.label}</p>
                      <p className={`text-2xl font-extrabold font-mono mt-0.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        {card.value}
                      </p>
                    </div>
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${card.color}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Tabs */}
            <div
              className={`rounded-2xl border overflow-hidden ${
                isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
              }`}
            >
              <div className={`border-b px-5 ${isDark ? 'border-slate-800 bg-slate-950/40' : 'border-slate-200'}`}>
                <nav className="-mb-px flex space-x-6 overflow-x-auto">
                  {[
                    { id: 'erd', label: 'Interactive ERD', icon: GitBranch },
                    { id: 'tables', label: `Tables & Columns (${report.tables.length})`, icon: Table2 },
                    { id: 'configs', label: `System Configs (${report.configs.length})`, icon: Settings },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`whitespace-nowrap py-3.5 px-1 border-b-2 text-xs font-mono font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                          active
                            ? 'border-cyan-400 text-cyan-400'
                            : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </nav>
              </div>

              <div className="p-5 sm:p-6 space-y-5">
                {activeTab === 'erd' && (
                  <>
                    <InteractiveSalesOrderERD
                      tables={report.tables}
                      edges={report.ERD || report.erd || []}
                      selectedTable={selectedTable}
                      onSelectTable={(name) => setSelectedTable(name)}
                      isDark={isDark}
                    />
                    {activeTableObj && (
                      <div
                        className={`rounded-xl border overflow-hidden ${
                          isDark ? 'border-slate-800 bg-slate-950/40' : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="px-4 py-3 border-b border-slate-200/70 dark:border-slate-800 flex items-center justify-between">
                          <div>
                            <h3 className="text-xs font-mono font-bold">
                              {activeTableObj.display_name} — {activeTableObj.description}
                            </h3>
                            <p className="text-[10px] font-mono text-slate-400">
                              Columns: {(activeTableObj.column_count ?? activeTableObj.columns?.length ?? 0).toLocaleString()} • Dict:{' '}
                              {activeTableObj.exists_in_dict ? 'Yes' : 'No'}
                            </p>
                          </div>
                          <StatusBadge status={activeTableObj.status} />
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs font-mono">
                            <thead className={isDark ? 'bg-slate-950/60 text-slate-400' : 'bg-slate-50 text-slate-500'}>
                              <tr className="text-[10px] uppercase border-b border-slate-200/70 dark:border-slate-800">
                                <th className="py-2.5 px-4 text-left">Column</th>
                                <th className="py-2.5 px-4 text-left">Data Type</th>
                                <th className="py-2.5 px-4 text-left">Reference</th>
                                <th className="py-2.5 px-4 text-left">Note</th>
                                <th className="py-2.5 px-4 text-right">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                              {activeTableObj.columns.map((c) => (
                                <tr key={c.column_name}>
                                  <td className="py-2 px-4 font-bold">{c.column_name}</td>
                                  <td className="py-2 px-4 text-slate-400">{c.data_type || '-'}</td>
                                  <td className="py-2 px-4 text-cyan-500">{c.fk_target || (c.is_pk ? 'PK' : '-')}</td>
                                  <td className="py-2 px-4 text-slate-500 dark:text-slate-400">{c.note}</td>
                                  <td className="py-2 px-4 text-right">
                                    <StatusBadge status={c.status} />
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </>
                )}

                {activeTab === 'tables' && (
                  <div className="space-y-4">
                    {report.tables.map((tbl) => (
                      <div
                        key={tbl.table_name}
                        className={`rounded-xl border overflow-hidden ${
                          isDark ? 'border-slate-800 bg-slate-950/40' : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="px-4 py-3 border-b border-slate-200/70 dark:border-slate-800 flex items-center justify-between">
                          <div>
                            <div className="text-xs font-mono font-bold">
                              {tbl.display_name}{' '}
                              <span className="text-slate-400 font-normal">({tbl.category})</span>
                            </div>
                            <div className="text-[11px] font-mono text-slate-400">
                              {tbl.description} • {(tbl.column_count ?? tbl.columns?.length ?? 0).toLocaleString()} columns
                            </div>
                          </div>
                          <StatusBadge status={tbl.status} />
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs font-mono">
                            <thead className={isDark ? 'bg-slate-950/60 text-slate-400' : 'bg-slate-50 text-slate-500'}>
                              <tr className="text-[10px] uppercase border-b border-slate-200/70 dark:border-slate-800">
                                <th className="py-2 px-4 text-left">Column</th>
                                <th className="py-2 px-4 text-left">Type</th>
                                <th className="py-2 px-4 text-left">Note</th>
                                <th className="py-2 px-4 text-right">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                              {tbl.columns.map((c) => (
                                <tr key={c.column_name}>
                                  <td className="py-2 px-4 font-semibold">{c.column_name}</td>
                                  <td className="py-2 px-4 text-slate-400">{c.data_type || '-'}</td>
                                  <td className="py-2 px-4 text-slate-500 dark:text-slate-400">{c.note}</td>
                                  <td className="py-2 px-4 text-right">
                                    <StatusBadge status={c.status} />
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {activeTab === 'configs' && (
                  <div className="space-y-6">
                    {/* Live Database Config Checks */}
                    <div>
                      <h3
                        className={`text-xs font-mono font-bold uppercase tracking-wider mb-3 flex items-center ${
                          isDark ? 'text-slate-200' : 'text-slate-800'
                        }`}
                      >
                        <span className="w-1 h-4 bg-cyan-400 rounded mr-2.5 inline-block" />
                        Live iDempiere Configuration Checks
                      </h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        {report.configs.map((cfg) => (
                          <div
                            key={cfg.key}
                            className={`p-4 rounded-xl border flex items-start justify-between gap-3 font-mono ${
                              isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
                            }`}
                          >
                            <div>
                              <div className="text-xs font-bold">{cfg.label}</div>
                              <div className="text-[11px] text-slate-400 mt-1">{cfg.detail}</div>
                            </div>
                            <StatusBadge status={cfg.status} />
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Static JSON Module Configuration Form */}
                    <form
                      onSubmit={handleSaveModuleConfig}
                      className={`rounded-2xl border overflow-hidden ${
                        isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
                      }`}
                    >
                      <div
                        className={`px-5 py-4 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          isDark ? 'border-slate-800 bg-slate-900/60' : 'border-slate-100 bg-slate-50/70'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <FileCode2 className="w-4 h-4 text-indigo-500" />
                          <div>
                            <h3 className="text-xs font-mono font-bold uppercase tracking-wider">
                              Static Module Parameters (JSON)
                            </h3>
                            <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                              File: <code>{moduleConfigMeta?.file_path || 'backend/config/delivery_schedule_module_config.json'}</code>
                            </p>
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={savingConfig}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white text-xs font-mono font-bold shadow-md shadow-indigo-500/20 transition cursor-pointer disabled:opacity-50 self-start sm:self-center"
                        >
                          {savingConfig ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Save className="w-3.5 h-3.5" />
                          )}
                          <span>{savingConfig ? 'Saving...' : 'Save Configuration'}</span>
                        </button>
                      </div>

                      <div className="p-5 space-y-4 text-xs font-mono">
                        {configToast && (
                          <div
                            className={`p-3 rounded-xl border text-xs ${
                              configToast.type === 'success'
                                ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                                : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {configToast.msg}
                          </div>
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                          {[
                            {
                              key: 'default_target_doc_type_id',
                              label: 'Default Target Doc Type ID',
                              type: 'number',
                            },
                            {
                              key: 'allowed_doc_types',
                              label: 'Allowed Doc Types (CSV)',
                              type: 'text',
                            },
                            {
                              key: 'allowed_product_categories',
                              label: 'Allowed Product Categories (CSV)',
                              type: 'text',
                            },
                            {
                              key: 'default_page_limit',
                              label: 'Default Page Limit',
                              type: 'number',
                            },
                            {
                              key: 'default_line_increment',
                              label: 'Default Line Increment',
                              type: 'number',
                            },
                            {
                              key: 'default_price_precision',
                              label: 'Default Price Precision',
                              type: 'number',
                            },
                            {
                              key: 'max_attachment_size_mb',
                              label: 'Max Attachment Size (MB)',
                              type: 'number',
                            },
                            {
                              key: 'is_so_trx',
                              label: 'IsSOTrx Flag (Y/N)',
                              type: 'text',
                            },
                            {
                              key: 'is_sales_price_list',
                              label: 'IsSOPriceList Flag (Y/N)',
                              type: 'text',
                            },
                          ].map((field) => (
                            <div key={field.key}>
                              <label className="block text-[10px] uppercase font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                                {field.label}
                              </label>
                              <input
                                type={field.type}
                                value={configForm[field.key] ?? ''}
                                onChange={(e) =>
                                  setConfigForm((prev) => ({
                                    ...prev,
                                    [field.key]: e.target.value,
                                  }))
                                }
                                className={`w-full h-[38px] px-3 rounded-xl border text-xs font-mono outline-none transition ${
                                  isDark
                                    ? 'bg-slate-950 border-slate-800 text-slate-200 focus:border-cyan-500/60'
                                    : 'bg-slate-50/70 border-slate-200 text-slate-800 focus:bg-white focus:border-indigo-500'
                                }`}
                              />
                            </div>
                          ))}
                        </div>

                        <div className="flex flex-wrap items-center gap-6 pt-2">
                          <label className="inline-flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(configForm.allow_reactivate_completed)}
                              onChange={(e) =>
                                setConfigForm((prev) => ({
                                  ...prev,
                                  allow_reactivate_completed: e.target.checked,
                                }))
                              }
                              className="w-4 h-4 rounded accent-cyan-500"
                            />
                            <span>Allow Re-Activate Completed Orders</span>
                          </label>

                          <label className="inline-flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(configForm.is_customer_only)}
                              onChange={(e) =>
                                setConfigForm((prev) => ({
                                  ...prev,
                                  is_customer_only: e.target.checked,
                                }))
                              }
                              className="w-4 h-4 rounded accent-cyan-500"
                            />
                            <span>Filter Business Partners to Customers Only</span>
                          </label>
                        </div>
                      </div>
                    </form>
                  </div>
                )}
              </div>
            </div>
          </>
        ) : null}
      </div>
    </ModuleLayout>
  );
}
