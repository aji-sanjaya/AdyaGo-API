import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import {
  Mail,
  Plus,
  Play,
  RefreshCw,
  Settings,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  KeyRound,
  Send,
  Edit3,
  MessageSquare,
  ListChecks,
  Wifi,
} from 'lucide-react';
import AvatarPortrait from './AvatarPortrait';
import {
  TASK_TYPE_OPTIONS,
  WORKFLOW_STEP_OPTIONS,
  getStatusBadge,
} from './EmployeeChatDrawer';
import { aiOfficeApi } from '../../../api/aiOffice';

const EMPTY_EMAIL_FORM = {
  config_id: 0,
  conn_id: 0,
  integration_type: 'EMAIL_IMAP',
  name: '',
  account_identifier: '',
  auth_type: 'IMAP_TLS',
  secret_env_ref: 'AI_OFFICE_EMAIL_PASS_PO1',
  imap_host: '',
  imap_port: 993,
  use_tls: true,
  folder: 'INBOX',
  subject_keywords_text: 'PO, Purchase Order, Order',
  allowed_senders_text: '',
  poll_interval_sec: 60,
  is_enabled: true,
  auto_create_po: true,
  assigned_employee_code: 'EMP_EMAIL_RECEIVER',
  tenant_id: '',
  client_id: '',
};

const isGraphForm = (f) => f.integration_type === 'EMAIL_OUTLOOK' && f.auth_type === 'OAUTH2';

