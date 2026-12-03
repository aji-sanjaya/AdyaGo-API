import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Building2,
  Bot,
  Database,
  Cpu,
  RefreshCw,
  AlertTriangle,
  Wifi,
  WifiOff,
  Wrench,
  MessageSquare,
  FileSpreadsheet,
  ArrowRight,
  Copy,
  Check,
  Sparkles,
  Server,
  BarChart3,
  Loader2,
  CheckCircle2,
  UserCheck,
  Settings,
  Play,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import ModuleLayout from '../../layouts/ModuleLayout';
import { aiOfficeApi } from '../../api/aiOffice';
import VirtualOffice3DCanvas from './components/VirtualOffice3DCanvas';
import AvatarPortrait from './components/AvatarPortrait';
import EmployeeChatDrawer, {
  getStatusBadge,
  formatDurationMs,
} from './components/EmployeeChatDrawer';
import ConfigTriggerPanel from './components/ConfigTriggerPanel';

const WORKFLOW_STEPS = [
  {
    step: 1,
    code: 'EMAIL_RECEIVED',
    title: '1. Email Diterima',
    agent: 'AI Email Receiver',
    desc: 'Mendeteksi email masuk (Outlook / Gmail / IMAP), klasifikasi PO, unduh lampiran & cek duplikat SHA-256.',
  },
  {
    step: 2,
    code: 'DOC_PROCESSING',
    title: '2. Ekstraksi Dokumen PO',
    agent: 'AI PO Reader',
    desc: 'Membaca PDF, Excel, atau scan gambar (OCR) menjadi JSON terstruktur lengkap dengan skor confidence per field.',
  },
  {
    step: 3,
    code: 'CUSTOMER_MATCHING',
    title: '3. Pencocokan Customer',
    agent: 'AI Customer Analyst',
    desc: 'Mencocokkan nama customer, alamat Bill-To/Ship-To, serta part number dengan master iDempiere read-only.',
  },
  {
    step: 4,
    code: 'DATA_VALIDATION',
    title: '4. Validasi Aturan Bisnis',
    agent: 'AI PO Validator',
    desc: 'Aturan deterministik mengecek duplikasi PO, harga, UOM, qty, tanggal kirim, dan kelengkapan data wajib.',
  },
  {
    step: 5,
    code: 'HUMAN_REVIEW',
    title: '5. Review & Persetujuan Manusia',
    agent: 'Manager / Admin Marketing',
    desc: 'Menampilkan PO asli berdampingan dengan hasil ekstraksi untuk koreksi field, catatan, dan persetujuan.',
  },
  {
    step: 6,
    code: 'ERP_PROCESSING',
    title: '6. Pembuatan Sales Order ERP',
    agent: 'AI ERP Operator',
    desc: 'Setelah disetujui, mengirim Sales Order (C_Order + C_OrderLine) melalui REST API resmi iDempiere dengan lock idempotensi.',
  },
  {
    step: 7,
    code: 'QUALITY_CHECK',
    title: '7. Quality Control ERP',
    agent: 'AI Quality Checker',
    desc: 'Mengambil kembali C_Order dari iDempiere dan mencocokkan seluruh header, baris item, qty, UOM, dan total terhadap PO.',
  },
  {
    step: 8,
    code: 'COMPLETION',
    title: '8. Selesai & Audit Trail',
    agent: 'AI Marketing Coordinator',
    desc: 'Menyimpan nomor Sales Order ERP, durasi proses, riwayat persetujuan, dokumen sumber, dan log eksekusi AI.',
  },
];

