import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import Select from 'react-select';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { arReceiptApi } from '../../api/arReceipt';
import { idempiereConfig } from '../../config/idempiere';
import OrderChatTab from '../order/create-po/components/OrderChatTab';
import { PaymentJournalsTab } from '../ap-payment/components/ApPaymentTabs';
import { decryptDocumentId, encryptDocumentId } from '../../utils/crypto';
import ModuleLayout from '../../layouts/ModuleLayout';
import PageLoader from '../../components/ui/PageLoader';
import CustomDatePicker from '../../components/ui/CustomDatePicker';
import ConfirmDeleteModal from '../../components/common/ConfirmDeleteModal';
import { getCustomSelectStyles } from '../../components/ui/selectStyles';
import OpenInvoiceModal from './components/OpenInvoiceModal';
import { AttachmentsTab, AuditLogsTab } from './components/ArReceiptTabs';
import {
  ArrowLeft,
  Save,
  Settings,
  CheckCircle2,
  Ban,
  RotateCcw,
  Trash2,
  Plus,
  Loader2,
  FileText,
  Receipt,
  BookOpen,
  Paperclip,
  MessageSquare,
  History,
  Lock,
  Check,
  X,
  Layers,
  Search,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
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

export default function ArReceiptDetailPage() {
  const { id: rawIdParam } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { session } = useAuth();
  const { isDark } = useTheme();

  const isNew = !rawIdParam || rawIdParam === 'new';
  const receiptId = useMemo(() => {
    if (isNew) return null;
    const dec = decryptDocumentId(rawIdParam);
    const num = Number(dec);
    return Number.isFinite(num) && num > 0 ? num : null;
  }, [isNew, rawIdParam]);

  const customSelectStyles = useMemo(() => {
    const base = getCustomSelectStyles(isDark);
    return { ...base, menuPortal: (p) => ({ ...p, zIndex: 999999 }) };
  }, [isDark]);

  const [options, setOptions] = useState(null);
  const [detail, setDetail] = useState(null);
  const [counts, setCounts] = useState({ allocations: 0, journals: 0, attachments: 0, chat: 0, audit_logs: 0 });
  const [loading, setLoading] = useState(true);
  const [tabLoading, setTabLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [activeTab, setActiveTab] = useState(() => searchParams.get('tab') || 'header');
  const [docActionOpen, setDocActionOpen] = useState(false);
  const [actionPending, setActionPending] = useState(null);
  const [confirmModal, setConfirmModal] = useState({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: null,
  });
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [openInvoiceModal, setOpenInvoiceModal] = useState(false);
  const [toast, setToast] = useState(null);

  // Edit allocation form state
  const [editingAlloc, setEditingAlloc] = useState(null);
  const [allocFormLoading, setAllocFormLoading] = useState(false);
  const [savingAlloc, setSavingAlloc] = useState(false);
  const [editAllocForm, setEditAllocForm] = useState({ amount: '', discount_amt: '', writeoff_amt: '', overunder_amt: '' });

  // Allocations table search, sort, selection & pagination
  const [allocSearch, setAllocSearch] = useState('');
  const [allocSortCol, setAllocSortCol] = useState('invoice');
  const [allocSortDir, setAllocSortDir] = useState('asc');
  const [allocPage, setAllocPage] = useState(1);
  const [allocPerPage, setAllocPerPage] = useState(10);
  const [selectedAllocIds, setSelectedAllocIds] = useState([]);

  const allocPerPageOptions = useMemo(
    () => [
      { value: 10, label: '10' },
      { value: 25, label: '25' },
      { value: 50, label: '50' },
    ],
    []
  );

  // Header form state
  const [form, setForm] = useState({
    org_id: '',
    doc_type_id: '',
    c_bpartner_id: '',
    payment_date: todayISO(),
    date_acct: todayISO(),
    c_currency_id: '',
    payment_rule: 'T',
    c_bankaccount_id: '',
    pay_amt: '0',
    description: '',
  });

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const fetchCounts = useCallback(async (id) => {
    if (!id) return;
    try {
      const c = await arReceiptApi.getCounts(id);
      setCounts(c);
    } catch {
      // ignore
    }
  }, []);

  const loadData = useCallback(async (isTabRefresh = false) => {
    if (isTabRefresh) setTabLoading(true);
    else setLoading(true);
    try {
      const opts = await arReceiptApi.getOptions();
      setOptions(opts);

      if (isNew) {
        setDetail(null);
        setForm({
          org_id: opts.organizations?.[0]?.id ? String(opts.organizations[0].id) : '',
          doc_type_id: opts.default_doc_type_id ? String(opts.default_doc_type_id) : '',
          c_bpartner_id: '',
          payment_date: todayISO(),
          date_acct: todayISO(),
          c_currency_id: opts.default_currency_id ? String(opts.default_currency_id) : '',
          payment_rule: opts.default_payment_rule || 'T',
          c_bankaccount_id: opts.default_bank_account_id ? String(opts.default_bank_account_id) : '',
          pay_amt: '0',
          description: '',
        });
      } else if (receiptId) {
        const d = await arReceiptApi.getReceiptDetail(receiptId);
        setDetail(d);
        setForm({
          org_id: d.ad_org_id ? String(d.ad_org_id) : '',
          doc_type_id: d.c_doctype_id ? String(d.c_doctype_id) : '',
          c_bpartner_id: d.c_bpartner_id ? String(d.c_bpartner_id) : '',
          payment_date: d.datetrx || todayISO(),
          date_acct: d.dateacct || d.datetrx || todayISO(),
          c_currency_id: d.c_currency_id ? String(d.c_currency_id) : '',
          payment_rule: d.tendertype || 'T',
          c_bankaccount_id: d.c_bankaccount_id ? String(d.c_bankaccount_id) : '',
          pay_amt: formatNum(d.payamt ?? 0, d.currency_precision ?? 2),
          description: d.description || '',
        });
        fetchCounts(receiptId);
      }
    } catch (err) {
      showToast(err?.response?.data?.error || 'Failed to load AR Receipt', 'error');
    } finally {
      setLoading(false);
      setTabLoading(false);
    }
  }, [isNew, receiptId, fetchCounts, showToast]);

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    setEditingAlloc(null);
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    navigate(`?${next.toString()}`, { replace: true });
    if (!isNew && receiptId) {
      loadData(true);
    }
  };

  useEffect(() => {
    loadData();
  }, [loadData]);

  const isReadOnly = Boolean(detail && ['CO', 'CL', 'VO', 'RE'].includes(detail.docstatus));
  const isOrgDocTypeLocked = isReadOnly || !isNew;
  const isDraft = Boolean(detail && detail.docstatus === 'DR');
  const isCompleted = Boolean(detail && detail.docstatus === 'CO');
  const hasAllocations = (detail?.allocations?.length || 0) > 0;
  const currencyCode = detail?.currency_code || options?.currencies?.find((c) => String(c.id) === form.c_currency_id)?.text || 'IDR';
  const currencyPrecision = detail?.currency_precision ?? options?.currencies?.find((c) => String(c.id) === form.c_currency_id)?.precision ?? 2;

  const availableActions = useMemo(() => {
    if (!detail) return [];
    const list = [];
    if (detail.docstatus === 'DR' || detail.docstatus === 'IP') {
      list.push({ code: 'CO', label: 'Complete', desc: 'Complete and post this AR Receipt', icon: CheckCircle2 });
    }
    if (detail.docstatus === 'DR') {
      list.push({ code: 'VO', label: 'Void', desc: 'Void this AR Receipt permanently', icon: Ban });
    }
    if (detail.docstatus === 'CO') {
      list.push({ code: 'RC', label: 'Reverse - Correct', desc: 'Reverse this completed AR Receipt', icon: RotateCcw });
    }
    return list;
  }, [detail]);

  const orgOptions = (options?.organizations || []).map((o) => ({ value: String(o.id), label: o.text }));
  const docTypeOptions = (options?.doc_types || []).map((d) => ({ value: String(d.id), label: d.text }));
  const customerOptions = (options?.customers || []).map((c) => ({ value: String(c.id), label: c.text }));
  const currencyOptions = (options?.currencies || []).map((c) => ({ value: String(c.id), label: c.text }));
  const paymentRuleOptions = (options?.payment_rules || []).map((r) => ({ value: r.id, label: r.text }));
  const bankOptions = (options?.company_bank_accounts || [])
    .filter((b) => !form.c_currency_id || !b.c_currency_id || String(b.c_currency_id) === String(form.c_currency_id))
    .map((b) => ({ value: String(b.id), label: b.text }));

  const handleSave = async (e) => {
    e?.preventDefault();
    if (!form.org_id || !form.doc_type_id || !form.c_bpartner_id || !form.c_currency_id) {
      showToast('Please fill in Organization, Document Type, Customer, and Currency', 'error');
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
        payment_rule: form.payment_rule,
        c_bankaccount_id: form.c_bankaccount_id ? Number(form.c_bankaccount_id) : 0,
        pay_amt: parseFormattedNum(form.pay_amt),
        description: form.description,
      };

      if (isNew) {
        const res = await arReceiptApi.createReceipt(payload);
        showToast('AR Receipt created successfully', 'success');
        const newId = res.c_payment_id;
        if (newId) {
          navigate(`/ar-receipt/${encodeURIComponent(encryptDocumentId(newId))}`, { replace: true });
        }
      } else {
        await arReceiptApi.updateReceipt(receiptId, payload);
        showToast('AR Receipt updated successfully', 'success');
        await loadData();
      }
    } catch (err) {
      showToast(err?.response?.data?.error || 'Failed to save AR Receipt', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleProcess = async (action) => {
    const act = availableActions.find((a) => a.code === action);
    const label = act?.label || action;
    setProcessing(true);
    try {
      await arReceiptApi.processReceipt(receiptId, action);
      setDocActionOpen(false);
      setActionPending(null);
      showToast(`AR Receipt processed (${label}) successfully`, 'success');
      await loadData();
    } catch (err) {
      showToast(err?.response?.data?.error || `Failed to ${label.toLowerCase()} AR Receipt`, 'error');
    } finally {
      setProcessing(false);
    }
  };

  const handleDelete = () => {
    setConfirmModal({
      isOpen: true,
      title: `Delete Draft AR Receipt ${detail?.documentno || ''}?`,
      message: 'This action will permanently delete this Draft AR Receipt and cannot be undone.',
      onConfirm: async () => {
        setConfirmLoading(true);
        try {
          await arReceiptApi.deleteReceipt(receiptId);
          setConfirmModal((p) => ({ ...p, isOpen: false }));
          navigate('/ar-receipt', { replace: true });
        } catch (err) {
          setConfirmModal((p) => ({ ...p, isOpen: false }));
          showToast(err?.response?.data?.error || 'Failed to delete AR Receipt', 'error');
        } finally {
          setConfirmLoading(false);
        }
      },
    });
  };

  const handleDeleteAllocation = (allocId, onDone) => {
    setConfirmModal({
      isOpen: true,
      title: 'Delete Invoice Allocation?',
      message: 'Are you sure you want to remove this invoice allocation from the AR Receipt?',
      onConfirm: async () => {
        setConfirmLoading(true);
        try {
          await arReceiptApi.deleteAllocations(receiptId, [allocId]);
          setSelectedAllocIds((p) => p.filter((x) => x !== allocId));
          setConfirmModal((p) => ({ ...p, isOpen: false }));
          showToast('Allocation removed', 'success');
          if (onDone) onDone();
          await loadData();
        } catch (err) {
          setConfirmModal((p) => ({ ...p, isOpen: false }));
          showToast(err?.response?.data?.error || 'Failed to remove allocation', 'error');
        } finally {
          setConfirmLoading(false);
        }
      },
    });
  };

  const handleDeleteSelectedAllocations = () => {
    if (selectedAllocIds.length === 0) return;
    const count = selectedAllocIds.length;
    setConfirmModal({
      isOpen: true,
      title: `Delete ${count} Selected Allocation${count > 1 ? 's' : ''}?`,
      message: 'Are you sure you want to remove the selected invoice allocations from this AR Receipt?',
      onConfirm: async () => {
        setConfirmLoading(true);
        try {
          await arReceiptApi.deleteAllocations(receiptId, selectedAllocIds);
          setSelectedAllocIds([]);
          setConfirmModal((p) => ({ ...p, isOpen: false }));
          showToast(`Removed ${count} allocation(s)`, 'success');
          await loadData();
        } catch (err) {
          setConfirmModal((p) => ({ ...p, isOpen: false }));
          showToast(err?.response?.data?.error || 'Failed to remove selected allocations', 'error');
        } finally {
          setConfirmLoading(false);
        }
      },
    });
  };

  const handleSortAlloc = (col) => {
    if (allocSortCol === col) {
      setAllocSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setAllocSortCol(col);
      setAllocSortDir('asc');
    }
    setAllocPage(1);
  };

  const filteredAllocations = useMemo(() => {
    const list = detail?.allocations || [];
    const q = allocSearch.trim().toLowerCase();
    const base = !q
      ? [...list]
      : list.filter(
          (a) =>
            (a.invoice_documentno || '').toLowerCase().includes(q) ||
            (a.dateinvoiced || '').toLowerCase().includes(q)
        );
    const dir = allocSortDir === 'desc' ? -1 : 1;
    base.sort((a, b) => {
      switch (allocSortCol) {
        case 'date':
          return (a.dateinvoiced || '').localeCompare(b.dateinvoiced || '') * dir;
        case 'invoice_amt':
          return (Number(a.invoice_amt || 0) - Number(b.invoice_amt || 0)) * dir;
        case 'amount':
          return (Number(a.amount || 0) - Number(b.amount || 0)) * dir;
        case 'discount':
          return (Number(a.discount_amt || 0) - Number(b.discount_amt || 0)) * dir;
        case 'writeoff':
          return (Number(a.writeoff_amt || 0) - Number(b.writeoff_amt || 0)) * dir;
        case 'overunder':
          return (Number(a.overunder_amt || 0) - Number(b.overunder_amt || 0)) * dir;
        case 'invoice':
        default:
          return (a.invoice_documentno || '').localeCompare(b.invoice_documentno || '') * dir;
      }
    });
    return base;
  }, [detail?.allocations, allocSearch, allocSortCol, allocSortDir]);

  const allocTotalPages = Math.max(1, Math.ceil(filteredAllocations.length / allocPerPage));
  const safeAllocPage = Math.min(allocPage, allocTotalPages);
  const paginatedAllocations = useMemo(() => {
    const start = (safeAllocPage - 1) * allocPerPage;
    return filteredAllocations.slice(start, start + allocPerPage);
  }, [filteredAllocations, safeAllocPage, allocPerPage]);

  const getAllocPageNumbers = () => {
    if (allocTotalPages <= 5) return Array.from({ length: allocTotalPages }, (_, i) => i + 1);
    if (safeAllocPage <= 3) return [1, 2, 3, 4, '...', allocTotalPages];
    if (safeAllocPage >= allocTotalPages - 2) {
      return [1, '...', allocTotalPages - 3, allocTotalPages - 2, allocTotalPages - 1, allocTotalPages];
    }
    return [1, '...', safeAllocPage - 1, safeAllocPage, safeAllocPage + 1, '...', allocTotalPages];
  };

  const startEditAllocation = (alloc) => {
    setEditingAlloc(alloc);
    setEditAllocForm({
      amount: formatNum(alloc.amount ?? 0, currencyPrecision),
      discount_amt: formatNum(alloc.discount_amt ?? 0, currencyPrecision),
      writeoff_amt: formatNum(alloc.writeoff_amt ?? 0, currencyPrecision),
      overunder_amt: formatNum(alloc.overunder_amt ?? 0, currencyPrecision),
    });
    setAllocFormLoading(true);
    setTimeout(() => setAllocFormLoading(false), 220);
  };

  const closeEditAllocation = () => {
    setEditingAlloc(null);
    if (!isNew && receiptId) {
      loadData(true);
    }
  };

  const saveEditAllocation = async () => {
    if (!editingAlloc || !receiptId) return;
    setSavingAlloc(true);
    try {
      await arReceiptApi.updateAllocation(receiptId, editingAlloc.c_paymentallocate_id, {
        c_invoice_id: editingAlloc.c_invoice_id,
        invoice_amt: Number(editingAlloc.invoice_amt || 0),
        amount: parseFormattedNum(editAllocForm.amount),
        discount_amt: parseFormattedNum(editAllocForm.discount_amt),
        writeoff_amt: parseFormattedNum(editAllocForm.writeoff_amt),
        overunder_amt: parseFormattedNum(editAllocForm.overunder_amt),
      });
      setEditingAlloc(null);
      showToast('Allocation updated', 'success');
      await loadData(true);
    } catch (err) {
      showToast(err?.response?.data?.error || 'Failed to update allocation', 'error');
    } finally {
      setSavingAlloc(false);
    }
  };

  const rowCls = 'grid grid-cols-1 sm:grid-cols-3 sm:items-center gap-2 sm:gap-4';
  const rowLabelCls = `text-xs font-mono font-semibold sm:text-right ${isDark ? 'text-slate-300' : 'text-slate-600'}`;
  const inputCls = `w-full h-[38px] px-3.5 text-xs font-mono border rounded-lg outline-none transition-colors ${
    isDark
      ? 'bg-slate-950/70 border-slate-800 text-slate-200 placeholder:text-slate-500 focus:border-cyan-500/60 disabled:cursor-not-allowed disabled:opacity-70'
      : 'bg-white border-slate-200 text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed'
  }`;

  if (loading) {
    return (
      <ModuleLayout title="AR Receipt">
        <div className="py-20">
          <PageLoader message="Loading AR Receipt..." />
        </div>
      </ModuleLayout>
    );
  }

  const totalAllocated = (detail?.allocations || []).reduce((sum, a) => sum + Number(a.amount || 0), 0);

  return (
    <ModuleLayout title={isNew ? 'New AR Receipt' : `AR Receipt ${detail?.documentno || ''}`}>
      <div className="max-w-[1500px] mx-auto space-y-4">
        {/* Clean Transparent Top Header Bar (matching /ar-invoice) */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <div>
            <h1 className={`text-2xl font-extrabold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
              {isNew ? 'New AR Receipt' : detail?.documentno || `#${receiptId}`}
            </h1>
            <div className="flex items-center gap-2 mt-1">
              {!isNew && (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-cyan-500/15 text-cyan-500">
                  {detail?.status_label || detail?.docstatus}
                </span>
              )}
              <span className="text-xs font-mono text-slate-400">
                • Manage AR receipt header, invoice allocations, and linked records
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/ar-receipt')}
              title="Back to AR Receipts"
              className={`p-2.5 rounded-xl border transition cursor-pointer ${
                isDark ? 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 shadow-xs'
              }`}
            >
              <ArrowLeft className="w-4 h-4" />
            </button>

            {!isNew && availableActions.length > 0 && (
              <button
                type="button"
                disabled={processing}
                onClick={() => setDocActionOpen(true)}
                title="Document Action"
                className={`p-2.5 rounded-xl border transition cursor-pointer disabled:opacity-50 ${
                  isDark ? 'bg-slate-900 border-slate-800 text-slate-300 hover:text-cyan-400' : 'bg-white border-slate-200 text-slate-600 hover:text-cyan-600 shadow-xs'
                }`}
              >
                <Settings className="w-4 h-4" />
              </button>
            )}

            {!isNew && isDraft && (
              <button
                type="button"
                disabled={processing}
                onClick={handleDelete}
                title="Delete Draft"
                className={`p-2.5 rounded-xl border transition cursor-pointer disabled:opacity-50 ${
                  isDark ? 'bg-slate-900 border-slate-800 text-rose-400 hover:bg-slate-800' : 'bg-white border-slate-200 text-rose-600 hover:bg-rose-50 shadow-xs'
                }`}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}

            {!isReadOnly && (
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 text-white text-xs font-mono font-bold shadow-sm cursor-pointer disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>{isNew ? 'Create Receipt' : 'Save'}</span>
              </button>
            )}
          </div>
        </div>

        {toast && (
          <div
            className={`px-4 py-2.5 rounded-xl border text-xs font-mono ${
              toast.type === 'error'
                ? 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
            }`}
          >
            {toast.message}
          </div>
        )}

        {/* Unified Tabbed Container Card (matching /ar-invoice) */}
        <div
          className={`rounded-2xl border overflow-hidden shadow-sm ${
            isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80'
          }`}
        >
          {/* Top Tab Bar */}
          <div className={`px-4 sm:px-6 border-b flex items-center gap-4 sm:gap-6 overflow-x-auto ${isDark ? 'border-slate-800' : 'border-slate-200/80'}`}>
            <button
              type="button"
              title="Header Details"
              onClick={() => handleTabChange('header')}
              className={`py-3.5 text-xs font-mono font-bold inline-flex items-center gap-2 border-b-2 transition cursor-pointer whitespace-nowrap ${
                activeTab === 'header'
                  ? 'border-cyan-500 text-cyan-500'
                  : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
              }`}
            >
              <FileText className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              <span className="hidden sm:inline">Header Details</span>
            </button>

            {!isNew && (
              <>
                <button
                  type="button"
                  title="Invoice Allocations"
                  onClick={() => handleTabChange('allocations')}
                  className={`py-3.5 text-xs font-mono font-bold inline-flex items-center gap-1.5 sm:gap-2 border-b-2 transition cursor-pointer whitespace-nowrap ${
                    activeTab === 'allocations'
                      ? 'border-cyan-500 text-cyan-500'
                      : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                  }`}
                >
                  <Receipt className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  <span className="hidden sm:inline">Invoice Allocations</span>
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-cyan-500/15 text-cyan-500">
                    {detail?.allocations?.length ?? counts.allocations}
                  </span>
                </button>

                <button
                  type="button"
                  title="Journals"
                  onClick={() => handleTabChange('journals')}
                  className={`py-3.5 text-xs font-mono font-bold inline-flex items-center gap-1.5 sm:gap-2 border-b-2 transition cursor-pointer whitespace-nowrap ${
                    activeTab === 'journals'
                      ? 'border-cyan-500 text-cyan-500'
                      : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                  }`}
                >
                  <BookOpen className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  <span className="hidden sm:inline">Journals</span>
                  {counts.journals > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-cyan-500/15 text-cyan-500">{counts.journals}</span>
                  )}
                </button>

                <button
                  type="button"
                  title="Attachments"
                  onClick={() => handleTabChange('attachments')}
                  className={`py-3.5 text-xs font-mono font-bold inline-flex items-center gap-1.5 sm:gap-2 border-b-2 transition cursor-pointer whitespace-nowrap ${
                    activeTab === 'attachments'
                      ? 'border-cyan-500 text-cyan-500'
                      : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                  }`}
                >
                  <Paperclip className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  <span className="hidden sm:inline">Attachments</span>
                  {counts.attachments > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-cyan-500/15 text-cyan-500">{counts.attachments}</span>
                  )}
                </button>

                <button
                  type="button"
                  title="Discussion"
                  onClick={() => handleTabChange('chat')}
                  className={`py-3.5 text-xs font-mono font-bold inline-flex items-center gap-1.5 sm:gap-2 border-b-2 transition cursor-pointer whitespace-nowrap ${
                    activeTab === 'chat'
                      ? 'border-cyan-500 text-cyan-500'
                      : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                  }`}
                >
                  <MessageSquare className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  <span className="hidden sm:inline">Discussion</span>
                  {counts.chat > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-cyan-500/15 text-cyan-500">{counts.chat}</span>
                  )}
                </button>

                <button
                  type="button"
                  title="Audit Trail"
                  onClick={() => handleTabChange('audit')}
                  className={`py-3.5 text-xs font-mono font-bold inline-flex items-center gap-1.5 sm:gap-2 border-b-2 transition cursor-pointer whitespace-nowrap ${
                    activeTab === 'audit'
                      ? 'border-cyan-500 text-cyan-500'
                      : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                  }`}
                >
                  <History className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  <span className="hidden sm:inline">Audit Trail</span>
                  {counts.audit_logs > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-cyan-500/15 text-cyan-500">{counts.audit_logs}</span>
                  )}
                </button>
              </>
            )}
          </div>

          {/* Tab Body */}
          {tabLoading ? (
            <div className="py-16">
              <PageLoader
                message={
                  activeTab === 'allocations'
                    ? 'Refreshing Invoice Allocations...'
                    : activeTab === 'journals'
                    ? 'Refreshing Journals...'
                    : activeTab === 'attachments'
                    ? 'Refreshing Attachments...'
                    : activeTab === 'chat'
                    ? 'Refreshing Discussion...'
                    : activeTab === 'audit'
                    ? 'Refreshing Audit Trail...'
                    : 'Refreshing Header Details...'
                }
              />
            </div>
          ) : (
            <>
          {activeTab === 'header' && (
            <form onSubmit={handleSave} className="p-6 space-y-6">
              {/* Section 1: GENERAL INFORMATION */}
              <div>
                <h3 className={`text-xs font-bold uppercase tracking-wider font-mono flex items-center mb-3 ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                  <span className="w-1 h-4 bg-cyan-500 rounded mr-2.5 inline-block" />
                  General Information
                </h3>

                <div className={`grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-3 p-5 rounded-xl border ${isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-white border-slate-200/90'}`}>
                  {/* Left Column */}
                  <div className="space-y-3">
                    <div className={rowCls}>
                      <label className={rowLabelCls}>Client <span className="text-rose-500">*</span></label>
                      <div className="col-span-1 sm:col-span-2">
                        <input
                          type="text"
                          disabled
                          value={detail?.client_name || options?.client_name || session?.clientName || 'PT. Adyawinsa'}
                          className={inputCls}
                        />
                      </div>
                    </div>

                    {!isNew && (
                      <div className={rowCls}>
                        <label className={rowLabelCls}>Document No</label>
                        <div className="col-span-1 sm:col-span-2">
                          <div className={`${inputCls} flex items-center gap-2 font-bold`}>
                            <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{detail?.documentno || '-'}</span>
                          </div>
                        </div>
                      </div>
                    )}

                    <div className={rowCls}>
                      <label className={rowLabelCls}>
                        Document Type <span className="text-rose-500">*</span>
                        {!isNew && <Lock className="w-3 h-3 inline ml-1 text-slate-400" />}
                      </label>
                      <div className="col-span-1 sm:col-span-2">
                        <Select
                          isDisabled={isOrgDocTypeLocked}
                          styles={customSelectStyles}
                          options={docTypeOptions}
                          value={docTypeOptions.find((o) => o.value === form.doc_type_id) || null}
                          onChange={(opt) => setForm((p) => ({ ...p, doc_type_id: opt?.value || '' }))}
                          placeholder="Select Document Type..."
                          menuPortalTarget={document.body}
                          menuPosition="fixed"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 sm:items-start gap-2 sm:gap-4">
                      <label className={`${rowLabelCls} sm:pt-2`}>Description</label>
                      <div className="col-span-1 sm:col-span-2">
                        <textarea
                          rows={3}
                          disabled={isReadOnly}
                          value={form.description}
                          onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                          placeholder="Receipt remarks or payment reference..."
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
                  <div className="space-y-3">
                    <div className={rowCls}>
                      <label className={rowLabelCls}>
                        Organization <span className="text-rose-500">*</span>
                        {!isNew && <Lock className="w-3 h-3 inline ml-1 text-slate-400" />}
                      </label>
                      <div className="col-span-1 sm:col-span-2">
                        <Select
                          isDisabled={isOrgDocTypeLocked}
                          styles={customSelectStyles}
                          options={orgOptions}
                          value={orgOptions.find((o) => o.value === form.org_id) || null}
                          onChange={(opt) => setForm((p) => ({ ...p, org_id: opt?.value || '' }))}
                          placeholder="Select Organization..."
                          menuPortalTarget={document.body}
                          menuPosition="fixed"
                        />
                      </div>
                    </div>

                    <div className={rowCls}>
                      <label className={rowLabelCls}>Receipt Date <span className="text-rose-500">*</span></label>
                      <div className="col-span-1 sm:col-span-2">
                        <CustomDatePicker
                          value={form.payment_date}
                          onChange={(val) => setForm((p) => ({ ...p, payment_date: val, date_acct: p.date_acct || val }))}
                          isDark={isDark}
                          disabled={isReadOnly}
                          placeholder="Receipt Date"
                        />
                      </div>
                    </div>

                    <div className={rowCls}>
                      <label className={rowLabelCls}>Accounting Date <span className="text-rose-500">*</span></label>
                      <div className="col-span-1 sm:col-span-2">
                        <CustomDatePicker
                          value={form.date_acct}
                          onChange={(val) => setForm((p) => ({ ...p, date_acct: val }))}
                          isDark={isDark}
                          disabled={isReadOnly}
                          placeholder="Accounting Date"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 2: CUSTOMER & PAYMENT INFORMATION */}
              <div>
                <h3 className={`text-xs font-bold uppercase tracking-wider font-mono flex items-center mb-3 ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                  <span className="w-1 h-4 bg-indigo-500 rounded mr-2.5 inline-block" />
                  Customer &amp; Payment Information
                </h3>

                <div className={`grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-3 p-5 rounded-xl border ${isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-white border-slate-200/90'}`}>
                  {/* Left Column */}
                  <div className="space-y-3">
                    <div className={rowCls}>
                      <label className={rowLabelCls}>
                        Customer <span className="text-rose-500">*</span>
                        {hasAllocations && <Lock className="w-3 h-3 inline ml-1 text-amber-500" />}
                      </label>
                      <div className="col-span-1 sm:col-span-2">
                        <Select
                          isDisabled={isReadOnly || hasAllocations}
                          styles={customSelectStyles}
                          options={customerOptions}
                          value={customerOptions.find((o) => o.value === form.c_bpartner_id) || null}
                          onChange={(opt) => setForm((p) => ({ ...p, c_bpartner_id: opt?.value || '' }))}
                          placeholder="Select Customer..."
                          menuPortalTarget={document.body}
                          menuPosition="fixed"
                        />
                      </div>
                    </div>

                    <div className={rowCls}>
                      <label className={rowLabelCls}>
                        Currency <span className="text-rose-500">*</span>
                        {hasAllocations && <Lock className="w-3 h-3 inline ml-1 text-amber-500" />}
                      </label>
                      <div className="col-span-1 sm:col-span-2">
                        <Select
                          isDisabled={isReadOnly || hasAllocations}
                          styles={customSelectStyles}
                          options={currencyOptions}
                          value={currencyOptions.find((o) => o.value === form.c_currency_id) || null}
                          onChange={(opt) => setForm((p) => ({ ...p, c_currency_id: opt?.value || '', c_bankaccount_id: '' }))}
                          placeholder="Select Currency..."
                          menuPortalTarget={document.body}
                          menuPosition="fixed"
                        />
                      </div>
                    </div>

                    <div className={rowCls}>
                      <label className={rowLabelCls}>Receipt Amount ({currencyCode})</label>
                      <div className="col-span-1 sm:col-span-2">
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
                          onBlur={() =>
                            setForm((p) => ({
                              ...p,
                              pay_amt: formatNum(parseFormattedNum(p.pay_amt), currencyPrecision),
                            }))
                          }
                          className={`${inputCls} text-right font-bold`}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Right Column */}
                  <div className="space-y-3">
                    <div className={rowCls}>
                      <label className={rowLabelCls}>Payment Rule <span className="text-rose-500">*</span></label>
                      <div className="col-span-1 sm:col-span-2">
                        <Select
                          isDisabled={isReadOnly}
                          styles={customSelectStyles}
                          options={paymentRuleOptions}
                          value={paymentRuleOptions.find((o) => o.value === form.payment_rule) || null}
                          onChange={(opt) => setForm((p) => ({ ...p, payment_rule: opt?.value || 'T' }))}
                          menuPortalTarget={document.body}
                          menuPosition="fixed"
                        />
                      </div>
                    </div>

                    <div className={rowCls}>
                      <label className={rowLabelCls}>Bank Account</label>
                      <div className="col-span-1 sm:col-span-2">
                        <Select
                          isDisabled={isReadOnly}
                          isClearable
                          styles={customSelectStyles}
                          options={bankOptions}
                          value={bankOptions.find((o) => o.value === form.c_bankaccount_id) || null}
                          onChange={(opt) => setForm((p) => ({ ...p, c_bankaccount_id: opt?.value || '' }))}
                          placeholder="Select Company Bank Account..."
                          menuPortalTarget={document.body}
                          menuPosition="fixed"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </form>
          )}

          {!isNew && activeTab === 'allocations' && (
            <div className="p-6 sm:p-8 space-y-5 w-full">
              {editingAlloc ? (allocFormLoading ? (
                <div className="py-16">
                  <PageLoader message="Loading Allocation Form..." />
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveEditAllocation();
                  }}
                  className="space-y-5"
                >
                  {/* Top Header Card (matching /ap-payment Edit Allocation form) */}
                  <div
                    className={`p-4 sm:p-5 rounded-2xl border flex items-center gap-3.5 ${
                      isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={closeEditAllocation}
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
                        Modify allocated receipt amount, discount, write-off, or over/under amount
                      </p>
                    </div>
                  </div>

                  {/* Main Form Card */}
                  <div
                    className={`p-5 sm:p-6 rounded-2xl border space-y-5 ${
                      isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
                    }`}
                  >
                    {/* Locked AR Invoice Box */}
                    <div
                      className={`p-4 rounded-xl border space-y-2 ${
                        isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-50/40 border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-[11px] font-mono uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                          <span>AR Invoice</span>
                          <span className="text-rose-500">*</span>
                          <span className="inline-flex items-center gap-1 text-[10px] normal-case text-slate-400 font-normal">
                            <Lock className="w-3 h-3" />
                            (Locked in edit mode)
                          </span>
                        </label>
                        <span className="text-[11px] font-mono font-bold text-cyan-500 uppercase">
                          Currency: {currencyCode}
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
                          {editingAlloc.dateinvoiced ? ` (${editingAlloc.dateinvoiced})` : ''}
                        </span>
                        <Lock className="w-4 h-4 text-slate-400 flex-shrink-0" />
                      </div>
                    </div>

                    {/* 4 Numeric Fields */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      {[
                        { key: 'amount', label: `Allocated Amount (${currencyCode})`, required: true },
                        { key: 'discount_amt', label: `Discount (${currencyCode})`, required: false },
                        { key: 'writeoff_amt', label: `Write-Off (${currencyCode})`, required: false },
                        { key: 'overunder_amt', label: `Over / Under (${currencyCode})`, required: false },
                      ].map((f) => (
                        <div key={f.key}>
                          <div className="flex items-center justify-between mb-1.5">
                            <label className="text-[11px] font-mono uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400">
                              {f.label} {f.required && <span className="text-rose-500">*</span>}
                            </label>
                            <span className="text-[10px] font-mono text-slate-400">({currencyPrecision} dec)</span>
                          </div>
                          <input
                            type="text"
                            inputMode="decimal"
                            required={f.required}
                            value={editAllocForm[f.key]}
                            onChange={(e) => {
                              const raw = e.target.value;
                              if (/^-?[\d,]*\.?\d*$/.test(raw)) {
                                setEditAllocForm((p) => ({ ...p, [f.key]: raw }));
                              }
                            }}
                            onBlur={() => {
                              setEditAllocForm((p) => ({
                                ...p,
                                [f.key]: formatNum(parseFormattedNum(p[f.key]), currencyPrecision),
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
                        <div className="text-[10px] uppercase tracking-wider text-slate-400">Invoice Amt</div>
                        <div className={`text-sm font-bold mt-0.5 ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                          {currencyCode} {formatNum(editingAlloc.invoice_amt, currencyPrecision)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-slate-400">Discount + Write-Off</div>
                        <div className={`text-sm font-bold mt-0.5 ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                          {currencyCode}{' '}
                          {formatNum(
                            parseFormattedNum(editAllocForm.discount_amt) + parseFormattedNum(editAllocForm.writeoff_amt),
                            currencyPrecision
                          )}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-slate-400">Over / Under</div>
                        <div className={`text-sm font-bold mt-0.5 ${isDark ? 'text-amber-400' : 'text-amber-600'}`}>
                          {currencyCode} {formatNum(parseFormattedNum(editAllocForm.overunder_amt), currencyPrecision)}
                        </div>
                      </div>
                      <div className="sm:text-right">
                        <div className="text-[10px] uppercase tracking-wider text-slate-400">Allocated Total</div>
                        <div className="text-base font-extrabold text-indigo-600 dark:text-cyan-400 mt-0.5">
                          {currencyCode} {formatNum(parseFormattedNum(editAllocForm.amount), currencyPrecision)}
                        </div>
                      </div>
                    </div>

                    {/* Footer Actions */}
                    <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={closeEditAllocation}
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
                        onClick={() => handleDeleteAllocation(editingAlloc.c_paymentallocate_id, () => setEditingAlloc(null))}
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
              )) : (
                <>
              {/* Allocations Header Bar (matching /ar-invoice?tab=lines) */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 flex items-center justify-center">
                    <Layers className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className={`text-sm sm:text-base font-bold tracking-tight font-mono ${isDark ? 'text-white' : 'text-slate-900'}`}>
                      Invoice Allocations ({detail?.allocations?.length || 0})
                    </h3>
                    <p className="text-[11px] font-mono text-slate-400">
                      Total Allocated:{' '}
                      <strong className="text-emerald-500">
                        {currencyCode} {formatNum(totalAllocated, currencyPrecision)}
                      </strong>
                    </p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={allocSearch}
                      onChange={(e) => {
                        setAllocSearch(e.target.value);
                        setAllocPage(1);
                      }}
                      placeholder="Search invoice no, date..."
                      className={`w-full h-[38px] pl-9 pr-7 rounded-xl text-xs font-mono border outline-none transition ${
                        isDark
                          ? 'bg-slate-950/70 border-slate-800 text-slate-200 placeholder:text-slate-500 focus:border-cyan-500/60'
                          : 'bg-slate-50 border-slate-200 text-slate-800 placeholder:text-slate-400 focus:border-indigo-500'
                      }`}
                    />
                    {allocSearch && (
                      <button
                        type="button"
                        onClick={() => setAllocSearch('')}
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
                          onClick={handleDeleteSelectedAllocations}
                          className="h-[38px] px-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 text-xs font-mono font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete Selected ({selectedAllocIds.length})</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setOpenInvoiceModal(true)}
                        className="h-[38px] px-3.5 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white text-xs font-mono font-bold inline-flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer flex-shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Allocate Invoice</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Allocations Table Card (matching /ar-invoice?tab=lines) */}
              <div className={`rounded-2xl border overflow-hidden ${isDark ? 'border-slate-800 bg-slate-950/40' : 'border-slate-200 bg-white'}`}>
                {/* Mobile Cards (< md) */}
                <div className="md:hidden p-3 space-y-2.5">
                  {paginatedAllocations.length === 0 ? (
                    <div className="py-8 text-center text-xs font-mono text-slate-400">
                      No invoice allocations found.
                    </div>
                  ) : (
                    paginatedAllocations.map((alloc) => (
                      <div
                        key={`mob-alloc-${alloc.c_paymentallocate_id}`}
                        className={`p-3 rounded-xl border space-y-2 text-xs font-mono ${
                          isDark ? 'border-slate-800 bg-slate-900/60' : 'border-slate-200 bg-slate-50/70'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-bold text-blue-500 dark:text-cyan-400">{alloc.invoice_documentno}</div>
                            <div className="text-[10px] text-slate-400">{alloc.dateinvoiced || '-'}</div>
                          </div>
                          {!isReadOnly && (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => startEditAllocation(alloc)}
                                title="Edit Allocation"
                                className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                  isDark
                                    ? 'border-indigo-500/30 bg-indigo-500/10 text-indigo-400 hover:bg-indigo-500/20'
                                    : 'border-indigo-200/80 bg-indigo-50/70 text-indigo-600 hover:bg-indigo-100'
                                }`}
                              >
                                <Settings className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteAllocation(alloc.c_paymentallocate_id)}
                                title="Delete Allocation"
                                className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                  isDark
                                    ? 'border-rose-500/30 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20'
                                    : 'border-rose-200 bg-rose-50/80 text-rose-500 hover:bg-rose-100'
                                }`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                        <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-200/60 dark:border-slate-800">
                          <span className="text-slate-400">Inv: {formatNum(alloc.invoice_amt, currencyPrecision)}</span>
                          <span className="font-bold text-emerald-500">
                            {currencyCode} {formatNum(alloc.amount, currencyPrecision)}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Desktop Table (>= md) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-xs font-mono">
                    <thead className={isDark ? 'bg-slate-950/70 text-slate-400 border-b border-slate-800' : 'bg-slate-50 text-slate-500 border-b border-slate-200'}>
                      <tr className="text-[10px] uppercase tracking-wider">
                        {!isReadOnly && (
                          <th className="px-3 py-3 text-center w-10">
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedAllocIds(
                                  filteredAllocations.length > 0 && selectedAllocIds.length === filteredAllocations.length
                                    ? []
                                    : filteredAllocations.map((a) => a.c_paymentallocate_id)
                                )
                              }
                              aria-label="Select all allocations"
                              className={`w-5 h-5 mx-auto rounded-md border flex items-center justify-center transition-all cursor-pointer ${
                                filteredAllocations.length > 0 && selectedAllocIds.length === filteredAllocations.length
                                  ? 'bg-gradient-to-br from-indigo-500 to-cyan-500 border-transparent text-white shadow-sm shadow-cyan-500/30'
                                  : isDark
                                  ? 'bg-slate-900 border-slate-700 hover:border-cyan-500/60'
                                  : 'bg-white border-slate-300 hover:border-indigo-400'
                              }`}
                            >
                              {filteredAllocations.length > 0 && selectedAllocIds.length === filteredAllocations.length && (
                                <Check className="w-3 h-3 stroke-[3]" />
                              )}
                            </button>
                          </th>
                        )}
                        {!isReadOnly && <th className="px-3 py-3 text-center w-24">Action</th>}
                        <th className="px-4 py-3 text-left">
                          <button type="button" onClick={() => handleSortAlloc('invoice')} className={`inline-flex items-center gap-1 cursor-pointer ${allocSortCol === 'invoice' ? 'text-cyan-500' : ''}`}>
                            Invoice No <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                        <th className="px-4 py-3 text-left">
                          <button type="button" onClick={() => handleSortAlloc('date')} className={`inline-flex items-center gap-1 cursor-pointer ${allocSortCol === 'date' ? 'text-cyan-500' : ''}`}>
                            Date <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                        <th className="px-4 py-3 text-right">
                          <button type="button" onClick={() => handleSortAlloc('invoice_amt')} className={`inline-flex items-center gap-1 cursor-pointer ${allocSortCol === 'invoice_amt' ? 'text-cyan-500' : ''}`}>
                            Invoice Amt ({currencyCode}) <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                        <th className="px-4 py-3 text-right">
                          <button type="button" onClick={() => handleSortAlloc('amount')} className={`inline-flex items-center gap-1 cursor-pointer ${allocSortCol === 'amount' ? 'text-cyan-500' : ''}`}>
                            Amount ({currencyCode}) <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                        <th className="px-4 py-3 text-right">
                          <button type="button" onClick={() => handleSortAlloc('discount')} className={`inline-flex items-center gap-1 cursor-pointer ${allocSortCol === 'discount' ? 'text-cyan-500' : ''}`}>
                            Discount <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                        <th className="px-4 py-3 text-right">
                          <button type="button" onClick={() => handleSortAlloc('writeoff')} className={`inline-flex items-center gap-1 cursor-pointer ${allocSortCol === 'writeoff' ? 'text-cyan-500' : ''}`}>
                            Write-Off <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                        <th className="px-4 py-3 text-right">
                          <button type="button" onClick={() => handleSortAlloc('overunder')} className={`inline-flex items-center gap-1 cursor-pointer ${allocSortCol === 'overunder' ? 'text-cyan-500' : ''}`}>
                            Over/Under <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y ${isDark ? 'divide-slate-800/80' : 'divide-slate-100'}`}>
                      {paginatedAllocations.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="py-10 text-center text-slate-400">
                            No invoice allocations yet. Click &quot;Allocate Invoice&quot; to link open customer AR invoices.
                          </td>
                        </tr>
                      ) : (
                        paginatedAllocations.map((alloc) => {
                          const checked = selectedAllocIds.includes(alloc.c_paymentallocate_id);
                          return (
                            <tr key={alloc.c_paymentallocate_id} className={isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50/70'}>
                              {!isReadOnly && (
                                <td className="px-3 py-2.5 text-center">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSelectedAllocIds((p) =>
                                        checked ? p.filter((x) => x !== alloc.c_paymentallocate_id) : [...p, alloc.c_paymentallocate_id]
                                      )
                                    }
                                    aria-label={`Select allocation ${alloc.invoice_documentno}`}
                                    className={`w-5 h-5 mx-auto rounded-md border flex items-center justify-center transition-all cursor-pointer ${
                                      checked
                                        ? 'bg-gradient-to-br from-indigo-500 to-cyan-500 border-transparent text-white shadow-sm shadow-cyan-500/30'
                                        : isDark
                                        ? 'bg-slate-900 border-slate-700 hover:border-cyan-500/60'
                                        : 'bg-white border-slate-300 hover:border-indigo-400'
                                    }`}
                                  >
                                    {checked && <Check className="w-3 h-3 stroke-[3]" />}
                                  </button>
                                </td>
                              )}
                              {!isReadOnly && (
                                <td className="px-3 py-2.5 text-center whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => startEditAllocation(alloc)}
                                      title="Edit Allocation"
                                      className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                        isDark
                                          ? 'border-indigo-500/30 bg-indigo-500/10 text-indigo-400 hover:bg-indigo-500/20'
                                          : 'border-indigo-200/80 bg-indigo-50/70 text-indigo-600 hover:bg-indigo-100'
                                      }`}
                                    >
                                      <Settings className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteAllocation(alloc.c_paymentallocate_id)}
                                      title="Delete Allocation"
                                      className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                        isDark
                                          ? 'border-rose-500/30 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20'
                                          : 'border-rose-200 bg-rose-50/80 text-rose-500 hover:bg-rose-100'
                                      }`}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              )}
                              <td className="px-4 py-2.5 font-bold text-blue-500 dark:text-cyan-400">{alloc.invoice_documentno}</td>
                              <td className="px-4 py-2.5 whitespace-nowrap text-slate-400">{alloc.dateinvoiced || '-'}</td>
                              <td className="px-4 py-2.5 text-right">{formatNum(alloc.invoice_amt, currencyPrecision)}</td>
                              <td className="px-4 py-2.5 text-right font-bold text-emerald-500">
                                {formatNum(alloc.amount, currencyPrecision)}
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                {formatNum(alloc.discount_amt, currencyPrecision)}
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                {formatNum(alloc.writeoff_amt, currencyPrecision)}
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                {formatNum(alloc.overunder_amt, currencyPrecision)}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Footer */}
                {filteredAllocations.length > 0 && (
                  <div
                    className={`flex flex-col sm:flex-row items-center justify-between gap-3 px-5 py-3 border-t ${
                      isDark ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-4 text-xs font-mono text-slate-500 dark:text-slate-400">
                      <span>
                        Showing <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>{(safeAllocPage - 1) * allocPerPage + 1}</strong> to{' '}
                        <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>{Math.min(safeAllocPage * allocPerPage, filteredAllocations.length)}</strong> of{' '}
                        <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>{filteredAllocations.length}</strong> allocations
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span>Rows:</span>
                        <div className="w-20">
                          <Select
                            styles={customSelectStyles}
                            options={allocPerPageOptions}
                            value={allocPerPageOptions.find((o) => o.value === allocPerPage) || allocPerPageOptions[0]}
                            onChange={(opt) => {
                              if (opt) {
                                setAllocPerPage(opt.value);
                                setAllocPage(1);
                              }
                            }}
                            isSearchable={false}
                            menuPlacement="auto"
                            menuPortalTarget={document.body}
                            menuPosition="fixed"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={safeAllocPage <= 1}
                        onClick={() => setAllocPage((p) => Math.max(1, p - 1))}
                        className={`w-7 h-7 flex items-center justify-center rounded-lg border text-xs disabled:opacity-40 cursor-pointer ${
                          isDark ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      {getAllocPageNumbers().map((num, idx) =>
                        num === '...' ? (
                          <span key={`ae-${idx}`} className="px-1.5 text-xs text-slate-400">...</span>
                        ) : (
                          <button
                            key={num}
                            type="button"
                            onClick={() => setAllocPage(num)}
                            className={`min-w-[28px] h-7 px-2 rounded-lg text-xs font-mono font-semibold cursor-pointer ${
                              num === safeAllocPage
                                ? 'bg-blue-600 text-white shadow-sm'
                                : isDark
                                ? 'text-slate-300 hover:bg-slate-800'
                                : 'text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            {num}
                          </button>
                        )
                      )}
                      <button
                        type="button"
                        disabled={safeAllocPage >= allocTotalPages}
                        onClick={() => setAllocPage((p) => Math.min(allocTotalPages, p + 1))}
                        className={`w-7 h-7 flex items-center justify-center rounded-lg border text-xs disabled:opacity-40 cursor-pointer ${
                          isDark ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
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
          )}

          {!isNew && activeTab === 'journals' && (
            <PaymentJournalsTab
              paymentId={receiptId}
              isDark={isDark}
              fetchJournals={arReceiptApi.getJournals}
              onRepost={arReceiptApi.repostReceipt}
            />
          )}

          {!isNew && activeTab === 'attachments' && (
            <div className="p-6">
              <AttachmentsTab
                receiptId={receiptId}
                isDark={isDark}
                isReadOnly={isReadOnly}
                maxAttachmentSizeMB={options?.max_attachment_size_mb || 10}
                onToast={showToast}
                onCountChange={(n) => setCounts((p) => ({ ...p, attachments: n }))}
              />
            </div>
          )}

          {!isNew && activeTab === 'chat' && (
            <div className="p-4 sm:p-6">
              <OrderChatTab
                orderId={receiptId}
                displayDocNo={detail?.documentno || ''}
                isReadOnly={false}
                session={session}
                isDark={isDark}
                onChatCountChange={(n) => setCounts((p) => ({ ...p, chat: n }))}
                chatApi={{
                  getChat: async (id) => {
                    const res = await arReceiptApi.getChat(id);
                    const list = (res?.data || []).map((m) => ({
                      ...m,
                      cm_chatentry_id: m.cm_chatentry_id ?? m.id,
                      characterdata: m.characterdata ?? m.message ?? '',
                      createdby: m.createdby ?? m.created_by,
                    }));
                    return { data: list };
                  },
                  sendChatMessage: (id, message, image) => arReceiptApi.sendChat(id, { message, image }),
                  getChatAttachmentUrl: (entryId, filename) => {
                    const tok = session?.token || '';
                    return `${idempiereConfig.api.baseUrl}/ar-receipts/chat/attachments/${entryId}/${encodeURIComponent(filename)}${
                      tok ? `?token=${encodeURIComponent(tok)}` : ''
                    }`;
                  },
                }}
              />
            </div>
          )}

          {!isNew && activeTab === 'audit' && (
            <div className="p-6">
              <AuditLogsTab receiptId={receiptId} isDark={isDark} />
            </div>
          )}
            </>
          )}
        </div>
      </div>

      {/* Document Action Modal (matching /ar-invoice & /ap-invoice) */}
      {docActionOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => !processing && (setDocActionOpen(false), setActionPending(null))}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-md rounded-2xl border overflow-hidden shadow-2xl font-mono ${
                isDark ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
              }`}
            >
              <div className={`px-5 py-3.5 border-b flex items-center justify-between ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-cyan-500/10 text-cyan-400 flex items-center justify-center">
                    <Settings className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold">Document Action</h3>
                    <span className="text-[10px] text-slate-400">
                      Doc: {detail?.documentno} • Status: {detail?.status_label}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => (setDocActionOpen(false), setActionPending(null))}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4">
                {actionPending ? (() => {
                  const act = availableActions.find((a) => a.code === actionPending);
                  const ConfirmIcon = act?.icon || CheckCircle2;
                  return (
                    <div className="space-y-4 py-1 text-center">
                      <div className="w-12 h-12 mx-auto rounded-xl bg-cyan-500/15 text-cyan-500 flex items-center justify-center">
                        <ConfirmIcon className="w-6 h-6" />
                      </div>
                      <h4 className="text-sm font-bold">Confirm {act?.label}?</h4>
                      <p className="text-xs text-slate-400">
                        Are you sure you want to {act?.label?.toLowerCase()} AR Receipt{' '}
                        <strong>{detail?.documentno}</strong>?
                      </p>
                      <div className="flex gap-2.5 pt-2">
                        <button
                          type="button"
                          disabled={processing}
                          onClick={() => setActionPending(null)}
                          className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
                        >
                          Back
                        </button>
                        <button
                          type="button"
                          disabled={processing}
                          onClick={() => handleProcess(actionPending)}
                          className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          {processing ? 'Processing...' : `Yes, ${act?.label}`}
                        </button>
                      </div>
                    </div>
                  );
                })() : (
                  <div className="space-y-2">
                    {availableActions.map((act) => {
                      const Icon = act.icon;
                      return (
                        <button
                          key={act.code}
                          type="button"
                          disabled={processing}
                          onClick={() => setActionPending(act.code)}
                          className={`w-full flex items-center justify-between gap-3 p-3.5 rounded-xl border text-left transition cursor-pointer ${
                            isDark
                              ? 'bg-slate-950/60 border-slate-800 hover:border-cyan-500/50'
                              : 'bg-slate-50/70 border-slate-200 hover:border-indigo-400'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <Icon className="w-4 h-4 text-cyan-500 shrink-0" />
                            <div>
                              <div className="text-xs font-bold">{act.label}</div>
                              <div className="text-[10px] text-slate-400">{act.desc}</div>
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-[10px] font-bold">
                            {act.code}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      <ConfirmDeleteModal
        isOpen={confirmModal.isOpen}
        onClose={() => !confirmLoading && setConfirmModal((p) => ({ ...p, isOpen: false }))}
        onConfirm={() => confirmModal.onConfirm?.()}
        title={confirmModal.title}
        message={confirmModal.message}
        loading={confirmLoading}
      />

      <OpenInvoiceModal
        isOpen={openInvoiceModal}
        onClose={() => setOpenInvoiceModal(false)}
        receiptId={receiptId}
        currencyCode={currencyCode}
        currencyPrecision={currencyPrecision}
        isDark={isDark}
        onAllocated={loadData}
      />
    </ModuleLayout>
  );
}