export default function ConfigTriggerPanel({
  employees = [],
  tasks = [],
  emailTriggers = [],
  isDark = false,
  onRefreshData,
  onOpenEmployeeDrawer,
}) {
  const [emailForm, setEmailForm] = useState(EMPTY_EMAIL_FORM);
  const [savingEmail, setSavingEmail] = useState(false);
  const [emailNotice, setEmailNotice] = useState(null);
  const [testingConnId, setTestingConnId] = useState(0);
  const [pollingConnId, setPollingConnId] = useState(0);
  const [pollResult, setPollResult] = useState(null);

  const [taskForm, setTaskForm] = useState({
    employee_id_or_code: employees[0]?.value || 'EMP_COORDINATOR',
    title: '',
    task_type: 'AD_HOC_CHAT',
    workflow_step: '',
    description: '',
    priority: 50,
  });
  const [submittingTask, setSubmittingTask] = useState(false);
  const [runningTaskId, setRunningTaskId] = useState(0);
  const [taskNotice, setTaskNotice] = useState(null);
  const [taskOutput, setTaskOutput] = useState(null);

  const inputClass = `w-full px-3 py-2 rounded-xl border text-xs outline-none transition-colors ${
    isDark
      ? 'bg-slate-950 border-slate-800 text-white placeholder:text-slate-500 focus:border-cyan-500'
      : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500'
  }`;

  const handleSelectIntegrationType = (val) => {
    setEmailForm((prev) => {
      if (val === 'M365_GRAPH') {
        return {
          ...prev,
          integration_type: 'EMAIL_OUTLOOK',
          auth_type: 'OAUTH2',
          imap_host: 'graph.microsoft.com',
          imap_port: 443,
          secret_env_ref:
            !prev.secret_env_ref ||
            prev.secret_env_ref === 'AI_OFFICE_EMAIL_PASS_PO1' ||
            prev.secret_env_ref === 'AI_OFFICE_M365_CLIENT_SECRET'
              ? 'MS_CLIENT_SECRET'
              : prev.secret_env_ref,
        };
      }
      const next = { ...prev, integration_type: val, auth_type: 'IMAP_TLS' };
      if (prev.imap_host === 'graph.microsoft.com') {
        next.imap_host = '';
        next.imap_port = 993;
      }
      if (val === 'EMAIL_GMAIL' && (!next.imap_host || next.imap_host === 'outlook.office365.com')) {
        next.imap_host = 'imap.gmail.com';
        next.imap_port = 993;
      } else if (val === 'EMAIL_OUTLOOK' && (!next.imap_host || next.imap_host === 'imap.gmail.com')) {
        next.imap_host = 'outlook.office365.com';
        next.imap_port = 993;
      }
      return next;
    });
  };

  const handleEditTrigger = (trig) => {
    setEmailForm({
      config_id: trig.config_id || 0,
      conn_id: trig.conn_id || 0,
      integration_type: trig.integration_type || 'EMAIL_IMAP',
      name: trig.name || '',
      account_identifier: trig.account_identifier || '',
      auth_type: trig.auth_type || 'IMAP_TLS',
      secret_env_ref: trig.secret_env_ref || 'AI_OFFICE_EMAIL_PASS_PO1',
      imap_host: trig.settings?.imap_host || '',
      imap_port: trig.settings?.imap_port || 993,
      use_tls: trig.settings?.use_tls !== false,
      folder: trig.settings?.folder || 'INBOX',
      subject_keywords_text: (trig.settings?.subject_keywords || ['PO', 'Purchase Order']).join(', '),
      allowed_senders_text: (trig.settings?.allowed_senders || []).join(', '),
      poll_interval_sec: trig.poll_interval_sec || 60,
      is_enabled: Boolean(trig.is_enabled),
      auto_create_po: trig.settings?.auto_create_po !== false,
      assigned_employee_code: trig.settings?.assigned_employee_code || 'EMP_EMAIL_RECEIVER',
      tenant_id: trig.settings?.tenant_id || '',
      client_id: trig.settings?.client_id || '',
    });
    setEmailNotice(null);
  };

  const handleSaveEmailTrigger = async (e) => {
    e.preventDefault();
    if (savingEmail) return;
    setSavingEmail(true);
    setEmailNotice(null);
    try {
      const keywords = emailForm.subject_keywords_text
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const senders = emailForm.allowed_senders_text
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await aiOfficeApi.saveEmailTrigger({
        config_id: emailForm.config_id,
        conn_id: emailForm.conn_id,
        integration_type: emailForm.integration_type,
        name: emailForm.name.trim(),
        account_identifier: emailForm.account_identifier.trim(),
        auth_type: emailForm.auth_type,
        secret_env_ref: emailForm.secret_env_ref.trim(),
        imap_host: emailForm.imap_host.trim(),
        imap_port: Number(emailForm.imap_port) || 993,
        use_tls: Boolean(emailForm.use_tls),
        folder: emailForm.folder.trim() || 'INBOX',
        subject_keywords: keywords,
        allowed_senders: senders,
        poll_interval_sec: Number(emailForm.poll_interval_sec) || 60,
        is_enabled: Boolean(emailForm.is_enabled),
        auto_create_po: Boolean(emailForm.auto_create_po),
        assigned_employee_code: emailForm.assigned_employee_code,
        tenant_id: (emailForm.tenant_id || '').trim(),
        client_id: (emailForm.client_id || '').trim(),
      });

      setEmailNotice({
        type: 'success',
        text: `Akun email trigger "${res?.data?.account_identifier || emailForm.account_identifier}" berhasil disimpan ke iDempiere.`,
      });
      setEmailForm(EMPTY_EMAIL_FORM);
      if (onRefreshData) await onRefreshData();
    } catch (err) {
      const msg =
        err?.response?.data?.error ||
        err?.response?.data?.message ||
        'Gagal menyimpan akun email trigger ke iDempiere.';
      setEmailNotice({ type: 'error', text: msg });
    } finally {
      setSavingEmail(false);
    }
  };

  const handleTestTrigger = async (connId) => {
    setTestingConnId(connId);
    setEmailNotice(null);
    try {
      const res = await aiOfficeApi.testEmailTrigger(connId);
      const data = res?.data;
      setEmailNotice({
        type: data?.success ? 'success' : 'error',
        text: data?.message || 'Tes koneksi selesai.',
        hint: data?.env_hint || '',
      });
      if (onRefreshData) await onRefreshData();
    } catch (err) {
      setEmailNotice({
        type: 'error',
        text: err?.response?.data?.error || 'Gagal menguji koneksi IMAP email.',
      });
    } finally {
      setTestingConnId(0);
    }
  };

  const handlePollTrigger = async (connId) => {
    setPollingConnId(connId);
    setEmailNotice(null);
    setPollResult(null);
    try {
      const res = await aiOfficeApi.pollEmailTrigger(connId);
      setPollResult(res?.data || null);
      setEmailNotice({
        type: 'success',
        text: res?.data?.message || 'Pemindaian inbox PO selesai.',
      });
      if (onRefreshData) await onRefreshData();
    } catch (err) {
      setEmailNotice({
        type: 'error',
        text: err?.response?.data?.error || 'Gagal memindai inbox email PO.',
      });
    } finally {
      setPollingConnId(0);
    }
  };

  const submitTask = async (executeNow) => {
    if (submittingTask || !taskForm.title.trim()) return;
    setSubmittingTask(true);
    setTaskNotice(null);
    setTaskOutput(null);
    try {
      const res = await aiOfficeApi.createTask({
        employee_id_or_code: taskForm.employee_id_or_code,
        title: taskForm.title.trim(),
        description: taskForm.description.trim(),
        task_type: taskForm.task_type,
        workflow_step: taskForm.workflow_step,
        priority: Number(taskForm.priority) || 50,
        execute_now: executeNow,
      });
      setTaskOutput(res?.data || null);
      setTaskNotice({
        type: 'success',
        text: executeNow
          ? `Tugas ${res?.data?.task?.document_no || ''} selesai dijalankan oleh Qwen.`
          : `Tugas ${res?.data?.task?.document_no || ''} ditambahkan ke antrean karyawan.`,
      });
      setTaskForm((p) => ({ ...p, title: '', description: '' }));
      if (onRefreshData) await onRefreshData();
    } catch (err) {
      setTaskNotice({
        type: 'error',
        text: err?.response?.data?.error || 'Gagal membuat atau menjalankan tugas.',
      });
    } finally {
      setSubmittingTask(false);
    }
  };

  const handleRunExistingTask = async (taskId) => {
    setRunningTaskId(taskId);
    setTaskNotice(null);
    setTaskOutput(null);
    try {
      const res = await aiOfficeApi.runTask(taskId);
      setTaskOutput(res?.data || null);
      setTaskNotice({
        type: 'success',
        text: `Tugas #${taskId} selesai dijalankan dengan model Qwen.`,
      });
      if (onRefreshData) await onRefreshData();
    } catch (err) {
      setTaskNotice({
        type: 'error',
        text: err?.response?.data?.error || `Gagal menjalankan tugas #${taskId}.`,
      });
    } finally {
      setRunningTaskId(0);
    }
  };

  return (
    <div className="space-y-5">
      {/* BAGIAN 1: AKUN EMAIL TRIGGER PO CUSTOMER */}
      <div
        className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${
          isDark ? 'bg-slate-900/85 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 text-white flex items-center justify-center flex-shrink-0 shadow-md">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <h2 className={`text-sm font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                1. Konfigurasi Email Trigger PO Customer (Raka — AI Email Receiver)
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Daftarkan email perusahaan yang dipantau saat Customer mengirim Purchase Order. Sistem hanya menyimpan{' '}
                <strong className="text-cyan-500">nama Env Variable password</strong> (bukan password plaintext) di tabel{' '}
                <code className="font-mono text-cyan-500">ADW_AI_IntConfig &amp; ADW_AI_IntConn</code>.
              </p>
            </div>
          </div>

          {emailForm.conn_id > 0 && (
            <button
              type="button"
              onClick={() => setEmailForm(EMPTY_EMAIL_FORM)}
              className={`self-start px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                isDark ? 'bg-slate-800 border-slate-700 text-slate-200' : 'bg-slate-100 border-slate-200 text-slate-700'
              }`}
            >
              + Tambah Akun Baru
            </button>
          )}
        </div>

        {/* Security & Password Guide */}
        <div
          className={`rounded-xl border p-3.5 text-xs flex items-start gap-2.5 ${
            isDark ? 'bg-cyan-950/25 border-cyan-500/30 text-cyan-200' : 'bg-cyan-50 border-cyan-200 text-cyan-900'
          }`}
        >
          <KeyRound className="w-4 h-4 text-cyan-500 flex-shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            {isGraphForm(emailForm) ? (
              <>
                <p className="font-semibold">Microsoft 365 setup (Graph OAuth2, no Basic Auth):</p>
                <p className="mt-0.5 opacity-90">
                  1. Azure Portal → Microsoft Entra ID → App registrations → New registration.{' '}
                  2. API permissions → Microsoft Graph → <strong>Application</strong> → <code className="font-mono">Mail.Read</code> → Grant admin consent.{' '}
                  3. Certificates &amp; secrets → New client secret → copy the <strong>Value</strong> column (not Secret ID).{' '}
                  4. Fill Tenant ID &amp; Client ID below, then add{' '}
                  <code className="font-mono font-bold">
                    {emailForm.secret_env_ref || 'MS_CLIENT_SECRET'}=&apos;client_secret_value&apos;
                  </code>{' '}
                  to <code className="font-mono">backend/.env</code> (wrap in single quotes if it contains <code className="font-mono">#</code>) and restart the backend.
                </p>
              </>
            ) : (
            <>
            <p className="font-semibold">Cara Setting Password / App Password Email Secara Aman:</p>
            <p className="mt-0.5 opacity-90">
              1. Isi kolom <strong>Nama Env Variable Password</strong> di bawah (misal{' '}
              <code className="font-mono font-bold">AI_OFFICE_EMAIL_PASS_PO1</code>).{' '}
              2. Tambahkan baris{' '}
              <code className="font-mono font-bold">
                {emailForm.secret_env_ref || 'AI_OFFICE_EMAIL_PASS_PO1'}=app_password_email_anda
              </code>{' '}
              ke file <code className="font-mono">backend/.env</code> lalu restart backend server agar{' '}
              <strong>Tes Koneksi</strong> &amp; <strong>Cek Inbox PO Sekarang</strong> berjalan nyata.
            </p>
            </>
            )}
          </div>
        </div>

        {emailNotice && (
          <div
            className={`rounded-xl border p-3 text-xs flex items-start gap-2 ${
              emailNotice.type === 'success'
                ? isDark
                  ? 'bg-emerald-950/35 border-emerald-500/35 text-emerald-300'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : isDark
                ? 'bg-rose-950/30 border-rose-500/30 text-rose-300'
                : 'bg-rose-50 border-rose-200 text-rose-700'
            }`}
          >
            {emailNotice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
            )}
            <div>
              <p>{emailNotice.text}</p>
              {emailNotice.hint && (
                <code className="block mt-1 font-mono text-[11px] opacity-90">{emailNotice.hint}</code>
              )}
            </div>
          </div>
        )}

        {/* Email Trigger Form */}
        <form
          onSubmit={handleSaveEmailTrigger}
          className={`rounded-2xl border p-4 space-y-3 ${
            isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Provider Email</label>
              <select
                value={isGraphForm(emailForm) ? 'M365_GRAPH' : emailForm.integration_type}
                onChange={(e) => handleSelectIntegrationType(e.target.value)}
                className={inputClass}
              >
                <option value="EMAIL_IMAP">Corporate IMAP (TLS Port 993)</option>
                <option value="EMAIL_GMAIL">Google Gmail (imap.gmail.com)</option>
                <option value="M365_GRAPH">Microsoft 365 (Graph OAuth2 – recommended)</option>
                <option value="EMAIL_OUTLOOK">Microsoft 365 Outlook IMAP (Basic Auth – legacy)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Label Koneksi *</label>
              <input
                type="text"
                required
                placeholder="Contoh: Inbox PO Utama Marketing"
                value={emailForm.name}
                onChange={(e) => setEmailForm((p) => ({ ...p, name: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Alamat Email Penerima PO *</label>
              <input
                type="email"
                required
                placeholder="marketing-po@perusahaan.co.id"
                value={emailForm.account_identifier}
                onChange={(e) => setEmailForm((p) => ({ ...p, account_identifier: e.target.value }))}
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            {isGraphForm(emailForm) ? (
              <>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Directory (Tenant) ID *</label>
                  <input
                    type="text"
                    required
                    placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                    value={emailForm.tenant_id}
                    onChange={(e) => setEmailForm((p) => ({ ...p, tenant_id: e.target.value }))}
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Application (Client) ID *</label>
                  <input
                    type="text"
                    required
                    placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                    value={emailForm.client_id}
                    onChange={(e) => setEmailForm((p) => ({ ...p, client_id: e.target.value }))}
                    className={`${inputClass} font-mono`}
                  />
                </div>
              </>
            ) : (
            <>
            <div className="md:col-span-2">
              <label className="block text-[11px] text-slate-400 mb-1">Server IMAP Host *</label>
              <input
                type="text"
                required
                placeholder="mail.perusahaan.co.id atau imap.gmail.com"
                value={emailForm.imap_host}
                onChange={(e) => setEmailForm((p) => ({ ...p, imap_host: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Port IMAP TLS</label>
              <input
                type="number"
                min="1"
                max="65535"
                value={emailForm.imap_port}
                onChange={(e) => setEmailForm((p) => ({ ...p, imap_port: e.target.value }))}
                className={inputClass}
              />
            </div>
            </>
            )}

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Folder Dipantau</label>
              <input
                type="text"
                value={emailForm.folder}
                onChange={(e) => setEmailForm((p) => ({ ...p, folder: e.target.value }))}
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">
                Kata Kunci Subject Trigger (pisahkan koma)
              </label>
              <input
                type="text"
                value={emailForm.subject_keywords_text}
                onChange={(e) => setEmailForm((p) => ({ ...p, subject_keywords_text: e.target.value }))}
                placeholder="PO, Purchase Order, Order"
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">
                Whitelist Pengirim Customer (opsional, koma)
              </label>
              <input
                type="text"
                value={emailForm.allowed_senders_text}
                onChange={(e) => setEmailForm((p) => ({ ...p, allowed_senders_text: e.target.value }))}
                placeholder="Kosongkan untuk semua pengirim"
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">
                {isGraphForm(emailForm)
                  ? 'Client Secret Env Variable Name * (UPPERCASE)'
                  : 'Nama Env Variable Password * (huruf KAPITAL)'}
              </label>
              <input
                type="text"
                required
                value={emailForm.secret_env_ref}
                onChange={(e) =>
                  setEmailForm((p) => ({ ...p, secret_env_ref: e.target.value.toUpperCase() }))
                }
                placeholder={isGraphForm(emailForm) ? 'MS_CLIENT_SECRET' : 'AI_OFFICE_EMAIL_PASS_PO1'}
                className={`${inputClass} font-mono`}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={emailForm.is_enabled}
                  onChange={(e) => setEmailForm((p) => ({ ...p, is_enabled: e.target.checked }))}
                />
                <span>Aktifkan akun trigger</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={emailForm.auto_create_po}
                  onChange={(e) => setEmailForm((p) => ({ ...p, auto_create_po: e.target.checked }))}
                />
                <span>Otomatis buat ADW_CustomerPO &amp; tugas Sinta (PO Reader)</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={savingEmail}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 text-white text-xs font-semibold shadow-md hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              {savingEmail ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{emailForm.conn_id > 0 ? 'Simpan Perubahan Email' : 'Tambah Akun Email Trigger'}</span>
            </button>
          </div>
        </form>

        {/* Saved Email Triggers List */}
        {emailTriggers.length > 0 ? (
          <div className="space-y-2.5">
            {emailTriggers.map((trig) => (
              <div
                key={trig.conn_id}
                className={`rounded-xl border p-3.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 ${
                  isDark ? 'bg-slate-950/75 border-slate-800' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold">{trig.name}</span>
                    <span className="px-2 py-0.5 rounded-md font-mono text-[10px] bg-indigo-500/15 text-indigo-400 border border-indigo-500/25">
                      {trig.integration_type}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                        trig.health_status === 'HEALTHY'
                          ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                          : trig.health_status === 'DEGRADED'
                          ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                          : 'bg-slate-700/30 text-slate-400 border-slate-600/40'
                      }`}
                    >
                      {trig.health_status}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-mono border ${
                        trig.secret_configured
                          ? 'bg-cyan-500/10 text-cyan-400 border-cyan-500/30'
                          : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                      }`}
                    >
                      {trig.secret_env_ref}: {trig.secret_configured ? 'Siap' : 'Belum di .env'}
                    </span>
                  </div>

                  <p className="text-xs font-mono text-slate-400">
                    {trig.account_identifier} · {trig.settings?.imap_host}:{trig.settings?.imap_port} ({trig.settings?.folder}) · Kata kunci:{' '}
                    {(trig.settings?.subject_keywords || []).join(', ')}
                  </p>
                  {trig.last_error && (
                    <p className="text-[11px] text-rose-400">{trig.last_error}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => handleTestTrigger(trig.conn_id)}
                    disabled={testingConnId === trig.conn_id}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                      isDark
                        ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {testingConnId === trig.conn_id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Wifi className="w-3.5 h-3.5 text-cyan-500" />
                    )}
                    <span>Tes Koneksi</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handlePollTrigger(trig.conn_id)}
                    disabled={pollingConnId === trig.conn_id}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {pollingConnId === trig.conn_id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    <span>Cek Inbox PO Sekarang</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleEditTrigger(trig)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs cursor-pointer ${
                      isDark
                        ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                    title="Ubah konfigurasi email"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-400">
            Belum ada akun email trigger PO yang didaftarkan. Tambahkan lewat formulir di atas.
          </p>
        )}

        {pollResult && pollResult.details?.length > 0 && (
          <div
            className={`rounded-xl border p-3 text-xs space-y-1 ${
              isDark ? 'bg-slate-950 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'
            }`}
          >
            <p className="font-bold">Detail Hasil Pemindaian Inbox:</p>
            {pollResult.details.map((d, i) => (
              <p key={i} className="font-mono text-[11px]">
                • {d}
              </p>
            ))}
          </div>
        )}
      </div>

      {/* BAGIAN 2: PENUGASAN & EKSEKUSI TUGAS KARYAWAN AI */}
      <div
        className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${
          isDark ? 'bg-slate-900/85 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
        }`}
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center flex-shrink-0 shadow-md">
            <ListChecks className="w-5 h-5" />
          </div>
          <div>
            <h2 className={`text-sm font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
              2. Tambah &amp; Jalankan Tugas Karyawan AI (ADW_AI_Task)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Berikan tugas khusus ke salah satu karyawan AI. Ketika dijalankan, status karyawan di{' '}
              <strong>Kantor Virtual 3D</strong> otomatis berpindah real-time ke <code className="text-cyan-500">WORKING</code> lalu kembali ke{' '}
              <code className="text-emerald-500">AVAILABLE</code>.
            </p>
          </div>
        </div>

        {taskNotice && (
          <div
            className={`rounded-xl border p-3 text-xs flex items-start gap-2 ${
              taskNotice.type === 'success'
                ? isDark
                  ? 'bg-emerald-950/35 border-emerald-500/35 text-emerald-300'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : isDark
                ? 'bg-rose-950/30 border-rose-500/30 text-rose-300'
                : 'bg-rose-50 border-rose-200 text-rose-700'
            }`}
          >
            {taskNotice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
            )}
            <span>{taskNotice.text}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Task Assignment Form */}
          <div
            className={`rounded-2xl border p-4 space-y-3 ${
              isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Pilih Karyawan AI</label>
                <select
                  value={taskForm.employee_id_or_code}
                  onChange={(e) =>
                    setTaskForm((p) => ({ ...p, employee_id_or_code: e.target.value }))
                  }
                  className={inputClass}
                >
                  {employees.map((emp) => (
                    <option key={emp.value} value={emp.value}>
                      {emp.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Jenis Tugas</label>
                <select
                  value={taskForm.task_type}
                  onChange={(e) => setTaskForm((p) => ({ ...p, task_type: e.target.value }))}
                  className={inputClass}
                >
                  {TASK_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-slate-400 mb-1">Judul Tugas *</label>
                <input
                  type="text"
                  placeholder="Contoh: Siapkan checklist verifikasi PO customer baru"
                  value={taskForm.title}
                  onChange={(e) => setTaskForm((p) => ({ ...p, title: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Prioritas</label>
                <select
                  value={taskForm.priority}
                  onChange={(e) => setTaskForm((p) => ({ ...p, priority: Number(e.target.value) }))}
                  className={inputClass}
                >
                  <option value={10}>Tinggi (10)</option>
                  <option value={50}>Normal (50)</option>
                  <option value={90}>Rendah (90)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Instruksi Detail</label>
              <textarea
                rows={3}
                placeholder="Berikan konteks dan output yang diharapkan..."
                value={taskForm.description}
                onChange={(e) => setTaskForm((p) => ({ ...p, description: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                disabled={submittingTask || !taskForm.title.trim()}
                onClick={() => submitTask(false)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer disabled:opacity-45 ${
                  isDark
                    ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Masukkan Antrean</span>
              </button>

              <button
                type="button"
                disabled={submittingTask || !taskForm.title.trim()}
                onClick={() => submitTask(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-45"
              >
                {submittingTask ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>Buat &amp; Jalankan Sekarang (Qwen)</span>
              </button>
            </div>
          </div>

          {/* Latest Tasks & Execution Output */}
          <div className="space-y-3">
            {taskOutput?.reply && (
              <div
                className={`rounded-2xl border p-4 text-xs space-y-2 ${
                  isDark
                    ? 'bg-emerald-950/20 border-emerald-500/35 text-slate-100'
                    : 'bg-emerald-50/70 border-emerald-200 text-slate-900'
                }`}
              >
                <div className="flex items-center justify-between font-mono text-[10px] text-emerald-500">
                  <span>
                    Output Qwen ({taskOutput.task?.document_no}) · {taskOutput.model_name}
                  </span>
                  <span>{taskOutput.latency_ms} ms</span>
                </div>
                <div className="prose prose-xs max-w-none dark:prose-invert">
                  <ReactMarkdown>{taskOutput.reply}</ReactMarkdown>
                </div>
              </div>
            )}

            <div
              className={`rounded-2xl border p-4 space-y-2 ${
                isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <h3 className="text-xs font-bold">Daftar Tugas Terbaru ({tasks.length})</h3>
              {tasks.length > 0 ? (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {tasks.map((t) => {
                    const canRun = ['QUEUED', 'ASSIGNED', 'FAILED'].includes(t.status);
                    return (
                      <div
                        key={t.id}
                        className={`rounded-xl border p-2.5 text-xs flex items-center justify-between gap-2 ${
                          isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-semibold truncate">{t.title}</p>
                          <p className="text-[11px] text-slate-400 truncate">
                            {t.employee_name || t.employee_code} · {t.document_no} · {t.status}
                          </p>
                        </div>
                        {canRun ? (
                          <button
                            type="button"
                            onClick={() => handleRunExistingTask(t.id)}
                            disabled={runningTaskId === t.id}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold flex-shrink-0 cursor-pointer disabled:opacity-50"
                          >
                            {runningTaskId === t.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Play className="w-3 h-3" />
                            )}
                            <span>Jalankan</span>
                          </button>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md font-mono text-[10px] border border-cyan-500/30 text-cyan-500 flex-shrink-0">
                            {t.status}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-400 py-4 text-center">
                  Belum ada tugas tersimpan di ADW_AI_Task. Buat tugas baru di panel sebelah kiri.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* BAGIAN 3: KONFIGURASI CEPAT 7 KARYAWAN AI */}
      <div
        className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${
          isDark ? 'bg-slate-900/85 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
        }`}
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center flex-shrink-0 shadow-md">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className={`text-sm font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
              3. Konfigurasi Prompt SOP, Model Qwen &amp; Keahlian Tiap Karyawan AI
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Klik <strong>Atur Prompt &amp; Model</strong> pada karyawan mana saja untuk mengubah aturan kerja (SOP) di{' '}
              <code className="font-mono text-cyan-500">ADW_AI_AgentInstr</code>, parameter model lokal{' '}
              <code className="font-mono text-cyan-500">qwen3.5:4b</code>, dan daftar keahlian.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr
                className={`border-b text-[11px] uppercase tracking-wider text-slate-400 ${
                  isDark ? 'border-slate-800' : 'border-slate-200'
                }`}
              >
                <th className="py-2.5 pr-3">Karyawan AI</th>
                <th className="py-2.5 px-3">Peran</th>
                <th className="py-2.5 px-3">Model Lokal</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 pl-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isDark ? 'divide-slate-800/70' : 'divide-slate-100'}`}>
              {employees.map((emp) => {
                const st = getStatusBadge(emp.current_status, isDark);
                return (
                  <tr key={emp.value}>
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-2.5">
                        <AvatarPortrait code={emp.value} size={32} className="rounded-lg flex-shrink-0" />
                        <div>
                          <p className="font-semibold">{emp.name}</p>
                          <p className="text-[10px] font-mono text-slate-400">{emp.value}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-400">{emp.job_title}</td>
                    <td className="py-2.5 px-3 font-mono text-cyan-500">
                      {emp.model_provider} · {emp.model_name || 'qwen3.5:4b'}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold ${st.pillClass}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${st.dotClass}`} />
                        {st.label}
                      </span>
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenEmployeeDrawer && onOpenEmployeeDrawer(emp, 'config')
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold cursor-pointer ${
                            isDark
                              ? 'bg-slate-800 border-slate-700 text-cyan-300 hover:bg-slate-700'
                              : 'bg-slate-100 border-slate-200 text-indigo-700 hover:bg-slate-200'
                          }`}
                        >
                          <Settings className="w-3.5 h-3.5" />
                          <span>Atur Prompt &amp; Model</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenEmployeeDrawer && onOpenEmployeeDrawer(emp, 'chat')
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>Chat</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
