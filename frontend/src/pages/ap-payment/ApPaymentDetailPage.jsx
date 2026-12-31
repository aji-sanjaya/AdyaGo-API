import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import Select from 'react-select';
import { getCustomSelectStyles } from '../../components/ui/selectStyles';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { apPaymentApi } from '../../api/apPayment';
import { decryptDocumentId, encryptDocumentId } from '../../utils/crypto';
import ModuleLayout from '../../layouts/ModuleLayout';
import PageLoader from '../../components/ui/PageLoader';
import CustomDatePicker from '../../components/ui/CustomDatePicker';
import ConfirmDeleteModal from '../../components/common/ConfirmDeleteModal';
import OpenInvoiceModal from './components/OpenInvoiceModal';
import ApPaymentPrintModal from './components/ApPaymentPrintModal';
import {
  PaymentJournalsTab,
  PaymentAttachmentsTab,
  PaymentChatTab,
  PaymentAuditLogsTab,
} from './components/ApPaymentTabs';
import {
  ArrowLeft,
  Save,
  Settings,
  Printer,
  Trash2,
  FileText,
  Layers,
  BookOpen,
  Paperclip,
  MessageSquare,
  History,
  Plus,
  Edit3,
  Loader2,
  CheckCircle2,
  AlertCircle,
  X,
  Lock,
  Search,
  ChevronLeft,
  ChevronRight,
  XCircle,
  RotateCcw,
} from 'lucide-react';

const todayISO = () => new Date().toISOString().slice(0, 10);

const formatNum = (val, precision = 2) =>
  Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  });

const parseFormattedNum = (val) => {
  if (typeof val === 'number') return val;
  const cleaned = String(val || '').replace(/,/g, '').trim();
  const n = parseFloat(cleaned);
  return Number.isNaN(n) ? 0 : n;
};

const getStatusBadge = (status, isDark) => {
  const map = {
    CO: isDark
      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
      : 'bg-emerald-50 text-emerald-700 border-emerald-200',
    CL: isDark
      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
      : 'bg-emerald-50 text-emerald-700 border-emerald-200',
    IP: isDark
      ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
      : 'bg-amber-50 text-amber-700 border-amber-200',
    DR: isDark
      ? 'bg-slate-700/60 text-slate-300 border-slate-600'
      : 'bg-slate-100 text-slate-700 border-slate-200',
    VO: isDark
      ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
      : 'bg-rose-50 text-rose-700 border-rose-200',
    RE: isDark
      ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
      : 'bg-rose-50 text-rose-700 border-rose-200',
  };
  return map[status] || map.DR;
};

