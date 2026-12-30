import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../../../context/ThemeContext';
import { arReceiptApi } from '../../../api/arReceipt';
import ModuleLayout from '../../../layouts/ModuleLayout';
import PageLoader from '../../../components/ui/PageLoader';
import {
  ArrowLeft,
  RefreshCw,
  CheckCircle2,
  Table2,
  GitBranch,
  Settings,
  Save,
  Loader2,
  ShieldCheck,
  KeyRound,
  Link2,
  Check,
  FileCode2,
  Database,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';

const NODE_POSITIONS = {
  c_bpartner: { x: 24, y: 30, w: 225, h: 185, title: 'C_BPartner' },
  c_bankaccount: { x: 24, y: 265, w: 225, h: 175, title: 'C_BankAccount' },
  c_doctype: { x: 24, y: 490, w: 225, h: 165, title: 'C_DocType' },
  c_payment: { x: 325, y: 120, w: 245, h: 205, title: 'C_Payment' },
  c_allocationhdr: { x: 325, y: 410, w: 245, h: 175, title: 'C_AllocationHdr' },
  c_paymentallocate: { x: 650, y: 30, w: 245, h: 205, title: 'C_PaymentAllocate' },
  c_invoice: { x: 650, y: 285, w: 245, h: 205, title: 'C_Invoice' },
  fact_acct: { x: 650, y: 540, w: 245, h: 185, title: 'Fact_Acct' },
};

function InteractiveArReceiptERD({ tables = [], edges = [], selectedTable, onSelectTable, isDark }) {
  const tableMap = Object.fromEntries(tables.map((t) => [t.table_name, t]));

  const getEdgePath = (edge) => {
    const a = NODE_POSITIONS[edge.from];
    const b = NODE_POSITIONS[edge.to];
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

  return (
    <div
      className={`rounded-2xl border overflow-hidden ${
        isDark ? 'border-slate-800 bg-slate-950/70' : 'border-slate-200 bg-white'
      }`}
    >
      <div
        className={`px-5 py-3 border-b flex items-center justify-between text-[11px] font-mono ${
          isDark ? 'border-slate-800 text-slate-400' : 'border-slate-100 text-slate-500'
        }`}
      >
        <span className="font-bold uppercase tracking-wider">
          INTERACTIVE AR RECEIPT ENTITY RELATIONSHIP DIAGRAM
        </span>
        <span>Click any table node to inspect its columns</span>
      </div>

      <div
        className="relative overflow-x-auto p-4"
        style={{
          backgroundImage: isDark
            ? 'radial-gradient(rgba(148,163,184,0.16) 1px, transparent 1px)'
            : 'radial-gradient(rgba(148,163,184,0.3) 1px, transparent 1px)',
          backgroundSize: '18px 18px',
        }}
      >
        <div className="relative mx-auto" style={{ width: 920, height: 780 }}>
          {/* SVG Connectors */}
          <svg className="absolute inset-0 w-full h-full pointer-events-none" width={920} height={780}>
            {edges.map((edge, idx) => {
              const geom = getEdgePath(edge);
              if (!geom) return null;
              const isHighlighted = edge.from === selectedTable || edge.to === selectedTable;
              return (
                <g key={idx}>
                  <path
                    d={geom.d}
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
                  />
                  <text
                    x={geom.lx}
                    y={geom.ly}
                    textAnchor="middle"
                    className="text-[9px] font-mono"
                    fill={isHighlighted ? (isDark ? '#67e8f9' : '#4338ca') : '#94a3b8'}
                  >
                    1 : N
                  </text>
                </g>
              );
            })}
          </svg>

          {/* Table Node Cards */}
          {Object.entries(NODE_POSITIONS).map(([tblKey, pos]) => {
            const tbl = tableMap[tblKey];
            const isSelected = selectedTable === tblKey;
            const keyCols = tbl?.key_columns || [];
            const shownCols = keyCols.slice(0, 5);
            const moreCount = Math.max(0, keyCols.length - shownCols.length);

            return (
              <div
                key={tblKey}
                onClick={() => onSelectTable(tblKey)}
                style={{ left: pos.x, top: pos.y, width: pos.w }}
                className={`absolute z-10 rounded-xl border transition-all cursor-pointer font-mono overflow-hidden ${
                  isSelected
                    ? isDark
                      ? 'bg-slate-900 border-cyan-400 ring-2 ring-cyan-500/30 shadow-lg shadow-cyan-950/50'
                      : 'bg-white border-indigo-500 ring-2 ring-indigo-500/20 shadow-lg'
                    : isDark
                    ? 'bg-slate-900/95 border-slate-800 hover:border-slate-600 shadow-md'
                    : 'bg-white border-slate-200 hover:border-indigo-300 shadow-sm'
                }`}
              >
                <div
                  className={`px-3.5 py-2.5 border-b flex items-center justify-between gap-2 ${
                    isDark ? 'border-slate-800 bg-slate-950/60' : 'border-slate-100 bg-slate-50/70'
                  }`}
                >
                  <div>
                    <div className={`text-xs font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                      {pos.title}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {tbl?.columns?.length || 0} columns
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      tbl?.exists
                        ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                        : 'bg-rose-500/15 text-rose-500 border border-rose-500/30'
                    }`}
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    <span>{tbl?.exists ? 'Ready' : 'Missing'}</span>
                  </span>
                </div>

                <div className="px-3.5 py-2 space-y-1 text-[10px]">
                  {shownCols.map((col, i) => {
                    const isPK = i === 0;
                    const isFK = !isPK && col.endsWith('_id');
                    const colExists = (tbl?.columns || []).includes(col);
                    return (
                      <div key={col} className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 truncate text-slate-600 dark:text-slate-300">
                          {isPK ? (
                            <KeyRound className="w-3 h-3 text-amber-500 shrink-0" />
                          ) : isFK ? (
                            <Link2 className="w-3 h-3 text-cyan-500 shrink-0" />
                          ) : (
                            <span className="w-3 inline-block" />
                          )}
                          <span className="truncate">{col}</span>
                        </span>
                        <span className={colExists ? 'text-emerald-500' : 'text-rose-500'}>
                          {colExists ? '✓' : '✗'}
                        </span>
                      </div>
                    );
                  })}
                  {moreCount > 0 && (
                    <div className="text-[9px] text-slate-400 pt-0.5">+{moreCount} more columns...</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function ArReceiptReadinessPage() {
  const navigate = useNavigate();
  const { isDark } = useTheme();

  const [activeTab, setActiveTab] = useState('erd');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [selectedTable, setSelectedTable] = useState('c_payment');
  const [tableFilter, setTableFilter] = useState('all');
  const [expandedTables, setExpandedTables] = useState({ c_payment: true, c_paymentallocate: true });

  const [config, setConfig] = useState(null);
  const [savingCfg, setSavingCfg] = useState(false);
  const [toast, setToast] = useState(null);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [rdRes, cfgRes] = await Promise.all([
        arReceiptApi.getReadiness(),
        arReceiptApi.getModuleConfig().catch(() => null),
      ]);
      if (rdRes?.success && rdRes.data) setData(rdRes.data);
      if (cfgRes?.success && cfgRes.data) setConfig(cfgRes.data);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    if (!config) return;
    setSavingCfg(true);
    setToast(null);
    try {
      const res = await arReceiptApi.saveModuleConfig(config);
      if (res?.success && res.data) {
        setConfig(res.data);
        setToast({ type: 'success', text: 'AR Receipt module configuration saved successfully.' });
      }
    } catch (err) {
      setToast({ type: 'error', text: err?.response?.data?.error || err?.response?.data?.message || 'Failed to save configuration.' });
    } finally {
      setSavingCfg(false);
    }
  };

  const activeTableObj = (data?.tables || []).find((t) => t.table_name === selectedTable) || data?.tables?.[0] || null;

  return (
    <ModuleLayout title="AR Receipt Readiness">
      <div className="max-w-[1600px] mx-auto space-y-5">
        {/* Top Header Card */}
        <div
          className={`rounded-3xl border px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
          }`}
        >
          <div className="flex items-center gap-3.5">
            <button
              type="button"
              onClick={() => navigate('/ar-receipt')}
              className={`p-2.5 rounded-xl border transition cursor-pointer ${
                isDark ? 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800' : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
              title="Back to AR Receipts"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="flex items-center gap-2 text-[10px] font-mono font-bold tracking-widest uppercase text-cyan-500">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>READ-ONLY IDEMPIERE DIAGNOSTICS</span>
              </div>
              <h1 className={`text-xl font-extrabold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                AR Receipt — Schema &amp; ERD Readiness
              </h1>
              <p className="text-xs font-mono text-slate-400">
                Interactive ERD, live PostgreSQL table verification, and system configuration
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={fetchAll}
            disabled={loading}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-mono font-semibold cursor-pointer self-start sm:self-center ${
              isDark ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700' : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 text-cyan-500 ${loading ? 'animate-spin' : ''}`} />
            <span>Re-Check</span>
          </button>
        </div>

        {loading ? (
          <div className="py-20">
            <PageLoader message="Inspecting AR Receipt Schema..." />
          </div>
        ) : (
          <div className={`rounded-3xl border overflow-hidden ${isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
            {/* Top Tabs matching /ar-invoice/readiness */}
            <div className={`px-6 border-b flex items-center gap-6 overflow-x-auto ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
              <button
                type="button"
                onClick={() => setActiveTab('erd')}
                className={`py-3.5 text-xs font-mono font-bold inline-flex items-center gap-2 border-b-2 transition cursor-pointer whitespace-nowrap ${
                  activeTab === 'erd' ? 'border-cyan-500 text-cyan-500' : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                }`}
              >
                <GitBranch className="w-3.5 h-3.5" />
                <span>Interactive ERD</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('tables')}
                className={`py-3.5 text-xs font-mono font-bold inline-flex items-center gap-2 border-b-2 transition cursor-pointer whitespace-nowrap ${
                  activeTab === 'tables' ? 'border-cyan-500 text-cyan-500' : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>Tables &amp; Columns ({data?.total_tables || 0})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('config')}
                className={`py-3.5 text-xs font-mono font-bold inline-flex items-center gap-2 border-b-2 transition cursor-pointer whitespace-nowrap ${
                  activeTab === 'config' ? 'border-cyan-500 text-cyan-500' : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                }`}
              >
                <Settings className="w-3.5 h-3.5" />
                <span>System Configs</span>
              </button>
            </div>

            {activeTab === 'erd' && (
              <div className="p-5 sm:p-6 space-y-5">
                <InteractiveArReceiptERD
                  tables={data?.tables || []}
                  edges={data?.edges || []}
                  selectedTable={selectedTable}
                  onSelectTable={setSelectedTable}
                  isDark={isDark}
                />

                {activeTableObj && (
                  <div className={`rounded-xl border overflow-hidden ${isDark ? 'border-slate-800 bg-slate-950/40' : 'border-slate-200 bg-white'}`}>
                    <div className={`px-4 py-3 border-b flex items-center justify-between ${isDark ? 'border-slate-800' : 'border-slate-200/70'}`}>
                      <div>
                        <div className={`text-xs font-mono font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                          {NODE_POSITIONS[activeTableObj.table_name]?.title || activeTableObj.table_name}{' '}
                          <span className="text-slate-400 font-normal">({activeTableObj.role})</span>
                        </div>
                        <div className="text-[11px] font-mono text-slate-400">
                          {(activeTableObj.columns || []).length} columns
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                          activeTableObj.exists
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                            : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                        }`}
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>{activeTableObj.exists ? 'Ready' : 'Missing'}</span>
                      </span>
                    </div>
                    <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
                      <table className="w-full text-xs font-mono">
                        <thead className={`sticky top-0 ${isDark ? 'bg-slate-950 text-slate-400' : 'bg-slate-50 text-slate-500'}`}>
                          <tr className={`text-[10px] uppercase border-b ${isDark ? 'border-slate-800' : 'border-slate-200/70'}`}>
                            <th className="py-2 px-4 text-left">Column</th>
                            <th className="py-2 px-4 text-left">Key / Role</th>
                            <th className="py-2 px-4 text-left">Category</th>
                            <th className="py-2 px-4 text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className={`divide-y ${isDark ? 'divide-slate-800/80' : 'divide-slate-100'}`}>
                          {(activeTableObj.key_columns || []).map((col, idx) => {
                            const isPK = idx === 0;
                            const isFK = !isPK && col.endsWith('_id');
                            const isCustom = (activeTableObj.custom_columns || []).includes(col);
                            const existsInDb = (activeTableObj.columns || []).includes(col);
                            return (
                              <tr key={col} className={isDark ? 'hover:bg-slate-900/40' : 'hover:bg-slate-50/70'}>
                                <td className={`py-2 px-4 font-semibold flex items-center gap-1.5 ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                                  {isPK && <KeyRound className="w-3 h-3 text-amber-500 shrink-0" />}
                                  {!isPK && isFK && <Link2 className="w-3 h-3 text-cyan-500 shrink-0" />}
                                  <span>{col}</span>
                                  {isCustom && (
                                    <span className="ml-1 px-1.5 py-0.2 rounded text-[9px] font-bold uppercase bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                                      Custom
                                    </span>
                                  )}
                                </td>
                                <td className="py-2 px-4 text-cyan-500">
                                  {isPK ? 'Primary Key (PK)' : isFK ? 'Foreign Key (FK)' : '-'}
                                </td>
                                <td className="py-2 px-4 text-slate-400">
                                  {isCustom ? 'Custom Column (AR Receipt)' : 'Standard iDempiere Column'}
                                </td>
                                <td className="py-2 px-4 text-right">
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                      existsInDb
                                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                        : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                                    }`}
                                  >
                                    <CheckCircle2 className="w-3 h-3" />
                                    <span>{existsInDb ? 'Ready' : 'Missing'}</span>
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'tables' && (() => {
              const allTables = data?.tables || [];
              const missingCount = allTables.filter((t) => !t.exists).length;
              const filteredTables = allTables.filter((t) => {
                if (tableFilter === 'missing') return !t.exists;
                if (tableFilter === 'custom') return (t.custom_columns || []).length > 0;
                return true;
              });
              const toggleExpand = (name) => {
                setExpandedTables((prev) => ({ ...prev, [name]: !prev[name] }));
              };

              return (
                <div className="p-5 sm:p-6 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {[
                      { id: 'all', label: `All Tables (${allTables.length})` },
                      { id: 'missing', label: `Missing Only (${missingCount})` },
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
                    {filteredTables.map((t) => {
                      const isOpen = Boolean(expandedTables[t.table_name]);
                      return (
                        <div
                          key={t.table_name}
                          className={`rounded-2xl border overflow-hidden ${
                            isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => toggleExpand(t.table_name)}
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
                                  <span className="font-mono text-sm font-bold">
                                    {NODE_POSITIONS[t.table_name]?.title || t.table_name}
                                  </span>
                                  <span className="text-[11px] text-slate-400">{(t.columns || []).length} columns</span>
                                </div>
                                <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">{t.role}</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-3 flex-shrink-0">
                              <span className="hidden sm:inline text-[11px] text-slate-400">
                                DB: {t.exists ? 'OK' : 'Missing'}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                                  t.exists
                                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                    : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                                }`}
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>{t.exists ? 'Ready' : 'Missing'}</span>
                              </span>
                            </div>
                          </button>

                          {isOpen && (
                            <div className="border-t border-slate-200/80 dark:border-slate-800 overflow-x-auto">
                              <table className="w-full text-xs">
                                <thead className={isDark ? 'bg-slate-950/70 text-slate-400' : 'bg-slate-50 text-slate-500'}>
                                  <tr>
                                    <th className="text-left px-5 py-2.5 font-semibold">Column</th>
                                    <th className="text-left px-4 py-2.5 font-semibold">Key / Role</th>
                                    <th className="text-left px-4 py-2.5 font-semibold">Category</th>
                                    <th className="text-left px-4 py-2.5 font-semibold">DB</th>
                                    <th className="text-right px-5 py-2.5 font-semibold">Status</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/80">
                                  {(t.key_columns || []).map((col, idx) => {
                                    const isPK = idx === 0;
                                    const isFK = !isPK && col.endsWith('_id');
                                    const isCustom = (t.custom_columns || []).includes(col);
                                    const existsInDb = (t.columns || []).includes(col);
                                    return (
                                      <tr key={col}>
                                        <td className="px-5 py-2.5 font-mono font-semibold">
                                          <span className="inline-flex items-center gap-1.5">
                                            {isPK && <KeyRound className="w-3 h-3 text-amber-500 shrink-0" />}
                                            {!isPK && isFK && <Link2 className="w-3 h-3 text-cyan-500 shrink-0" />}
                                            <span>{col}</span>
                                            {isCustom && (
                                              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300">
                                                Custom
                                              </span>
                                            )}
                                          </span>
                                        </td>
                                        <td className="px-4 py-2.5 font-mono text-cyan-500">
                                          {isPK ? 'Primary Key (PK)' : isFK ? 'Foreign Key (FK)' : '-'}
                                        </td>
                                        <td className="px-4 py-2.5 text-slate-500 dark:text-slate-400">
                                          {isCustom ? 'Custom Column (AR Receipt)' : 'Standard iDempiere Column'}
                                        </td>
                                        <td className="px-4 py-2.5">{existsInDb ? 'Yes' : 'No'}</td>
                                        <td className="px-5 py-2.5 text-right">
                                          <span
                                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                              existsInDb
                                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                                : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                                            }`}
                                          >
                                            <CheckCircle2 className="w-3 h-3" />
                                            <span>{existsInDb ? 'Ready' : 'Missing'}</span>
                                          </span>
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {activeTab === 'config' && (
              <div className="p-5 sm:p-6 space-y-6">
                {/* Live Diagnostic Config Cards */}
                {(data?.configs || []).length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {(data?.configs || []).map((cfg) => (
                      <div
                        key={cfg.key}
                        className={`p-4 rounded-xl border flex items-start justify-between gap-3 font-mono ${
                          isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
                        }`}
                      >
                        <div>
                          <div className={`text-xs font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>{cfg.label}</div>
                          <div className="text-[11px] text-slate-400 mt-1">{cfg.detail}</div>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 ${
                            cfg.status === 'READY'
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                          }`}
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>{cfg.status === 'READY' ? 'Ready' : cfg.status}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Static Module Parameters (JSON) */}
                <form
                  onSubmit={handleSaveConfig}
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
                        <h3 className={`text-xs font-mono font-bold uppercase tracking-wider ${isDark ? 'text-white' : 'text-slate-900'}`}>
                          Static Module Parameters (JSON)
                        </h3>
                        <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                          File: <code>{config?.file_path || 'backend/config/ar_receipt_module_config.json'}</code>
                        </p>
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={savingCfg}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white text-xs font-mono font-bold shadow-md cursor-pointer disabled:opacity-50"
                    >
                      {savingCfg ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                      <span>{savingCfg ? 'Saving...' : 'Save Configuration'}</span>
                    </button>
                  </div>

                  <div className="p-5 space-y-5 text-xs font-mono">
                    {toast && (
                      <div
                        className={`p-3 rounded-xl border ${
                          toast.type === 'error'
                            ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 text-rose-700 dark:text-rose-300'
                            : 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {toast.text}
                      </div>
                    )}

                    {config && (
                      <>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                          {[
                            { key: 'default_doc_type_id', label: 'Default AR Receipt Doc Type ID', type: 'number' },
                            { key: 'is_receipt', label: 'IsReceipt Flag (Y/N)', type: 'text' },
                            { key: 'default_currency_iso', label: 'Default Currency ISO', type: 'text' },
                            { key: 'default_payment_rule', label: 'Default Payment Rule', type: 'text' },
                            { key: 'default_page_limit', label: 'Default Page Limit', type: 'number' },
                            { key: 'max_attachment_size_mb', label: 'Max Attachment Size (MB)', type: 'number' },
                            { key: 'max_chat_image_size_mb', label: 'Max Chat Image Size (MB)', type: 'number' },
                          ].map((f) => {
                            const matchedDocType =
                              f.key === 'default_doc_type_id'
                                ? (config.available_doc_types || []).find(
                                    (dt) => Number(dt.id) === Number(config.default_doc_type_id)
                                  )
                                : null;
                            return (
                              <div key={f.key}>
                                <label className="block text-[10px] uppercase font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                                  {f.label}
                                </label>
                                <input
                                  type={f.type}
                                  value={config[f.key] ?? ''}
                                  onChange={(e) =>
                                    setConfig((prev) => ({
                                      ...prev,
                                      [f.key]: f.type === 'number' ? Number(e.target.value) : e.target.value,
                                    }))
                                  }
                                  className={`w-full h-[38px] px-3 rounded-xl border text-xs font-mono outline-none ${
                                    isDark ? 'bg-slate-950 border-slate-800 text-slate-200' : 'bg-slate-50/70 border-slate-200 text-slate-800'
                                  }`}
                                />
                                {f.key === 'default_doc_type_id' && (
                                  <div className="mt-1.5 space-y-1.5">
                                    {matchedDocType ? (
                                      <div className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-500">
                                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                                        <span>C_DocType: {matchedDocType.text}</span>
                                      </div>
                                    ) : config.default_doc_type_id ? (
                                      <div className="text-[10px] font-semibold text-rose-500">
                                        Not found in active ARR C_DocType
                                      </div>
                                    ) : null}
                                    {(config.available_doc_types || []).length > 0 && (
                                      <div className="flex flex-wrap gap-1">
                                        {config.available_doc_types.map((dt) => (
                                          <button
                                            key={dt.id}
                                            type="button"
                                            onClick={() =>
                                              setConfig((prev) => ({
                                                ...prev,
                                                default_doc_type_id: dt.id,
                                                default_doc_type_name: dt.text,
                                              }))
                                            }
                                            className={`px-2 py-0.5 rounded-md text-[10px] border transition cursor-pointer ${
                                              Number(config.default_doc_type_id) === Number(dt.id)
                                                ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-500 font-bold'
                                                : isDark
                                                ? 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-600'
                                                : 'bg-slate-100 border-slate-200 text-slate-600 hover:border-slate-300'
                                            }`}
                                          >
                                            {dt.id} · {dt.text}
                                          </button>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        <div className={`pt-4 border-t flex flex-wrap gap-6 ${isDark ? 'border-slate-800' : 'border-slate-200/70'}`}>
                          <label className="inline-flex items-center gap-3 cursor-pointer select-none group">
                            <span
                              className={`relative w-5 h-5 rounded-md border flex items-center justify-center transition-all ${
                                config.auto_sync_pay_amt
                                  ? 'bg-gradient-to-br from-cyan-500 to-indigo-500 border-cyan-500 shadow-sm shadow-cyan-500/30'
                                  : isDark
                                  ? 'bg-slate-900 border-slate-700 group-hover:border-cyan-500/60'
                                  : 'bg-white border-slate-300 group-hover:border-cyan-500'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={Boolean(config.auto_sync_pay_amt)}
                                onChange={(e) => setConfig((prev) => ({ ...prev, auto_sync_pay_amt: e.target.checked }))}
                                className="sr-only"
                              />
                              {config.auto_sync_pay_amt && <Check className="w-3.5 h-3.5 text-white stroke-[3]" />}
                            </span>
                            <span className={`font-semibold ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
                              Auto-sync Header PayAmt from Invoice Allocations
                            </span>
                          </label>
                        </div>
                      </>
                    )}
                  </div>
                </form>
              </div>
            )}
          </div>
        )}
      </div>
    </ModuleLayout>
  );
}
