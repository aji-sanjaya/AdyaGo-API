import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { useTheme } from '../../../context/ThemeContext';
import { requisitionApi } from '../../../api/requisition';
import ModuleLayout from '../../../layouts/ModuleLayout';
import PageLoader from '../../../components/ui/PageLoader';
import {
  ArrowLeft,
  RefreshCw,
  Download,
  Database,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  GitBranch,
  Table2,
  SlidersHorizontal,
  KeyRound,
  Link2,
  Sparkles,
  ChevronDown,
  ChevronRight,
  ShieldCheck,
  Loader2,
  Save,
  FileCode2,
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

// Interactive Visual ERD component using SVG connectors + clickable entity cards
function InteractiveERD({ tables = [], edges = [], selectedTable, onSelectTable, isDark }) {
  const tableMap = useMemo(() => {
    const m = {};
    tables.forEach((t) => {
      m[t.table_name] = t;
    });
    return m;
  }, [tables]);

  // Fixed clean 3-column layout coordinates (SVG viewBox 1080 x 720)
  const positions = {
    c_costcenter: { x: 30, y: 30, w: 280, h: 145 },
    c_department: { x: 30, y: 210, w: 280, h: 145 },
    c_bpartner: { x: 30, y: 390, w: 280, h: 120 },
    m_requisition: { x: 395, y: 30, w: 300, h: 240 },
    m_requisitionline: { x: 395, y: 310, w: 300, h: 185 },
    ad_wf_process: { x: 395, y: 535, w: 300, h: 125 },
    m_warehouse: { x: 775, y: 30, w: 275, h: 120 },
    m_pricelist: { x: 775, y: 185, w: 275, h: 125 },
    c_period: { x: 775, y: 345, w: 275, h: 120 },
    m_product: { x: 775, y: 500, w: 275, h: 125 },
  };

  const getEdgePath = (edge) => {
    const a = positions[edge.from];
    const b = positions[edge.to];
    if (!a || !b) return null;

    const aCx = a.x + a.w / 2;
    const aCy = a.y + a.h / 2;
    const bCx = b.x + b.w / 2;
    const bCy = b.y + b.h / 2;

    let x1 = aCx;
    let y1 = aCy;
    let x2 = bCx;
    let y2 = bCy;

    if (Math.abs(aCx - bCx) > 120) {
      if (aCx < bCx) {
        x1 = a.x + a.w;
        x2 = b.x;
      } else {
        x1 = a.x;
        x2 = b.x + b.w;
      }
      const midX = (x1 + x2) / 2;
      return {
        d: `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`,
        lx: midX,
        ly: (y1 + y2) / 2 - 6,
      };
    }

    // Vertical connection in same column
    if (aCy > bCy) {
      y1 = a.y;
      y2 = b.y + b.h;
    } else {
      y1 = a.y + a.h;
      y2 = b.y;
    }
    return {
      d: `M ${x1} ${y1} L ${x2} ${y2}`,
      lx: x1 + 44,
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
      {/* Frosted Glass Legend Header (matching Discussions tab) */}
      <div
        className={`px-4 sm:px-5 py-3 border-b backdrop-blur-md flex flex-wrap items-center justify-between gap-2 text-xs ${
          isDark
            ? 'bg-slate-900/80 border-slate-800/80'
            : 'bg-white/85 border-slate-200/80'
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

      {/* Dot-Matrix ERD Canvas (matching Discussions tab background) */}
      <div style={dotPatternStyle} className="relative overflow-x-auto p-3">
        <div className="relative" style={{ width: 1080, height: 690 }}>
          {/* SVG Relationship Lines */}
          <svg
            width={1080}
            height={690}
            className="absolute inset-0 pointer-events-none"
          >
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
                    {edge.cardinality}
                  </text>
                </g>
              );
            })}
          </svg>

          {/* Entity Cards */}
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

            const previewCols = (tbl.columns || []).slice(0, tblKey === 'm_requisition' ? 7 : tblKey === 'm_requisitionline' ? 5 : 3);

            return (
              <button
                key={tblKey}
                type="button"
                onClick={() => onSelectTable(tbl.table_name)}
                style={{
                  left: pos.x,
                  top: pos.y,
                  width: pos.w,
                  minHeight: pos.h,
                }}
                className={`absolute text-left rounded-xl border-2 p-3 transition-all cursor-pointer ${isDark ? 'bg-slate-900/95' : 'bg-white'
                  } ${statusBorder} ${isSelected
                    ? 'ring-4 ring-blue-500/25 shadow-xl z-20'
                    : 'shadow-sm hover:shadow-md z-10'
                  }`}
              >
                <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-200/80 dark:border-slate-800">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-xs font-bold truncate text-slate-900 dark:text-white">
                        {tbl.display_name}
                      </span>
                      {tbl.is_custom && (
                        <span className="px-1.5 py-0.2 rounded text-[9px] font-bold uppercase bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300">
                          Custom
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-slate-400 truncate">{tbl.category}</p>
                  </div>
                  <StatusBadge status={tbl.status} />
                </div>

                <div className="space-y-1">
                  {previewCols.map((col) => (
                    <div
                      key={col.column_name}
                      className="flex items-center justify-between gap-2 text-[11px] font-mono"
                    >
                      <span className="flex items-center gap-1 min-w-0 truncate">
                        {col.is_pk ? (
                          <KeyRound className="w-3 h-3 text-amber-500 flex-shrink-0" />
                        ) : col.fk_target ? (
                          <Link2 className="w-3 h-3 text-blue-500 flex-shrink-0" />
                        ) : (
                          <span className="w-3 inline-block" />
                        )}
                        <span
                          className={`truncate ${col.status === 'READY'
                            ? 'text-slate-700 dark:text-slate-300'
                            : 'text-rose-600 dark:text-rose-400 font-semibold'
                            }`}
                        >
                          {col.column_name}
                        </span>
                      </span>
                      <span
                        className={`w-2 h-2 rounded-full flex-shrink-0 ${col.status === 'READY' ? 'bg-emerald-500' : 'bg-rose-500'
                          }`}
                      />
                    </div>
                  ))}
                  {tbl.columns.length > previewCols.length && (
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

export default function PrReadinessPage() {
  const navigate = useNavigate();
  const { session } = useAuth();
  const { isDark } = useTheme();

  const clientId = session?.clientId || session?.client_id || 0;
  const roleId = Number(session?.roleId || session?.role_id || 0);
  const roleName = session?.contextDetails?.roleName || '';
  const isSuperUser = roleId === 1000000;

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('erd'); // 'erd' | 'tables' | 'configs'
  const [tableFilter, setTableFilter] = useState('all'); // 'all' | 'missing' | 'custom'
  const [selectedTable, setSelectedTable] = useState('m_requisition');
  const [expandedTables, setExpandedTables] = useState({ m_requisition: true, c_costcenter: true, c_department: true });

  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState(null);
  const [downloadingZip, setDownloadingZip] = useState(false);

  // File-based static module parameters state
  const [staticCfgMeta, setStaticCfgMeta] = useState(null);
  const [staticParams, setStaticParams] = useState(null);
  const [savingParams, setSavingParams] = useState(false);
  const [paramNotice, setParamNotice] = useState(null);

  const loadReadiness = async () => {
    setLoading(true);
    setError(null);
    try {
      const [readinessRes, cfgRes] = await Promise.all([
        requisitionApi.getReadiness(clientId ? { client_id: clientId } : {}),
        requisitionApi.getModuleConfig().catch(() => null),
      ]);
      setReport(readinessRes?.data || null);
      if (cfgRes?.data) {
        setStaticCfgMeta(cfgRes.data);
        setStaticParams(cfgRes.data.parameters || null);
      }
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to inspect iDempiere schema readiness.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveStaticParams = async (e) => {
    e.preventDefault();
    if (!staticParams) return;
    setSavingParams(true);
    setParamNotice(null);
    try {
      const res = await requisitionApi.saveModuleConfig({
        ...staticParams,
        default_page_limit: Number(staticParams.default_page_limit) || 10,
        max_attachment_size_mb: Number(staticParams.max_attachment_size_mb) || 10,
      });
      if (res?.data) {
        setStaticCfgMeta(res.data);
        setStaticParams(res.data.parameters);
      }
      setParamNotice({ type: 'success', text: res?.message || 'Static parameters saved to JSON file.' });
    } catch (err) {
      setParamNotice({
        type: 'error',
        text: err?.response?.data?.message || 'Failed to save static module parameters.',
      });
    } finally {
      setSavingParams(false);
    }
  };

  useEffect(() => {
    if (isSuperUser) {
      loadReadiness();
    } else {
      setLoading(false);
    }
  }, [clientId, isSuperUser]);

  const handleSync = async () => {
    setSyncing(true);
    setSyncResult(null);
    try {
      const res = await requisitionApi.syncReadiness(clientId ? { client_id: clientId } : {});
      setSyncResult(res?.data || null);
      await loadReadiness();
    } catch (err) {
      setSyncResult({
        success: false,
        mode: 'ERROR',
        message: err?.response?.data?.message || 'Failed to run schema synchronization.',
        items: [],
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleDownload2Pack = async () => {
    setDownloadingZip(true);
    try {
      const response = await requisitionApi.downloadSync2Pack(clientId ? { client_id: clientId } : {});
      const blob = new Blob([response.data], { type: 'application/zip' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `AdyaGo_PR_Schema_Sync.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError('Failed to download 2Pack ZIP package.');
    } finally {
      setDownloadingZip(false);
    }
  };

  const filteredTables = useMemo(() => {
    const list = report?.tables || [];
    if (tableFilter === 'missing') return list.filter((t) => t.status !== 'READY');
    if (tableFilter === 'custom') return list.filter((t) => t.is_custom || t.columns.some((c) => c.is_custom));
    return list;
  }, [report, tableFilter]);

  const selectedTableObj = useMemo(() => {
    return (report?.tables || []).find((t) => t.table_name === selectedTable) || null;
  }, [report, selectedTable]);

  const toggleExpand = (name) => {
    setExpandedTables((prev) => ({ ...prev, [name]: !prev[name] }));
  };

  if (!isSuperUser) {
    return (
      <ModuleLayout
        pageTitle="PR Schema & Config Readiness"
        rootMenuId={1000000}
        rootMenuName="Procurement"
      >
        <div
          className={`w-full rounded-2xl border p-10 text-center space-y-3 ${
            isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
          }`}
        >
          <ShieldCheck className="w-10 h-10 text-rose-500 mx-auto" />
          <h1 className="text-lg font-bold">Access Restricted (SuperUser Only)</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Your current role (<span className="font-semibold">{roleName || 'Unknown'}</span>) does not have permission to access PR Schema &amp; Configuration Readiness. Please switch to a SuperUser role.
          </p>
          <button
            type="button"
            onClick={() => navigate('/requisitions')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Purchase Requisitions</span>
          </button>
        </div>
      </ModuleLayout>
    );
  }

  return (
    <ModuleLayout
      pageTitle="PR Schema & Config Readiness"
      rootMenuId={1000000}
      rootMenuName="Procurement"
    >
      {loading && !report ? (
        <PageLoader
          message="Inspecting Purchase Requisition Schema & Readiness..."
          subtext="Authenticating schema, dictionary metadata & live configurations from Enterprise Core Engine"
        />
      ) : (
        <div className="max-w-[1600px] mx-auto space-y-5">
        {/* Top Header Card (matching /ar-invoice/readiness) */}
        <div
          className={`rounded-3xl border px-5 sm:px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${isDark
            ? 'bg-slate-900/90 border-slate-800'
            : 'bg-white border-slate-200/80 shadow-sm'
            }`}
        >
          <div className="flex items-center gap-3.5">
            <button
              type="button"
              onClick={() => navigate('/requisitions')}
              className={`p-2.5 rounded-xl border transition cursor-pointer ${isDark
                ? 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800'
                : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              title="Back to Purchase Requisitions"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="flex items-center gap-2 text-[10px] font-mono font-bold tracking-widest uppercase text-cyan-500">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>READ-ONLY IDEMPIERE DIAGNOSTICS</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-0.5">
                <h1 className={`text-xl font-extrabold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  Purchase Requisition — Schema &amp; ERD Readiness
                </h1>
                {report && <StatusBadge status={report.overall_status} />}
              </div>
              <p className="text-xs font-mono text-slate-400">
                Interactive ERD, live PostgreSQL table verification, and system configuration
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadReadiness}
              disabled={loading}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-mono font-semibold transition cursor-pointer ${isDark
                ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 text-cyan-500 ${loading ? 'animate-spin' : ''}`} />
              <span>Re-Check</span>
            </button>

            <button
              type="button"
              onClick={handleSync}
              disabled={syncing || loading}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-mono font-bold bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white shadow-sm transition cursor-pointer disabled:opacity-50"
            >
              {syncing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>Sync Schema</span>
            </button>

            <button
              type="button"
              onClick={handleDownload2Pack}
              disabled={downloadingZip || loading}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-mono font-semibold transition cursor-pointer ${isDark
                ? 'border-indigo-500/40 bg-indigo-950/40 hover:bg-indigo-900/50 text-indigo-300'
                : 'border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700'
                }`}
            >
              <Download className="w-3.5 h-3.5" />
              <span>2Pack</span>
            </button>
          </div>
        </div>

        {/* Error Banner */}
        {error && (
          <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-4 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {/* Sync Result Banner */}
        {syncResult && (
          <div
            className={`rounded-2xl border p-4 text-xs space-y-2 ${syncResult.mode === 'ALREADY_READY' || syncResult.mode === 'REST_SYNC'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
              }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                {syncResult.message}
              </p>
              {syncResult.mode === 'PACKIN_RECOMMENDED' && (
                <button
                  type="button"
                  onClick={handleDownload2Pack}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  Download 2Pack ZIP Now
                </button>
              )}
            </div>
            {syncResult.items?.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 pt-1">
                {syncResult.items.map((it, idx) => (
                  <div
                    key={idx}
                    className="px-2.5 py-1.5 rounded-lg bg-white/70 dark:bg-slate-900/60 border border-black/5 dark:border-white/5 flex items-center justify-between gap-2"
                  >
                    <span className="font-mono font-semibold">
                      {it.table_name}
                      {it.column_name ? `.${it.column_name}` : ''}
                    </span>
                    <span className="text-[10px] uppercase font-bold opacity-80">{it.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Summary KPI Strip */}
        {report && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div
              className={`rounded-2xl border p-4 ${isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
                }`}
            >
              <p className="text-xs text-slate-500 dark:text-slate-400">Overall Readiness</p>
              <div className="flex items-end justify-between mt-1">
                <p className="text-3xl font-extrabold text-blue-600 dark:text-blue-400">
                  {report.readiness_score}%
                </p>
                <span className="text-[11px] text-slate-400">iDempiere Live</span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 mt-2.5 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${report.readiness_score === 100
                    ? 'bg-emerald-500'
                    : report.readiness_score >= 70
                      ? 'bg-blue-500'
                      : 'bg-amber-500'
                    }`}
                  style={{ width: `${report.readiness_score}%` }}
                />
              </div>
            </div>

            <div
              className={`rounded-2xl border p-4 ${isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
                }`}
            >
              <p className="text-xs text-slate-500 dark:text-slate-400">Tables Checked</p>
              <p className="text-2xl font-bold mt-1">
                <span className="text-emerald-600 dark:text-emerald-400">{report.summary.ready_tables}</span>
                <span className="text-slate-400 text-base font-medium"> / {report.summary.total_tables}</span>
              </p>
              <p className="text-[11px] text-slate-400 mt-1">
                {report.summary.missing_tables} table(s) need attention
              </p>
            </div>

            <div
              className={`rounded-2xl border p-4 ${isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
                }`}
            >
              <p className="text-xs text-slate-500 dark:text-slate-400">Columns Verified</p>
              <p className="text-2xl font-bold mt-1">
                <span className="text-emerald-600 dark:text-emerald-400">{report.summary.ready_columns}</span>
                <span className="text-slate-400 text-base font-medium"> / {report.summary.total_columns}</span>
              </p>
              <p className="text-[11px] text-slate-400 mt-1">
                {report.summary.missing_columns} column(s) missing in DB or Dict
              </p>
            </div>

            <div
              className={`rounded-2xl border p-4 ${isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
                }`}
            >
              <p className="text-xs text-slate-500 dark:text-slate-400">Module Configurations</p>
              <p className="text-2xl font-bold mt-1">
                <span className="text-emerald-600 dark:text-emerald-400">{report.summary.ready_configs}</span>
                <span className="text-slate-400 text-base font-medium"> / {report.summary.total_configs}</span>
              </p>
              <p className="text-[11px] text-slate-400 mt-1">
                {report.summary.missing_configs} configuration(s) missing
              </p>
            </div>
          </div>
        )}

        {/* Unified Tabbed Card (matching /ar-invoice/readiness) */}
        <div className={`rounded-3xl border overflow-hidden ${isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
          <div className={`px-6 border-b flex items-center gap-6 overflow-x-auto ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
            {[
              { id: 'erd', label: 'Interactive ERD', Icon: GitBranch },
              { id: 'tables', label: `Tables & Columns (${report?.tables?.length || 0})`, Icon: Table2 },
              { id: 'configs', label: 'System Configs', Icon: SlidersHorizontal },
            ].map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`py-3.5 text-xs font-mono font-bold inline-flex items-center gap-2 border-b-2 transition cursor-pointer whitespace-nowrap ${
                  activeTab === id
                    ? 'border-cyan-500 text-cyan-500'
                    : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="p-5 sm:p-6">

        {/* Tab 1: Interactive ERD + Selected Entity Inspector */}
        {report && activeTab === 'erd' && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <div className="xl:col-span-9">
              <InteractiveERD
                tables={report.tables}
                edges={report.erd?.edges || []}
                selectedTable={selectedTable}
                onSelectTable={setSelectedTable}
                isDark={isDark}
              />
            </div>

            {/* Side Inspector for Clicked ERD Table */}
            <div
              className={`xl:col-span-3 rounded-2xl border p-4 h-fit ${isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
                }`}
            >
              {selectedTableObj ? (
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-sm font-bold">{selectedTableObj.display_name}</p>
                      <p className="text-[11px] text-slate-400">{selectedTableObj.category}</p>
                    </div>
                    <StatusBadge status={selectedTableObj.status} />
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {selectedTableObj.description}
                  </p>
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="rounded-lg p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800">
                      <span className="text-slate-400 block">PostgreSQL DB</span>
                      <span className="font-semibold">
                        {selectedTableObj.exists_in_db ? 'Present' : 'Missing'}
                      </span>
                    </div>
                    <div className="rounded-lg p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800">
                      <span className="text-slate-400 block">AD_Table Dict</span>
                      <span className="font-semibold">
                        {selectedTableObj.exists_in_dict ? 'Present' : 'Missing'}
                      </span>
                    </div>
                  </div>
                  <div className="space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
                    {selectedTableObj.columns.map((col) => (
                      <div
                        key={col.column_name}
                        className={`rounded-lg px-2.5 py-2 border text-[11px] flex items-center justify-between gap-2 ${col.status === 'READY'
                          ? isDark
                            ? 'bg-slate-950/60 border-slate-800'
                            : 'bg-slate-50 border-slate-200/70'
                          : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800'
                          }`}
                      >
                        <div className="min-w-0">
                          <p className="font-mono font-semibold truncate">{col.column_name}</p>
                          <p className="text-[10px] text-slate-400">
                            {col.actual_type || col.expected_type}
                            {col.is_custom ? ' · Custom' : ''}
                          </p>
                        </div>
                        <StatusBadge status={col.status} />
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-400">Select an entity on the ERD to view details.</p>
              )}
            </div>
          </div>
        )}

        {/* Tab 2: Detailed Tables & Columns Inspector */}
        {report && activeTab === 'tables' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {[
                { id: 'all', label: `All Tables (${report.tables.length})` },
                { id: 'missing', label: `Missing Only (${report.summary.missing_tables})` },
                { id: 'custom', label: 'Custom AdyaGo Schema' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setTableFilter(f.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${tableFilter === f.id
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
                    className={`rounded-2xl border overflow-hidden ${isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
                      }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleExpand(tbl.table_name)}
                      className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {isOpen ? (
                          <ChevronDown className="w-4 h-4 text-slate-400" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-slate-400" />
                        )}
                        <Database className="w-4 h-4 text-blue-500 flex-shrink-0" />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-sm font-bold">{tbl.display_name}</span>
                            <span className="text-[11px] text-slate-400">{tbl.category}</span>
                            {tbl.is_custom && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300">
                                Custom Table
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {tbl.description}
                          </p>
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
                              <th className="text-left px-4 py-2.5 font-semibold">Expected Type</th>
                              <th className="text-left px-4 py-2.5 font-semibold">Actual DB Type</th>
                              <th className="text-left px-4 py-2.5 font-semibold">DB</th>
                              <th className="text-left px-4 py-2.5 font-semibold">AD_Column</th>
                              <th className="text-right px-5 py-2.5 font-semibold">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/80">
                            {tbl.columns.map((col) => (
                              <tr key={col.column_name}>
                                <td className="px-5 py-2.5 font-mono font-semibold">
                                  <span className="inline-flex items-center gap-1.5">
                                    {col.display_name}
                                    {col.is_custom && (
                                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300">
                                        Custom
                                      </span>
                                    )}
                                  </span>
                                </td>
                                <td className="px-4 py-2.5 font-mono text-slate-500">{col.expected_type}</td>
                                <td className="px-4 py-2.5 font-mono text-slate-500">
                                  {col.actual_type || '-'}
                                </td>
                                <td className="px-4 py-2.5">
                                  {col.exists_in_db ? 'Yes' : 'No'}
                                </td>
                                <td className="px-4 py-2.5">
                                  {col.exists_in_dict ? 'Yes' : 'No'}
                                </td>
                                <td className="px-5 py-2.5 text-right">
                                  <StatusBadge status={col.status} />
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

        {/* Tab 3: Module Configurations (iDempiere Live + File-Based Static Parameters) */}
        {report && activeTab === 'configs' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-sm font-bold mb-3">iDempiere Live Configurations</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(report.configs || []).map((cfg) => (
                  <div
                    key={cfg.key}
                    className={`rounded-2xl border p-5 space-y-2 ${isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
                      }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold">{cfg.name}</p>
                        <p className="text-[11px] text-slate-400">{cfg.category}</p>
                      </div>
                      <StatusBadge status={cfg.status} />
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{cfg.detail}</p>
                    {cfg.remediation && (
                      <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl p-2.5">
                        {cfg.remediation}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* File-Based Static Module Parameters */}
            {staticParams && (
              <form
                onSubmit={handleSaveStaticParams}
                className={`rounded-2xl border p-5 space-y-4 ${isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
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
                        {staticCfgMeta?.file_path || 'backend/config/pr_module_config.json'}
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
                    className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${paramNotice.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                      }`}
                  >
                    {paramNotice.text}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 font-medium mb-1">
                      Default Document Base Type
                    </label>
                    <input
                      type="text"
                      value={staticParams.default_doc_base_type || ''}
                      onChange={(e) =>
                        setStaticParams((p) => ({ ...p, default_doc_base_type: e.target.value.toUpperCase() }))
                      }
                      className={`w-full px-3 py-2 rounded-xl border font-mono outline-none ${isDark ? 'bg-slate-950 border-slate-800 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                        }`}
                    />
                  </div>

                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 font-medium mb-1">
                      Default Priority Rule
                    </label>
                    <select
                      value={staticParams.default_priority_rule || '5'}
                      onChange={(e) => setStaticParams((p) => ({ ...p, default_priority_rule: e.target.value }))}
                      className={`w-full px-3 py-2 rounded-xl border outline-none ${isDark ? 'bg-slate-950 border-slate-800 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                        }`}
                    >
                      <option value="3">3 - High</option>
                      <option value="5">5 - Medium (Default)</option>
                      <option value="7">7 - Low</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 font-medium mb-1">
                      Workflow Process Value
                    </label>
                    <input
                      type="text"
                      value={staticParams.workflow_process_value || ''}
                      onChange={(e) => setStaticParams((p) => ({ ...p, workflow_process_value: e.target.value }))}
                      className={`w-full px-3 py-2 rounded-xl border font-mono outline-none ${isDark ? 'bg-slate-950 border-slate-800 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                        }`}
                    />
                  </div>

                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 font-medium mb-1">
                      Default List Page Limit (5–100)
                    </label>
                    <input
                      type="number"
                      min="5"
                      max="100"
                      value={staticParams.default_page_limit ?? 10}
                      onChange={(e) => setStaticParams((p) => ({ ...p, default_page_limit: e.target.value }))}
                      className={`w-full px-3 py-2 rounded-xl border outline-none ${isDark ? 'bg-slate-950 border-slate-800 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                        }`}
                    />
                  </div>

                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 font-medium mb-1">
                      Max Attachment Size (MB, 1–50)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="50"
                      value={staticParams.max_attachment_size_mb ?? 10}
                      onChange={(e) => setStaticParams((p) => ({ ...p, max_attachment_size_mb: e.target.value }))}
                      className={`w-full px-3 py-2 rounded-xl border outline-none ${isDark ? 'bg-slate-950 border-slate-800 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                        }`}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-slate-500 dark:text-slate-400 font-medium mb-1">
                        PDF Col 2 Label
                      </label>
                      <input
                        type="text"
                        value={staticParams.pdf_signature_col2_fallback || ''}
                        onChange={(e) =>
                          setStaticParams((p) => ({ ...p, pdf_signature_col2_fallback: e.target.value }))
                        }
                        className={`w-full px-3 py-2 rounded-xl border outline-none ${isDark ? 'bg-slate-950 border-slate-800 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                          }`}
                      />
                    </div>
                    <div>
                      <label className="block text-slate-500 dark:text-slate-400 font-medium mb-1">
                        PDF Col 3 Label
                      </label>
                      <input
                        type="text"
                        value={staticParams.pdf_signature_col3_fallback || ''}
                        onChange={(e) =>
                          setStaticParams((p) => ({ ...p, pdf_signature_col3_fallback: e.target.value }))
                        }
                        className={`w-full px-3 py-2 rounded-xl border outline-none ${isDark ? 'bg-slate-950 border-slate-800 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                          }`}
                      />
                    </div>
                  </div>
                </div>

                {/* Boolean Toggle Parameters */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
                  {[
                    { key: 'require_cost_center', label: 'Require Cost Center' },
                    { key: 'require_department', label: 'Require Department' },
                    { key: 'require_price_list', label: 'Require Price List' },
                    { key: 'allow_reactivate_completed', label: 'Allow Re-Activate Completed' },
                  ].map((item) => (
                    <label
                      key={item.key}
                      className={`flex items-center gap-2.5 p-3 rounded-xl border text-xs font-medium cursor-pointer ${isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-slate-50 border-slate-200/80'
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
        </div>
      )}
    </ModuleLayout>
  );
}