export default function ApPaymentDetailPage({ isCreate = false }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { session } = useAuth();
  const { isDark } = useTheme();

  const rawDocParam = searchParams.get('documentID');
  const paymentId = !isCreate && rawDocParam ? Number(decryptDocumentId(rawDocParam)) : null;

  const validTabs = ['header', 'allocate', 'journals', 'attachments', 'discussion', 'audit'];
  const initialTabParam = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState(
    validTabs.includes(initialTabParam) ? initialTabParam : 'header'
  );
  const [tabLoading, setTabLoading] = useState(false);

  const handleTabChange = async (nextTab) => {
    if (nextTab === activeTab) return;
    setActiveTab(nextTab);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('tab', nextTab);
        return next;
      },
      { replace: true }
    );
    if (!paymentId) return;
    setTabLoading(true);
    try {
      await loadData(true);
    } finally {
      setTabLoading(false);
    }
  };
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [deletingDoc, setDeletingDoc] = useState(false);

  const [options, setOptions] = useState(null);
  const [partnerBankAccounts, setPartnerBankAccounts] = useState([]);
  const [detail, setDetail] = useState(null);
  const [counts, setCounts] = useState({ allocations: 0, journals: 0, attachments: 0, chat: 0, audit_logs: 0 });

  const [toast, setToast] = useState(null);
  const [docActionOpen, setDocActionOpen] = useState(false);
  const [actionPendingConfirm, setActionPendingConfirm] = useState(null);
  const [deleteDocModalOpen, setDeleteDocModalOpen] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [openInvoiceModal, setOpenInvoiceModal] = useState(false);

  // Allocation states
  const [allocSearch, setAllocSearch] = useState('');
  const [allocPage, setAllocPage] = useState(1);
  const [allocPerPage, setAllocPerPage] = useState(10);
  const [selectedAllocIds, setSelectedAllocIds] = useState([]);
  const [deleteAllocModalOpen, setDeleteAllocModalOpen] = useState(false);
  const [deletingAlloc, setDeletingAlloc] = useState(false);
  const [editingAlloc, setEditingAlloc] = useState(null);
  const [allocForm, setAllocForm] = useState({
    amount: '',
    discount_amt: '0',
    writeoff_amt: '0',
    overunder_amt: '0',
  });
  const [savingAlloc, setSavingAlloc] = useState(false);

  // Header Form
  const [form, setForm] = useState({
    org_id: '',
    doc_type_id: '',
    c_bpartner_id: '',
    payment_date: todayISO(),
    date_acct: todayISO(),
    c_currency_id: '',
    payment_rule: 'T',
    c_bankaccount_id: '',
    c_bp_bankaccount_id: '',
    pay_amt: '0',
    description: '',
    instructiondate: todayISO(),
    instructionmode: '',
    instructionsession: '',
    servicecode: 'LBU',
    bankcharge: 'BEN',
  });

  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  const loadPartnerBanks = useCallback(async (vendorId) => {
    if (!vendorId) {
      setPartnerBankAccounts([]);
      return;
    }
    try {
      const res = await apPaymentApi.getPartnerBankAccounts(vendorId);
      setPartnerBankAccounts(res.data || []);
    } catch {
      setPartnerBankAccounts([]);
    }
  }, []);

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const opts = await apPaymentApi.getOptions();
        setOptions(opts);

        if (isCreate || !paymentId) {
          setDetail(null);
          setForm((prev) => ({
            ...prev,
            org_id: prev.org_id || String(opts?.organizations?.[0]?.id || ''),
            doc_type_id: prev.doc_type_id || String(opts?.default_doc_type_id || ''),
            c_currency_id: prev.c_currency_id || String(opts?.default_currency_id || ''),
            c_bankaccount_id: prev.c_bankaccount_id || String(opts?.default_bank_account_id || ''),
          }));
        } else {
          const [det, cnt] = await Promise.all([
            apPaymentApi.getPaymentDetail(paymentId),
            apPaymentApi.getCounts(paymentId).catch(() => ({
              allocations: 0,
              journals: 0,
              attachments: 0,
              chat: 0,
              audit_logs: 0,
            })),
          ]);
          setDetail(det);
          setCounts(cnt);
          setForm({
            org_id: String(det.ad_org_id || ''),
            doc_type_id: String(det.c_doctype_id || ''),
            c_bpartner_id: String(det.c_bpartner_id || ''),
            payment_date: det.datetrx || todayISO(),
            date_acct: det.dateacct || det.datetrx || todayISO(),
            c_currency_id: String(det.c_currency_id || ''),
            payment_rule: det.tendertype || 'T',
            c_bankaccount_id: String(det.c_bankaccount_id || ''),
            c_bp_bankaccount_id: det.c_bp_bankaccount_id ? String(det.c_bp_bankaccount_id) : '',
            pay_amt: formatNum(det.payamt ?? 0, det.currency_precision ?? 2),
            description: det.description || '',
            instructiondate: det.instructiondate || '',
            instructionmode: det.instructionmode || '',
            instructionsession: det.instructionsession || '',
            servicecode: det.servicecode || 'LBU',
            bankcharge: det.bankcharge || 'BEN',
          });
          if (det.c_bpartner_id) {
            loadPartnerBanks(det.c_bpartner_id);
          }
        }
      } catch (err) {
        showToast('error', err?.response?.data?.error || 'Failed to load AP Payment');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [isCreate, paymentId, loadPartnerBanks]
  );

  useEffect(() => {
    loadData();
  }, [loadData]);

  const isReadOnly = Boolean(detail && ['CO', 'CL', 'VO', 'RE'].includes(detail.docstatus));
  const isDraft = Boolean(detail && ['DR', 'IN'].includes(detail.docstatus));
  const hasAllocations = (detail?.allocations?.length || 0) > 0;

  // Bank info required rules (matching ApPaymentBankInformation.php)
  const requiresMode = (!detail || detail.processed !== 'Y') && Number(form.doc_type_id) === 1000009;
  const requiresSchedule = requiresMode && String(form.instructionmode) !== '1';

  const customSelectStyles = useMemo(() => getCustomSelectStyles(isDark), [isDark]);

  const rowCls = 'grid grid-cols-1 sm:grid-cols-3 sm:items-center gap-2 sm:gap-4';
  const rowLabelCls = `text-left sm:text-right text-xs font-mono font-semibold ${
    isDark ? 'text-slate-400' : 'text-slate-600'
  }`;
  const inputCls = `w-full h-[38px] px-3.5 text-xs font-mono border rounded-lg outline-none transition-colors ${
    isDark
      ? 'bg-slate-950/70 border-slate-800 text-slate-200 placeholder:text-slate-500 focus:border-cyan-500/60 disabled:cursor-not-allowed disabled:opacity-70'
      : 'bg-white border-slate-200 text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed'
  }`;
  const readonlyInputCls = `w-full h-[38px] px-3.5 text-xs font-mono border rounded-lg cursor-not-allowed transition-colors ${
    isDark
      ? 'bg-slate-950/70 border-slate-800 text-slate-300'
      : 'bg-slate-50 border-slate-200 text-slate-600'
  }`;

  const handleSave = async () => {
    if (!form.org_id || !form.doc_type_id || !form.c_bpartner_id || !form.c_currency_id) {
      showToast('error', 'Please fill all required fields (Organization, Document Type, Vendor, Currency).');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        org_id: Number(form.org_id),
        doc_type_id: Number(form.doc_type_id),
        c_bpartner_id: Number(form.c_bpartner_id),
        payment_date: form.payment_date,
        date_acct: form.date_acct || form.payment_date,
        c_currency_id: Number(form.c_currency_id),
        payment_rule: form.payment_rule || 'T',
        c_bankaccount_id: form.c_bankaccount_id ? Number(form.c_bankaccount_id) : 0,
        c_bp_bankaccount_id: form.c_bp_bankaccount_id ? Number(form.c_bp_bankaccount_id) : null,
        has_bp_bankaccount: true,
        pay_amt: parseFormattedNum(form.pay_amt),
        description: form.description,
        instructiondate: form.instructiondate,
        instructionmode: form.instructionmode,
        instructionsession: form.instructionsession,
        servicecode: form.servicecode,
        bankcharge: form.bankcharge,
      };

      if (isCreate || !paymentId) {
        const res = await apPaymentApi.createPayment(payload);
        showToast('success', 'AP Payment created successfully');
        const enc = encryptDocumentId(String(res.c_payment_id));
        navigate(`/ap-payment?documentID=${encodeURIComponent(enc)}`, { replace: true });
      } else {
        await apPaymentApi.updatePayment(paymentId, payload);
        showToast('success', 'AP Payment saved successfully');
        await loadData(true);
      }
    } catch (err) {
      showToast('error', err?.response?.data?.error || 'Failed to save AP Payment');
    } finally {
      setSaving(false);
    }
  };

  const handleProcessAction = async (action) => {
    if (!paymentId) return;
    setProcessing(true);
    try {
      await apPaymentApi.processPayment(paymentId, action);
      await loadData(true);
      setActionPendingConfirm(null);
      setDocActionOpen(false);
      showToast('success', 'Document processed successfully');
    } catch (err) {
      showToast('error', err?.response?.data?.error || 'Failed to process document');
    } finally {
      setProcessing(false);
    }
  };

  const handleDeletePayment = async () => {
    if (!paymentId) return;
    setDeletingDoc(true);
    try {
      await apPaymentApi.deletePayment(paymentId);
      navigate('/ap-payment');
    } catch (err) {
      showToast('error', err?.response?.data?.error || 'Failed to delete payment');
      setDeletingDoc(false);
    }
  };

  const handleStartEditAlloc = (alloc) => {
    const prec = detail?.currency_precision ?? 2;
    setEditingAlloc(alloc);
    setAllocForm({
      amount: formatNum(alloc.amount ?? 0, prec),
      discount_amt: formatNum(alloc.discount_amt ?? 0, prec),
      writeoff_amt: formatNum(alloc.writeoff_amt ?? 0, prec),
      overunder_amt: formatNum(alloc.overunder_amt ?? 0, prec),
    });
  };

  const handleSaveAllocEdit = async () => {
    if (!editingAlloc || !paymentId) return;
    setSavingAlloc(true);
    try {
      await apPaymentApi.updateAllocation(paymentId, editingAlloc.c_paymentallocate_id, {
        c_invoice_id: editingAlloc.c_invoice_id,
        invoice_amt: Number(editingAlloc.invoice_amt || 0),
        amount: parseFormattedNum(allocForm.amount),
        discount_amt: parseFormattedNum(allocForm.discount_amt),
        writeoff_amt: parseFormattedNum(allocForm.writeoff_amt),
        overunder_amt: parseFormattedNum(allocForm.overunder_amt),
      });
      setEditingAlloc(null);
      showToast('success', 'Allocation updated successfully');
      await loadData(true);
    } catch (err) {
      showToast('error', err?.response?.data?.error || 'Failed to update allocation');
    } finally {
      setSavingAlloc(false);
    }
  };

  const handleConfirmDeleteAllocations = async () => {
    if (!paymentId || selectedAllocIds.length === 0) return;
    setDeletingAlloc(true);
    try {
      await apPaymentApi.deleteAllocations(paymentId, selectedAllocIds);
      await loadData(true);
      setSelectedAllocIds([]);
      setEditingAlloc(null);
      setDeleteAllocModalOpen(false);
      showToast('success', 'Allocation(s) deleted successfully');
    } catch (err) {
      showToast('error', err?.response?.data?.error || 'Failed to delete allocations');
    } finally {
      setDeletingAlloc(false);
    }
  };

  const orgOptions = (options?.organizations || []).map((o) => ({ value: String(o.id), label: o.text }));
  const docTypeOptions = (options?.doc_types || []).map((d) => ({ value: String(d.id), label: d.text }));
  const vendorOptions = (options?.vendors || []).map((v) => ({ value: String(v.id), label: v.text }));
  const currencyOptions = (options?.currencies || []).map((c) => ({ value: String(c.id), label: c.text }));
  const companyBankOptions = (options?.company_bank_accounts || []).map((b) => ({
    value: String(b.id),
    label: b.text,
  }));
  const partnerBankOptions = partnerBankAccounts.map((b) => ({ value: String(b.id), label: b.text }));
  const paymentRuleOptions = (options?.payment_rules || []).map((r) => ({ value: r.id, label: r.text }));
  const modeOptions = (options?.bank_info_options?.instructionmode || []).map((o) => ({ value: o.id, label: o.text }));
  const sessionOptions = (options?.bank_info_options?.instructionsession || []).map((o) => ({
    value: o.id,
    label: o.text,
  }));
  const serviceOptions = (options?.bank_info_options?.servicecode || []).map((o) => ({ value: o.id, label: o.text }));
  const chargeOptions = (options?.bank_info_options?.bankcharge || []).map((o) => ({ value: o.id, label: o.text }));

  const tabs = [
    { id: 'header', label: 'Header Details', icon: FileText },
    ...(paymentId
      ? [
          { id: 'allocate', label: 'Allocate', icon: Layers, count: detail?.allocations?.length ?? counts.allocations },
          { id: 'journals', label: 'Journals', icon: BookOpen, count: counts.journals },
          { id: 'attachments', label: 'Attachments', icon: Paperclip, count: counts.attachments },
          { id: 'discussion', label: 'Discussion', icon: MessageSquare, count: counts.chat },
          { id: 'audit', label: 'Audit Logs', icon: History, count: counts.audit_logs },
        ]
      : []),
  ];

  const availableActions = [];
  if (detail) {
    if (['DR', 'IN'].includes(detail.docstatus)) {
      availableActions.push({ code: 'CO', label: 'Complete', desc: 'Process and complete this payment', color: 'emerald' });
    }
    if (detail.docstatus === 'DR') {
      availableActions.push({ code: 'VO', label: 'Void', desc: 'Void this draft payment document', color: 'rose' });
    }
    if (detail.docstatus === 'CO') {
      availableActions.push({ code: 'CL', label: 'Close', desc: 'Close this completed payment', color: 'blue' });
      availableActions.push({ code: 'RC', label: 'Reverse - Correct', desc: 'Reverse this completed payment', color: 'rose' });
    }
  }

  return (
    <ModuleLayout title={isCreate ? 'New AP Payment' : `AP Payment ${detail?.documentno || ''}`}>
      {loading ? (
        <div className="py-20">
          <PageLoader message="Loading AP Payment..." />
        </div>
      ) : (
        <div className="space-y-5">
          {/* Toast */}
          {toast && (
            <div
              className={`fixed top-5 right-5 z-[120] flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg border text-sm font-semibold ${
                toast.type === 'error'
                  ? 'bg-rose-600 text-white border-rose-500'
                  : 'bg-emerald-600 text-white border-emerald-500'
              }`}
            >
              {toast.type === 'error' ? <AlertCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
              <span>{toast.message}</span>
            </div>
          )}

          {/* Top Header & Action Icons Bar (matching /ap-invoice) */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className={`text-xl sm:text-2xl font-extrabold tracking-tight font-mono ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  {isCreate ? 'New AP Payment' : detail?.documentno || 'AP Payment'}
                </h1>
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold border ${getStatusBadge(
                    detail?.docstatus || 'DR',
                    isDark
                  )}`}
                >
                  {detail?.status_label || 'Draft'}
                </span>
              </div>
              <p className={`text-xs font-mono mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {detail?.vendor_name || 'Select vendor and payment details'}
              </p>
            </div>

            {/* Top Right Action Icons Bar (Back, Save, Doc Action, Print, Delete) */}
            <div className="flex items-center gap-2 sm:gap-2.5 flex-shrink-0">
              {/* Back to List */}
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                type="button"
                onClick={() => navigate('/ap-payment')}
                disabled={saving || processing || deletingDoc}
                title={isCreate ? 'Cancel & Back to List' : 'Back to AP Payment List'}
                aria-label="Back to List"
                className={`p-2.5 rounded-xl border transition-all cursor-pointer shadow-sm flex items-center justify-center ${
                  isDark
                    ? 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800 hover:text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <ArrowLeft className="w-4 h-4" />
              </motion.button>

              {/* Save Changes / Create AP Payment */}
              {!isReadOnly && (
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  type="button"
                  onClick={handleSave}
                  disabled={saving || processing || deletingDoc}
                  title={isCreate ? 'Create AP Payment' : 'Save Changes'}
                  aria-label={isCreate ? 'Create AP Payment' : 'Save Changes'}
                  className="p-2.5 rounded-xl text-white bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 shadow-md shadow-indigo-500/20 transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                </motion.button>
              )}

              {/* Document Action (Gear Icon) */}
              {paymentId && availableActions.length > 0 && (
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  type="button"
                  onClick={() => setDocActionOpen(true)}
                  disabled={saving || processing || deletingDoc}
                  title="Document Action"
                  aria-label="Document Action"
                  className={`p-2.5 rounded-xl border transition-all cursor-pointer shadow-sm flex items-center justify-center ${
                    isDark
                      ? 'bg-slate-900 border-slate-800 text-slate-300 hover:text-cyan-400 hover:bg-slate-800'
                      : 'bg-white border-slate-200 text-slate-700 hover:text-cyan-600 hover:bg-slate-50'
                  }`}
                >
                  {processing ? <Loader2 className="w-4 h-4 animate-spin text-cyan-400" /> : <Settings className="w-4 h-4" />}
                </motion.button>
              )}

              {/* Print Document (Printer Icon) */}
              {paymentId && (
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  type="button"
                  onClick={() => setPrintOpen(true)}
                  disabled={saving || processing || deletingDoc}
                  title="Print Document"
                  aria-label="Print Document"
                  className={`p-2.5 rounded-xl border transition-all cursor-pointer shadow-sm flex items-center justify-center ${
                    isDark
                      ? 'bg-slate-900 border-slate-800 text-slate-300 hover:text-indigo-400 hover:bg-slate-800'
                      : 'bg-white border-slate-200 text-slate-700 hover:text-indigo-600 hover:bg-slate-50'
                  }`}
                >
                  <Printer className="w-4 h-4" />
                </motion.button>
              )}

              {/* Delete Document (Trash Icon) */}
              {paymentId && isDraft && (
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  type="button"
                  onClick={() => setDeleteDocModalOpen(true)}
                  disabled={saving || processing || deletingDoc}
                  title="Delete AP Payment"
                  aria-label="Delete AP Payment"
                  className="p-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 transition-all cursor-pointer shadow-sm flex items-center justify-center"
                >
                  {deletingDoc ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                </motion.button>
              )}
            </div>
          </div>

          {/* Unified Tabbed Card (matching /ap-invoice) */}
          <div
            className={`rounded-2xl border shadow-sm overflow-hidden ${
              isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200'
            }`}
          >
            {/* Tabs Header */}
            <div
              className={`border-b px-4 sm:px-8 ${
                isDark ? 'border-slate-800 bg-slate-950/40' : 'border-slate-200 bg-white'
              }`}
            >
              <nav className="-mb-px flex space-x-4 sm:space-x-8 overflow-x-auto" aria-label="Tabs">
                {tabs.map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => handleTabChange(tab.id)}
                      title={tab.label}
                      className={`whitespace-nowrap py-3.5 px-1 border-b-2 text-xs font-mono font-semibold flex items-center gap-1.5 sm:gap-2 transition-colors cursor-pointer ${
                        active
                          ? 'border-cyan-400 text-cyan-400'
                          : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      <Icon className="w-4 h-4 flex-shrink-0" />
                      <span className="hidden sm:inline">{tab.label}</span>
                      {typeof tab.count === 'number' && tab.count > 0 && (
                        <span className="px-1.5 py-0.2 sm:px-2 sm:py-0.5 rounded-full text-[9px] sm:text-[10px] font-mono font-bold bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                          {tab.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* Tab Content Area */}
            {tabLoading ? (
              <div className="py-16">
                <PageLoader
                  message={
                    activeTab === 'allocate'
                      ? 'Refreshing Allocations...'
                      : activeTab === 'journals'
                      ? 'Loading Accounting Journals...'
                      : activeTab === 'attachments'
                      ? 'Loading Attachments...'
                      : activeTab === 'discussion'
                      ? 'Loading Discussion...'
                      : activeTab === 'audit'
                      ? 'Loading Audit Logs...'
                      : 'Refreshing Payment Header...'
                  }
                />
              </div>
            ) : (
              <>
            {/* TAB: HEADER DETAILS */}
            {activeTab === 'header' && (
              <div className="p-6 sm:p-8 space-y-6">
                {/* Section 1: General Information */}
                <div>
                  <h3
                    className={`text-sm font-bold uppercase tracking-wider font-mono flex items-center mb-2.5 ${
                      isDark ? 'text-slate-200' : 'text-slate-800'
                    }`}
                  >
                    <span className="w-1 h-5 bg-cyan-400 rounded mr-3 inline-block" />
                    General Information
                  </h3>
                  <div
                    className={`grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3.5 p-5 rounded-xl border shadow-sm ${
                      isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'
                    }`}
                  >
                    {/* Left Column */}
                    <div className="space-y-2.5">
                      {/* Client */}
                      <div className={rowCls}>
                        <label className={rowLabelCls}>
                          Client <span className="text-rose-500 ml-0.5">*</span>
                        </label>
                        <div className="col-span-1 sm:col-span-2">
                          <input
                            type="text"
                            readOnly
                            value={detail?.client_name || options?.client_name || ''}
                            className={readonlyInputCls}
                          />
                        </div>
                      </div>

                      {/* Document No */}
                      <div className={rowCls}>
                        <label className={rowLabelCls}>Document No</label>
                        <div className="col-span-1 sm:col-span-2">
                          <div className="relative">
                            <input
                              type="text"
                              readOnly
                              value={detail?.documentno || '** Auto Generated **'}
                              className={`w-full h-[38px] pl-10 pr-3.5 text-xs font-mono font-bold border rounded-lg cursor-default ${
                                isDark
                                  ? 'bg-slate-950/70 border-slate-800 text-slate-200'
                                  : 'bg-slate-50 border-slate-200 text-slate-800'
                              }`}
                            />
                            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                              <FileText className="h-4 w-4 text-slate-400" />
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Document Type */}
                      <div className={rowCls}>
                        <label className={rowLabelCls}>
                          Document Type <span className="text-rose-500 ml-0.5">*</span>
                          {!isCreate && <Lock className="w-3 h-3 inline ml-1 text-slate-400" />}
                        </label>
                        <div className="col-span-1 sm:col-span-2">
                          <Select
                            styles={customSelectStyles}
                            menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                            menuPosition="fixed"
                            isDisabled={!isCreate || isReadOnly}
                            options={docTypeOptions}
                            value={docTypeOptions.find((o) => o.value === form.doc_type_id) || null}
                            onChange={(opt) => setForm((p) => ({ ...p, doc_type_id: opt?.value || '' }))}
                            placeholder="Select Document Type..."
                          />
                        </div>
                      </div>

                      {/* Vendor */}
                      <div className={rowCls}>
                        <label className={rowLabelCls}>
                          Vendor <span className="text-rose-500 ml-0.5">*</span>
                          {hasAllocations && <Lock className="w-3 h-3 inline ml-1 text-slate-400" />}
                        </label>
                        <div className="col-span-1 sm:col-span-2">
                          <Select
                            styles={customSelectStyles}
                            menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                            menuPosition="fixed"
                            isDisabled={isReadOnly || hasAllocations}
                            options={vendorOptions}
                            value={vendorOptions.find((o) => o.value === form.c_bpartner_id) || null}
                            onChange={(opt) => {
                              const vid = opt?.value || '';
                              setForm((p) => ({ ...p, c_bpartner_id: vid, c_bp_bankaccount_id: '' }));
                              loadPartnerBanks(vid);
                            }}
                            placeholder="Select Vendor..."
                          />
                        </div>
                      </div>

                      {/* Description */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 sm:items-start gap-2 sm:gap-4">
                        <label className={`${rowLabelCls} sm:pt-2`}>Description</label>
                        <div className="col-span-1 sm:col-span-2">
                          <textarea
                            rows={3}
                            disabled={isReadOnly}
                            value={form.description}
                            onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                            placeholder="Payment notes or remarks..."
                            className={`w-full px-3.5 py-2 text-xs font-mono border rounded-lg outline-none transition-colors resize-none ${
                              isDark
                                ? 'bg-slate-950/70 border-slate-800 text-slate-200 placeholder:text-slate-500 focus:border-cyan-500/60 disabled:cursor-not-allowed disabled:opacity-70'
                                : 'bg-white border-slate-200 text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed'
                            }`}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Right Column */}
                    <div className="space-y-2.5">
                      {/* Organization */}
                      <div className={rowCls}>
                        <label className={rowLabelCls}>
                          Organization <span className="text-rose-500 ml-0.5">*</span>
                          {!isCreate && <Lock className="w-3 h-3 inline ml-1 text-slate-400" />}
                        </label>
                        <div className="col-span-1 sm:col-span-2">
                          <Select
                            styles={customSelectStyles}
                            menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                            menuPosition="fixed"
                            isDisabled={!isCreate || isReadOnly}
                            options={orgOptions}
                            value={orgOptions.find((o) => o.value === form.org_id) || null}
                            onChange={(opt) => setForm((p) => ({ ...p, org_id: opt?.value || '' }))}
                            placeholder="Select Organization..."
                          />
                        </div>
                      </div>

                      {/* Payment Date */}
                      <div className={rowCls}>
                        <label className={rowLabelCls}>
                          Payment Date <span className="text-rose-500 ml-0.5">*</span>
                        </label>
                        <div className="col-span-1 sm:col-span-2">
                          <CustomDatePicker
                            value={form.payment_date}
                            disabled={isReadOnly}
                            isDark={isDark}
                            onChange={(val) => setForm((p) => ({ ...p, payment_date: val }))}
                          />
                        </div>
                      </div>

                      {/* Account Date */}
                      <div className={rowCls}>
                        <label className={rowLabelCls}>Account Date</label>
                        <div className="col-span-1 sm:col-span-2">
                          <CustomDatePicker
                            value={form.date_acct}
                            disabled={isReadOnly}
                            isDark={isDark}
                            onChange={(val) => setForm((p) => ({ ...p, date_acct: val }))}
                          />
                        </div>
                      </div>

                      {/* Bank Account */}
                      <div className={rowCls}>
                        <label className={rowLabelCls}>
                          Bank Account <span className="text-rose-500 ml-0.5">*</span>
                        </label>
                        <div className="col-span-1 sm:col-span-2">
                          <Select
                            styles={customSelectStyles}
                            menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                            menuPosition="fixed"
                            isDisabled={isReadOnly}
                            options={companyBankOptions}
                            value={companyBankOptions.find((o) => o.value === form.c_bankaccount_id) || null}
                            onChange={(opt) => setForm((p) => ({ ...p, c_bankaccount_id: opt?.value || '' }))}
                            placeholder="Select Bank Account..."
                          />
                        </div>
                      </div>

                      {/* Currency */}
                      <div className={rowCls}>
                        <label className={rowLabelCls}>
                          Currency <span className="text-rose-500 ml-0.5">*</span>
                          {hasAllocations && <Lock className="w-3 h-3 inline ml-1 text-slate-400" />}
                        </label>
                        <div className="col-span-1 sm:col-span-2">
                          <Select
                            styles={customSelectStyles}
                            menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                            menuPosition="fixed"
                            isDisabled={isReadOnly || hasAllocations}
                            options={currencyOptions}
                            value={currencyOptions.find((o) => o.value === form.c_currency_id) || null}
                            onChange={(opt) => {
                              const nextCurId = opt?.value || '';
                              const curObj = (options?.currencies || []).find((c) => String(c.id) === String(nextCurId));
                              const nextPrec = curObj?.precision ?? 2;
                              setForm((p) => ({
                                ...p,
                                c_currency_id: nextCurId,
                                pay_amt: formatNum(parseFormattedNum(p.pay_amt), nextPrec),
                              }));
                            }}
                            placeholder="Select Currency..."
                          />
                        </div>
                      </div>

                      {/* Tender Type */}
                      <div className={rowCls}>
                        <label className={rowLabelCls}>
                          Tender Type <span className="text-rose-500 ml-0.5">*</span>
                        </label>
                        <div className="col-span-1 sm:col-span-2">
                          <Select
                            styles={customSelectStyles}
                            menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                            menuPosition="fixed"
                            isDisabled={isReadOnly}
                            options={paymentRuleOptions}
                            value={paymentRuleOptions.find((o) => o.value === form.payment_rule) || null}
                            onChange={(opt) => setForm((p) => ({ ...p, payment_rule: opt?.value || 'T' }))}
                            placeholder="Select Tender Type..."
                          />
                        </div>
                      </div>

                      {/* Payment Amount */}
                      <div className={rowCls}>
                        <label className={rowLabelCls}>
                          Payment Amount <span className="text-rose-500 ml-0.5">*</span>
                        </label>
                        <div className="col-span-1 sm:col-span-2">
                          {(() => {
                            const curObj = (options?.currencies || []).find(
                              (c) => String(c.id) === String(form.c_currency_id)
                            );
                            const headerCurPrec = curObj?.precision ?? detail?.currency_precision ?? 2;
                            return (
                              <input
                                type="text"
                                inputMode="decimal"
                                disabled={isReadOnly}
                                value={form.pay_amt}
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  if (/^-?[\d,]*\.?\d*$/.test(raw)) {
                                    setForm((p) => ({ ...p, pay_amt: raw }));
                                  }
                                }}
                                onBlur={() => {
                                  setForm((p) => ({
                                    ...p,
                                    pay_amt: formatNum(parseFormattedNum(p.pay_amt), headerCurPrec),
                                  }));
                                }}
                                className={`${inputCls} text-right font-bold`}
                              />
                            );
                          })()}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Section 2: Bank Information */}
                <div>
                  <h3
                    className={`text-sm font-bold uppercase tracking-wider font-mono flex items-center mb-2.5 ${
                      isDark ? 'text-slate-200' : 'text-slate-800'
                    }`}
                  >
                    <span className="w-1 h-5 bg-indigo-500 rounded mr-3 inline-block" />
                    Bank Information
                  </h3>
                  <div
                    className={`grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3.5 p-5 rounded-xl border shadow-sm ${
                      isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'
                    }`}
                  >
                    {/* Left Column */}
                    <div className="space-y-2.5">
                      {/* Partner Bank Account */}
                      <div className={rowCls}>
                        <label className={rowLabelCls}>Partner Bank Account</label>
                        <div className="col-span-1 sm:col-span-2">
                          <Select
                            styles={customSelectStyles}
                            menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                            menuPosition="fixed"
                            isClearable
                            isDisabled={isReadOnly || !form.c_bpartner_id}
                            placeholder={form.c_bpartner_id ? 'Select Partner Bank Account...' : 'Select Vendor first...'}
                            options={partnerBankOptions}
                            value={partnerBankOptions.find((o) => o.value === form.c_bp_bankaccount_id) || null}
                            onChange={(opt) => setForm((p) => ({ ...p, c_bp_bankaccount_id: opt?.value || '' }))}
                          />
                        </div>
                      </div>

                      {/* Instruction Mode */}
                      <div className={rowCls}>
                        <label className={rowLabelCls}>
                          Instruction Mode {requiresMode && <span className="text-rose-500 ml-0.5">*</span>}
                        </label>
                        <div className="col-span-1 sm:col-span-2">
                          <Select
                            styles={customSelectStyles}
                            menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                            menuPosition="fixed"
                            isClearable
                            isDisabled={isReadOnly}
                            options={modeOptions}
                            value={modeOptions.find((o) => o.value === form.instructionmode) || null}
                            onChange={(opt) => setForm((p) => ({ ...p, instructionmode: opt?.value || '' }))}
                            placeholder="Select Instruction Mode..."
                          />
                        </div>
                      </div>

                      {/* Service Code */}
                      <div className={rowCls}>
                        <label className={rowLabelCls}>
                          Service Code <span className="text-rose-500 ml-0.5">*</span>
                        </label>
                        <div className="col-span-1 sm:col-span-2">
                          <Select
                            styles={customSelectStyles}
                            menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                            menuPosition="fixed"
                            isDisabled={isReadOnly}
                            options={serviceOptions}
                            value={serviceOptions.find((o) => o.value === form.servicecode) || null}
                            onChange={(opt) => setForm((p) => ({ ...p, servicecode: opt?.value || '' }))}
                            placeholder="Select Service Code..."
                          />
                        </div>
                      </div>
                    </div>

                    {/* Right Column */}
                    <div className="space-y-2.5">
                      {/* Instruction Date */}
                      <div className={rowCls}>
                        <label className={rowLabelCls}>
                          Instruction Date {requiresSchedule && <span className="text-rose-500 ml-0.5">*</span>}
                        </label>
                        <div className="col-span-1 sm:col-span-2">
                          <CustomDatePicker
                            value={form.instructiondate}
                            disabled={isReadOnly}
                            isDark={isDark}
                            onChange={(val) => setForm((p) => ({ ...p, instructiondate: val }))}
                          />
                        </div>
                      </div>

                      {/* Session */}
                      <div className={rowCls}>
                        <label className={rowLabelCls}>
                          Session {requiresSchedule && <span className="text-rose-500 ml-0.5">*</span>}
                        </label>
                        <div className="col-span-1 sm:col-span-2">
                          <Select
                            styles={customSelectStyles}
                            menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                            menuPosition="fixed"
                            isClearable
                            isDisabled={isReadOnly}
                            options={sessionOptions}
                            value={sessionOptions.find((o) => o.value === form.instructionsession) || null}
                            onChange={(opt) => setForm((p) => ({ ...p, instructionsession: opt?.value || '' }))}
                            placeholder="Select Session..."
                          />
                        </div>
                      </div>

                      {/* Bank Charge */}
                      <div className={rowCls}>
                        <label className={rowLabelCls}>
                          Bank Charge <span className="text-rose-500 ml-0.5">*</span>
                        </label>
                        <div className="col-span-1 sm:col-span-2">
                          <Select
                            styles={customSelectStyles}
                            menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                            menuPosition="fixed"
                            isDisabled={isReadOnly}
                            options={chargeOptions}
                            value={chargeOptions.find((o) => o.value === form.bankcharge) || null}
                            onChange={(opt) => setForm((p) => ({ ...p, bankcharge: opt?.value || '' }))}
                            placeholder="Select Bank Charge..."
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB: ALLOCATE */}
            {activeTab === 'allocate' && paymentId && (() => {
              const allAllocs = detail?.allocations || [];
              const q = allocSearch.trim().toLowerCase();
              const filteredAllocs = q
                ? allAllocs.filter(
                    (a) =>
                      (a.invoice_documentno || '').toLowerCase().includes(q) ||
                      (a.bpinvoiceno || '').toLowerCase().includes(q)
                  )
                : allAllocs;
              const totalAllocPages = Math.max(1, Math.ceil(filteredAllocs.length / allocPerPage));
              const safeAllocPage = Math.min(allocPage, totalAllocPages);
              const paginatedAllocs = filteredAllocs.slice(
                (safeAllocPage - 1) * allocPerPage,
                safeAllocPage * allocPerPage
              );
              const curCode = detail?.currency_code || 'IDR';
              const curPrec = detail?.currency_precision ?? 2;

              const parseNum = (val) => {
                if (typeof val === 'number') return val;
                const cleaned = String(val || '').replace(/,/g, '');
                const n = parseFloat(cleaned);
                return Number.isNaN(n) ? 0 : n;
              };

              return (
                <div className="p-6 sm:p-8 space-y-5 w-full">
                  {editingAlloc ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleSaveAllocEdit();
                      }}
                      className="space-y-5"
                    >
                      {/* Top Header Card (matching /ap-invoice line form) */}
                      <div
                        className={`p-4 sm:p-5 rounded-2xl border flex items-center gap-3.5 ${
                          isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setEditingAlloc(null)}
                          title="Back to Invoice Allocations"
                          className={`w-9 h-9 rounded-full border flex items-center justify-center transition cursor-pointer flex-shrink-0 ${
                            isDark
                              ? 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800'
                              : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          <ArrowLeft className="w-4 h-4" />
                        </button>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <h3 className={`text-base sm:text-lg font-bold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                              Edit Invoice Allocation
                            </h3>
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-cyan-500/15 text-cyan-500 border border-cyan-500/30">
                              Invoice #{editingAlloc.invoice_documentno}
                            </span>
                          </div>
                          <p className="text-xs font-mono text-slate-400 mt-0.5">
                            Modify allocated payment amount, discount, write-off, or over/under amount
                          </p>
                        </div>
                      </div>

                      {/* Main Form Card */}
                      <div
                        className={`p-5 sm:p-6 rounded-2xl border space-y-5 ${
                          isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
                        }`}
                      >
                        {/* Locked Invoice Box */}
                        <div
                          className={`p-4 rounded-xl border space-y-2 ${
                            isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-50/40 border-slate-200'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <label className="text-[11px] font-mono uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                              <span>AP Invoice</span>
                              <span className="text-rose-500">*</span>
                              <span className="inline-flex items-center gap-1 text-[10px] normal-case text-slate-400 font-normal">
                                <Lock className="w-3 h-3" />
                                (Locked in edit mode)
                              </span>
                            </label>
                            <span className="text-[11px] font-mono font-bold text-cyan-500 uppercase">
                              Currency: {curCode}
                            </span>
                          </div>
                          <div
                            className={`w-full h-[42px] px-3.5 rounded-xl border flex items-center justify-between gap-2 text-xs font-mono font-semibold ${
                              isDark
                                ? 'bg-slate-950/80 border-slate-800 text-slate-200'
                                : 'bg-slate-100/70 border-slate-200 text-slate-800'
                            }`}
                          >
                            <span className="truncate">
                              {editingAlloc.invoice_documentno}
                              {editingAlloc.bpinvoiceno ? ` — ${editingAlloc.bpinvoiceno}` : ''}
                              {editingAlloc.dateinvoiced ? ` (${editingAlloc.dateinvoiced})` : ''}
                            </span>
                            <Lock className="w-4 h-4 text-slate-400 flex-shrink-0" />
                          </div>
                        </div>

                        {/* 4 Numeric Fields */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                          {[
                            { key: 'amount', label: `Allocated Amount (${curCode})`, required: true },
                            { key: 'discount_amt', label: `Discount (${curCode})`, required: false },
                            { key: 'writeoff_amt', label: `Write-Off (${curCode})`, required: false },
                            { key: 'overunder_amt', label: `Over / Under (${curCode})`, required: false },
                          ].map((f) => (
                            <div key={f.key}>
                              <div className="flex items-center justify-between mb-1.5">
                                <label className="text-[11px] font-mono uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400">
                                  {f.label} {f.required && <span className="text-rose-500">*</span>}
                                </label>
                                <span className="text-[10px] font-mono text-slate-400">({curPrec} dec)</span>
                              </div>
                              <input
                                type="text"
                                inputMode="decimal"
                                required={f.required}
                                value={allocForm[f.key]}
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  if (/^-?[\d,]*\.?\d*$/.test(raw)) {
                                    setAllocForm((p) => ({ ...p, [f.key]: raw }));
                                  }
                                }}
                                onBlur={() => {
                                  setAllocForm((p) => ({
                                    ...p,
                                    [f.key]: formatNum(parseFormattedNum(p[f.key]), curPrec),
                                  }));
                                }}
                                className={`w-full h-[42px] px-3.5 rounded-xl border text-xs font-mono font-bold text-right outline-none transition ${
                                  isDark
                                    ? 'bg-slate-950/70 border-slate-800 text-white focus:border-cyan-500/60'
                                    : 'bg-white border-slate-200 text-slate-900 focus:border-indigo-500'
                                }`}
                              />
                            </div>
                          ))}
                        </div>

                        {/* Summary Strip */}
                        <div
                          className={`p-4 rounded-xl border grid grid-cols-2 sm:grid-cols-4 gap-4 font-mono ${
                            isDark ? 'bg-slate-950/50 border-slate-800' : 'bg-slate-50/70 border-slate-200'
                          }`}
                        >
                          <div>
                            <div className="text-[10px] uppercase tracking-wider text-slate-400">Invoice Total</div>
                            <div className={`text-sm font-bold mt-0.5 ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                              {curCode} {formatNum(editingAlloc.invoice_grandtotal, curPrec)}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] uppercase tracking-wider text-slate-400">Discount + Write-Off</div>
                            <div className={`text-sm font-bold mt-0.5 ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                              {curCode} {formatNum(parseNum(allocForm.discount_amt) + parseNum(allocForm.writeoff_amt), curPrec)}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] uppercase tracking-wider text-slate-400">Over / Under</div>
                            <div className={`text-sm font-bold mt-0.5 ${isDark ? 'text-amber-400' : 'text-amber-600'}`}>
                              {curCode} {formatNum(parseNum(allocForm.overunder_amt), curPrec)}
                            </div>
                          </div>
                          <div className="sm:text-right">
                            <div className="text-[10px] uppercase tracking-wider text-slate-400">Allocated Total</div>
                            <div className="text-base font-extrabold text-indigo-600 dark:text-cyan-400 mt-0.5">
                              {curCode} {formatNum(parseNum(allocForm.amount), curPrec)}
                            </div>
                          </div>
                        </div>

                        {/* Footer Actions */}
                        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() => setEditingAlloc(null)}
                            className={`px-4 py-2.5 rounded-xl border text-xs font-mono font-bold transition cursor-pointer ${
                              isDark
                                ? 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedAllocIds([editingAlloc.c_paymentallocate_id]);
                              setDeleteAllocModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 text-xs font-mono font-bold transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                          <button
                            type="submit"
                            disabled={savingAlloc}
                            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white text-xs font-mono font-bold shadow-md shadow-indigo-500/20 transition cursor-pointer disabled:opacity-50"
                          >
                            {savingAlloc ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                            <span>{savingAlloc ? 'Saving...' : 'Update Allocation'}</span>
                          </button>
                        </div>
                      </div>
                    </form>
                  ) : (
                    <>
                  {/* Action Bar (matching Invoice Line Items) */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 flex items-center justify-center flex-shrink-0">
                        <Layers className="w-4 h-4" />
                      </div>
                      <h3 className={`text-sm sm:text-base font-bold tracking-tight font-mono ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        Invoice Allocations ({allAllocs.length})
                      </h3>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
                      {/* Search */}
                      <div className="relative w-full sm:w-64">
                        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={allocSearch}
                          onChange={(e) => {
                            setAllocSearch(e.target.value);
                            setAllocPage(1);
                          }}
                          placeholder="Search invoice no..."
                          className={`w-full h-[38px] pl-9 pr-7 rounded-xl text-xs font-mono border outline-none transition ${
                            isDark
                              ? 'bg-slate-950/70 border-slate-800 text-slate-200 placeholder:text-slate-500 focus:border-cyan-500/60'
                              : 'bg-slate-50 border-slate-200 text-slate-800 placeholder:text-slate-400 focus:border-indigo-500'
                          }`}
                        />
                        {allocSearch && (
                          <button
                            type="button"
                            onClick={() => {
                              setAllocSearch('');
                              setAllocPage(1);
                            }}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer"
                          >
                            ×
                          </button>
                        )}
                      </div>

                      {!isReadOnly && (
                        <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                          {selectedAllocIds.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setDeleteAllocModalOpen(true)}
                              className="h-[38px] px-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 text-xs font-mono font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete Selected ({selectedAllocIds.length})</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setOpenInvoiceModal(true)}
                            className="h-[38px] px-4 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white text-xs font-mono font-bold shadow-md shadow-indigo-500/20 inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Allocate Open Invoice</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Table Container (matching Invoice Line Items) */}
                  <div
                    className={`rounded-xl border transition-all duration-300 overflow-hidden w-full min-w-0 max-w-full ${
                      isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
                    }`}
                  >
                    {/* Mobile Card View (< md) */}
                    <div className="block md:hidden p-3 space-y-3">
                      {paginatedAllocs.length === 0 ? (
                        <div className="py-10 px-4 text-center text-xs font-mono text-slate-400">
                          No invoice allocations found.
                        </div>
                      ) : (
                        paginatedAllocs.map((a) => (
                          <div
                            key={`mob-alloc-${a.c_paymentallocate_id}`}
                            className={`p-3.5 rounded-2xl border space-y-2.5 ${
                              isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-slate-50/70 border-slate-200/90'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-2.5 min-w-0">
                                {!isReadOnly && (
                                  <input
                                    type="checkbox"
                                    checked={selectedAllocIds.includes(a.c_paymentallocate_id)}
                                    onChange={(e) =>
                                      setSelectedAllocIds((prev) =>
                                        e.target.checked
                                          ? [...prev, a.c_paymentallocate_id]
                                          : prev.filter((id) => id !== a.c_paymentallocate_id)
                                      )
                                    }
                                    className="mt-1 w-4 h-4 rounded accent-cyan-500 cursor-pointer flex-shrink-0"
                                  />
                                )}
                                <div className="min-w-0">
                                  <div className="text-xs font-mono font-bold text-blue-600 dark:text-cyan-400">
                                    {a.invoice_documentno}
                                  </div>
                                  {a.bpinvoiceno && (
                                    <div className="text-[10px] font-mono text-slate-400 truncate">{a.bpinvoiceno}</div>
                                  )}
                                  <div className="text-[10px] font-mono text-slate-400">{a.dateinvoiced}</div>
                                </div>
                              </div>
                              {!isReadOnly && (
                                <div className="flex items-center gap-1.5 flex-shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handleStartEditAlloc(a)}
                                    title="Edit Allocation"
                                    className={`p-1.5 rounded-lg border cursor-pointer ${
                                      isDark
                                        ? 'bg-slate-800 hover:bg-slate-700 text-cyan-400 border-slate-700'
                                        : 'bg-white hover:bg-slate-100 text-indigo-600 border-slate-200 shadow-xs'
                                    }`}
                                  >
                                    <Settings className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedAllocIds([a.c_paymentallocate_id]);
                                      setDeleteAllocModalOpen(true);
                                    }}
                                    title="Delete Allocation"
                                    className="p-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>

                            <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                              <div className={`p-2.5 rounded-xl border flex flex-col gap-0.5 ${isDark ? 'bg-slate-950/50 border-slate-800/80' : 'bg-white border-slate-200'}`}>
                                <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">Invoice Total</span>
                                <span className={`font-bold text-xs ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                                  {formatNum(a.invoice_grandtotal, curPrec)}
                                </span>
                              </div>
                              <div className={`p-2.5 rounded-xl border flex flex-col gap-0.5 ${isDark ? 'bg-slate-950/50 border-slate-800/80' : 'bg-white border-slate-200'}`}>
                                <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">Allocated Amt</span>
                                <span className="font-bold text-xs text-emerald-500">
                                  {formatNum(a.amount, curPrec)}
                                </span>
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    {/* Desktop Table (>= md) */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr
                            className={`border-b text-[10px] font-mono uppercase tracking-wider font-semibold ${
                              isDark
                                ? 'bg-slate-950/60 border-slate-800 text-slate-400'
                                : 'bg-slate-50 border-slate-200 text-slate-500'
                            }`}
                          >
                            {!isReadOnly && (
                              <th className="py-3 px-4 w-10 text-center">
                                <input
                                  type="checkbox"
                                  checked={
                                    paginatedAllocs.length > 0 &&
                                    paginatedAllocs.every((a) => selectedAllocIds.includes(a.c_paymentallocate_id))
                                  }
                                  onChange={(e) => {
                                    const pageIds = paginatedAllocs.map((a) => a.c_paymentallocate_id);
                                    setSelectedAllocIds((prev) =>
                                      e.target.checked
                                        ? Array.from(new Set([...prev, ...pageIds]))
                                        : prev.filter((id) => !pageIds.includes(id))
                                    );
                                  }}
                                  className="w-4 h-4 rounded accent-cyan-500 cursor-pointer"
                                />
                              </th>
                            )}
                            {!isReadOnly && <th className="py-3 px-3 text-center w-24">Action</th>}
                            <th className="py-3 px-4">Invoice No</th>
                            <th className="py-3 px-4">Date Invoiced</th>
                            <th className="py-3 px-4 text-right">Invoice Total ({curCode})</th>
                            <th className="py-3 px-4 text-right">Allocated Amt ({curCode})</th>
                            <th className="py-3 px-4 text-right">Discount</th>
                            <th className="py-3 px-4 text-right">Write-Off</th>
                            <th className="py-3 px-4 text-right">Over/Under</th>
                          </tr>
                        </thead>
                        <tbody className={`divide-y ${isDark ? 'divide-slate-800/80' : 'divide-slate-100'}`}>
                          {paginatedAllocs.length === 0 ? (
                            <tr>
                              <td colSpan={isReadOnly ? 7 : 9} className="py-12 text-center font-mono text-slate-400">
                                No invoice allocations yet. Click &ldquo;Allocate Open Invoice&rdquo; to begin.
                              </td>
                            </tr>
                          ) : (
                            paginatedAllocs.map((a) => {
                              const isSelected = selectedAllocIds.includes(a.c_paymentallocate_id);
                              return (
                                <tr
                                  key={a.c_paymentallocate_id}
                                  onClick={() => !isReadOnly && handleStartEditAlloc(a)}
                                  title={!isReadOnly ? 'Click to edit allocation' : undefined}
                                  className={`transition-colors ${!isReadOnly ? 'cursor-pointer' : ''} ${
                                    isSelected
                                      ? isDark
                                        ? 'bg-cyan-950/30'
                                        : 'bg-cyan-50/50'
                                      : isDark
                                      ? 'hover:bg-slate-800/60'
                                      : 'hover:bg-slate-50/80'
                                  }`}
                                >
                                  {!isReadOnly && (
                                    <td className="py-3 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                                      <input
                                        type="checkbox"
                                        checked={isSelected}
                                        onChange={(e) =>
                                          setSelectedAllocIds((prev) =>
                                            e.target.checked
                                              ? [...prev, a.c_paymentallocate_id]
                                              : prev.filter((id) => id !== a.c_paymentallocate_id)
                                          )
                                        }
                                        className="w-4 h-4 rounded accent-cyan-500 cursor-pointer"
                                      />
                                    </td>
                                  )}
                                  {!isReadOnly && (
                                    <td className="py-3 px-3 text-center whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                                      <div className="inline-flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => handleStartEditAlloc(a)}
                                          title="Edit Allocation"
                                          className={`p-1.5 rounded-lg border transition cursor-pointer ${
                                            isDark
                                              ? 'bg-slate-800 hover:bg-slate-700 text-cyan-400 border-slate-700'
                                              : 'bg-white hover:bg-slate-100 text-indigo-600 border-slate-200 shadow-xs'
                                          }`}
                                        >
                                          <Settings className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setSelectedAllocIds([a.c_paymentallocate_id]);
                                            setDeleteAllocModalOpen(true);
                                          }}
                                          title="Delete Allocation"
                                          className="p-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 transition cursor-pointer"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </td>
                                  )}
                                  <td className="py-3 px-4 font-mono font-bold text-blue-600 dark:text-cyan-400">
                                    <div>{a.invoice_documentno}</div>
                                    {a.bpinvoiceno && (
                                      <div className="text-[10px] font-normal text-slate-400">{a.bpinvoiceno}</div>
                                    )}
                                  </td>
                                  <td className="py-3 px-4 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                    {a.dateinvoiced}
                                  </td>
                                  <td className="py-3 px-4 text-right font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                                    {formatNum(a.invoice_grandtotal, curPrec)}
                                  </td>
                                  <td className="py-3 px-4 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                    {formatNum(a.amount, curPrec)}
                                  </td>
                                  <td className="py-3 px-4 text-right font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                                    {formatNum(a.discount_amt, curPrec)}
                                  </td>
                                  <td className="py-3 px-4 text-right font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                                    {formatNum(a.writeoff_amt, curPrec)}
                                  </td>
                                  <td className="py-3 px-4 text-right font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                                    {formatNum(a.overunder_amt, curPrec)}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Pagination Footer */}
                    {filteredAllocs.length > 0 && (
                      <div
                        className={`flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t text-xs font-mono ${
                          isDark ? 'border-slate-800 bg-slate-950/30 text-slate-400' : 'border-slate-100 bg-slate-50/50 text-slate-500'
                        }`}
                      >
                        <div className="flex items-center gap-4">
                          <span>
                            Showing <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>{(safeAllocPage - 1) * allocPerPage + 1}</strong> to{' '}
                            <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>{Math.min(safeAllocPage * allocPerPage, filteredAllocs.length)}</strong> of{' '}
                            <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>{filteredAllocs.length}</strong> allocations
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span>Rows:</span>
                            <select
                              value={allocPerPage}
                              onChange={(e) => {
                                setAllocPerPage(Number(e.target.value));
                                setAllocPage(1);
                              }}
                              className={`px-2 py-1 rounded-lg border text-xs font-mono outline-none ${
                                isDark
                                  ? 'bg-slate-950 border-slate-700 text-slate-200'
                                  : 'bg-white border-slate-200 text-slate-700'
                              }`}
                            >
                              <option value={10}>10</option>
                              <option value={25}>25</option>
                              <option value={50}>50</option>
                            </select>
                          </div>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={safeAllocPage <= 1}
                            onClick={() => setAllocPage((p) => Math.max(1, p - 1))}
                            className={`w-7 h-7 flex items-center justify-center rounded-lg border disabled:opacity-40 cursor-pointer ${
                              isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-200 bg-white hover:bg-slate-50'
                            }`}
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>
                          {Array.from({ length: totalAllocPages }, (_, i) => i + 1).map((num) => (
                            <button
                              key={num}
                              type="button"
                              onClick={() => setAllocPage(num)}
                              className={`min-w-[28px] h-7 px-2 rounded-lg text-xs font-mono font-semibold transition-all cursor-pointer ${
                                num === safeAllocPage
                                  ? 'bg-blue-600 text-white shadow-sm'
                                  : isDark
                                  ? 'text-slate-300 hover:bg-slate-800'
                                  : 'text-slate-600 hover:bg-slate-100'
                              }`}
                            >
                              {num}
                            </button>
                          ))}
                          <button
                            type="button"
                            disabled={safeAllocPage >= totalAllocPages}
                            onClick={() => setAllocPage((p) => Math.min(totalAllocPages, p + 1))}
                            className={`w-7 h-7 flex items-center justify-center rounded-lg border disabled:opacity-40 cursor-pointer ${
                              isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-200 bg-white hover:bg-slate-50'
                            }`}
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                    </>
                  )}
                </div>
              );
            })()}

            {/* TAB: JOURNALS */}
            {activeTab === 'journals' && paymentId && <PaymentJournalsTab paymentId={paymentId} isDark={isDark} />}

            {/* TAB: ATTACHMENTS */}
            {activeTab === 'attachments' && paymentId && (
              <PaymentAttachmentsTab
                paymentId={paymentId}
                isDark={isDark}
                isReadOnly={isReadOnly}
                onCountChange={(n) => setCounts((c) => ({ ...c, attachments: n }))}
              />
            )}

            {/* TAB: DISCUSSION */}
            {activeTab === 'discussion' && paymentId && (
              <PaymentChatTab
                paymentId={paymentId}
                isDark={isDark}
                session={session}
                documentNo={detail?.documentno || ''}
                onCountChange={(n) => setCounts((c) => ({ ...c, chat: n }))}
              />
            )}

            {/* TAB: AUDIT LOGS */}
            {activeTab === 'audit' && paymentId && <PaymentAuditLogsTab paymentId={paymentId} isDark={isDark} />}
              </>
            )}
          </div>
        </div>
      )}

      {/* Doc Action Modal (matching /material-receipts 2-step confirmation UX) */}
      {docActionOpen &&
        createPortal(
          <div
            className="fixed inset-0 top-0 left-0 z-[100] w-screen h-screen bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => {
              if (!processing) {
                setDocActionOpen(false);
                setActionPendingConfirm(null);
              }
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-md rounded-2xl border overflow-hidden shadow-2xl font-mono ${
                isDark ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
              }`}
            >
              {/* Header */}
              <div
                className={`px-5 py-3.5 border-b flex items-center justify-between ${
                  isDark ? 'border-slate-800' : 'border-slate-100'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-cyan-500/10 text-cyan-400 flex items-center justify-center">
                    <Settings className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className={`text-xs font-bold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                      Document Action
                    </h3>
                    <span className="text-[10px] text-slate-400">
                      Doc: {detail?.documentno} • Status: {detail?.status_label}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => {
                    setDocActionOpen(false);
                    setActionPendingConfirm(null);
                  }}
                  className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer transition disabled:opacity-50"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Body */}
              <div className="p-4">
                {actionPendingConfirm ? (() => {
                  const act = availableActions.find((a) => a.code === actionPendingConfirm);
                  const badgeCls =
                    actionPendingConfirm === 'VO'
                      ? 'bg-rose-500/15 text-rose-500'
                      : actionPendingConfirm === 'CO'
                      ? 'bg-emerald-500/15 text-emerald-500'
                      : actionPendingConfirm === 'CL'
                      ? 'bg-blue-500/15 text-blue-500'
                      : 'bg-amber-500/15 text-amber-500';
                  const btnCls =
                    actionPendingConfirm === 'VO'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : actionPendingConfirm === 'CO'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : actionPendingConfirm === 'CL'
                      ? 'bg-blue-600 hover:bg-blue-700'
                      : 'bg-amber-600 hover:bg-amber-700';
                  const ConfirmIcon =
                    actionPendingConfirm === 'VO'
                      ? XCircle
                      : actionPendingConfirm === 'CO'
                      ? CheckCircle2
                      : actionPendingConfirm === 'CL'
                      ? Lock
                      : RotateCcw;
                  return (
                    <div className="space-y-4 py-1">
                      <div className="text-center space-y-2">
                        <div className={`w-12 h-12 mx-auto rounded-xl flex items-center justify-center ${badgeCls}`}>
                          <ConfirmIcon className="w-6 h-6" />
                        </div>
                        <h4 className={`text-sm font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                          Confirm {act?.label || actionPendingConfirm}?
                        </h4>
                        <p className="text-xs text-slate-400 leading-relaxed max-w-xs mx-auto">
                          {act?.desc || `Are you sure you want to execute ${actionPendingConfirm} on AP Payment ${detail?.documentno}?`}
                        </p>
                      </div>
                      <div className="flex items-center gap-2.5 pt-2">
                        <button
                          type="button"
                          disabled={processing}
                          onClick={() => setActionPendingConfirm(null)}
                          className={`flex-1 py-2.5 px-4 rounded-xl border text-xs font-bold transition cursor-pointer disabled:opacity-50 ${
                            isDark
                              ? 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          Back
                        </button>
                        <button
                          type="button"
                          disabled={processing}
                          onClick={() => handleProcessAction(actionPendingConfirm)}
                          className={`flex-1 py-2.5 px-4 rounded-xl text-white text-xs font-bold shadow-sm transition cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-1.5 ${btnCls}`}
                        >
                          {processing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <span>{processing ? 'Processing...' : `Yes, ${act?.label || 'Confirm'}`}</span>
                        </button>
                      </div>
                    </div>
                  );
                })() : (
                  <div className="space-y-2.5">
                    {availableActions.map((act) => {
                      const styleMap = {
                        CO: 'border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-500',
                        VO: 'border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500',
                        CL: 'border-blue-500/30 bg-blue-500/10 hover:bg-blue-500/20 text-blue-500',
                        RC: 'border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-amber-500',
                      };
                      const IconMap = {
                        CO: CheckCircle2,
                        VO: XCircle,
                        CL: Lock,
                        RC: RotateCcw,
                      };
                      const ActIcon = IconMap[act.code] || CheckCircle2;
                      return (
                        <button
                          key={act.code}
                          type="button"
                          onClick={() => setActionPendingConfirm(act.code)}
                          className={`w-full p-3.5 rounded-xl border flex items-center justify-between text-xs font-bold transition cursor-pointer ${
                            styleMap[act.code] || styleMap.CO
                          }`}
                        >
                          <span className="flex items-center gap-2.5 text-left">
                            <ActIcon className="w-4 h-4 flex-shrink-0" />
                            <span>
                              <span className="block">
                                {act.label} ({act.code})
                              </span>
                              <span className="block text-[10px] font-normal opacity-80">{act.desc}</span>
                            </span>
                          </span>
                          <ChevronRight className="w-4 h-4 opacity-60 flex-shrink-0" />
                        </button>
                      );
                    })}
                    {availableActions.length === 0 && (
                      <p className="text-xs text-center text-slate-400 py-4">
                        No document actions available for this status.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      <OpenInvoiceModal
        isOpen={openInvoiceModal}
        onClose={() => setOpenInvoiceModal(false)}
        paymentId={paymentId}
        currencyCode={detail?.currency_code || 'IDR'}
        currencyPrecision={detail?.currency_precision ?? 2}
        isDark={isDark}
        onAllocated={() => loadData(true)}
      />

      <ConfirmDeleteModal
        isOpen={deleteDocModalOpen}
        onClose={() => setDeleteDocModalOpen(false)}
        onConfirm={handleDeletePayment}
        title="Delete AP Payment"
        message={`Are you sure you want to delete draft AP Payment ${detail?.documentno}?`}
        loading={deletingDoc}
      />

      <ConfirmDeleteModal
        isOpen={deleteAllocModalOpen}
        onClose={() => setDeleteAllocModalOpen(false)}
        onConfirm={handleConfirmDeleteAllocations}
        title="Delete Allocation(s)"
        message={`Are you sure you want to remove ${selectedAllocIds.length} invoice allocation(s)?`}
        loading={deletingAlloc}
      />

      {printOpen && paymentId && (
        <ApPaymentPrintModal paymentId={paymentId} onClose={() => setPrintOpen(false)} />
      )}
    </ModuleLayout>
  );
}
