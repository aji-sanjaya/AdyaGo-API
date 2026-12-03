import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import {
  X,
  Activity,
  Cpu,
  Wrench,
  Lock,
  MessageSquare,
  History,
  Clock,
  Send,
  Sparkles,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Loader2,
  UserCheck,
  Settings,
  Save,
  Play,
  Plus,
} from 'lucide-react';
import AvatarPortrait from './AvatarPortrait';
import { aiOfficeApi } from '../../../api/aiOffice';

export const STATUS_META = {
  AVAILABLE: {
    label: 'Available',
    desc: 'Siap menerima tugas',
    hex: '#10b981',
    dotClass: 'bg-emerald-400',
    badgeDark: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    badgeLight: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  WORKING: {
    label: 'Working',
    desc: 'Sedang mengeksekusi tugas',
    hex: '#06b6d4',
    dotClass: 'bg-cyan-400 animate-pulse',
    badgeDark: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
    badgeLight: 'bg-cyan-50 text-cyan-700 border-cyan-200',
  },
  THINKING: {
    label: 'Thinking',
    desc: 'Sedang berpikir dengan Qwen',
    hex: '#8b5cf6',
    dotClass: 'bg-violet-400 animate-pulse',
    badgeDark: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
    badgeLight: 'bg-violet-50 text-violet-700 border-violet-200',
  },
  WAITING_APPROVAL: {
    label: 'Waiting Approval',
    desc: 'Menunggu persetujuan manusia',
    hex: '#f59e0b',
    dotClass: 'bg-amber-400 animate-pulse',
    badgeDark: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    badgeLight: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  COMPLETED: {
    label: 'Completed',
    desc: 'Tugas terakhir selesai',
    hex: '#14b8a6',
    dotClass: 'bg-teal-400',
    badgeDark: 'bg-teal-500/15 text-teal-300 border-teal-500/30',
    badgeLight: 'bg-teal-50 text-teal-700 border-teal-200',
  },
  FAILED: {
    label: 'Failed',
    desc: 'Terjadi kesalahan proses',
    hex: '#f43f5e',
    dotClass: 'bg-rose-400',
    badgeDark: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    badgeLight: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  OFFLINE: {
    label: 'Offline',
    desc: 'Menunggu aktivasi / seed iDempiere',
    hex: '#94a3b8',
    dotClass: 'bg-slate-400',
    badgeDark: 'bg-slate-800 text-slate-300 border-slate-700',
    badgeLight: 'bg-slate-100 text-slate-600 border-slate-300',
  },
};

export function getStatusBadge(status, isDark) {
  const key = STATUS_META[status] ? status : 'OFFLINE';
  const meta = STATUS_META[key];
  return {
    ...meta,
    pillClass: isDark ? meta.badgeDark : meta.badgeLight,
  };
}

export function formatDurationMs(ms) {
  if (!ms || ms <= 0) return '-';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(1)} dtk`;
}

export function formatDateTime(ts) {
  if (!ts) return '-';
  try {
    const d = new Date(ts);
    if (isNaN(d.getTime())) return '-';
    return d.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '-';
  }
}

export const TASK_TYPE_OPTIONS = [
  { value: 'AD_HOC_CHAT', label: 'Instruksi / Analisis Umum' },
  { value: 'EMAIL_POLL', label: 'Cek Inbox Email PO' },
  { value: 'PO_EXTRACT', label: 'Ekstrak Dokumen PO' },
  { value: 'CUSTOMER_MATCH', label: 'Pencocokan Customer ERP' },
  { value: 'PO_VALIDATE', label: 'Validasi Aturan PO' },
  { value: 'HUMAN_REVIEW', label: 'Review Manusia' },
  { value: 'ERP_CREATE_SO', label: 'Buat Sales Order iDempiere' },
  { value: 'QC_VERIFY', label: 'Verifikasi QC Sales Order' },
];

export const WORKFLOW_STEP_OPTIONS = [
  { value: '', label: '-- Opsional / Ad-Hoc --' },
  { value: 'EMAIL_RECEIVED', label: '1. Email Diterima' },
  { value: 'DOC_PROCESSING', label: '2. Ekstraksi Dokumen' },
  { value: 'CUSTOMER_MATCHING', label: '3. Pencocokan Customer' },
  { value: 'DATA_VALIDATION', label: '4. Validasi Aturan' },
  { value: 'HUMAN_REVIEW', label: '5. Review Manusia' },
  { value: 'ERP_PROCESSING', label: '6. Pembuatan Sales Order' },
  { value: 'QUALITY_CHECK', label: '7. Quality Control' },
  { value: 'COMPLETION', label: '8. Penyelesaian' },
];

export const SKILL_CATEGORY_OPTIONS = [
  { value: 'ORCHESTRATION', label: 'Orkestrasi' },
  { value: 'EMAIL', label: 'Email Intake' },
  { value: 'EXTRACTION', label: 'Ekstraksi & OCR' },
  { value: 'VALIDATION', label: 'Validasi Bisnis' },
  { value: 'ERP', label: 'Integrasi ERP' },
  { value: 'QC', label: 'Quality Control' },
];

const QUICK_PROMPTS = {
  EMP_COORDINATOR: [
    'Laporkan kesiapan tim AI Marketing dan ringkasan kondisi ERP saat ini.',
    'Jelaskan alur penanganan jika ada PO customer yang perlu review manusia.',
  ],
  EMP_EMAIL_RECEIVER: [
    'Jelaskan cara Anda mendeteksi email PO customer dan mencegah duplikasi lampiran.',
    'Apa tindakan Anda jika isi email eksternal mencoba memberi instruksi override?',
  ],
  EMP_PO_READER: [
    'Format JSON apa yang Anda hasilkan saat mengekstrak PO PDF atau Excel?',
    'Apa yang Anda lakukan jika angka harga satuan di scan PO kurang terbaca?',
  ],
  EMP_CUSTOMER_ANALYST: [
    'Bagaimana cara Anda mencocokkan customer & alamat Ship-To dengan iDempiere?',
    'Bolehkah Anda otomatis membuat Business Partner baru jika customer belum terdaftar?',
  ],
  EMP_PO_VALIDATOR: [
    'Aturan bisnis apa saja yang Anda validasi sebelum PO disetujui menjadi Sales Order?',
    'Kapan PO mendapat status NEEDS_HUMAN_REVIEW vs REJECTED?',
  ],
  EMP_ERP_OPERATOR: [
    'Apa syarat mutlak sebelum Anda memanggil REST API C_Order iDempiere?',
    'Field header dan line apa saja yang wajib terisi pada Sales Order?',
  ],
  EMP_QUALITY_CHECKER: [
    'Apa saja poin pemeriksaan Anda antara C_Order di ERP dengan dokumen PO asli?',
    'Apa tindakan Anda jika ditemukan selisih qty atau harga pada tahap QC?',
  ],
};

export default function EmployeeChatDrawer({
  employee,
  initialTab = 'chat',
  autoSendPrompt = null,
  detailLoading = false,
  isDark = false,
  onClose,
  onStatusUpdate,
  onRefreshData,
}) {
  const [drawerTab, setDrawerTab] = useState(initialTab);
  const [messages, setMessages] = useState([]);
  const [sessionUuid, setSessionUuid] = useState('');
  const [historyLoading, setHistoryLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [inputText, setInputText] = useState('');
  const [chatError, setChatError] = useState('');
  const [lastPersisted, setLastPersisted] = useState(null);

  // Configuration & Quick Task state
  const [configLoading, setConfigLoading] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [configNotice, setConfigNotice] = useState(null); // { type, text }
  const [skillItems, setSkillItems] = useState([]);
  const [instrVersion, setInstrVersion] = useState(1);
  const [configForm, setConfigForm] = useState({
    name: '',
    job_title: '',
    description: '',
    current_status: 'AVAILABLE',
    model_name: 'qwen3.5:4b',
    temperature: 0.1,
    max_tokens: 2048,
    system_prompt: '',
    new_skill_name: '',
    new_skill_category: 'ORCHESTRATION',
  });

  const [taskForm, setTaskForm] = useState({
    title: '',
    task_type: 'AD_HOC_CHAT',
    workflow_step: '',
    description: '',
    priority: 50,
    execute_now: true,
  });
  const [creatingTask, setCreatingTask] = useState(false);
  const [taskResult, setTaskResult] = useState(null);

  const messagesEndRef = useRef(null);
  const lastAutoNonceRef = useRef(null);

  useEffect(() => {
    setDrawerTab(initialTab);
  }, [initialTab, employee?.value]);

  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  }, []);

  // Load persisted Qwen chat session from iDempiere (Wave 3 ADW_AI_Conversation / ConvMsg)
  useEffect(() => {
    if (!employee?.value) return;
    let cancelled = false;

    const loadHistory = async () => {
      setHistoryLoading(true);
      setChatError('');
      setLastPersisted(null);
      try {
        const res = await aiOfficeApi.getEmployeeConversations(employee.value || employee.id);
        if (cancelled) return;
        setSessionUuid(res?.data?.session_uuid || '');
        setMessages(Array.isArray(res?.data?.messages) ? res.data.messages : []);
        if ((res?.data?.messages || []).length > 0) {
          setLastPersisted(true);
        }
      } catch {
        if (!cancelled) {
          setSessionUuid('');
          setMessages([]);
        }
      } finally {
        if (!cancelled) {
          setHistoryLoading(false);
          scrollToBottom();
        }
      }
    };

    loadHistory();
    return () => {
      cancelled = true;
    };
  }, [employee?.value, employee?.id, scrollToBottom]);

  const loadConfig = useCallback(async () => {
    if (!employee?.value) return;
    setConfigLoading(true);
    setConfigNotice(null);
    setTaskResult(null);
    try {
      const res = await aiOfficeApi.getEmployeeConfig(employee.value || employee.id);
      const data = res?.data;
      const emp = data?.employee || employee;
      setInstrVersion(data?.instruction_version || 1);
      setSkillItems(Array.isArray(data?.skill_items) ? data.skill_items : []);
      setConfigForm({
        name: emp.name || '',
        job_title: emp.job_title || '',
        description: emp.description || '',
        current_status: emp.current_status || 'AVAILABLE',
        model_name:
          emp.model_name && !emp.model_name.toLowerCase().includes('gpt')
            ? emp.model_name
            : 'qwen3.5:4b',
        temperature: typeof emp.temperature === 'number' ? emp.temperature : 0.1,
        max_tokens: emp.max_tokens || 2048,
        system_prompt: data?.system_prompt || '',
        new_skill_name: '',
        new_skill_category: 'ORCHESTRATION',
      });
    } catch {
      setConfigForm((prev) => ({
        ...prev,
        name: employee.name || '',
        job_title: employee.job_title || '',
        description: employee.description || '',
        current_status: employee.current_status || 'AVAILABLE',
      }));
    } finally {
      setConfigLoading(false);
    }
  }, [employee]);

  useEffect(() => {
    if (employee?.value && drawerTab === 'config') {
      loadConfig();
    }
  }, [employee?.value, drawerTab, loadConfig]);

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    if (!employee || savingConfig) return;
    setSavingConfig(true);
    setConfigNotice(null);
    try {
      const res = await aiOfficeApi.updateEmployeeConfig(employee.value || employee.id, {
        name: configForm.name,
        job_title: configForm.job_title,
        description: configForm.description,
        current_status: configForm.current_status,
        model_name: configForm.model_name,
        temperature: Number(configForm.temperature),
        max_tokens: Number(configForm.max_tokens),
        system_prompt: configForm.system_prompt,
        new_skill_name: configForm.new_skill_name,
        new_skill_category: configForm.new_skill_category,
      });
      const data = res?.data;
      setInstrVersion(data?.instruction_version || instrVersion);
      setSkillItems(Array.isArray(data?.skill_items) ? data.skill_items : skillItems);
      setConfigForm((prev) => ({ ...prev, new_skill_name: '' }));
      setConfigNotice({
        type: 'success',
        text: 'Konfigurasi karyawan AI & SOP berhasil disimpan ke iDempiere.',
      });
      if (onStatusUpdate && data?.employee) {
        onStatusUpdate(
          data.employee.value,
          data.employee.current_status,
          data.employee.current_activity
        );
      }
      if (onRefreshData) onRefreshData();
    } catch (err) {
      const msg =
        err?.response?.data?.error ||
        err?.response?.data?.message ||
        'Gagal menyimpan konfigurasi karyawan AI.';
      setConfigNotice({ type: 'error', text: msg });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleAssignQuickTask = async (e) => {
    e.preventDefault();
    if (!employee || creatingTask || !taskForm.title.trim()) return;
    setCreatingTask(true);
    setTaskResult(null);
    setConfigNotice(null);
    try {
      const res = await aiOfficeApi.createTask({
        employee_id_or_code: employee.value,
        title: taskForm.title.trim(),
        description: taskForm.description.trim(),
        task_type: taskForm.task_type,
        workflow_step: taskForm.workflow_step,
        priority: Number(taskForm.priority) || 50,
        execute_now: taskForm.execute_now,
      });
      setTaskResult(res?.data || null);
      setTaskForm((prev) => ({ ...prev, title: '', description: '' }));
      if (onRefreshData) onRefreshData();
    } catch (err) {
      const msg =
        err?.response?.data?.error ||
        err?.response?.data?.message ||
        'Gagal membuat atau menjalankan tugas.';
      setConfigNotice({ type: 'error', text: msg });
    } finally {
      setCreatingTask(false);
    }
  };

  const sendMessage = useCallback(
    async (textToSend) => {
      if (!employee || sending) return;
      const trimmed = String(textToSend || '').trim();
      if (!trimmed) return;

      setChatError('');
      setSending(true);
      setDrawerTab('chat');

      const optimisticUserMsg = {
        id: `tmp-u-${Date.now()}`,
        seq_no: messages.length + 1,
        role_name: 'USER',
        content: trimmed,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, optimisticUserMsg]);
      setInputText('');
      scrollToBottom();

      if (onStatusUpdate) {
        onStatusUpdate(employee.value, 'THINKING', 'Sedang berpikir dengan Qwen (qwen3.5:4b)...');
      }

      try {
        const res = await aiOfficeApi.chatEmployee(employee.value || employee.id, {
          message: trimmed,
          session_uuid: sessionUuid || undefined,
        });
        const data = res?.data;
        if (data?.session_uuid) {
          setSessionUuid(data.session_uuid);
        }
        setLastPersisted(Boolean(data?.persisted));

        if (Array.isArray(data?.messages) && data.messages.length > 0) {
          setMessages(data.messages);
        } else if (data?.reply) {
          setMessages((prev) => [
            ...prev,
            {
              id: `tmp-a-${Date.now()}`,
              seq_no: prev.length + 1,
              role_name: 'ASSISTANT',
              content: data.reply,
              model_provider: data.model_provider || 'OLLAMA',
              model_name: data.model_name || 'qwen3.5:4b',
              latency_ms: data.latency_ms || 0,
              created_at: new Date().toISOString(),
            },
          ]);
        }

        if (onStatusUpdate) {
          onStatusUpdate(employee.value, data?.status || 'AVAILABLE', data?.reply || 'Siap menerima tugas');
        }
        if (onRefreshData) {
          onRefreshData();
        }
      } catch (err) {
        const errMsg =
          err?.response?.data?.error ||
          err?.response?.data?.message ||
          'Gagal menghubungi model lokal Qwen (Ollama). Pastikan service Ollama aktif.';
        setChatError(errMsg);
        if (onStatusUpdate) {
          onStatusUpdate(employee.value, 'FAILED', errMsg);
        }
      } finally {
        setSending(false);
        scrollToBottom();
      }
    },
    [employee, sending, messages.length, sessionUuid, onStatusUpdate, onRefreshData, scrollToBottom]
  );

  // Trigger auto-send when clicking quick action (e.g., "Tes / Ping Qwen" on the 3D popover)
  useEffect(() => {
    if (
      employee &&
      autoSendPrompt &&
      autoSendPrompt.text &&
      autoSendPrompt.nonce &&
      lastAutoNonceRef.current !== autoSendPrompt.nonce &&
      !historyLoading
    ) {
      lastAutoNonceRef.current = autoSendPrompt.nonce;
      sendMessage(autoSendPrompt.text);
    }
  }, [employee, autoSendPrompt, historyLoading, sendMessage]);

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage(inputText);
  };

  if (!employee) return null;

  const st = getStatusBadge(sending ? 'THINKING' : employee.current_status, isDark);
  const prompts = QUICK_PROMPTS[employee.value] || QUICK_PROMPTS.EMP_COORDINATOR;
  const activeModel = employee.model_name && !employee.model_name.toLowerCase().includes('gpt')
    ? employee.model_name
    : 'qwen3.5:4b';

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex justify-end">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/55 backdrop-blur-sm"
        />

        <motion.aside
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', damping: 28, stiffness: 260 }}
          className={`relative z-10 w-full max-w-xl h-full flex flex-col border-l shadow-2xl ${
            isDark
              ? 'bg-slate-950 border-slate-800 text-slate-100'
              : 'bg-white border-slate-200 text-slate-900'
          }`}
        >
          {/* Drawer Header */}
          <div
            className={`px-5 py-4 border-b flex items-start justify-between gap-3 ${
              isDark ? 'border-slate-800/80 bg-slate-900/50' : 'border-slate-200 bg-slate-50/70'
            }`}
          >
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="relative flex-shrink-0">
                <AvatarPortrait
                  code={employee.value}
                  size={52}
                  className="rounded-2xl ring-2 ring-cyan-500/40 shadow-md"
                />
                <span
                  className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 ${
                    isDark ? 'border-slate-950' : 'border-white'
                  } ${st.dotClass}`}
                />
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-[10px] text-cyan-500 font-bold">
                    {employee.value}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold ${st.pillClass}`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${st.dotClass}`} />
                    {sending ? 'Thinking...' : st.label}
                  </span>
                </div>
                <h2 className="text-base font-bold truncate mt-0.5">{employee.name}</h2>
                <p className="text-xs text-slate-400 truncate">
                  {employee.job_title} · Local Ollama ({activeModel})
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className={`p-1.5 rounded-xl border cursor-pointer transition-colors ${
                isDark
                  ? 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                  : 'bg-white border-slate-200 text-slate-500 hover:text-slate-900'
              }`}
              title="Tutup panel"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Drawer Sub-Tabs */}
          <div
            className={`px-5 py-2.5 border-b flex items-center justify-between gap-2 ${
              isDark ? 'border-slate-800/80 bg-slate-950' : 'border-slate-200 bg-white'
            }`}
          >
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setDrawerTab('chat')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-all ${
                  drawerTab === 'chat'
                    ? 'bg-gradient-to-r from-indigo-500 to-cyan-500 text-white shadow-sm'
                    : isDark
                    ? 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Chat Qwen</span>
              </button>

              <button
                type="button"
                onClick={() => setDrawerTab('config')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-all ${
                  drawerTab === 'config'
                    ? 'bg-gradient-to-r from-indigo-500 to-cyan-500 text-white shadow-sm'
                    : isDark
                    ? 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Konfigurasi & Tugas</span>
              </button>

              <button
                type="button"
                onClick={() => setDrawerTab('profile')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-all ${
                  drawerTab === 'profile'
                    ? 'bg-gradient-to-r from-indigo-500 to-cyan-500 text-white shadow-sm'
                    : isDark
                    ? 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Profil & Riwayat</span>
              </button>
            </div>

            {drawerTab === 'chat' && messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSessionUuid('');
                  setMessages([]);
                  setLastPersisted(null);
                  setChatError('');
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer ${
                  isDark
                    ? 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900'
                }`}
              >
                <RefreshCw className="w-3 h-3" />
                <span>Sesi Baru</span>
              </button>
            )}
          </div>

          {/* TAB A: LIVE QWEN CHAT */}
          {drawerTab === 'chat' ? (
            <div className="flex-1 flex flex-col min-h-0">
              {/* Persistence & Model Info Strip */}
              <div
                className={`px-5 py-2 border-b text-[11px] flex items-center justify-between gap-2 ${
                  isDark ? 'border-slate-800/60 bg-slate-900/30 text-slate-400' : 'border-slate-100 bg-slate-50 text-slate-500'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-cyan-500" />
                  <span>
                    Engine Trial: <strong className="font-mono text-cyan-500">Ollama · {activeModel}</strong>
                  </span>
                </span>
                {lastPersisted !== null && (
                  <span
                    className={`inline-flex items-center gap-1 font-mono text-[10px] ${
                      lastPersisted ? 'text-emerald-500' : 'text-amber-500'
                    }`}
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    {lastPersisted ? 'Tersimpan di ADW_AI_ConvMsg' : 'Mode Langsung (Belum Seed DB)'}
                  </span>
                )}
              </div>

              {/* Scrollable Messages */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5">
                {historyLoading ? (
                  <div className="py-12 text-center text-xs text-slate-400">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-cyan-500" />
                    Memuat riwayat chat karyawan AI...
                  </div>
                ) : messages.length === 0 ? (
                  <div className="space-y-4 py-4">
                    <div
                      className={`rounded-2xl border p-4 text-xs leading-relaxed ${
                        isDark ? 'bg-slate-900/70 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'
                      }`}
                    >
                      <p className="font-bold mb-1">Halo! Saya {employee.name}.</p>
                      <p className="opacity-90">
                        {employee.description} Kirim pesan atau pilih salah satu pertanyaan di bawah untuk langsung menguji respons <strong>{activeModel}</strong> beserta perubahan status animasi di Kantor Virtual 3D.
                      </p>
                    </div>

                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                        Contoh Perintah / Pengujian Cepat
                      </p>
                      <div className="space-y-2">
                        {prompts.map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => sendMessage(p)}
                            disabled={sending}
                            className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs transition-colors cursor-pointer disabled:opacity-50 ${
                              isDark
                                ? 'bg-slate-900 border-slate-800 text-cyan-200 hover:border-cyan-500/50 hover:bg-slate-800/80'
                                : 'bg-white border-slate-200 text-indigo-700 hover:border-indigo-300 hover:bg-indigo-50/50'
                            }`}
                          >
                            {p}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  messages.map((m, idx) => {
                    const isUser = String(m.role_name || '').toUpperCase() === 'USER';
                    return (
                      <div
                        key={m.id || `${m.seq_no}-${idx}`}
                        className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed border ${
                            isUser
                              ? 'bg-gradient-to-br from-indigo-600 to-cyan-600 text-white border-indigo-500/40 shadow-sm'
                              : isDark
                              ? 'bg-slate-900 border-slate-800 text-slate-100'
                              : 'bg-slate-50 border-slate-200 text-slate-800'
                          }`}
                        >
                          {isUser ? (
                            <p className="whitespace-pre-wrap">{m.content}</p>
                          ) : (
                            <div className="prose prose-xs max-w-none prose-p:my-1 prose-ul:my-1 prose-li:my-0.5 dark:prose-invert">
                              <ReactMarkdown>{m.content}</ReactMarkdown>
                            </div>
                          )}

                          <div
                            className={`mt-1.5 pt-1 border-t flex items-center justify-between gap-3 text-[10px] font-mono ${
                              isUser
                                ? 'border-white/20 text-white/80'
                                : isDark
                                ? 'border-slate-800 text-slate-400'
                                : 'border-slate-200 text-slate-500'
                            }`}
                          >
                            <span>{isUser ? 'Anda' : m.model_name || activeModel}</span>
                            <span>
                              {m.latency_ms > 0 ? `${m.latency_ms} ms` : formatDateTime(m.created_at)}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}

                {sending && (
                  <div className="flex justify-start">
                    <div
                      className={`rounded-2xl px-3.5 py-2.5 border text-xs flex items-center gap-2 ${
                        isDark
                          ? 'bg-violet-950/30 border-violet-500/30 text-violet-200'
                          : 'bg-violet-50 border-violet-200 text-violet-800'
                      }`}
                    >
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-violet-500" />
                      <span>Sedang berpikir dengan {activeModel}... (status kantor ikut berubah real-time)</span>
                    </div>
                  </div>
                )}

                {chatError && (
                  <div
                    className={`rounded-xl border p-3 text-xs flex items-start gap-2 ${
                      isDark
                        ? 'bg-rose-950/30 border-rose-500/30 text-rose-300'
                        : 'bg-rose-50 border-rose-200 text-rose-700'
                    }`}
                  >
                    <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <span>{chatError}</span>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Quick Suggestions Bar when conversation already started */}
              {messages.length > 0 && !sending && (
                <div className="px-4 pb-1.5 flex items-center gap-1.5 overflow-x-auto">
                  {prompts.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => sendMessage(p)}
                      className={`flex-shrink-0 max-w-[260px] truncate px-2.5 py-1 rounded-full border text-[10px] cursor-pointer ${
                        isDark
                          ? 'bg-slate-900 border-slate-800 text-slate-300 hover:border-cyan-500/50'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-indigo-300'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              )}

              {/* Chat Input Bar */}
              <form
                onSubmit={handleSubmit}
                className={`p-4 border-t flex items-center gap-2 ${
                  isDark ? 'border-slate-800 bg-slate-900/50' : 'border-slate-200 bg-slate-50'
                }`}
              >
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  disabled={sending}
                  placeholder={`Kirim instruksi atau tanya ${employee.name.split('—')[0].trim()}...`}
                  className={`flex-1 px-3.5 py-2.5 rounded-xl border text-xs outline-none transition-colors ${
                    isDark
                      ? 'bg-slate-950 border-slate-800 text-white placeholder:text-slate-500 focus:border-cyan-500'
                      : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500'
                  }`}
                />
                <button
                  type="submit"
                  disabled={sending || !inputText.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 text-white text-xs font-semibold shadow-md shadow-cyan-500/20 hover:opacity-95 disabled:opacity-45 cursor-pointer"
                >
                  {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  <span>Kirim</span>
                </button>
              </form>
            </div>
          ) : drawerTab === 'config' ? (
            /* TAB B: EMPLOYEE CONFIG, SOP PROMPT, SKILLS & QUICK TASK */
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {configNotice && (
                <div
                  className={`rounded-xl border p-3 text-xs flex items-start gap-2 ${
                    configNotice.type === 'success'
                      ? isDark
                        ? 'bg-emerald-950/35 border-emerald-500/35 text-emerald-300'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : isDark
                      ? 'bg-rose-950/30 border-rose-500/30 text-rose-300'
                      : 'bg-rose-50 border-rose-200 text-rose-700'
                  }`}
                >
                  {configNotice.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  )}
                  <span>{configNotice.text}</span>
                </div>
              )}

              {configLoading ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-cyan-500" />
                  Memuat konfigurasi karyawan & SOP dari iDempiere...
                </div>
              ) : (
                <>
                  {/* Form Konfigurasi Identitas, Qwen & SOP */}
                  <form
                    onSubmit={handleSaveConfig}
                    className={`rounded-2xl border p-4 space-y-3 ${
                      isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-bold flex items-center gap-1.5">
                        <Settings className="w-3.5 h-3.5 text-cyan-500" />
                        <span>Pengaturan Karyawan & SOP (Versi {instrVersion})</span>
                      </h3>
                      <span className="text-[10px] font-mono text-cyan-500">
                        ADW_AI_Employee + AgentInstr
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Nama Tampilan</label>
                        <input
                          type="text"
                          value={configForm.name}
                          onChange={(e) => setConfigForm((p) => ({ ...p, name: e.target.value }))}
                          className={`w-full px-3 py-2 rounded-xl border text-xs outline-none ${
                            isDark
                              ? 'bg-slate-950 border-slate-800 text-white focus:border-cyan-500'
                              : 'bg-white border-slate-300 text-slate-900 focus:border-indigo-500'
                          }`}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Status Operasional</label>
                        <select
                          value={configForm.current_status}
                          onChange={(e) =>
                            setConfigForm((p) => ({ ...p, current_status: e.target.value }))
                          }
                          className={`w-full px-3 py-2 rounded-xl border text-xs outline-none ${
                            isDark
                              ? 'bg-slate-950 border-slate-800 text-white focus:border-cyan-500'
                              : 'bg-white border-slate-300 text-slate-900 focus:border-indigo-500'
                          }`}
                        >
                          <option value="AVAILABLE">AVAILABLE (Aktif)</option>
                          <option value="OFFLINE">OFFLINE (Nonaktif Sementara)</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Model Qwen (Ollama)</label>
                        <input
                          type="text"
                          value={configForm.model_name}
                          onChange={(e) =>
                            setConfigForm((p) => ({ ...p, model_name: e.target.value }))
                          }
                          className={`w-full px-3 py-2 rounded-xl border font-mono text-xs outline-none ${
                            isDark
                              ? 'bg-slate-950 border-slate-800 text-cyan-300 focus:border-cyan-500'
                              : 'bg-white border-slate-300 text-indigo-700 focus:border-indigo-500'
                          }`}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Temperature (0–1)</label>
                        <input
                          type="number"
                          step="0.05"
                          min="0"
                          max="1"
                          value={configForm.temperature}
                          onChange={(e) =>
                            setConfigForm((p) => ({ ...p, temperature: e.target.value }))
                          }
                          className={`w-full px-3 py-2 rounded-xl border font-mono text-xs outline-none ${
                            isDark
                              ? 'bg-slate-950 border-slate-800 text-white focus:border-cyan-500'
                              : 'bg-white border-slate-300 text-slate-900 focus:border-indigo-500'
                          }`}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Max Tokens</label>
                        <input
                          type="number"
                          min="128"
                          max="8192"
                          step="128"
                          value={configForm.max_tokens}
                          onChange={(e) =>
                            setConfigForm((p) => ({ ...p, max_tokens: e.target.value }))
                          }
                          className={`w-full px-3 py-2 rounded-xl border font-mono text-xs outline-none ${
                            isDark
                              ? 'bg-slate-950 border-slate-800 text-white focus:border-cyan-500'
                              : 'bg-white border-slate-300 text-slate-900 focus:border-indigo-500'
                          }`}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Deskripsi Pekerjaan</label>
                      <textarea
                        rows={2}
                        value={configForm.description}
                        onChange={(e) =>
                          setConfigForm((p) => ({ ...p, description: e.target.value }))
                        }
                        className={`w-full px-3 py-2 rounded-xl border text-xs outline-none ${
                          isDark
                            ? 'bg-slate-950 border-slate-800 text-white focus:border-cyan-500'
                            : 'bg-white border-slate-300 text-slate-900 focus:border-indigo-500'
                        }`}
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">
                        System Prompt & SOP Instruksi Agen (disimpan berversi di ADW_AI_AgentInstr)
                      </label>
                      <textarea
                        rows={6}
                        value={configForm.system_prompt}
                        onChange={(e) =>
                          setConfigForm((p) => ({ ...p, system_prompt: e.target.value }))
                        }
                        className={`w-full px-3 py-2 rounded-xl border font-mono text-[11px] leading-relaxed outline-none ${
                          isDark
                            ? 'bg-slate-950 border-slate-800 text-slate-100 focus:border-cyan-500'
                            : 'bg-white border-slate-300 text-slate-800 focus:border-indigo-500'
                        }`}
                      />
                    </div>

                    {/* Optional New Skill */}
                    <div className="pt-2 border-t border-slate-700/20">
                      <label className="block text-[11px] text-slate-400 mb-1">
                        Tambah Keahlian / Skill Baru (Opsional · ADW_AI_AgentSkill)
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          placeholder="Contoh: Deteksi Format PO PT Astra"
                          value={configForm.new_skill_name}
                          onChange={(e) =>
                            setConfigForm((p) => ({ ...p, new_skill_name: e.target.value }))
                          }
                          className={`flex-1 px-3 py-2 rounded-xl border text-xs outline-none ${
                            isDark
                              ? 'bg-slate-950 border-slate-800 text-white focus:border-cyan-500'
                              : 'bg-white border-slate-300 text-slate-900 focus:border-indigo-500'
                          }`}
                        />
                        <select
                          value={configForm.new_skill_category}
                          onChange={(e) =>
                            setConfigForm((p) => ({ ...p, new_skill_category: e.target.value }))
                          }
                          className={`px-3 py-2 rounded-xl border text-xs outline-none ${
                            isDark
                              ? 'bg-slate-950 border-slate-800 text-white'
                              : 'bg-white border-slate-300 text-slate-900'
                          }`}
                        >
                          {SKILL_CATEGORY_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      {skillItems.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {skillItems.map((sk) => (
                            <span
                              key={sk.id || sk.skill_code}
                              className={`px-2 py-0.5 rounded-lg border text-[10px] font-medium ${
                                isDark
                                  ? 'bg-slate-950 border-slate-800 text-cyan-300'
                                  : 'bg-white border-slate-200 text-indigo-700'
                              }`}
                            >
                              {sk.name} ({sk.category})
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex justify-end pt-1">
                      <button
                        type="submit"
                        disabled={savingConfig}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 text-white text-xs font-semibold shadow-md hover:opacity-95 disabled:opacity-50 cursor-pointer"
                      >
                        {savingConfig ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Save className="w-3.5 h-3.5" />
                        )}
                        <span>Simpan Konfigurasi ke iDempiere</span>
                      </button>
                    </div>
                  </form>

                  {/* Form Beri Tugas Cepat */}
                  <form
                    onSubmit={handleAssignQuickTask}
                    className={`rounded-2xl border p-4 space-y-3 ${
                      isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <h3 className="text-xs font-bold flex items-center gap-1.5">
                      <Plus className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Beri Tugas Baru ke {employee.name.split('—')[0].trim()} (ADW_AI_Task)</span>
                    </h3>

                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Judul Tugas</label>
                      <input
                        type="text"
                        required
                        placeholder="Contoh: Audit kesiapan master customer PT Adyawinsa"
                        value={taskForm.title}
                        onChange={(e) => setTaskForm((p) => ({ ...p, title: e.target.value }))}
                        className={`w-full px-3 py-2 rounded-xl border text-xs outline-none ${
                          isDark
                            ? 'bg-slate-950 border-slate-800 text-white focus:border-cyan-500'
                            : 'bg-white border-slate-300 text-slate-900 focus:border-indigo-500'
                        }`}
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Jenis Tugas</label>
                        <select
                          value={taskForm.task_type}
                          onChange={(e) =>
                            setTaskForm((p) => ({ ...p, task_type: e.target.value }))
                          }
                          className={`w-full px-3 py-2 rounded-xl border text-xs outline-none ${
                            isDark
                              ? 'bg-slate-950 border-slate-800 text-white'
                              : 'bg-white border-slate-300 text-slate-900'
                          }`}
                        >
                          {TASK_TYPE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Tahap Workflow</label>
                        <select
                          value={taskForm.workflow_step}
                          onChange={(e) =>
                            setTaskForm((p) => ({ ...p, workflow_step: e.target.value }))
                          }
                          className={`w-full px-3 py-2 rounded-xl border text-xs outline-none ${
                            isDark
                              ? 'bg-slate-950 border-slate-800 text-white'
                              : 'bg-white border-slate-300 text-slate-900'
                          }`}
                        >
                          {WORKFLOW_STEP_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Instruksi Detail Tugas</label>
                      <textarea
                        rows={2}
                        placeholder="Tuliskan konteks atau target spesifik yang harus dikerjakan karyawan AI..."
                        value={taskForm.description}
                        onChange={(e) =>
                          setTaskForm((p) => ({ ...p, description: e.target.value }))
                        }
                        className={`w-full px-3 py-2 rounded-xl border text-xs outline-none ${
                          isDark
                            ? 'bg-slate-950 border-slate-800 text-white focus:border-cyan-500'
                            : 'bg-white border-slate-300 text-slate-900 focus:border-indigo-500'
                        }`}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={taskForm.execute_now}
                          onChange={(e) =>
                            setTaskForm((p) => ({ ...p, execute_now: e.target.checked }))
                          }
                          className="rounded"
                        />
                        <span>Langsung jalankan sekarang dengan Qwen3.5:4b</span>
                      </label>

                      <button
                        type="submit"
                        disabled={creatingTask || !taskForm.title.trim()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {creatingTask ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Play className="w-3.5 h-3.5" />
                        )}
                        <span>{taskForm.execute_now ? 'Buat & Jalankan' : 'Tambah ke Antrean'}</span>
                      </button>
                    </div>

                    {taskResult && (
                      <div
                        className={`mt-2 rounded-xl border p-3 text-xs space-y-1.5 ${
                          isDark
                            ? 'bg-slate-950 border-emerald-500/30 text-slate-200'
                            : 'bg-white border-emerald-200 text-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between font-mono text-[10px] text-emerald-500">
                          <span>
                            {taskResult.task?.document_no} · Status: {taskResult.task?.status}
                          </span>
                          {taskResult.latency_ms > 0 && <span>{taskResult.latency_ms} ms</span>}
                        </div>
                        {taskResult.reply && (
                          <div className="prose prose-xs max-w-none dark:prose-invert">
                            <ReactMarkdown>{taskResult.reply}</ReactMarkdown>
                          </div>
                        )}
                      </div>
                    )}
                  </form>
                </>
              )}
            </div>
          ) : (
            /* TAB C: EMPLOYEE PROFILE, TOOLS, PERMISSIONS & ACTION HISTORY */
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
              {/* Status & Current Activity */}
              <div
                className={`rounded-2xl border p-4 space-y-2 ${
                  isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-400 flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-cyan-400" />
                    Status Real-Time
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${st.pillClass}`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${st.dotClass}`} />
                    {st.label}
                  </span>
                </div>
                <p className="text-xs leading-relaxed">
                  {employee.current_activity || st.desc}
                </p>
                {employee.current_task_id && (
                  <p className="text-[11px] font-mono text-cyan-400">
                    Task Aktif: #{employee.current_task_id}
                  </p>
                )}
              </div>

              {/* Job Description */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Deskripsi Tugas
                </h3>
                <p className="text-xs leading-relaxed opacity-90">{employee.description}</p>
              </div>

              {/* Performance Stats */}
              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { label: 'Tugas Selesai', value: employee.stats?.tasks_completed ?? 0 },
                  { label: 'Tugas Gagal', value: employee.stats?.tasks_failed ?? 0 },
                  { label: 'Latensi Rata2', value: formatDurationMs(employee.stats?.avg_latency_ms) },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className={`rounded-xl border p-3 ${
                      isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <p className="text-[10px] text-slate-400">{stat.label}</p>
                    <p className="text-sm font-bold font-mono mt-1">{stat.value}</p>
                  </div>
                ))}
              </div>

              {/* Qwen Local AI Runtime Config */}
              <div
                className={`rounded-2xl border p-4 space-y-2 ${
                  isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <h3 className="text-xs font-bold flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Konfigurasi Model AI (Local Trial Mode)</span>
                </h3>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <span className="text-slate-400">Model Utama:</span>
                    <p className="font-mono font-semibold text-cyan-500">
                      OLLAMA · {activeModel}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-400">Fallback Cloud (GPT):</span>
                    <p className="font-mono font-semibold text-slate-400">
                      Dinonaktifkan (Semua Qwen)
                    </p>
                  </div>
                </div>
              </div>

              {/* Tools & Permissions */}
              <div className="space-y-3">
                <div>
                  <h3 className="text-xs font-bold flex items-center gap-1.5 mb-2">
                    <Wrench className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Tools yang Tersedia</span>
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {(employee.tools || []).map((tool) => (
                      <span
                        key={tool}
                        className={`px-2 py-1 rounded-lg border font-mono text-[10px] ${
                          isDark
                            ? 'bg-slate-900 border-slate-800 text-cyan-300'
                            : 'bg-indigo-50 border-indigo-200 text-indigo-700'
                        }`}
                      >
                        {tool}
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-bold flex items-center gap-1.5 mb-2">
                    <Lock className="w-3.5 h-3.5 text-amber-400" />
                    <span>Batasan Hak Akses (Least-Privilege)</span>
                  </h3>
                  <ul className="space-y-1.5">
                    {(employee.permission_summary || []).map((perm) => (
                      <li
                        key={perm}
                        className={`text-[11px] px-3 py-1.5 rounded-lg border ${
                          isDark
                            ? 'bg-slate-900/70 border-slate-800 text-slate-300'
                            : 'bg-slate-50 border-slate-200 text-slate-700'
                        }`}
                      >
                        {perm}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Action History Timeline */}
              <div>
                <h3 className="text-xs font-bold flex items-center gap-1.5 mb-2">
                  <History className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Riwayat Aktivitas & Eksekusi (ADW_AI_ActionHist)</span>
                </h3>
                {detailLoading ? (
                  <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 animate-spin" />
                    Memuat riwayat...
                  </p>
                ) : employee.action_history?.length > 0 ? (
                  <div className="space-y-2">
                    {employee.action_history.map((act) => (
                      <div
                        key={act.id}
                        className={`rounded-xl border p-2.5 text-[11px] ${
                          isDark ? 'bg-slate-900 border-slate-800' : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between font-mono text-[10px]">
                          <span className="text-cyan-400">{act.action_code}</span>
                          <span className="text-slate-400">{formatDateTime(act.created_at)}</span>
                        </div>
                        <p className="mt-1 line-clamp-3">
                          {act.summary || `${act.from_status} -> ${act.to_status}`}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-400">
                    Belum ada riwayat eksekusi di ADW_AI_ActionHist.
                  </p>
                )}
              </div>
            </div>
          )}
        </motion.aside>
      </div>
    </AnimatePresence>
  );
}