export default function AiOfficeMarketingPage() {
  const { isDark } = useTheme();

  const [activeTab, setActiveTab] = useState('office'); // 'office' | 'employees' | 'workflow' | 'schema'
  const [period, setPeriod] = useState('monthly');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [seedFeedback, setSeedFeedback] = useState(null); // { type: 'success'|'error', text: string }

  const [health, setHealth] = useState(null);
  const [schemaStatus, setSchemaStatus] = useState(null);
  const [bootstrap, setBootstrap] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [tasksData, setTasksData] = useState({ schema_ready: false, tasks: [] });
  const [posData, setPosData] = useState({ schema_ready: false, items: [] });
  const [emailTriggers, setEmailTriggers] = useState([]);
  const [runningTaskId, setRunningTaskId] = useState(0);
  const [dashboard, setDashboard] = useState(null);

  // Selected employee in 3D canvas popover vs full slide-over chat/profile drawer
  const [popoverEmployee, setPopoverEmployee] = useState(null);
  const [drawerEmployee, setDrawerEmployee] = useState(null);
  const [drawerInitialTab, setDrawerInitialTab] = useState('chat');
  const [autoSendPrompt, setAutoSendPrompt] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [sseState, setSseState] = useState('connecting');
  const [lastEventMsg, setLastEventMsg] = useState('');
  const [speechBubbles, setSpeechBubbles] = useState({});
  const [copiedKey, setCopiedKey] = useState('');

  const sseErrorCountRef = useRef(0);
  const eventSourceRef = useRef(null);

  const fetchAllData = useCallback(
    async (isManual = false) => {
      if (isManual) setRefreshing(true);
      else setLoading(true);
      setErrorMsg('');

      try {
        const [healthRes, schemaRes, bootRes, tasksRes, posRes, dashRes, trigRes] = await Promise.all([
          aiOfficeApi.getHealth(),
          aiOfficeApi.getSchemaStatus(),
          aiOfficeApi.getBootstrap(),
          aiOfficeApi.getTasks(20),
          aiOfficeApi.getCustomerPOs({ limit: 20 }),
          aiOfficeApi.getDashboard(period),
          aiOfficeApi.getEmailTriggers().catch(() => ({ data: { triggers: [] } })),
        ]);

        const nextEmployees = bootRes.data?.employees || [];
        setHealth(healthRes.data);
        setSchemaStatus(schemaRes.data);
        setBootstrap(bootRes.data);
        setRooms(bootRes.data?.rooms || []);
        setEmployees(nextEmployees);
        setTasksData(tasksRes.data || { schema_ready: false, tasks: [] });
        setPosData(posRes.data || { schema_ready: false, items: [] });
        setEmailTriggers(trigRes?.data?.triggers || []);
        setDashboard(dashRes.data || null);

        setPopoverEmployee((prev) =>
          prev ? nextEmployees.find((e) => e.value === prev.value) || prev : null
        );
        setDrawerEmployee((prev) =>
          prev ? nextEmployees.find((e) => e.value === prev.value) || prev : null
        );
      } catch (err) {
        const msg =
          err?.response?.data?.error ||
          err?.response?.data?.message ||
          'Gagal memuat data modul AdyaAI Marketing Office dari backend.';
        setErrorMsg(msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [period]
  );

  useEffect(() => {
    fetchAllData(false);
  }, [fetchAllData]);

  const applyLocalStatusPatch = useCallback((empCode, newStatus, msg) => {
    if (!empCode) return;
    setEmployees((prev) =>
      prev.map((emp) =>
        emp.value === empCode
          ? {
              ...emp,
              current_status: newStatus || emp.current_status,
              current_activity: msg || emp.current_activity,
            }
          : emp
      )
    );
    setPopoverEmployee((prev) =>
      prev && prev.value === empCode
        ? {
            ...prev,
            current_status: newStatus || prev.current_status,
            current_activity: msg || prev.current_activity,
          }
        : prev
    );
    setDrawerEmployee((prev) =>
      prev && prev.value === empCode
        ? {
            ...prev,
            current_status: newStatus || prev.current_status,
            current_activity: msg || prev.current_activity,
          }
        : prev
    );
    if (msg) {
      setSpeechBubbles((prev) => ({ ...prev, [empCode]: msg }));
    }
  }, []);

  // Real-time SSE connection for authentic employee status events
  const connectSSE = useCallback(() => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }

    const url = aiOfficeApi.getEventsStreamUrl();
    if (!url || typeof EventSource === 'undefined') {
      setSseState('disconnected');
      return;
    }

    setSseState('connecting');
    sseErrorCountRef.current = 0;

    const es = new EventSource(url);
    eventSourceRef.current = es;

    es.addEventListener('connected', () => {
      sseErrorCountRef.current = 0;
      setSseState('connected');
    });

    es.addEventListener('heartbeat', () => {
      setSseState('connected');
    });

    es.addEventListener('employee_status', (e) => {
      try {
        const payload = JSON.parse(e.data);
        if (payload?.employee_code && payload?.status) {
          applyLocalStatusPatch(payload.employee_code, payload.status, payload.message);
          setLastEventMsg(`${payload.employee_code}: ${payload.status}`);
        }
      } catch {
        // Ignore malformed event frame
      }
    });

    es.addEventListener('office_seeded', (e) => {
      try {
        const payload = JSON.parse(e.data);
        setLastEventMsg(payload?.message || 'Karyawan AI aktif di iDempiere');
        fetchAllData(true);
      } catch {
        // Ignore malformed event frame
      }
    });

    es.onerror = () => {
      sseErrorCountRef.current += 1;
      setSseState('disconnected');
      if (sseErrorCountRef.current >= 2) {
        es.close();
      }
    };
  }, [applyLocalStatusPatch, fetchAllData]);

  useEffect(() => {
    connectSSE();
    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
      }
    };
  }, [connectSSE]);

  const openEmployeeDrawer = useCallback(async (emp, tab = 'chat', autoPrompt = null) => {
    if (!emp) return;
    setDrawerInitialTab(tab);
    setDrawerEmployee(emp);
    setPopoverEmployee(emp);
    if (autoPrompt) {
      setAutoSendPrompt({ text: autoPrompt, nonce: Date.now() });
    } else {
      setAutoSendPrompt(null);
    }

    setDetailLoading(true);
    try {
      const res = await aiOfficeApi.getEmployeeDetail(emp.value || emp.id);
      if (res?.data?.employee) {
        setDrawerEmployee(res.data.employee);
      }
    } catch {
      // Keep summary card data on detail fetch fallback
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const handlePingQwen = useCallback(
    (emp) => {
      openEmployeeDrawer(
        emp,
        'chat',
        'Halo! Tolong konfirmasi status kesiapan Anda, model AI yang Anda gunakan saat ini, serta tugas utama Anda di Departemen Marketing.'
      );
    },
    [openEmployeeDrawer]
  );

  const handleSeedOffice = useCallback(async () => {
    if (seeding) return;
    setSeeding(true);
    setSeedFeedback(null);
    try {
      const res = await aiOfficeApi.seedOffice();
      setSeedFeedback({
        type: 'success',
        text:
          res?.data?.message ||
          'Seluruh 9 ruangan & 7 karyawan AI berhasil diaktifkan dengan model Qwen3.5:4b via iDempiere REST API.',
      });
      await fetchAllData(true);
    } catch (err) {
      const msg =
        err?.response?.data?.error ||
        err?.response?.data?.message ||
        'Gagal mengisi data master AdyaAI Office melalui iDempiere REST API.';
      setSeedFeedback({ type: 'error', text: msg });
    } finally {
      setSeeding(false);
    }
  }, [seeding, fetchAllData]);

  const handleCopyText = async (key, text) => {
    if (!text || !navigator?.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? '' : prev)), 1500);
    } catch {
      // Ignore clipboard failures
    }
  };

  // Group tables by Wave (1, 2, 3)
  const tablesByWave = useMemo(() => {
    const grouped = { 1: [], 2: [], 3: [] };
    (schemaStatus?.tables || []).forEach((t) => {
      if (!grouped[t.wave]) grouped[t.wave] = [];
      grouped[t.wave].push(t);
    });
    return grouped;
  }, [schemaStatus]);

  const existingTablesCount = schemaStatus?.existing_count ?? health?.existing_tables ?? 0;
  const totalTablesCount = schemaStatus?.total_count ?? health?.total_tables ?? 26;
  const isWave1Ready = Boolean(schemaStatus?.wave1_ready);
  const isSeeded = Boolean(bootstrap?.seeded);
  const hasNonQwenEmployee = useMemo(
    () =>
      employees.some(
        (e) =>
          (e.model_provider || '').toUpperCase() !== 'OLLAMA' ||
          !(e.model_name || '').toLowerCase().includes('qwen') ||
          Boolean(e.fallback_provider) ||
          Boolean(e.fallback_model) ||
          e.current_status === 'OFFLINE'
      ),
    [employees]
  );

  const activeQwenModel = health?.ai_providers?.ollama_model || 'qwen3.5:4b';
  const ollamaReachable = Boolean(health?.ai_providers?.ollama_reachable);

  return (
    <ModuleLayout
      pageTitle="AdyaAI Marketing Office"
      rootMenuId={1000030}
      rootMenuName="Marketing"
    >
      <div className="w-full space-y-4">
        {/* Top Hero / Identity & Live Status Bar */}
        <div
          className={`relative overflow-hidden rounded-2xl border p-4 sm:p-5 transition-colors ${
            isDark
              ? 'bg-slate-900/85 border-slate-800/90 shadow-xl shadow-black/30'
              : 'bg-white border-slate-200/90 shadow-sm'
          }`}
        >
          <div
            className={`pointer-events-none absolute -right-12 -top-12 w-64 h-64 rounded-full blur-3xl ${
              isDark ? 'bg-cyan-500/10' : 'bg-indigo-500/10'
            }`}
          />

          <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-cyan-500 text-white flex items-center justify-center shadow-lg shadow-cyan-500/20 flex-shrink-0">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1
                    className={`text-lg sm:text-xl font-bold tracking-tight ${
                      isDark ? 'text-white' : 'text-slate-900'
                    }`}
                  >
                    AdyaAI Office
                  </h1>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                      isDark
                        ? 'bg-indigo-500/15 border-indigo-500/30 text-indigo-300'
                        : 'bg-indigo-50 border-indigo-200 text-indigo-700'
                    }`}
                  >
                    Departemen Marketing
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-semibold border ${
                      isDark
                        ? 'bg-slate-800 border-slate-700 text-cyan-300'
                        : 'bg-cyan-50 border-cyan-200 text-cyan-700'
                    }`}
                  >
                    Kanvas 3D · Trial Qwen
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
                  Your AI Workforce. One Virtual Office. — Seluruh 7 Karyawan AI memakai model lokal{' '}
                  <strong className="font-mono text-cyan-500">{activeQwenModel}</strong>.
                </p>
              </div>
            </div>

            {/* Live Connection, Seeding & Schema Controls */}
            <div className="flex items-center flex-wrap gap-2">
              {isWave1Ready && (!isSeeded || hasNonQwenEmployee) && (
                <button
                  type="button"
                  onClick={handleSeedOffice}
                  disabled={seeding}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 text-white text-xs font-semibold shadow-md shadow-cyan-500/20 hover:opacity-95 disabled:opacity-55 cursor-pointer"
                >
                  {seeding ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {!isSeeded
                      ? 'Aktifkan & Seed 7 Karyawan AI (Qwen)'
                      : 'Sinkronkan Semua ke Qwen3.5:4b'}
                  </span>
                </button>
              )}

              <div
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium ${
                  sseState === 'connected'
                    ? isDark
                      ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : sseState === 'connecting'
                    ? isDark
                      ? 'bg-amber-950/40 border-amber-500/30 text-amber-300'
                      : 'bg-amber-50 border-amber-200 text-amber-700'
                    : isDark
                    ? 'bg-slate-800 border-slate-700 text-slate-300'
                    : 'bg-slate-100 border-slate-200 text-slate-600'
                }`}
              >
                {sseState === 'connected' ? (
                  <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <WifiOff className="w-3.5 h-3.5 text-slate-400" />
                )}
                <span>
                  {sseState === 'connected'
                    ? 'SSE Real-Time Aktif'
                    : sseState === 'connecting'
                    ? 'Menghubungkan SSE...'
                    : 'SSE Siaga'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setActiveTab('schema')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-mono font-semibold transition-colors cursor-pointer ${
                  schemaStatus?.all_ready
                    ? isDark
                      ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : isDark
                    ? 'bg-amber-950/40 border-amber-500/30 text-amber-300 hover:bg-amber-900/40'
                    : 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100'
                }`}
              >
                <Database className="w-3.5 h-3.5" />
                <span>
                  iDempiere: {existingTablesCount}/{totalTablesCount} Tabel
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  fetchAllData(true);
                  connectSSE();
                }}
                disabled={refreshing}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                  isDark
                    ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                    : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-cyan-400' : ''}`} />
                <span>Segarkan Data</span>
              </button>
            </div>
          </div>

          {/* Configured Runtimes Summary Strip (Local Qwen Only) */}
          {health && (
            <div
              className={`mt-3.5 pt-3 border-t flex flex-wrap items-center justify-between gap-3 text-[11px] ${
                isDark ? 'border-slate-800/80 text-slate-400' : 'border-slate-100 text-slate-500'
              }`}
            >
              <div className="flex flex-wrap items-center gap-3.5">
                <span className="inline-flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                  <span>
                    Model Aktif:{' '}
                    <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>
                      Local Qwen ({activeQwenModel})
                    </strong>
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded font-mono text-[10px] border ${
                      ollamaReachable
                        ? isDark
                          ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : isDark
                        ? 'bg-rose-950/40 border-rose-500/30 text-rose-300'
                        : 'bg-rose-50 border-rose-200 text-rose-700'
                    }`}
                  >
                    {ollamaReachable ? 'Ollama Siap' : 'Ollama Tidak Terjangkau'}
                  </span>
                </span>

                <span className="inline-flex items-center gap-1.5">
                  <Server className="w-3.5 h-3.5 text-violet-400" />
                  <span>
                    Sumber Kantor:{' '}
                    <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>
                      {bootstrap?.data_source === 'idempiere'
                        ? 'Live iDempiere REST + PG'
                        : 'Blueprint Pratinjau'}
                    </strong>
                  </span>
                </span>
              </div>

              {lastEventMsg && (
                <span className="font-mono text-[10px] text-cyan-500">
                  Event terakhir: {lastEventMsg}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Seed / Action Feedback Alert */}
        {seedFeedback && (
          <div
            className={`rounded-2xl border p-3.5 flex items-start justify-between gap-3 text-xs ${
              seedFeedback.type === 'success'
                ? isDark
                  ? 'bg-emerald-950/35 border-emerald-500/35 text-emerald-300'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : isDark
                ? 'bg-rose-950/30 border-rose-500/30 text-rose-300'
                : 'bg-rose-50 border-rose-200 text-rose-700'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {seedFeedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              )}
              <span className="leading-relaxed">{seedFeedback.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setSeedFeedback(null)}
              className="text-xs font-semibold opacity-70 hover:opacity-100 cursor-pointer"
            >
              Tutup
            </button>
          </div>
        )}

        {/* Error Alert */}
        {errorMsg && (
          <div
            className={`rounded-2xl border p-4 flex items-start gap-3 ${
              isDark
                ? 'bg-rose-950/30 border-rose-500/30 text-rose-300'
                : 'bg-rose-50 border-rose-200 text-rose-700'
            }`}
          >
            <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed">
              <p className="font-semibold">Terjadi kendala koneksi ke endpoint AdyaAI Office</p>
              <p className="mt-0.5 opacity-90">{errorMsg}</p>
            </div>
          </div>
        )}

        {/* Actionable Seeding Banner when tables are ready but unseeded */}
        {!loading && isWave1Ready && !isSeeded && (
          <div
            className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
              isDark
                ? 'bg-indigo-950/30 border-indigo-500/30 text-indigo-200'
                : 'bg-indigo-50/90 border-indigo-200 text-indigo-900'
            }`}
          >
            <div className="flex items-start gap-3">
              <Sparkles className="w-5 h-5 text-cyan-500 flex-shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed">
                <p className="font-semibold">
                  Semua Tabel Ready ({existingTablesCount}/{totalTablesCount}) — Aktifkan Kantor & 7 Karyawan AI Sekarang
                </p>
                <p className="mt-0.5 opacity-90">
                  Klik tombol di kanan untuk mengisi otomatis 9 zona kantor, 7 meja, 7 avatar, tata kelola Wave 2, dan 7 karyawan AI dengan model <strong>Local Qwen ({activeQwenModel})</strong> via iDempiere REST API.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSeedOffice}
              disabled={seeding}
              className="self-start sm:self-center inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 text-white text-xs font-semibold flex-shrink-0 cursor-pointer shadow-md hover:opacity-95 disabled:opacity-50"
            >
              {seeding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>Aktifkan Sekarang</span>
            </button>
          </div>
        )}

        {/* Fallback Schema Notice if Wave 1 is missing */}
        {!loading && !isWave1Ready && (
          <div
            className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
              isDark
                ? 'bg-amber-950/25 border-amber-500/30 text-amber-200'
                : 'bg-amber-50/90 border-amber-200 text-amber-900'
            }`}
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed">
                <p className="font-semibold">
                  Tabel Wave 1 iDempiere Belum Lengkap ({existingTablesCount}/{totalTablesCount} tersedia)
                </p>
                <p className="mt-0.5 opacity-90">
                  Import paket 2Pack Wave 1 terlebih dahulu melalui jendela Pack In iDempiere.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('schema')}
              className={`self-start sm:self-center inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold flex-shrink-0 cursor-pointer transition-colors ${
                isDark
                  ? 'bg-amber-500/20 border-amber-500/40 text-amber-200 hover:bg-amber-500/30'
                  : 'bg-white border-amber-300 text-amber-800 hover:bg-amber-100'
              }`}
            >
              <span>Lihat Daftar Tabel ERD</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Navigation Tabs */}
        <div
          className={`flex flex-wrap items-center gap-2 p-1.5 rounded-2xl border ${
            isDark
              ? 'bg-slate-900/80 border-slate-800'
              : 'bg-white border-slate-200 shadow-sm'
          }`}
        >
          {[
            { id: 'office', label: 'Kantor Virtual 3D (9 Zona)', icon: Building2 },
            { id: 'employees', label: `Karyawan AI (${employees.length || 7})`, icon: Bot },
            { id: 'workflow', label: 'Alur PO Customer (8 Tahap)', icon: FileSpreadsheet },
            {
              id: 'config',
              label: `Konfigurasi & Trigger (${emailTriggers.length})`,
              icon: Settings,
            },
            {
              id: 'schema',
              label: `Kesiapan Tabel iDempiere (${existingTablesCount}/${totalTablesCount})`,
              icon: Database,
            },
          ].map((tab) => {
            const TabIcon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-indigo-500 to-cyan-500 text-white shadow-md shadow-cyan-500/20'
                    : isDark
                    ? 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <TabIcon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Main Workspace Content */}
        {loading ? (
          <div
            className={`rounded-2xl border p-10 text-center ${
              isDark ? 'bg-slate-900/70 border-slate-800 text-slate-400' : 'bg-white border-slate-200 text-slate-500'
            }`}
          >
            <RefreshCw className="w-6 h-6 animate-spin mx-auto text-cyan-400 mb-2" />
            <p className="text-xs font-medium">Memuat Kantor Virtual 3D dan status skema AdyaAI Marketing Office...</p>
          </div>
        ) : (
          <>
            {/* TAB 1: INTERACTIVE 3D ISOMETRIC VIRTUAL OFFICE */}
            {activeTab === 'office' && (
              <VirtualOffice3DCanvas
                employees={employees}
                rooms={rooms}
                isDark={isDark}
                sseState={sseState}
                lastEventMsg={lastEventMsg}
                speechBubbles={speechBubbles}
                poCount={posData.items?.length ?? 0}
                taskCount={tasksData.tasks?.length ?? 0}
                selectedEmployee={popoverEmployee}
                onSelectEmployee={(emp) => setPopoverEmployee(emp)}
                onOpenChat={(emp) => openEmployeeDrawer(emp, 'chat')}
                onPingQwen={handlePingQwen}
                onOpenProfile={(emp) => openEmployeeDrawer(emp, 'profile')}
                onSwitchToWorkflow={() => setActiveTab('workflow')}
              />
            )}

            {/* TAB 2: 7 AI EMPLOYEES ROSTER */}
            {activeTab === 'employees' && (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {employees.map((emp) => {
                  const statusInfo = getStatusBadge(emp.current_status, isDark);
                  const modelDisplay =
                    emp.model_name && !emp.model_name.toLowerCase().includes('gpt')
                      ? emp.model_name
                      : activeQwenModel;
                  return (
                    <div
                      key={emp.value}
                      className={`rounded-2xl border p-4 transition-all flex flex-col justify-between ${
                        isDark
                          ? 'bg-slate-900/85 border-slate-800 hover:border-cyan-500/40'
                          : 'bg-white border-slate-200 hover:border-indigo-300 shadow-sm'
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2 mb-3">
                          <span className="px-2 py-0.5 rounded-md font-mono text-[10px] font-semibold bg-slate-800/80 text-cyan-300 border border-slate-700/70">
                            {emp.value}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[10px] font-semibold ${statusInfo.pillClass}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${statusInfo.dotClass}`} />
                            {statusInfo.label}
                          </span>
                        </div>

                        <div className="flex items-start gap-3">
                          <AvatarPortrait
                            code={emp.value}
                            size={46}
                            className="rounded-xl flex-shrink-0 shadow-md"
                          />
                          <div className="min-w-0">
                            <h3
                              className={`text-sm font-bold leading-snug ${
                                isDark ? 'text-white' : 'text-slate-900'
                              }`}
                            >
                              {emp.name}
                            </h3>
                            <p className="text-[11px] font-medium text-cyan-500 mt-0.5">
                              {emp.job_title}
                            </p>
                          </div>
                        </div>

                        <p className="text-xs text-slate-400 mt-3 leading-relaxed">
                          {emp.description}
                        </p>

                        <div className="mt-3 flex flex-wrap gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-lg border text-[10px] font-mono ${
                              isDark
                                ? 'bg-slate-950 border-slate-800 text-cyan-300'
                                : 'bg-cyan-50 border-cyan-200 text-cyan-800'
                            }`}
                          >
                            Model: OLLAMA ({modelDisplay})
                          </span>
                          {emp.supervisor_code && (
                            <span
                              className={`px-2 py-0.5 rounded-lg border text-[10px] font-mono ${
                                isDark
                                  ? 'bg-slate-950 border-slate-800 text-slate-300'
                                  : 'bg-slate-100 border-slate-200 text-slate-600'
                              }`}
                            >
                              Supervisor: {emp.supervisor_code}
                            </span>
                          )}
                        </div>
                      </div>

                      <div
                        className={`mt-4 pt-3 border-t flex items-center justify-between gap-2 text-[11px] ${
                          isDark ? 'border-slate-800 text-slate-400' : 'border-slate-100 text-slate-500'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1">
                          <Wrench className="w-3 h-3 text-cyan-400" />
                          {(emp.tools || []).length} Tools
                        </span>

                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => openEmployeeDrawer(emp, 'chat')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gradient-to-r from-indigo-500 to-cyan-500 text-white text-[11px] font-semibold cursor-pointer hover:opacity-95"
                          >
                            <MessageSquare className="w-3 h-3" />
                            <span>Chat Qwen</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEmployeeDrawer(emp, 'config')}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                              isDark
                                ? 'bg-slate-800 border-slate-700 text-cyan-300 hover:bg-slate-700'
                                : 'bg-slate-100 border-slate-200 text-indigo-700 hover:bg-slate-200'
                            }`}
                          >
                            <Settings className="w-3 h-3" />
                            <span>Atur</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEmployeeDrawer(emp, 'profile')}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                              isDark
                                ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                                : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            <UserCheck className="w-3 h-3" />
                            <span>Profil</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* TAB 3: 8-STEP CUSTOMER PO WORKFLOW & REAL KPI */}
            {activeTab === 'workflow' && (
              <div className="space-y-5">
                {/* Dashboard KPI Filter & Real Metrics */}
                <div
                  className={`rounded-2xl border p-4 sm:p-5 ${
                    isDark ? 'bg-slate-900/85 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
                    <div className="flex items-center gap-2.5">
                      <BarChart3 className="w-5 h-5 text-cyan-400" />
                      <div>
                        <h2
                          className={`text-sm font-bold ${
                            isDark ? 'text-white' : 'text-slate-900'
                          }`}
                        >
                          Ringkasan Operasional PO Customer (Data Aktual Database)
                        </h2>
                        <p className="text-[11px] text-slate-400">
                          {dashboard?.schema_ready
                            ? 'Dihitung langsung dari tabel ADW_CustomerPO & ADW_AI_TaskExec.'
                            : 'Menampilkan angka 0 karena tabel Wave 2 (ADW_CustomerPO) belum terdeteksi.'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {[
                        { key: 'daily', label: 'Harian' },
                        { key: 'weekly', label: 'Mingguan' },
                        { key: 'monthly', label: 'Bulanan' },
                      ].map((p) => (
                        <button
                          key={p.key}
                          type="button"
                          onClick={() => setPeriod(p.key)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                            period === p.key
                              ? 'bg-cyan-500 text-white border-cyan-500'
                              : isDark
                              ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                              : 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                    {[
                      { label: 'Total PO Diterima', val: dashboard?.total_po_received ?? 0 },
                      { label: 'PO Selesai Diproses', val: dashboard?.po_processed ?? 0 },
                      { label: 'Menunggu Review Manusia', val: dashboard?.po_pending_review ?? 0 },
                      { label: 'PO Ditolak / Exception', val: (dashboard?.po_rejected ?? 0) + (dashboard?.po_exceptions ?? 0) },
                      { label: 'Sales Order ERP Berhasil', val: dashboard?.successful_erp_transactions ?? 0 },
                      { label: 'Rata-rata Waktu Proses', val: formatDurationMs(dashboard?.avg_processing_time_ms) },
                      { label: 'Straight-Through Rate', val: `${(dashboard?.straight_through_rate ?? 0).toFixed(1)}%` },
                      { label: 'Biaya AI Lokal (USD)', val: `$${(dashboard?.ai_api_cost_usd ?? 0).toFixed(4)}` },
                    ].map((kpi) => (
                      <div
                        key={kpi.label}
                        className={`rounded-xl border p-3.5 ${
                          isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <p className="text-[11px] text-slate-400">{kpi.label}</p>
                        <p
                          className={`text-lg font-bold font-mono mt-1 ${
                            isDark ? 'text-white' : 'text-slate-900'
                          }`}
                        >
                          {kpi.val}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 8-Step Pipeline Diagram */}
                <div
                  className={`rounded-2xl border p-4 sm:p-5 ${
                    isDark ? 'bg-slate-900/85 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
                  }`}
                >
                  <h3 className={`text-sm font-bold mb-3 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    Alur Otomasi Customer PO ke Sales Order iDempiere (8 Tahap)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {WORKFLOW_STEPS.map((st) => (
                      <div
                        key={st.code}
                        className={`rounded-xl border p-3.5 flex flex-col justify-between ${
                          isDark ? 'bg-slate-950/75 border-slate-800' : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div>
                          <span className="px-2 py-0.5 rounded-md font-mono text-[10px] font-semibold bg-indigo-500/15 text-indigo-400 border border-indigo-500/25">
                            {st.agent}
                          </span>
                          <h4
                            className={`text-xs font-bold mt-2 ${
                              isDark ? 'text-slate-100' : 'text-slate-900'
                            }`}
                          >
                            {st.title}
                          </h4>
                          <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">{st.desc}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* PO Inbox & Active Tasks Table */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div
                    className={`rounded-2xl border p-4 ${
                      isDark ? 'bg-slate-900/85 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
                    }`}
                  >
                    <h3 className={`text-sm font-bold mb-3 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                      Antrean Customer PO (ADW_CustomerPO)
                    </h3>
                    {posData.items?.length > 0 ? (
                      <div className="space-y-2">
                        {posData.items.map((po) => (
                          <div
                            key={po.id}
                            className={`rounded-xl border p-3 text-xs flex items-center justify-between gap-2 ${
                              isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
                            }`}
                          >
                            <div>
                              <p className="font-bold">{po.customer_po_no || po.document_no}</p>
                              <p className="text-slate-400 text-[11px]">
                                {po.customer_name_raw || '-'} · {po.source_channel}
                              </p>
                            </div>
                            <span className="px-2 py-0.5 rounded-md font-mono text-[10px] border border-cyan-500/30 text-cyan-400">
                              {po.workflow_status}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="py-8 text-center text-xs text-slate-400">
                        {posData.schema_ready
                          ? 'Belum ada Customer PO yang masuk ke inbox AdyaAI Office.'
                          : 'Menunggu pembuatan tabel Wave 2 (ADW_CustomerPO).'}
                      </div>
                    )}
                  </div>

                  <div
                    className={`rounded-2xl border p-4 ${
                      isDark ? 'bg-slate-900/85 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
                    }`}
                  >
                    <h3 className={`text-sm font-bold mb-3 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                      Daftar Tugas Karyawan AI (ADW_AI_Task)
                    </h3>
                    {tasksData.tasks?.length > 0 ? (
                      <div className="space-y-2">
                        {tasksData.tasks.map((t) => {
                          const canRun = ['QUEUED', 'ASSIGNED', 'FAILED'].includes(t.status);
                          return (
                            <div
                              key={t.id}
                              className={`rounded-xl border p-3 text-xs flex items-center justify-between gap-2 ${
                                isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
                              }`}
                            >
                              <div className="min-w-0">
                                <p className="font-bold truncate">{t.title}</p>
                                <p className="text-slate-400 text-[11px] truncate">
                                  {t.employee_name || t.employee_code} · {t.document_no}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5 flex-shrink-0">
                                <span className="px-2 py-0.5 rounded-md font-mono text-[10px] border border-indigo-500/30 text-indigo-400">
                                  {t.status}
                                </span>
                                {canRun && (
                                  <button
                                    type="button"
                                    disabled={runningTaskId === t.id}
                                    onClick={async () => {
                                      setRunningTaskId(t.id);
                                      setSeedFeedback(null);
                                      try {
                                        const res = await aiOfficeApi.runTask(t.id);
                                        setSeedFeedback({
                                          type: 'success',
                                          text: `Tugas ${t.document_no} selesai (${res?.data?.latency_ms || 0} ms).`,
                                        });
                                        await fetchAllData(true);
                                      } catch (err) {
                                        setSeedFeedback({
                                          type: 'error',
                                          text:
                                            err?.response?.data?.error ||
                                            `Gagal menjalankan tugas ${t.document_no}.`,
                                        });
                                      } finally {
                                        setRunningTaskId(0);
                                      }
                                    }}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-semibold cursor-pointer disabled:opacity-50"
                                  >
                                    {runningTaskId === t.id ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Play className="w-3 h-3" />
                                    )}
                                    <span>Jalankan</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="py-8 text-center text-xs text-slate-400">
                        {tasksData.schema_ready
                          ? 'Belum ada tugas yang tercatat di ADW_AI_Task.'
                          : 'Menunggu pembuatan tabel Wave 1 (ADW_AI_Task) di iDempiere.'}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: EMPLOYEE CONFIG, TASKS & EMAIL PO TRIGGER */}
            {activeTab === 'config' && (
              <ConfigTriggerPanel
                employees={employees}
                tasks={tasksData.tasks || []}
                emailTriggers={emailTriggers}
                isDark={isDark}
                onRefreshData={() => fetchAllData(true)}
                onOpenEmployeeDrawer={(emp, tab) => openEmployeeDrawer(emp, tab)}
              />
            )}

            {/* TAB 5: IDEMPIERE ERD SCHEMA READINESS */}
            {activeTab === 'schema' && (
              <div className="space-y-4">
                {/* Seed & Portal Menu Helper */}
                <div
                  className={`rounded-2xl border p-4 sm:p-5 ${
                    isDark ? 'bg-slate-900/85 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
                  }`}
                >
                  <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                    <div>
                      <h2 className={`text-sm font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        Registrasi Menu Portal & Sinkronisasi Qwen iDempiere
                      </h2>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Gunakan path di bawah pada <code className="text-cyan-500 font-mono">adw_web_portal_menus</code> atau sinkronkan master 7 karyawan AI ke model lokal <code className="text-cyan-500 font-mono">{activeQwenModel}</code> via iDempiere REST API.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {isWave1Ready && (
                        <button
                          type="button"
                          onClick={handleSeedOffice}
                          disabled={seeding}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 text-white text-xs font-semibold cursor-pointer shadow-sm hover:opacity-95 disabled:opacity-50"
                        >
                          {seeding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                          <span>Seed / Sinkronkan Qwen via REST</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopyText('path', '/ai-office-marketing')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-mono cursor-pointer ${
                          isDark
                            ? 'bg-slate-800 border-slate-700 text-cyan-300 hover:bg-slate-700'
                            : 'bg-slate-100 border-slate-200 text-indigo-700 hover:bg-slate-200'
                        }`}
                      >
                        {copiedKey === 'path' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>/ai-office-marketing</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyText('icon', 'building-2')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-mono cursor-pointer ${
                          isDark
                            ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                            : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {copiedKey === 'icon' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>icon: building-2</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* 3 Creation Waves Table Status */}
                {[
                  {
                    wave: 1,
                    title: 'Wave 1 — Core Foundation & Kantor Virtual (6 Tabel)',
                    desc: 'Wajib dibuat pertama kali agar ruang kantor, desk, avatar, daftar 7 karyawan AI, task, dan histori status aktif secara live.',
                  },
                  {
                    wave: 2,
                    title: 'Wave 2 — Tata Kelola Agen & Otomasi PO Customer (12 Tabel)',
                    desc: 'Mengaktifkan skill/tool/hak akses agen, telemetri token, Customer PO inbox, validasi aturan bisnis, approval manusia, dan mapping ERP.',
                  },
                  {
                    wave: 3,
                    title: 'Wave 3 — Integrasi, Memori & Audit Enterprise (8 Tabel)',
                    desc: 'Menyimpan konfigurasi konektor aman (Secret_Env_Ref tanpa plaintext), log integrasi, percakapan chat, memori agen, SOP, dan audit trail.',
                  },
                ].map((waveInfo) => {
                  const list = tablesByWave[waveInfo.wave] || [];
                  const readyCount = list.filter((x) => x.exists).length;

                  return (
                    <div
                      key={waveInfo.wave}
                      className={`rounded-2xl border p-4 sm:p-5 ${
                        isDark ? 'bg-slate-900/85 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
                        <div>
                          <h3 className={`text-sm font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                            {waveInfo.title}
                          </h3>
                          <p className="text-xs text-slate-400 mt-0.5">{waveInfo.desc}</p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-xl border font-mono text-xs font-semibold self-start ${
                            readyCount === list.length && list.length > 0
                              ? isDark
                                ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300'
                                : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                              : isDark
                              ? 'bg-slate-800 border-slate-700 text-amber-300'
                              : 'bg-amber-50 border-amber-200 text-amber-700'
                          }`}
                        >
                          {readyCount}/{list.length} Tersedia
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {list.map((tbl) => (
                          <div
                            key={tbl.table_name}
                            className={`rounded-xl border p-3 flex items-start justify-between gap-3 ${
                              isDark ? 'bg-slate-950/75 border-slate-800' : 'bg-slate-50 border-slate-200'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span
                                  className={`font-mono text-xs font-bold ${
                                    isDark ? 'text-cyan-300' : 'text-indigo-700'
                                  }`}
                                >
                                  {tbl.table_name}
                                </span>
                                <span className="text-[10px] font-mono text-slate-400">
                                  ({tbl.domain})
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-400 mt-1">{tbl.description}</p>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold flex-shrink-0 border ${
                                tbl.exists
                                  ? isDark
                                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                                    : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                  : isDark
                                  ? 'bg-slate-800 border-slate-700 text-slate-400'
                                  : 'bg-slate-100 border-slate-300 text-slate-600'
                              }`}
                            >
                              {tbl.exists ? 'Tersedia' : 'Belum Dibuat'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* Live Qwen Chat & Employee Profile Slide-Over Drawer */}
      <EmployeeChatDrawer
        employee={drawerEmployee}
        initialTab={drawerInitialTab}
        autoSendPrompt={autoSendPrompt}
        detailLoading={detailLoading}
        isDark={isDark}
        onClose={() => {
          setDrawerEmployee(null);
          setAutoSendPrompt(null);
        }}
        onStatusUpdate={applyLocalStatusPatch}
        onRefreshData={() => fetchAllData(true)}
      />
    </ModuleLayout>
  );
}
