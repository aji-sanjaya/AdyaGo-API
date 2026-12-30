import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useTheme } from '../../../context/ThemeContext';
import { apPaymentApi } from '../../../api/apPayment';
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
  ChevronDown,
  ChevronRight,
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

function InteractiveApPaymentERD({ tables = [], edges = [], selectedTable, onSelectTable, isDark }) {
  const tableMap = useMemo(() => {
    const m = {};
    tables.forEach((t) => {
      m[t.table_name] = t;
    });
    return m;
  }, [tables]);

  const positions = {
    c_bpartner:        { x: 25,  y: 20,  w: 255, h: 150 },
    c_doctype:         { x: 25,  y: 195, w: 255, h: 130 },
    c_bankaccount:     { x: 25,  y: 350, w: 255, h: 150 },
    c_bp_bankaccount:  { x: 25,  y: 525, w: 255, h: 150 },
    c_payment:         { x: 335, y: 20,  w: 290, h: 245 },
    c_paymentallocate: { x: 335, y: 300, w: 290, h: 200 },
    fact_acct:         { x: 680, y: 20,  w: 270, h: 185 },
    c_invoice:         { x: 680, y: 300, w: 270, h: 180 },
  };

  const previewCount = {
    c_payment: 7,
    c_paymentallocate: 5,
    fact_acct: 4,
    c_invoice: 4,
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
    const y1 = aCy > bCy ? a.y : a.y + a.h;
    const y2 = aCy > bCy ? b.y + b.h : b.y;
    return {
      d: `M ${aCx} ${y1} L ${bCx} ${y2}`,
      lx: aCx + 36,
      ly: (y1 + y2) / 2,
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
      {/* Legend Bar */}
      <div
        className={`px-4 sm:px-5 py-3 border-b backdrop-blur-md flex flex-wrap items-center justify-between gap-2 text-xs ${
          isDark ? 'bg-slate-900/80 border-slate-800/80' : 'bg-white/85 border-slate-200/80'
        }`}
      >
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
            <span className="text-slate-500 dark:text-slate-400">Ready</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
            <span className="text-slate-500 dark:text-slate-400">Missing Columns</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
            <span className="text-slate-500 dark:text-slate-400">Missing Table</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-5 h-0.5 bg-violet-500 inline-block" />
            <span className="text-slate-500 dark:text-slate-400">Custom AdyaGo Relation</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-5 h-0.5 bg-blue-500/70 inline-block" />
            <span className="text-slate-500 dark:text-slate-400">Standard iDempiere Relation</span>
          </span>
        </div>
        <span className="text-slate-400">Click any entity card to inspect its columns</span>
      </div>

      {/* Dotted Canvas */}
      <div style={dotPatternStyle} className="relative overflow-x-auto p-3">
        <div className="relative" style={{ width: 980, height: 705 }}>
          <svg width={980} height={705} className="absolute inset-0 pointer-events-none">
            {edges.map((edge, idx) => {
              const geom = getEdgePath(edge);
              if (!geom) return null;
              const stroke = edge.is_custom
                ? isDark
                  ? '#a78bfa'
                  : '#7c3aed'
                : isDark
                  ? '#60a5fa'
                  : '#3b82f6';
              return (
                <g key={`${edge.from}-${edge.to}-${idx}`}>
                  <path
                    d={geom.d}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={edge.is_custom ? 2.2 : 1.75}
                    strokeDasharray={edge.is_custom ? '6 4' : undefined}
                    opacity={0.75}
                  />
                  <text
                    x={geom.lx}
                    y={geom.ly}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="600"
                    fill={isDark ? '#cbd5e1' : '#475569'}
                  >
                    {edge.cardinality || 'N:1'}
                  </text>
                </g>
              );
            })}
          </svg>

          {Object.entries(positions).map(([tblKey, pos]) => {
            const tbl = tableMap[tblKey];
            if (!tbl) return null;
            const isSelected = selectedTable === tbl.table_name;
            const statusBorder =
              tbl.status === 'READY'
                ? 'border-emerald-400/70 dark:border-emerald-500/50'
                : tbl.status === 'MISSING_COLUMNS'
                  ? 'border-amber-400 dark:border-amber-500/60'
                  : 'border-rose-400 dark:border-rose-500/70';
            const maxPreview = previewCount[tblKey] || 3;
            const previewCols = (tbl.columns || []).slice(0, maxPreview);

            return (
              <button
                key={tblKey}
                type="button"
                onClick={() => onSelectTable(tbl.table_name)}
                style={{ left: pos.x, top: pos.y, width: pos.w, minHeight: pos.h }}
                className={`absolute text-left rounded-xl border-2 p-3 transition-all cursor-pointer ${
                  isDark ? 'bg-slate-900/95' : 'bg-white'
                } ${statusBorder} ${
                  isSelected ? 'ring-4 ring-blue-500/25 shadow-xl z-20' : 'shadow-sm hover:shadow-md z-10'
                }`}
              >
                <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-200/80 dark:border-slate-800">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-xs font-bold truncate text-slate-900 dark:text-white">
                        {tbl.display_name || tbl.table_name}
                      </span>
                      {tbl.is_custom && (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300">
                          Custom
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-slate-400 truncate">{tbl.category || 'iDempiere Table'}</p>
                  </div>
                  <StatusBadge status={tbl.status || (tbl.exists ? 'READY' : 'MISSING_TABLE')} />
                </div>
                <div className="space-y-1">
                  {previewCols.map((col) => {
                    const colReady = (col.status || (col.exists ? 'READY' : 'MISSING')) === 'READY';
                    return (
                      <div key={col.column_name} className="flex items-center justify-between gap-2 text-[11px] font-mono">
                        <span className="flex items-center gap-1 min-w-0 truncate">
                          {col.is_pk ? (
                            <KeyRound className="w-3 h-3 text-amber-500 flex-shrink-0" />
                          ) : col.fk_target ? (
                            <Link2 className="w-3 h-3 text-blue-500 flex-shrink-0" />
                          ) : (
                            <span className="w-3 inline-block" />
                          )}
                          <span
                            className={`truncate ${
                              colReady
                                ? 'text-slate-700 dark:text-slate-300'
                                : 'text-rose-600 dark:text-rose-400 font-semibold'
                            }`}
                          >
                            {col.column_name}
                          </span>
                        </span>
                        <span
                          className={`w-2 h-2 rounded-full flex-shrink-0 ${
                            colReady ? 'bg-emerald-500' : 'bg-rose-500'
                          }`}
                        />
                      </div>
                    );
                  })}
                  {(tbl.columns || []).length > previewCols.length && (
                    <p className="text-[10px] text-slate-400 pt-0.5">
                      +{tbl.columns.length - previewCols.length} more columns...
                    </p>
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

export default function ApPaymentReadinessPage() {
  const navigate = useNavigate();
  const { isDark } = useTheme();

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('erd');
  const [selectedTable, setSelectedTable] = useState('c_payment');
  const [tableFilter, setTableFilter] = useState('all');
  const [expandedTables, setExpandedTables] = useState({ c_payment: true, c_paymentallocate: true });
  const [staticCfgMeta, setStaticCfgMeta] = useState(null);
  const [staticParams, setStaticParams] = useState(null);
  const [savingParams, setSavingParams] = useState(false);
  const [paramNotice, setParamNotice] = useState(null);

  const fetchReadiness = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [data, cfgRes] = await Promise.all([
        apPaymentApi.getReadiness(),
        apPaymentApi.getModuleConfig().catch(() => null),
      ]);
      setReport(data);
      if (cfgRes?.data) {
        setStaticCfgMeta(cfgRes.data);
        setStaticParams(cfgRes.data.parameters || null);
      }
    } catch (err) {
      console.error('Failed to load AP Payment readiness:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const handleSaveStaticParams = async (e) => {
    e.preventDefault();
    if (!staticParams) return;
    setSavingParams(true);
    setParamNotice(null);
    try {
      const res = await apPaymentApi.saveModuleConfig({
        ...staticParams,
        default_page_limit: Number(staticParams.default_page_limit) || 10,
        max_attachment_size_mb: Number(staticParams.max_attachment_size_mb) || 10,
        ref_instruction_mode_id: Number(staticParams.ref_instruction_mode_id) || 1000031,
        ref_instruction_session_id: Number(staticParams.ref_instruction_session_id) || 1000032,
        ref_service_code_id: Number(staticParams.ref_service_code_id) || 1000033,
        ref_bank_charge_id: Number(staticParams.ref_bank_charge_id) || 1000034,
      });
      if (res?.data) {
        setStaticCfgMeta(res.data);
        setStaticParams(res.data.parameters);
      }
      setParamNotice({
        type: 'success',
        text: res?.message || 'Static AP Payment parameters saved to JSON file.',
      });
    } catch (err) {
      setParamNotice({
        type: 'error',
        text: err?.response?.data?.message || 'Failed to save static AP Payment module parameters.',
      });
    } finally {
      setSavingParams(false);
    }
  };

  useEffect(() => {
    fetchReadiness();
  }, [fetchReadiness]);

  const summary = report?.summary || {
    total_tables: 0,
    ready_tables: 0,
    total_columns: 0,
    ready_columns: 0,
    total_configs: 0,
    ready_configs: 0,
  };

  const selectedTableObj = useMemo(() => {
    return (report?.tables || []).find((t) => t.table_name === selectedTable) || null;
  }, [report, selectedTable]);

  const missingTablesCount = useMemo(() => {
    return (report?.tables || []).filter((t) => t.status !== 'READY').length;
  }, [report]);

  const filteredTables = useMemo(() => {
    const list = report?.tables || [];
    if (tableFilter === 'missing') return list.filter((t) => t.status !== 'READY');
    if (tableFilter === 'custom') {
      return list.filter((t) => t.is_custom || (t.columns || []).some((c) => c.is_custom));
    }
    return list;
  }, [report, tableFilter]);

  const toggleExpand = (name) => {
    setExpandedTables((prev) => ({ ...prev, [name]: !prev[name] }));
  };

  return (
    <ModuleLayout title="AP Payment Schema & Readiness">
      <div className="max-w-[1600px] mx-auto space-y-5">
        {/* Top Header Card */}
        <div
          className={`rounded-3xl border px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
          }`}
        >
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={() => navigate('/ap-payment')}
              className={`mt-0.5 p-2 rounded-xl border transition cursor-pointer ${
                isDark
                  ? 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
              title="Back to AP Payment"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="flex items-center gap-2 text-[10px] font-mono font-bold tracking-widest uppercase text-cyan-500">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>READ-ONLY IDEMPIERE DIAGNOSTICS</span>
              </div>
              <h1 className={`text-xl sm:text-2xl font-extrabold tracking-tight mt-0.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                AP Payment Readiness &amp; Schema Inspector
              </h1>
              <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Interactive ERD, live schema check (C_Payment, C_PaymentAllocate, Bank Info), and AP Payment system configurations.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 self-start sm:self-center">
            {report && <StatusBadge status={report.overall_status} />}
            <button
              type="button"
              onClick={() => fetchReadiness(true)}
              disabled={refreshing || loading}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-mono font-bold text-white bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-700 hover:to-cyan-600 shadow-md shadow-blue-500/20 transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing || loading ? 'animate-spin' : ''}`} />
              <span>Sync Schema</span>
            </button>
          </div>
        </div>

        {loading ? (
          <div className="py-20">
            <PageLoader message="Inspecting iDempiere AP Payment schema..." />
          </div>
        ) : (
          <>
            {/* 4 KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  label: 'Readiness Score',
                  value: `${report?.readiness_score ?? 0}%`,
                  sub: report?.overall_status || 'READY',
                  Icon: ShieldCheck,
                  color: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60',
                },
                {
                  label: 'Tables Verified',
                  value: `${summary.ready_tables} / ${summary.total_tables}`,
                  sub: 'Core iDempiere tables',
                  Icon: Database,
                  color: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60',
                },
                {
                  label: 'Columns Verified',
                  value: `${summary.ready_columns} / ${summary.total_columns}`,
                  sub: 'Including Bank Info fields',
                  Icon: Table2,
                  color: 'text-cyan-600 dark:text-cyan-400 bg-cyan-50 dark:bg-cyan-950/60',
                },
                {
                  label: 'Configurations',
                  value: `${summary.ready_configs} / ${summary.total_configs}`,
                  sub: 'DocTypes, Banks & Refs',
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
                      <p className={`text-2xl font-extrabold mt-0.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        {card.value}
                      </p>
                      <p className="text-[11px] font-mono text-slate-400 mt-0.5">{card.sub}</p>
                    </div>
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${card.color}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Unified Tabbed Card */}
            <div
              className={`rounded-3xl border overflow-hidden ${
                isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
              }`}
            >
              <div className={`px-5 pt-4 border-b flex items-center gap-1 overflow-x-auto ${isDark ? 'border-slate-800' : 'border-slate-200/80'}`}>
                {[
                  { id: 'erd', label: 'ERD Diagram', Icon: GitBranch },
                  { id: 'tables', label: 'Tables & Columns', Icon: Table2 },
                  { id: 'configs', label: 'System Configs', Icon: Settings },
                ].map(({ id, label, Icon }) => {
                  const active = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setActiveTab(id)}
                      className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-mono font-bold border-b-2 transition cursor-pointer whitespace-nowrap ${
                        active
                          ? 'border-cyan-500 text-cyan-500'
                          : isDark
                            ? 'border-transparent text-slate-400 hover:text-slate-200'
                            : 'border-transparent text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="p-5 sm:p-6">

            {/* TAB: ERD (Interactive Diagram + Inspector Sidebar) */}
            {report && activeTab === 'erd' && (
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                <div className="xl:col-span-9">
                  <InteractiveApPaymentERD
                    tables={report.tables || []}
                    edges={report.erd || []}
                    selectedTable={selectedTable}
                    onSelectTable={setSelectedTable}
                    isDark={isDark}
                  />
                </div>
                <div
                  className={`xl:col-span-3 rounded-2xl border p-4 h-fit ${
                    isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
                  }`}
                >
                  {selectedTableObj ? (
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-mono text-sm font-bold">{selectedTableObj.display_name || selectedTableObj.table_name}</p>
                          <p className="text-[11px] text-slate-400">{selectedTableObj.category || 'iDempiere Table'}</p>
                        </div>
                        <StatusBadge status={selectedTableObj.status || (selectedTableObj.exists ? 'READY' : 'MISSING_TABLE')} />
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{selectedTableObj.description}</p>
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <div className="rounded-lg p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800">
                          <span className="text-slate-400 block">PostgreSQL DB</span>
                          <span className="font-semibold">{selectedTableObj.exists_in_db ?? selectedTableObj.exists ? 'Present' : 'Missing'}</span>
                        </div>
                        <div className="rounded-lg p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800">
                          <span className="text-slate-400 block">AD_Table Dict</span>
                          <span className="font-semibold">{selectedTableObj.exists_in_dict ? 'Present' : 'Missing'}</span>
                        </div>
                      </div>
                      <div className="space-y-1.5 max-h-[460px] overflow-y-auto pr-1">
                        {(selectedTableObj.columns || []).map((col) => {
                          const colStatus = col.status || (col.exists ? 'READY' : 'MISSING');
                          return (
                            <div
                              key={col.column_name}
                              className={`rounded-lg px-2.5 py-2 border text-[11px] flex items-center justify-between gap-2 ${
                                colStatus === 'READY'
                                  ? isDark
                                    ? 'bg-slate-950/60 border-slate-800'
                                    : 'bg-slate-50 border-slate-200/70'
                                  : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800'
                              }`}
                            >
                              <div className="min-w-0">
                                <p className="font-mono font-semibold truncate">{col.column_name}</p>
                                <p className="text-[10px] text-slate-400">
                                  {col.data_type || 'unknown'}
                                  {col.is_custom ? ' · Custom' : ''}
                                </p>
                              </div>
                              <StatusBadge status={colStatus} />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400">Select an entity card to inspect its columns.</p>
                  )}
                </div>
              </div>
            )}

            {/* TAB: TABLES & COLUMNS */}
            {report && activeTab === 'tables' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { id: 'all', label: `All Tables (${(report.tables || []).length})` },
                    { id: 'missing', label: `Missing Only (${missingTablesCount})` },
                    { id: 'custom', label: 'Custom AdyaGo Schema' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setTableFilter(f.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        tableFilter === f.id
                          ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-300'
                          : isDark
                            ? 'bg-slate-900 border-slate-800 text-slate-400'
                            : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-3">
                  {filteredTables.map((tbl) => {
                    const isOpen = Boolean(expandedTables[tbl.table_name]);
                    return (
                      <div
                        key={tbl.table_name}
                        className={`rounded-2xl border overflow-hidden ${
                          isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleExpand(tbl.table_name)}
                          className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {isOpen ? (
                              <ChevronDown className="w-4 h-4 text-slate-400 flex-shrink-0" />
                            ) : (
                              <ChevronRight className="w-4 h-4 text-slate-400 flex-shrink-0" />
                            )}
                            <Database className="w-4 h-4 text-blue-500 flex-shrink-0" />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-sm font-bold">{tbl.display_name || tbl.table_name}</span>
                                <span className="text-[11px] text-slate-400">{tbl.category}</span>
                                {tbl.is_custom && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300">
                                    Custom Table
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">{tbl.description}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-3 flex-shrink-0">
                            <span className="hidden sm:inline text-[11px] text-slate-400">
                              DB: {tbl.exists_in_db ? 'OK' : 'Missing'} · Dict: {tbl.exists_in_dict ? 'OK' : 'Missing'}
                            </span>
                            <StatusBadge status={tbl.status} />
                          </div>
                        </button>

                        {isOpen && (
                          <div className="border-t border-slate-200/80 dark:border-slate-800 overflow-x-auto">
                            <table className="w-full text-xs">
                              <thead className={isDark ? 'bg-slate-950/70 text-slate-400' : 'bg-slate-50 text-slate-500'}>
                                <tr>
                                  <th className="text-left px-5 py-2.5 font-semibold">Column</th>
                                  <th className="text-left px-4 py-2.5 font-semibold">Actual DB Type</th>
                                  <th className="text-left px-4 py-2.5 font-semibold">DB</th>
                                  <th className="text-left px-4 py-2.5 font-semibold">Note</th>
                                  <th className="text-right px-5 py-2.5 font-semibold">Status</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/80">
                                {(tbl.columns || []).map((col) => (
                                  <tr key={col.column_name}>
                                    <td className="px-5 py-2.5 font-mono font-semibold">
                                      <span className="inline-flex items-center gap-1.5">
                                        {col.column_name}
                                        {col.is_custom && (
                                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300">
                                            Custom
                                          </span>
                                        )}
                                      </span>
                                    </td>
                                    <td className="px-4 py-2.5 font-mono text-slate-500">{col.data_type || '-'}</td>
                                    <td className="px-4 py-2.5">{col.exists ? 'Yes' : 'No'}</td>
                                    <td className="px-4 py-2.5 text-slate-500 dark:text-slate-400">{col.note}</td>
                                    <td className="px-5 py-2.5 text-right">
                                      <StatusBadge status={col.status || (col.exists ? 'READY' : 'MISSING')} />
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB: CONFIGURATIONS */}
            {report && activeTab === 'configs' && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-sm font-bold mb-3">iDempiere Live Configurations</h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {(report?.configs || []).map((cfg) => (
                      <div
                        key={cfg.key}
                        className={`rounded-2xl border p-5 space-y-2 ${
                          isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-bold">{cfg.label}</p>
                            <p className="text-[11px] font-mono text-slate-400">{cfg.key}</p>
                          </div>
                          <StatusBadge status={cfg.status} />
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300">{cfg.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {staticParams && (
                  <form
                    onSubmit={handleSaveStaticParams}
                    className={`rounded-2xl border p-5 space-y-4 ${
                      isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-slate-800">
                      <div>
                        <div className="flex items-center gap-2">
                          <FileCode2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                          <h2 className="text-sm font-bold">Static Module Parameters (File-Based)</h2>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                          Stored safely on server disk at{' '}
                          <code className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                            {staticCfgMeta?.file_path || 'backend/config/ap_payment_module_config.json'}
                          </code>{' '}
                          ({staticCfgMeta?.format || 'JSON'}, mode {staticCfgMeta?.permission || '0640'}) — no database table required.
                        </p>
                      </div>
                      <button
                        type="submit"
                        disabled={savingParams}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition-colors cursor-pointer disabled:opacity-50 flex-shrink-0"
                      >
                        {savingParams ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                        <span>Save Parameters</span>
                      </button>
                    </div>

                    {paramNotice && (
                      <div
                        className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                          paramNotice.type === 'success'
                            ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                            : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {paramNotice.text}
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                      <div>
                        <label className="block text-slate-500 dark:text-slate-400 font-medium mb-1">Default Document Base Type</label>
                        <input
                          type="text"
                          value={staticParams.default_doc_base_type || ''}
                          onChange={(e) => setStaticParams((p) => ({ ...p, default_doc_base_type: e.target.value.toUpperCase() }))}
                          className={`w-full px-3 py-2 rounded-xl border font-mono outline-none ${isDark ? 'bg-slate-950 border-slate-800 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'}`}
                        />
                      </div>
                      <div>
                        <label className="block text-slate-500 dark:text-slate-400 font-medium mb-1">Default Tender Type</label>
                        <input
                          type="text"
                          value={staticParams.default_tender_type || ''}
                          onChange={(e) => setStaticParams((p) => ({ ...p, default_tender_type: e.target.value.toUpperCase() }))}
                          className={`w-full px-3 py-2 rounded-xl border font-mono outline-none ${isDark ? 'bg-slate-950 border-slate-800 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'}`}
                        />
                      </div>
                      <div>
                        <label className="block text-slate-500 dark:text-slate-400 font-medium mb-1">Workflow Process Value</label>
                        <input
                          type="text"
                          value={staticParams.workflow_process_value || ''}
                          onChange={(e) => setStaticParams((p) => ({ ...p, workflow_process_value: e.target.value }))}
                          className={`w-full px-3 py-2 rounded-xl border font-mono outline-none ${isDark ? 'bg-slate-950 border-slate-800 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'}`}
                        />
                      </div>
                      <div>
                        <label className="block text-slate-500 dark:text-slate-400 font-medium mb-1">Default List Page Limit (5–100)</label>
                        <input
                          type="number"
                          min="5"
                          max="100"
                          value={staticParams.default_page_limit ?? 10}
                          onChange={(e) => setStaticParams((p) => ({ ...p, default_page_limit: e.target.value }))}
                          className={`w-full px-3 py-2 rounded-xl border outline-none ${isDark ? 'bg-slate-950 border-slate-800 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'}`}
                        />
                      </div>
                      <div>
                        <label className="block text-slate-500 dark:text-slate-400 font-medium mb-1">Max Attachment Size (MB, 1–50)</label>
                        <input
                          type="number"
                          min="1"
                          max="50"
                          value={staticParams.max_attachment_size_mb ?? 10}
                          onChange={(e) => setStaticParams((p) => ({ ...p, max_attachment_size_mb: e.target.value }))}
                          className={`w-full px-3 py-2 rounded-xl border outline-none ${isDark ? 'bg-slate-950 border-slate-800 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'}`}
                        />
                      </div>
                      <div>
                        <label className="block text-slate-500 dark:text-slate-400 font-medium mb-1">Ref ID: Instruction Mode</label>
                        <input
                          type="number"
                          value={staticParams.ref_instruction_mode_id ?? 1000031}
                          onChange={(e) => setStaticParams((p) => ({ ...p, ref_instruction_mode_id: e.target.value }))}
                          className={`w-full px-3 py-2 rounded-xl border font-mono outline-none ${isDark ? 'bg-slate-950 border-slate-800 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'}`}
                        />
                      </div>
                      <div>
                        <label className="block text-slate-500 dark:text-slate-400 font-medium mb-1">Ref ID: Instruction Session</label>
                        <input
                          type="number"
                          value={staticParams.ref_instruction_session_id ?? 1000032}
                          onChange={(e) => setStaticParams((p) => ({ ...p, ref_instruction_session_id: e.target.value }))}
                          className={`w-full px-3 py-2 rounded-xl border font-mono outline-none ${isDark ? 'bg-slate-950 border-slate-800 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'}`}
                        />
                      </div>
                      <div>
                        <label className="block text-slate-500 dark:text-slate-400 font-medium mb-1">Ref ID: Service Code</label>
                        <input
                          type="number"
                          value={staticParams.ref_service_code_id ?? 1000033}
                          onChange={(e) => setStaticParams((p) => ({ ...p, ref_service_code_id: e.target.value }))}
                          className={`w-full px-3 py-2 rounded-xl border font-mono outline-none ${isDark ? 'bg-slate-950 border-slate-800 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'}`}
                        />
                      </div>
                      <div>
                        <label className="block text-slate-500 dark:text-slate-400 font-medium mb-1">Ref ID: Bank Charge</label>
                        <input
                          type="number"
                          value={staticParams.ref_bank_charge_id ?? 1000034}
                          onChange={(e) => setStaticParams((p) => ({ ...p, ref_bank_charge_id: e.target.value }))}
                          className={`w-full px-3 py-2 rounded-xl border font-mono outline-none ${isDark ? 'bg-slate-950 border-slate-800 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'}`}
                        />
                      </div>
                      <div>
                        <label className="block text-slate-500 dark:text-slate-400 font-medium mb-1">PDF Col 2 Label</label>
                        <input
                          type="text"
                          value={staticParams.pdf_signature_col2_fallback || ''}
                          onChange={(e) => setStaticParams((p) => ({ ...p, pdf_signature_col2_fallback: e.target.value }))}
                          className={`w-full px-3 py-2 rounded-xl border outline-none ${isDark ? 'bg-slate-950 border-slate-800 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'}`}
                        />
                      </div>
                      <div>
                        <label className="block text-slate-500 dark:text-slate-400 font-medium mb-1">PDF Col 3 Label</label>
                        <input
                          type="text"
                          value={staticParams.pdf_signature_col3_fallback || ''}
                          onChange={(e) => setStaticParams((p) => ({ ...p, pdf_signature_col3_fallback: e.target.value }))}
                          className={`w-full px-3 py-2 rounded-xl border outline-none ${isDark ? 'bg-slate-950 border-slate-800 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'}`}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
                      {[
                        { key: 'require_allocation_before_complete', label: 'Require Allocation Before Complete' },
                        { key: 'allow_manual_allocation', label: 'Allow Manual Allocation' },
                        { key: 'auto_sync_payamt_from_allocations', label: 'Auto Sync PayAmt from Allocations' },
                        { key: 'allow_reverse_completed', label: 'Allow Reverse Completed' },
                      ].map((item) => (
                        <label
                          key={item.key}
                          className={`flex items-center gap-2.5 p-3 rounded-xl border text-xs font-medium cursor-pointer ${
                            isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-slate-50 border-slate-200/80'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(staticParams[item.key])}
                            onChange={(e) => setStaticParams((p) => ({ ...p, [item.key]: e.target.checked }))}
                            className="rounded"
                          />
                          <span>{item.label}</span>
                        </label>
                      ))}
                    </div>
                  </form>
                )}
              </div>
            )}
              </div>
            </div>
          </>
        )}
      </div>
    </ModuleLayout>
  );
}
