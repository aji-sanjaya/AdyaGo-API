import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import Select from 'react-select';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { apInvoiceApi } from '../../api/apInvoice';
import { idempiereConfig } from '../../config/idempiere';
import OrderChatTab from '../order/create-po/components/OrderChatTab';
import { PaymentJournalsTab } from '../ap-payment/components/ApPaymentTabs';
import { decryptDocumentId, encryptDocumentId } from '../../utils/crypto';
import ModuleLayout from '../../layouts/ModuleLayout';
import PageLoader from '../../components/ui/PageLoader';
import { getCustomSelectStyles } from '../../components/ui/selectStyles';
import CustomDatePicker from '../../components/ui/CustomDatePicker';
import {
  ApInvoiceOrdersTab,
  ApInvoiceReceiptsTab,
  ApInvoiceAttachmentsTab,
  ApInvoiceDiscussionTab,
  ApInvoiceAuditLogsTab,
} from './components/ApInvoiceTabs';
import ImportReceiptLinesModal from './components/ImportReceiptLinesModal';
import ApInvoicePrintModal from './components/ApInvoicePrintModal';
import ConfirmDeleteModal from '../../components/common/ConfirmDeleteModal';
import {
  ArrowLeft,
  Save,
  CheckCircle2,
  XCircle,
  Trash2,
  Plus,
  PackagePlus,
  Loader2,
  Search,
  X,
  RotateCcw,
  FileText,
  List,
  ShoppingBag,
  PackageCheck,
  Paperclip,
  MessageSquare,
  History,
  Settings,
  Printer,
  Check,
  AlertCircle,
  Edit2,
  Lock,
  ShoppingCart,
  Tag,
  ChevronLeft,
  ChevronRight,
  BookOpen,
} from 'lucide-react';

const todayStr = () => new Date().toISOString().slice(0, 10);

const fmtNum = (val, precision = 2) => {
  const p = Math.max(0, Math.min(6, Number.isFinite(Number(precision)) ? Number(precision) : 2));
  return Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: p,
    maximumFractionDigits: p,
  });
};

const formatInputLive = (val, maxDecimals = 2) => {
  if (val === '' || val === null || val === undefined) return '';
  const clean = String(val).replace(/[^0-9.]/g, '');
  const parts = clean.split('.');
  const intPart = parts[0] ? Number(parts[0]).toLocaleString('en-US') : '0';
  if (parts.length > 1) {
    if (maxDecimals <= 0) return intPart;
    return `${intPart}.${parts[1].slice(0, maxDecimals)}`;
  }
  return intPart;
};

const parseFormattedNum = (val) => {
  if (val === '' || val === null || val === undefined) return 0;
  const n = parseFloat(String(val).replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
};

const fmtMoney = (val, cur = 'IDR', precision = 2) => `${cur} ${fmtNum(val, precision)}`;

export default function ApInvoiceDetailPage({ isNew = false }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { session } = useAuth();
  const { isDark } = useTheme();

  const customSelectStyles = useMemo(() => getCustomSelectStyles(isDark), [isDark]);

  const clientId = session?.clientId || session?.client_id || 0;
  const sessionOrgId = session?.orgId || session?.org_id || 0;

  const rawDocId = searchParams.get('documentID') || searchParams.get('document_id');
  const invoiceId = !isNew && rawDocId ? decryptDocumentId(rawDocId) : null;
  const isCreateMode = isNew || !invoiceId;

  const validTabs = ['header', 'lines', 'orders', 'receipts', 'journals', 'attachments', 'chat', 'changelog'];
  const initialTabParam = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState(
    validTabs.includes(initialTabParam) ? initialTabParam : 'header'
  );
  const [tabLoading, setTabLoading] = useState(false);
  const [counts, setCounts] = useState({ lines: 0, orders: 0, receipts: 0, attachments: 0, chats: 0, changelogs: 0 });
  const [linkedOrders, setLinkedOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [linkedReceipts, setLinkedReceipts] = useState([]);
  const [receiptsLoading, setReceiptsLoading] = useState(false);
  const [attachments, setAttachments] = useState([]);
  const [attachmentsLoading, setAttachmentsLoading] = useState(false);
  const [attachmentUploading, setAttachmentUploading] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatSending, setChatSending] = useState(false);
  const [changeLogs, setChangeLogs] = useState([]);
  const [logsLoading, setLogsLoading] = useState(false);

  const [options, setOptions] = useState({
    organizations: [],
    doc_types: [],
    vendors: [],
    currencies: [],
    payment_terms: [],
    taxes: [],
    projects: [],
    users: [],
    products: [],
    charges: [],
    logo_base64: '',
  });

  const [header, setHeader] = useState(null);
  const [lines, setLines] = useState([]);
  const [form, setForm] = useState({
    org_id: sessionOrgId || '',
    doc_type_id: '',
    vendor_id: '',
    date_invoiced: todayStr(),
    date_acct: todayStr(),
    date_received: todayStr(),
    currency_id: '',
    payment_term_id: '',
    tax_id: '',
    project_id: '',
    po_reference: '',
    bp_invoice_no: '',
    vat_no: '',
    description: '',
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [deletingDoc, setDeletingDoc] = useState(false);
  const [showDocActionModal, setShowDocActionModal] = useState(false);
  const [actionPendingConfirm, setActionPendingConfirm] = useState(null);
  const [showDeleteDocModal, setShowDeleteDocModal] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [error, setError] = useState(null);
  const [toast, setToast] = useState(null);

  // Add/Edit Line Modal
  const [lineModalOpen, setLineModalOpen] = useState(false);
  const [editingLine, setEditingLine] = useState(null);
  const [lineForm, setLineForm] = useState({
    item_type: 'product',
    product_id: '',
    charge_id: '',
    qty: '1',
    unit_price: '0',
    tax_id: '',
    is_withholding: false,
    withholding_rate: 2,
    description: '',
    uom_precision: 0,
    uom_symbol: '',
  });
  const [lineSaving, setLineSaving] = useState(false);
  const [linePendingDelete, setLinePendingDelete] = useState(null);
  const [deletingLine, setDeletingLine] = useState(false);
  const [selectedLineIds, setSelectedLineIds] = useState({});
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  // Import from Receipt Modal & Line Search / Pagination
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [lineSearch, setLineSearch] = useState('');
  const [linePage, setLinePage] = useState(1);
  const [lineLimit, setLineLimit] = useState(10);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  const isDraft = !header || header.doc_status === 'DR' || header.doc_status === 'IN';
  const isCompleted = header?.doc_status === 'CO';
  const hasLines = lines.length > 0;
  const isOrgDocTypeLocked = !isCreateMode || !isDraft;
  const isVendorTaxLocked = !isDraft || hasLines;

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const optRes = !silent
        ? await apInvoiceApi.getMasterOptions(clientId ? { client_id: clientId } : {})
        : null;
      const opts = optRes?.data || null;
      if (opts) {
        setOptions({
          organizations: opts.organizations || [],
          doc_types: opts.doc_types || [],
          vendors: opts.vendors || [],
          currencies: opts.currencies || [],
          payment_terms: opts.payment_terms || [],
          taxes: opts.taxes || [],
          projects: opts.projects || [],
          users: opts.users || [],
          products: opts.products || [],
          charges: opts.charges || [],
          logo_base64: opts.logo_base64 || '',
        });
      }

      if (invoiceId) {
        const [detRes, cntRes] = await Promise.all([
          apInvoiceApi.getInvoiceDetail(invoiceId),
          apInvoiceApi.getCounts(invoiceId).catch(() => null),
        ]);
        if (cntRes?.data) {
          setCounts(cntRes.data);
        }
        const det = detRes?.data;
        if (det?.header) {
          setHeader(det.header);
          setLines(det.lines || []);
          setForm({
            org_id: det.header.org_id || '',
            doc_type_id: det.header.doc_type_id || det.header.doc_type_target_id || '',
            vendor_id: det.header.vendor_id || '',
            date_invoiced: det.header.date_invoiced || todayStr(),
            date_acct: det.header.date_acct || det.header.date_invoiced || todayStr(),
            date_received: det.header.date_received || det.header.date_invoiced || todayStr(),
            currency_id: det.header.currency_id || '',
            payment_term_id: det.header.payment_term_id || '',
            tax_id: det.header.tax_id || '',
            project_id: det.header.project_id || '',
            po_reference: det.header.po_reference || '',
            bp_invoice_no: det.header.bp_invoice_no || '',
            vat_no: det.header.vat_no || '',
            description: det.header.description || '',
          });
        }
      } else if (opts) {
        setForm((prev) => ({
          ...prev,
          org_id: prev.org_id || opts.organizations?.[0]?.id || '',
          doc_type_id: prev.doc_type_id || opts.doc_types?.[0]?.id || '',
          currency_id: prev.currency_id || opts.currencies?.[0]?.id || '',
          payment_term_id: prev.payment_term_id || opts.payment_terms?.[0]?.id || '',
          tax_id: prev.tax_id || opts.taxes?.[0]?.id || '',
        }));
      }
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to load AP Invoice data.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [clientId, invoiceId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const loadTabData = useCallback(async (tab) => {
    if (!invoiceId) return;
    if (tab === 'orders') {
      setOrdersLoading(true);
      try {
        const res = await apInvoiceApi.getLinkedOrders(invoiceId);
        setLinkedOrders(res?.data || []);
      } catch {
        setLinkedOrders([]);
      } finally {
        setOrdersLoading(false);
      }
    } else if (tab === 'receipts') {
      setReceiptsLoading(true);
      try {
        const res = await apInvoiceApi.getLinkedReceipts(invoiceId);
        setLinkedReceipts(res?.data || []);
      } catch {
        setLinkedReceipts([]);
      } finally {
        setReceiptsLoading(false);
      }
    } else if (tab === 'attachments') {
      setAttachmentsLoading(true);
      try {
        const res = await apInvoiceApi.getAttachments(invoiceId);
        setAttachments(res?.data || []);
      } catch {
        setAttachments([]);
      } finally {
        setAttachmentsLoading(false);
      }
    } else if (tab === 'chat') {
      setChatLoading(true);
      try {
        const res = await apInvoiceApi.getChat(invoiceId);
        setChatMessages(res?.data || []);
      } catch {
        setChatMessages([]);
      } finally {
        setChatLoading(false);
      }
    } else if (tab === 'changelog') {
      setLogsLoading(true);
      try {
        const res = await apInvoiceApi.getChangeLogs(invoiceId);
        setChangeLogs(res?.data || []);
      } catch {
        setChangeLogs([]);
      } finally {
        setLogsLoading(false);
      }
    }
  }, [invoiceId]);

  useEffect(() => {
    if (invoiceId && activeTab !== 'header' && activeTab !== 'lines') {
      loadTabData(activeTab);
    }
  }, [invoiceId, activeTab, loadTabData]);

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
    if (!isCreateMode && invoiceId) {
      setTabLoading(true);
      const startTime = Date.now();
      try {
        if (nextTab === 'header' || nextTab === 'lines') {
          await apInvoiceApi.getDetail(invoiceId).catch(() => null);
        } else {
          await loadTabData(nextTab);
        }
      } finally {
        const elapsed = Date.now() - startTime;
        setTimeout(() => setTabLoading(false), Math.max(0, 250 - elapsed));
      }
    }
  };

  const handleUploadAttachment = async (file) => {
    if (!invoiceId) return;
    setAttachmentUploading(true);
    setError(null);
    try {
      await apInvoiceApi.uploadAttachment(invoiceId, file);
      showToast('Attachment uploaded successfully.');
      await loadTabData('attachments');
      const cntRes = await apInvoiceApi.getCounts(invoiceId).catch(() => null);
      if (cntRes?.data) setCounts(cntRes.data);
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to upload attachment.');
    } finally {
      setAttachmentUploading(false);
    }
  };

  const handleDownloadAttachment = async (fileName) => {
    if (!invoiceId) return;
    try {
      const blob = await apInvoiceApi.downloadAttachmentBlob(invoiceId, fileName);
      const url = window.URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to download attachment.');
    }
  };

  const handleDeleteAttachment = async (fileName) => {
    if (!invoiceId) return;
    try {
      await apInvoiceApi.deleteAttachment(invoiceId, fileName);
      showToast('Attachment deleted.');
      await loadTabData('attachments');
      const cntRes = await apInvoiceApi.getCounts(invoiceId).catch(() => null);
      if (cntRes?.data) setCounts(cntRes.data);
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to delete attachment.');
    }
  };

  const handleSendChat = async (message, file) => {
    if (!invoiceId) return;
    setChatSending(true);
    setError(null);
    try {
      await apInvoiceApi.sendChatMessage(invoiceId, message, file);
      await loadTabData('chat');
      const cntRes = await apInvoiceApi.getCounts(invoiceId).catch(() => null);
      if (cntRes?.data) setCounts(cntRes.data);
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to send message.');
    } finally {
      setChatSending(false);
    }
  };

  // Select2 option arrays
  const orgOptions = useMemo(
    () => options.organizations.map((o) => ({ value: String(o.id), label: o.name })),
    [options.organizations]
  );
  const docTypeOptions = useMemo(
    () => options.doc_types.map((d) => ({ value: String(d.id), label: d.name })),
    [options.doc_types]
  );
  const vendorOptions = useMemo(
    () => options.vendors.map((v) => ({ value: String(v.id), label: v.code ? `${v.code} - ${v.name}` : v.name })),
    [options.vendors]
  );
  const currencyOptions = useMemo(
    () => options.currencies.map((c) => ({ value: String(c.id), label: c.name })),
    [options.currencies]
  );
  const paymentTermOptions = useMemo(
    () => options.payment_terms.map((p) => ({ value: String(p.id), label: p.name })),
    [options.payment_terms]
  );
  const taxOptions = useMemo(
    () => options.taxes.map((t) => ({ value: String(t.id), label: `${t.name} (${t.rate}%)` })),
    [options.taxes]
  );
  const projectOptions = useMemo(
    () => options.projects.map((p) => ({ value: String(p.id), label: p.code ? `${p.code} - ${p.name}` : p.name })),
    [options.projects]
  );
  const productOptions = useMemo(
    () => options.products.map((p) => ({ value: String(p.id), label: p.code ? `${p.code} - ${p.name}` : p.name })),
    [options.products]
  );
  const chargeOptions = useMemo(
    () => options.charges.map((c) => ({ value: String(c.id), label: c.name })),
    [options.charges]
  );

  const findOpt = (list, val) => list.find((o) => String(o.value) === String(val)) || null;

  const handleSaveHeader = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!form.org_id || !form.doc_type_id || !form.vendor_id || !form.currency_id || !form.payment_term_id) {
      setError('Please fill in all required header fields (Organization, Document Type, Vendor, Currency, Payment Term).');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload = {
        client_id: clientId || undefined,
        org_id: Number(form.org_id),
        doc_type_id: Number(form.doc_type_id),
        vendor_id: Number(form.vendor_id),
        date_invoiced: form.date_invoiced,
        date_acct: form.date_acct || form.date_invoiced,
        date_received: form.date_received || form.date_invoiced,
        currency_id: Number(form.currency_id),
        payment_term_id: Number(form.payment_term_id),
        tax_id: form.tax_id ? Number(form.tax_id) : 0,
        project_id: form.project_id ? Number(form.project_id) : 0,
        po_reference: form.po_reference,
        bp_invoice_no: form.bp_invoice_no,
        vat_no: form.vat_no,
        description: form.description,
      };

      if (!invoiceId) {
        const res = await apInvoiceApi.createInvoice(payload);
        const newId = res?.data?.id || res?.data?.C_Invoice_ID;
        showToast('AP Invoice created successfully.');
        if (newId) {
          navigate(`/ap-invoice?documentID=${encryptDocumentId(newId)}`, { replace: true });
        } else {
          navigate('/ap-invoice');
        }
      } else {
        await apInvoiceApi.updateInvoice(invoiceId, payload);
        showToast('AP Invoice updated successfully.');
        await loadData(true);
      }
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to save AP Invoice.');
    } finally {
      setSaving(false);
    }
  };

  const handleProcess = async (docAction, label) => {
    if (!invoiceId) return;
    setProcessing(true);
    setError(null);
    try {
      await apInvoiceApi.processInvoice(invoiceId, docAction);
      setShowDocActionModal(false);
      showToast(`AP Invoice ${label.toLowerCase()}d successfully.`);
      await loadData(true);
    } catch (err) {
      setError(err?.response?.data?.message || `Failed to ${label.toLowerCase()} AP Invoice.`);
    } finally {
      setProcessing(false);
    }
  };

  const handleDeleteInvoice = async () => {
    if (!invoiceId) return;
    setDeletingDoc(true);
    try {
      await apInvoiceApi.deleteInvoice(invoiceId);
      setShowDeleteDocModal(false);
      navigate('/ap-invoice');
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to delete AP Invoice.');
      setDeletingDoc(false);
    }
  };

  const openAddLine = () => {
    setEditingLine(null);
    setLineForm({
      item_type: 'product',
      product_id: '',
      charge_id: '',
      qty: fmtNum(1, 0),
      unit_price: fmtNum(0, curPrecision),
      tax_id: form.tax_id || '',
      is_withholding: false,
      withholding_rate: 2,
      description: '',
      uom_precision: 0,
      uom_symbol: '',
    });
    setLineModalOpen(true);
  };

  const openEditLine = (ln) => {
    const uomPrec = Number(ln.uom_precision ?? 0);
    setEditingLine(ln);
    setLineForm({
      item_type: ln.charge_id > 0 ? 'charge' : 'product',
      product_id: ln.product_id || '',
      charge_id: ln.charge_id || '',
      qty: fmtNum(ln.qty_entered || ln.qty_invoiced || 1, uomPrec),
      unit_price: fmtNum(ln.price_entered || ln.price_actual || 0, curPrecision),
      tax_id: ln.tax_id || form.tax_id || '',
      is_withholding: ln.is_withholding === 'Y',
      withholding_rate: ln.withholding_rate || 2,
      description: ln.description || '',
      uom_precision: uomPrec,
      uom_symbol: ln.uom_symbol || '',
    });
    setLineModalOpen(true);
  };

  const handleSaveLine = async (e) => {
    e.preventDefault();
    if (!invoiceId) return;
    setLineSaving(true);
    setError(null);
    try {
      const payload = {
        product_id: lineForm.item_type === 'product' ? Number(lineForm.product_id || 0) : 0,
        charge_id: lineForm.item_type === 'charge' ? Number(lineForm.charge_id || 0) : 0,
        qty: parseFormattedNum(lineForm.qty),
        unit_price: parseFormattedNum(lineForm.unit_price),
        tax_id: lineForm.tax_id ? Number(lineForm.tax_id) : 0,
        is_withholding: Boolean(lineForm.is_withholding),
        withholding_rate: Number(lineForm.withholding_rate || 0),
        description: lineForm.description,
      };
      if (editingLine) {
        await apInvoiceApi.updateInvoiceLine(invoiceId, editingLine.id, payload);
        showToast('Invoice line updated.');
      } else {
        await apInvoiceApi.createInvoiceLine(invoiceId, payload);
        showToast('Invoice line added.');
      }
      setLineModalOpen(false);
      await loadData(true);
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to save invoice line.');
    } finally {
      setLineSaving(false);
    }
  };

  const handleDeleteLine = (ln) => {
    if (!invoiceId || !ln) return;
    setLinePendingDelete(ln);
  };

  const confirmDeleteLine = async () => {
    if (!invoiceId || !linePendingDelete) return;
    setDeletingLine(true);
    setError(null);
    try {
      await apInvoiceApi.deleteInvoiceLine(invoiceId, linePendingDelete.id);
      await loadData(true);
      showToast('Invoice line deleted.');
      if (editingLine?.id === linePendingDelete.id) {
        setLineModalOpen(false);
        setEditingLine(null);
      }
      setSelectedLineIds((prev) => {
        const next = { ...prev };
        delete next[linePendingDelete.id];
        return next;
      });
      setLinePendingDelete(null);
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to delete invoice line.');
    } finally {
      setDeletingLine(false);
    }
  };

  const selectedLineIdList = useMemo(
    () => Object.keys(selectedLineIds).filter((id) => selectedLineIds[id]).map(Number),
    [selectedLineIds]
  );

  const toggleLineSelect = (id) => {
    setSelectedLineIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const confirmBulkDeleteLines = async () => {
    if (!invoiceId || selectedLineIdList.length === 0) return;
    setBulkDeleting(true);
    setError(null);
    try {
      for (const lid of selectedLineIdList) {
        await apInvoiceApi.deleteInvoiceLine(invoiceId, lid);
      }
      await loadData(true);
      showToast(`Deleted ${selectedLineIdList.length} invoice line(s).`);
      setSelectedLineIds({});
      setBulkDeleteOpen(false);
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to delete selected invoice lines.');
      await loadData(true);
    } finally {
      setBulkDeleting(false);
    }
  };

  const filteredLines = useMemo(() => {
    const q = lineSearch.trim().toLowerCase();
    if (!q) return lines;
    return lines.filter(
      (ln) =>
        (ln.product_name || '').toLowerCase().includes(q) ||
        (ln.product_code || '').toLowerCase().includes(q) ||
        (ln.charge_name || '').toLowerCase().includes(q) ||
        (ln.receipt_number || '').toLowerCase().includes(q) ||
        (ln.po_number || '').toLowerCase().includes(q) ||
        (ln.description || '').toLowerCase().includes(q)
    );
  }, [lines, lineSearch]);

  const totalLineRows = filteredLines.length;
  const totalLinePages = Math.max(1, Math.ceil(totalLineRows / lineLimit));
  const lineStartItem = totalLineRows === 0 ? 0 : (linePage - 1) * lineLimit + 1;
  const lineEndItem = Math.min(linePage * lineLimit, totalLineRows);

  const paginatedLines = useMemo(() => {
    const start = (linePage - 1) * lineLimit;
    return filteredLines.slice(start, start + lineLimit);
  }, [filteredLines, linePage, lineLimit]);

  const getLinePageNumbers = () => {
    const pages = [];
    if (totalLinePages <= 5) {
      for (let i = 1; i <= totalLinePages; i++) pages.push(i);
    } else if (linePage <= 3) {
      pages.push(1, 2, 3, 4, '...', totalLinePages);
    } else if (linePage >= totalLinePages - 2) {
      pages.push(1, '...', totalLinePages - 3, totalLinePages - 2, totalLinePages - 1, totalLinePages);
    } else {
      pages.push(1, '...', linePage - 1, linePage, linePage + 1, '...', totalLinePages);
    }
    return pages;
  };

  const inputCls = `w-full h-[38px] px-3.5 text-xs font-mono border rounded-lg outline-none transition-colors ${
    isDark
      ? 'bg-slate-950/70 border-slate-800 text-slate-200 placeholder:text-slate-500 focus:border-cyan-500/60 disabled:cursor-not-allowed disabled:opacity-70'
      : 'bg-white border-slate-200 text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed'
  }`;

  const rowCls = 'grid grid-cols-1 sm:grid-cols-3 sm:items-center gap-2 sm:gap-4';
  const rowLabelCls = 'text-left sm:text-right text-xs font-mono font-semibold text-slate-500 dark:text-slate-400';
  const labelCls = 'block text-[11px] font-mono uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400 mb-1.5';
  const curPrecision = header?.currency_precision ?? 2;
  const clientDisplayName = session?.clientName || session?.client_name || 'PT. Adyawinsa';
  const displayDocNo = header?.document_no || 'Auto Generated';

  if (loading) {
    return (
      <ModuleLayout pageTitle="AP Invoice" rootMenuId={1000000} rootMenuName="Procurement">
        <PageLoader message="Loading AP Invoice..." subtext="Fetching document details from Enterprise Core Engine" />
      </ModuleLayout>
    );
  }

  return (
    <ModuleLayout pageTitle={header ? `AP Invoice ${header.document_no}` : 'New AP Invoice'} rootMenuId={1000000} rootMenuName="Procurement">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="space-y-6 w-full min-w-0 max-w-full"
      >
        {/* Top Header / Breadcrumb (matching /material-receipts) */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="min-w-0">
              <h1
                className={`text-xl sm:text-2xl font-bold tracking-tight truncate ${
                  isDark ? 'text-white' : 'text-slate-900'
                }`}
              >
                {isCreateMode ? 'New AP Invoice' : displayDocNo}
              </h1>
              <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-2">
                {!isCreateMode && header && (
                  <>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-blue-500/15 text-blue-400 border border-blue-500/30">
                      {header.doc_status_name}
                    </span>
                    <span className="hidden sm:inline">•</span>
                  </>
                )}
                <span className="hidden sm:inline truncate">
                  {isCreateMode
                    ? 'Create a new AP invoice details'
                    : 'Manage AP invoice header, lines, and linked records'}
                </span>
              </p>
            </div>
          </div>

          {/* Top Right Action Icons Bar (Back, Save, Doc Action, Print, Delete) */}
          <div className="flex items-center gap-2 sm:gap-2.5 flex-shrink-0">
            {/* Back to List */}
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              type="button"
              onClick={() => navigate('/ap-invoice')}
              disabled={saving || processing || deletingDoc}
              title={isCreateMode ? 'Cancel & Back to List' : 'Back to AP Invoice List'}
              aria-label="Back to List"
              className={`p-2.5 rounded-xl border transition-all cursor-pointer shadow-sm flex items-center justify-center ${
                isDark
                  ? 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800 hover:text-white'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <ArrowLeft className="w-4 h-4" />
            </motion.button>

            {/* Save Changes / Create AP Invoice */}
            {isDraft && (
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                type="button"
                onClick={handleSaveHeader}
                disabled={saving || processing || deletingDoc}
                title={isCreateMode ? 'Create AP Invoice' : 'Save Changes'}
                aria-label={isCreateMode ? 'Create AP Invoice' : 'Save Changes'}
                className="p-2.5 rounded-xl text-white bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 shadow-md shadow-indigo-500/20 transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              </motion.button>
            )}

            {/* Document Action (Gear Icon) */}
            {!isCreateMode && (
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                type="button"
                onClick={() => setShowDocActionModal(true)}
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
            {!isCreateMode && (
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                type="button"
                onClick={() => setShowPrintModal(true)}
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
            {!isCreateMode && isDraft && (
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                type="button"
                onClick={() => setShowDeleteDocModal(true)}
                disabled={saving || processing || deletingDoc}
                title="Delete AP Invoice"
                aria-label="Delete AP Invoice"
                className="p-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 transition-all cursor-pointer shadow-sm flex items-center justify-center"
              >
                {deletingDoc ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
              </motion.button>
            )}
          </div>
        </div>

        {/* Success Banner */}
        {toast && (
          <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 dark:text-emerald-400 text-xs font-mono flex items-center gap-3">
            <Check className="w-4 h-4 flex-shrink-0" />
            <span>{toast.msg}</span>
          </div>
        )}

        {/* Error Banner */}
        {error && (
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs font-mono flex items-center gap-3">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Unified Tabbed Card (matching /material-receipts detail page) */}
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
              <button
                type="button"
                onClick={() => handleTabChange('header')}
                title="Header Details"
                className={`whitespace-nowrap py-3.5 px-1 border-b-2 text-xs font-mono font-semibold flex items-center gap-1.5 sm:gap-2 transition-colors cursor-pointer ${
                  activeTab === 'header'
                    ? 'border-cyan-400 text-cyan-400'
                    : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <FileText className="w-4 h-4 flex-shrink-0" />
                <span className="hidden sm:inline">Header Details</span>
              </button>

              <button
                type="button"
                onClick={() => !isCreateMode && handleTabChange('lines')}
                disabled={isCreateMode}
                title="Invoice Lines"
                className={`whitespace-nowrap py-3.5 px-1 border-b-2 text-xs font-mono font-semibold flex items-center gap-1.5 sm:gap-2 transition-colors ${
                  isCreateMode
                    ? 'border-transparent text-slate-500 cursor-not-allowed opacity-50'
                    : activeTab === 'lines'
                      ? 'border-cyan-400 text-cyan-400 cursor-pointer'
                      : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer'
                }`}
              >
                <List className="w-4 h-4 flex-shrink-0" />
                <span className="hidden sm:inline">Invoice Lines</span>
                {!isCreateMode && lines.length > 0 && (
                  <span className="px-1.5 py-0.2 sm:px-2 sm:py-0.5 rounded-full text-[9px] sm:text-[10px] font-mono font-bold bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                    {lines.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => !isCreateMode && handleTabChange('orders')}
                disabled={isCreateMode}
                title="Purchase Orders"
                className={`whitespace-nowrap py-3.5 px-1 border-b-2 text-xs font-mono font-semibold flex items-center gap-1.5 sm:gap-2 transition-colors ${
                  isCreateMode
                    ? 'border-transparent text-slate-500 cursor-not-allowed opacity-50'
                    : activeTab === 'orders'
                      ? 'border-cyan-400 text-cyan-400 cursor-pointer'
                      : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer'
                }`}
              >
                <ShoppingBag className="w-4 h-4 flex-shrink-0" />
                <span className="hidden sm:inline">Purchase Orders</span>
                {!isCreateMode && counts.orders > 0 && (
                  <span className="px-1.5 py-0.2 sm:px-2 sm:py-0.5 rounded-full text-[9px] sm:text-[10px] font-mono font-bold bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                    {counts.orders}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => !isCreateMode && handleTabChange('receipts')}
                disabled={isCreateMode}
                title="Receipts"
                className={`whitespace-nowrap py-3.5 px-1 border-b-2 text-xs font-mono font-semibold flex items-center gap-1.5 sm:gap-2 transition-colors ${
                  isCreateMode
                    ? 'border-transparent text-slate-500 cursor-not-allowed opacity-50'
                    : activeTab === 'receipts'
                      ? 'border-cyan-400 text-cyan-400 cursor-pointer'
                      : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer'
                }`}
              >
                <PackageCheck className="w-4 h-4 flex-shrink-0" />
                <span className="hidden sm:inline">Receipts</span>
                {!isCreateMode && counts.receipts > 0 && (
                  <span className="px-1.5 py-0.2 sm:px-2 sm:py-0.5 rounded-full text-[9px] sm:text-[10px] font-mono font-bold bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                    {counts.receipts}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => !isCreateMode && handleTabChange('journals')}
                disabled={isCreateMode}
                title="Journals"
                className={`whitespace-nowrap py-3.5 px-1 border-b-2 text-xs font-mono font-semibold flex items-center gap-1.5 sm:gap-2 transition-colors ${
                  isCreateMode
                    ? 'border-transparent text-slate-500 cursor-not-allowed opacity-50'
                    : activeTab === 'journals'
                      ? 'border-cyan-400 text-cyan-400 cursor-pointer'
                      : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer'
                }`}
              >
                <BookOpen className="w-4 h-4 flex-shrink-0" />
                <span className="hidden sm:inline">Journals</span>
                {!isCreateMode && counts.journals > 0 && (
                  <span className="px-1.5 py-0.2 sm:px-2 sm:py-0.5 rounded-full text-[9px] sm:text-[10px] font-mono font-bold bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                    {counts.journals}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => !isCreateMode && handleTabChange('attachments')}
                disabled={isCreateMode}
                title="Attachments"
                className={`whitespace-nowrap py-3.5 px-1 border-b-2 text-xs font-mono font-semibold flex items-center gap-1.5 sm:gap-2 transition-colors ${
                  isCreateMode
                    ? 'border-transparent text-slate-500 cursor-not-allowed opacity-50'
                    : activeTab === 'attachments'
                      ? 'border-cyan-400 text-cyan-400 cursor-pointer'
                      : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer'
                }`}
              >
                <Paperclip className="w-4 h-4 flex-shrink-0" />
                <span className="hidden sm:inline">Attachments</span>
                {!isCreateMode && counts.attachments > 0 && (
                  <span className="px-1.5 py-0.2 sm:px-2 sm:py-0.5 rounded-full text-[9px] sm:text-[10px] font-mono font-bold bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                    {counts.attachments}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => !isCreateMode && handleTabChange('chat')}
                disabled={isCreateMode}
                title="Discussion"
                className={`whitespace-nowrap py-3.5 px-1 border-b-2 text-xs font-mono font-semibold flex items-center gap-1.5 sm:gap-2 transition-colors ${
                  isCreateMode
                    ? 'border-transparent text-slate-500 cursor-not-allowed opacity-50'
                    : activeTab === 'chat'
                      ? 'border-cyan-400 text-cyan-400 cursor-pointer'
                      : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer'
                }`}
              >
                <MessageSquare className="w-4 h-4 flex-shrink-0" />
                <span className="hidden sm:inline">Discussion</span>
                {!isCreateMode && counts.chats > 0 && (
                  <span className="px-1.5 py-0.2 sm:px-2 sm:py-0.5 rounded-full text-[9px] sm:text-[10px] font-mono font-bold bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                    {counts.chats}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => !isCreateMode && handleTabChange('changelog')}
                disabled={isCreateMode}
                title="Audit Logs"
                className={`whitespace-nowrap py-3.5 px-1 border-b-2 text-xs font-mono font-semibold flex items-center gap-1.5 sm:gap-2 transition-colors ${
                  isCreateMode
                    ? 'border-transparent text-slate-500 cursor-not-allowed opacity-50'
                    : activeTab === 'changelog'
                      ? 'border-cyan-400 text-cyan-400 cursor-pointer'
                      : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer'
                }`}
              >
                <History className="w-4 h-4 flex-shrink-0" />
                <span className="hidden sm:inline">Audit Logs</span>
                {!isCreateMode && counts.changelogs > 0 && (
                  <span className="px-1.5 py-0.2 sm:px-2 sm:py-0.5 rounded-full text-[9px] sm:text-[10px] font-mono font-bold bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                    {counts.changelogs}
                  </span>
                )}
              </button>
            </nav>
          </div>

          {tabLoading ? (
            <div className="py-16">
              <PageLoader
                message={
                  activeTab === 'lines'
                    ? 'Refreshing Invoice Lines...'
                    : activeTab === 'orders'
                    ? 'Loading Linked Purchase Orders...'
                    : activeTab === 'receipts'
                    ? 'Loading Linked Receipts...'
                    : activeTab === 'journals'
                    ? 'Loading Accounting Journals...'
                    : activeTab === 'attachments'
                    ? 'Refreshing Attachments...'
                    : activeTab === 'chat'
                    ? 'Loading Discussion...'
                    : activeTab === 'changelog'
                    ? 'Loading Audit Logs...'
                    : 'Refreshing Header Details...'
                }
              />
            </div>
          ) : (
            <>
          {/* TAB 1: Header Details (Horizontal 2-Column Sections matching /material-receipts) */}
          {activeTab === 'header' && (
            <form onSubmit={handleSaveHeader} className="p-6 sm:p-8 space-y-6">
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
                          value={clientDisplayName}
                          readOnly
                          className={`w-full h-[38px] px-3.5 text-xs font-mono border rounded-lg cursor-not-allowed transition-colors ${
                            isDark
                              ? 'bg-slate-950/70 border-slate-800 text-slate-300'
                              : 'bg-slate-50 border-slate-200 text-slate-600'
                          }`}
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
                            value={displayDocNo}
                            readOnly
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
                        {!isCreateMode && <Lock className="w-3 h-3 inline ml-1 text-slate-400" />}
                      </label>
                      <div className="col-span-1 sm:col-span-2">
                        <Select
                          isDisabled={isOrgDocTypeLocked}
                          options={docTypeOptions}
                          value={findOpt(docTypeOptions, form.doc_type_id)}
                          onChange={(opt) => setForm({ ...form, doc_type_id: opt?.value || '' })}
                          styles={customSelectStyles}
                          isSearchable
                          placeholder="Select Document Type..."
                          menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                          menuPosition="fixed"
                        />
                      </div>
                    </div>

                    {/* PO Reference */}
                    <div className={rowCls}>
                      <label className={rowLabelCls}>PO Reference</label>
                      <div className="col-span-1 sm:col-span-2">
                        <input
                          type="text"
                          disabled={!isDraft}
                          value={form.po_reference}
                          onChange={(e) => setForm({ ...form, po_reference: e.target.value })}
                          placeholder="Vendor PO Reference..."
                          className={inputCls}
                        />
                      </div>
                    </div>

                    {/* Description */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 sm:items-start gap-2 sm:gap-4">
                      <label className={`${rowLabelCls} sm:pt-2`}>Description</label>
                      <div className="col-span-1 sm:col-span-2">
                        <textarea
                          rows={3}
                          disabled={!isDraft}
                          value={form.description}
                          onChange={(e) => setForm({ ...form, description: e.target.value })}
                          placeholder="Invoice remarks or notes..."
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
                        {!isCreateMode && <Lock className="w-3 h-3 inline ml-1 text-slate-400" />}
                      </label>
                      <div className="col-span-1 sm:col-span-2">
                        <Select
                          isDisabled={isOrgDocTypeLocked}
                          options={orgOptions}
                          value={findOpt(orgOptions, form.org_id)}
                          onChange={(opt) => setForm({ ...form, org_id: opt?.value || '' })}
                          styles={customSelectStyles}
                          isSearchable
                          placeholder="Select Organization..."
                          menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                          menuPosition="fixed"
                        />
                      </div>
                    </div>

                    {/* Invoice Date */}
                    <div className={rowCls}>
                      <label className={rowLabelCls}>
                        Invoice Date <span className="text-rose-500 ml-0.5">*</span>
                      </label>
                      <div className="col-span-1 sm:col-span-2">
                        <CustomDatePicker
                          value={form.date_invoiced}
                          onChange={(val) => setForm({ ...form, date_invoiced: val })}
                          isDark={isDark}
                          disabled={!isDraft}
                          placeholder="Invoice Date"
                        />
                      </div>
                    </div>

                    {/* Accounting Date */}
                    <div className={rowCls}>
                      <label className={rowLabelCls}>
                        Accounting Date <span className="text-rose-500 ml-0.5">*</span>
                      </label>
                      <div className="col-span-1 sm:col-span-2">
                        <CustomDatePicker
                          value={form.date_acct}
                          onChange={(val) => setForm({ ...form, date_acct: val })}
                          isDark={isDark}
                          disabled={!isDraft}
                          placeholder="Accounting Date"
                        />
                      </div>
                    </div>

                    {/* Date Received */}
                    <div className={rowCls}>
                      <label className={rowLabelCls}>Date Received</label>
                      <div className="col-span-1 sm:col-span-2">
                        <CustomDatePicker
                          value={form.date_received}
                          onChange={(val) => setForm({ ...form, date_received: val })}
                          isDark={isDark}
                          disabled={!isDraft}
                          placeholder="Date Received"
                        />
                      </div>
                    </div>

                    {/* Project */}
                    <div className={rowCls}>
                      <label className={rowLabelCls}>Project</label>
                      <div className="col-span-1 sm:col-span-2">
                        <Select
                          isDisabled={!isDraft}
                          options={projectOptions}
                          value={findOpt(projectOptions, form.project_id)}
                          onChange={(opt) => setForm({ ...form, project_id: opt?.value || '' })}
                          styles={customSelectStyles}
                          isSearchable
                          isClearable
                          placeholder="Optional Project..."
                          menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                          menuPosition="fixed"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 2: Vendor & Billing Details */}
              <div>
                <h3
                  className={`text-sm font-bold uppercase tracking-wider font-mono flex items-center mb-2.5 ${
                    isDark ? 'text-slate-200' : 'text-slate-800'
                  }`}
                >
                  <span className="w-1 h-5 bg-blue-500 rounded mr-3 inline-block" />
                  AP Invoice Details
                </h3>

                <div
                  className={`grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3.5 p-5 rounded-xl border shadow-sm ${
                    isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'
                  }`}
                >
                  {/* Left Column */}
                  <div className="space-y-2.5">
                    {/* Vendor */}
                    <div className={rowCls}>
                      <label className={rowLabelCls}>
                        Vendor <span className="text-rose-500 ml-0.5">*</span>
                        {hasLines && <Lock className="w-3 h-3 inline ml-1 text-amber-500" title="Locked because invoice has lines" />}
                      </label>
                      <div className="col-span-1 sm:col-span-2">
                        <Select
                          isDisabled={isVendorTaxLocked}
                          options={vendorOptions}
                          value={findOpt(vendorOptions, form.vendor_id)}
                          onChange={(opt) => setForm({ ...form, vendor_id: opt?.value || '' })}
                          styles={customSelectStyles}
                          isSearchable
                          placeholder="Select Vendor..."
                          menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                          menuPosition="fixed"
                        />
                      </div>
                    </div>

                    {/* Vendor Invoice No */}
                    <div className={rowCls}>
                      <label className={rowLabelCls}>Vendor Invoice No</label>
                      <div className="col-span-1 sm:col-span-2">
                        <input
                          type="text"
                          disabled={!isDraft}
                          value={form.bp_invoice_no}
                          onChange={(e) => setForm({ ...form, bp_invoice_no: e.target.value })}
                          placeholder="e.g. INV-2026-001"
                          className={inputCls}
                        />
                      </div>
                    </div>

                    {/* VAT No */}
                    <div className={rowCls}>
                      <label className={rowLabelCls}>VAT / Tax Inv No</label>
                      <div className="col-span-1 sm:col-span-2">
                        <input
                          type="text"
                          disabled={!isDraft}
                          value={form.vat_no}
                          onChange={(e) => setForm({ ...form, vat_no: e.target.value })}
                          placeholder="e.g. 010.000-26.00000001"
                          className={inputCls}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Right Column */}
                  <div className="space-y-2.5">
                    {/* Currency */}
                    <div className={rowCls}>
                      <label className={rowLabelCls}>
                        Currency <span className="text-rose-500 ml-0.5">*</span>
                      </label>
                      <div className="col-span-1 sm:col-span-2">
                        <Select
                          isDisabled={!isDraft}
                          options={currencyOptions}
                          value={findOpt(currencyOptions, form.currency_id)}
                          onChange={(opt) => setForm({ ...form, currency_id: opt?.value || '' })}
                          styles={customSelectStyles}
                          isSearchable
                          placeholder="Select Currency..."
                          menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                          menuPosition="fixed"
                        />
                      </div>
                    </div>

                    {/* Payment Term */}
                    <div className={rowCls}>
                      <label className={rowLabelCls}>
                        Payment Term <span className="text-rose-500 ml-0.5">*</span>
                      </label>
                      <div className="col-span-1 sm:col-span-2">
                        <Select
                          isDisabled={!isDraft}
                          options={paymentTermOptions}
                          value={findOpt(paymentTermOptions, form.payment_term_id)}
                          onChange={(opt) => setForm({ ...form, payment_term_id: opt?.value || '' })}
                          styles={customSelectStyles}
                          isSearchable
                          placeholder="Select Payment Term..."
                          menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                          menuPosition="fixed"
                        />
                      </div>
                    </div>

                    {/* Default Tax */}
                    <div className={rowCls}>
                      <label className={rowLabelCls}>
                        Default Tax
                        {hasLines && <Lock className="w-3 h-3 inline ml-1 text-amber-500" title="Locked because invoice has lines" />}
                      </label>
                      <div className="col-span-1 sm:col-span-2">
                        <Select
                          isDisabled={isVendorTaxLocked}
                          options={taxOptions}
                          value={findOpt(taxOptions, form.tax_id)}
                          onChange={(opt) => setForm({ ...form, tax_id: opt?.value || '' })}
                          styles={customSelectStyles}
                          isSearchable
                          isClearable
                          placeholder="Select Tax..."
                          menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                          menuPosition="fixed"
                        />
                      </div>
                    </div>

                    {/* Grand Total (read-only) */}
                    {header && (
                      <div className={rowCls}>
                        <label className={rowLabelCls}>Grand Total</label>
                        <div className="col-span-1 sm:col-span-2">
                          <div
                            className={`w-full h-[38px] px-3.5 text-xs font-mono font-bold border rounded-lg flex items-center justify-end ${
                              isDark
                                ? 'bg-slate-950/70 border-slate-800 text-emerald-400'
                                : 'bg-slate-50 border-slate-200 text-emerald-600'
                            }`}
                          >
                            {fmtMoney(header.grand_total, header.currency_code, curPrecision)}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </form>
          )}

          {/* TAB 2: Invoice Lines (Inline Form + Table matching /purchase-orders & /material-receipts) */}
          {activeTab === 'lines' && !isCreateMode && (
            <div className="p-6 sm:p-8 space-y-5 w-full">
              {lineModalOpen ? (() => {
                const isEditMode = Boolean(editingLine);
                const isLinkedLine = Boolean(editingLine && (editingLine.inout_line_id > 0 || editingLine.order_line_id > 0));
                const isItemLocked = isLinkedLine;
                const lineUomPrec = lineForm.item_type === 'charge' ? 0 : Number(lineForm.uom_precision ?? 0);
                const qtyNum = parseFormattedNum(lineForm.qty);
                const priceNum = parseFormattedNum(lineForm.unit_price);
                const netNum = qtyNum * priceNum;
                const selectedTaxObj = options.taxes.find((t) => String(t.id) === String(lineForm.tax_id));
                const taxRate = Number(selectedTaxObj?.rate || 0);
                const taxNum = netNum * (taxRate / 100);
                const pphRate = lineForm.is_withholding ? Number(lineForm.withholding_rate || 0) : 0;
                const pphNum = lineForm.is_withholding ? netNum * (pphRate / 100) : 0;
                const totalNum = netNum + taxNum;
                const curCode = header?.currency_code || 'IDR';
                const lockedItemLabel =
                  lineForm.item_type === 'charge'
                    ? editingLine?.charge_name || findOpt(chargeOptions, lineForm.charge_id)?.label || '-'
                    : `${editingLine?.product_code ? `${editingLine.product_code} - ` : ''}${editingLine?.product_name || findOpt(productOptions, lineForm.product_id)?.label || '-'}`;

                return (
                <form onSubmit={handleSaveLine} className="space-y-5">
                  {/* Top Header Card */}
                  <div
                    className={`p-4 sm:p-5 rounded-2xl border flex items-center gap-3.5 ${
                      isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setLineModalOpen(false);
                        setEditingLine(null);
                      }}
                      title="Back to Invoice Lines"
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
                          {isEditMode ? 'Edit Invoice Line Item' : 'Add Invoice Line Item'}
                        </h3>
                        {isEditMode && (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-cyan-500/15 text-cyan-500 border border-cyan-500/30">
                            Line #{editingLine.line_no}
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-mono text-slate-400 mt-0.5">
                        Modify line item quantity, pricing, tax, or specifications
                      </p>
                    </div>
                  </div>

                  {/* Main Form Card */}
                  <div
                    className={`p-5 sm:p-6 rounded-2xl border space-y-5 ${
                      isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
                    }`}
                  >
                    {/* Product / Charge Box */}
                    <div
                      className={`p-4 rounded-xl border space-y-3 ${
                        isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-50/40 border-slate-200'
                      }`}
                    >
                      {/* Segmented Toggle */}
                      <div
                        className={`inline-flex p-1 rounded-xl border ${
                          isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-100 border-slate-200'
                        }`}
                      >
                        <button
                          type="button"
                          disabled={isItemLocked}
                          onClick={() => setLineForm({ ...lineForm, item_type: 'product' })}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-mono font-bold transition ${
                            isItemLocked ? 'cursor-not-allowed' : 'cursor-pointer'
                          } ${
                            lineForm.item_type === 'product'
                              ? 'bg-gradient-to-r from-indigo-500 to-cyan-500 text-white shadow-sm'
                              : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
                          }`}
                        >
                          <ShoppingCart className="w-3.5 h-3.5" />
                          <span>Product Item</span>
                        </button>
                        <button
                          type="button"
                          disabled={isItemLocked}
                          onClick={() => setLineForm({ ...lineForm, item_type: 'charge' })}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-mono font-bold transition ${
                            isItemLocked ? 'cursor-not-allowed' : 'cursor-pointer'
                          } ${
                            lineForm.item_type === 'charge'
                              ? 'bg-gradient-to-r from-indigo-500 to-cyan-500 text-white shadow-sm'
                              : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
                          }`}
                        >
                          <Tag className="w-3.5 h-3.5" />
                          <span>Charge / Expense</span>
                        </button>
                      </div>

                      {/* Product / Charge Field */}
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <label className="text-[11px] font-mono uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                            <span>{lineForm.item_type === 'product' ? 'Product Item' : 'Charge / Expense'}</span>
                            <span className="text-rose-500">*</span>
                            {isItemLocked && (
                              <span className="inline-flex items-center gap-1 text-[10px] normal-case text-slate-400 font-normal">
                                <Lock className="w-3 h-3" />
                                (Locked — linked to Receipt/PO)
                              </span>
                            )}
                          </label>
                          {lineForm.uom_symbol && (
                            <span className="text-[11px] font-mono font-bold text-cyan-500 uppercase">
                              UOM: {lineForm.uom_symbol}
                            </span>
                          )}
                        </div>

                        {isItemLocked ? (
                          <div
                            className={`w-full h-[42px] px-3.5 rounded-xl border flex items-center justify-between gap-2 text-xs font-mono font-semibold ${
                              isDark
                                ? 'bg-slate-950/80 border-slate-800 text-slate-200'
                                : 'bg-slate-100/70 border-slate-200 text-slate-800'
                            }`}
                          >
                            <span className="truncate">{lockedItemLabel}</span>
                            <Lock className="w-4 h-4 text-slate-400 flex-shrink-0" />
                          </div>
                        ) : lineForm.item_type === 'product' ? (
                          <Select
                            options={productOptions}
                            value={findOpt(productOptions, lineForm.product_id)}
                            onChange={(opt) => setLineForm({ ...lineForm, product_id: opt?.value || '' })}
                            styles={customSelectStyles}
                            isSearchable
                            placeholder="Select Product..."
                            menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                            menuPosition="fixed"
                          />
                        ) : (
                          <Select
                            options={chargeOptions}
                            value={findOpt(chargeOptions, lineForm.charge_id)}
                            onChange={(opt) => setLineForm({ ...lineForm, charge_id: opt?.value || '' })}
                            styles={customSelectStyles}
                            isSearchable
                            placeholder="Select Charge..."
                            menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                            menuPosition="fixed"
                          />
                        )}

                        {isLinkedLine && (
                          <div className="mt-2 flex items-center gap-1.5 text-[11px] font-mono font-semibold text-amber-500">
                            <FileText className="w-3.5 h-3.5 flex-shrink-0" />
                            <span>
                              Linked to{' '}
                              {editingLine.receipt_number ? `Material Receipt: ${editingLine.receipt_number}` : ''}
                              {editingLine.receipt_number && editingLine.po_number ? ' · ' : ''}
                              {editingLine.po_number ? `Purchase Order: ${editingLine.po_number}` : ''}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Quantity, Unit Price, Tax Rate Row */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      {/* Quantity */}
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="text-[11px] font-mono uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400">
                            Quantity <span className="text-rose-500">*</span>
                          </label>
                          <span className="text-[10px] font-mono text-slate-400">({lineUomPrec} dec)</span>
                        </div>
                        <div className="relative">
                          <input
                            type="text"
                            inputMode="decimal"
                            required
                            value={lineForm.qty}
                            onChange={(e) => setLineForm({ ...lineForm, qty: formatInputLive(e.target.value, lineUomPrec) })}
                            onBlur={() => setLineForm((prev) => ({ ...prev, qty: fmtNum(parseFormattedNum(prev.qty), lineUomPrec) }))}
                            className={`w-full h-[42px] pl-3.5 ${lineForm.uom_symbol ? 'pr-14' : 'pr-3.5'} rounded-xl border text-right text-xs font-mono font-bold outline-none transition ${
                              isDark
                                ? 'bg-slate-950/70 border-slate-800 text-white focus:border-cyan-500'
                                : 'bg-white border-slate-200 text-slate-900 focus:border-indigo-500'
                            }`}
                          />
                          {lineForm.uom_symbol && (
                            <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[11px] font-mono font-bold text-cyan-500 pointer-events-none">
                              {lineForm.uom_symbol}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Unit Price */}
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="text-[11px] font-mono uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400">
                            Unit Price ({curCode}) <span className="text-rose-500">*</span>
                          </label>
                          <span className="text-[10px] font-mono text-slate-400">({curPrecision} dec)</span>
                        </div>
                        <input
                          type="text"
                          inputMode="decimal"
                          required
                          value={lineForm.unit_price}
                          onChange={(e) => setLineForm({ ...lineForm, unit_price: formatInputLive(e.target.value, curPrecision) })}
                          onBlur={() => setLineForm((prev) => ({ ...prev, unit_price: fmtNum(parseFormattedNum(prev.unit_price), curPrecision) }))}
                          className={`w-full h-[42px] px-3.5 rounded-xl border text-right text-xs font-mono font-bold outline-none transition ${
                            isDark
                              ? 'bg-slate-950/70 border-slate-800 text-white focus:border-cyan-500'
                              : 'bg-white border-slate-200 text-slate-900 focus:border-indigo-500'
                          }`}
                        />
                      </div>

                      {/* Tax Rate */}
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="text-[11px] font-mono uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400">
                            Tax Rate <span className="text-rose-500">*</span>
                          </label>
                        </div>
                        <Select
                          options={taxOptions}
                          value={findOpt(taxOptions, lineForm.tax_id)}
                          onChange={(opt) => setLineForm({ ...lineForm, tax_id: opt?.value || '' })}
                          styles={customSelectStyles}
                          isSearchable
                          isClearable
                          placeholder="Select Tax..."
                          menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                          menuPosition="fixed"
                        />
                      </div>
                    </div>

                    {/* Withholding Tax Box */}
                    <div
                      className={`px-4 py-3 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
                        isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-white border-slate-200'
                      }`}
                    >
                      <label className="flex items-center gap-2.5 text-xs font-mono font-bold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={lineForm.is_withholding}
                          onChange={(e) => setLineForm({ ...lineForm, is_withholding: e.target.checked })}
                          className="w-4 h-4 rounded accent-cyan-500 cursor-pointer"
                        />
                        <span>Apply Withholding Tax (PPh 23)</span>
                      </label>
                      {lineForm.is_withholding && (
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-mono text-slate-400">Rate (%):</span>
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={lineForm.withholding_rate}
                            onChange={(e) => setLineForm({ ...lineForm, withholding_rate: e.target.value })}
                            className={`w-24 h-[34px] px-2.5 rounded-lg border text-right text-xs font-mono font-bold outline-none ${
                              isDark
                                ? 'bg-slate-950 border-slate-700 text-white focus:border-cyan-500'
                                : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-indigo-500'
                            }`}
                          />
                        </div>
                      )}
                    </div>

                    {/* Line Description / Notes */}
                    <div>
                      <label className="block text-[11px] font-mono uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                        Line Description / Notes
                      </label>
                      <textarea
                        rows={3}
                        value={lineForm.description}
                        onChange={(e) => setLineForm({ ...lineForm, description: e.target.value })}
                        placeholder="Enter line description or notes..."
                        className={`w-full px-3.5 py-2.5 text-xs font-mono border rounded-xl outline-none resize-none transition ${
                          isDark
                            ? 'bg-slate-950/70 border-slate-800 text-slate-200 placeholder:text-slate-500 focus:border-cyan-500'
                            : 'bg-white border-slate-200 text-slate-800 placeholder:text-slate-400 focus:border-indigo-500'
                        }`}
                      />
                    </div>

                    {/* Summary Strip */}
                    <div
                      className={`p-4 rounded-xl border grid grid-cols-2 sm:grid-cols-4 gap-4 items-center ${
                        isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50/70 border-slate-200'
                      }`}
                    >
                      <div>
                        <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">Net Subtotal</div>
                        <div className="text-sm font-mono font-bold mt-0.5">{fmtMoney(netNum, curCode, curPrecision)}</div>
                      </div>
                      <div>
                        <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                          Tax ({taxRate}%)
                        </div>
                        <div className="text-sm font-mono font-bold mt-0.5">
                          + {fmtMoney(taxNum, curCode, curPrecision)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                          PPh 23 {lineForm.is_withholding ? `(${pphRate}%)` : ''}
                        </div>
                        <div className="text-sm font-mono font-bold text-amber-500 mt-0.5">
                          {pphNum > 0 ? `- ${fmtMoney(pphNum, curCode, curPrecision)}` : '—'}
                        </div>
                      </div>
                      <div className="sm:text-right">
                        <div className="text-[10px] font-mono uppercase tracking-wider font-bold text-indigo-500 dark:text-cyan-400">
                          Line Total
                        </div>
                        <div className="text-base sm:text-lg font-mono font-extrabold text-indigo-600 dark:text-cyan-400 mt-0.5">
                          {fmtMoney(totalNum, curCode, curPrecision)}
                        </div>
                      </div>
                    </div>

                    {/* Footer Buttons */}
                    <div className="pt-4 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-end gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setLineModalOpen(false);
                          setEditingLine(null);
                        }}
                        className={`px-4 py-2.5 rounded-xl border text-xs font-mono font-bold transition cursor-pointer ${
                          isDark
                            ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        Cancel
                      </button>
                      {isEditMode && (
                        <button
                          type="button"
                          onClick={() => handleDeleteLine(editingLine)}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 text-xs font-mono font-bold transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={lineSaving}
                        className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white text-xs font-mono font-bold shadow-md shadow-indigo-500/20 transition cursor-pointer disabled:opacity-50"
                      >
                        {lineSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                        <span>{lineSaving ? 'Saving...' : isEditMode ? 'Update Line Item' : 'Add Line Item'}</span>
                      </button>
                    </div>
                  </div>
                </form>
                );
              })() : (
                <>
                  {/* Lines Action Bar */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 flex items-center justify-center flex-shrink-0">
                        <List className="w-4 h-4" />
                      </div>
                      <h3 className={`text-sm sm:text-base font-bold tracking-tight font-mono ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        Invoice Line Items ({lines.length})
                      </h3>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
                      {/* Line Search */}
                      <div className="relative w-full sm:w-64">
                        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={lineSearch}
                          onChange={(e) => {
                            setLineSearch(e.target.value);
                            setLinePage(1);
                          }}
                          placeholder="Search lines..."
                          className={`w-full h-[38px] pl-9 pr-7 rounded-xl text-xs font-mono border outline-none transition ${
                            isDark
                              ? 'bg-slate-950/70 border-slate-800 text-slate-200 placeholder:text-slate-500 focus:border-cyan-500/60'
                              : 'bg-slate-50 border-slate-200 text-slate-800 placeholder:text-slate-400 focus:border-indigo-500'
                          }`}
                        />
                        {lineSearch && (
                          <button
                            type="button"
                            onClick={() => setLineSearch('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 text-xs font-bold cursor-pointer"
                          >
                            ×
                          </button>
                        )}
                      </div>

                      {isDraft && (
                        <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                          {selectedLineIdList.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setBulkDeleteOpen(true)}
                              className="h-[38px] px-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 text-xs font-mono font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete Selected ({selectedLineIdList.length})</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setImportModalOpen(true)}
                            className="h-[38px] px-4 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white text-xs font-mono font-bold shadow-md shadow-indigo-500/20 inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                          >
                            <PackagePlus className="w-3.5 h-3.5" />
                            <span>Import Receipt Lines</span>
                          </button>
                          <button
                            type="button"
                            onClick={openAddLine}
                            className={`h-[38px] px-3.5 rounded-xl border text-xs font-mono font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                              isDark
                                ? 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add Line</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Lines Table Container */}
                  <div
                    className={`rounded-xl border transition-all duration-300 overflow-hidden w-full min-w-0 max-w-full ${
                      isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
                    }`}
                  >
                    {/* Mobile Card View (< md) */}
                    <div className="block md:hidden p-3 space-y-3">
                      {paginatedLines.length === 0 ? (
                        <div className="py-10 px-4 text-center text-xs font-mono text-slate-400">
                          No invoice lines found.
                        </div>
                      ) : (
                        paginatedLines.map((ln) => (
                          <div
                            key={`mob-ln-${ln.id}`}
                            className={`p-3.5 rounded-2xl border space-y-2.5 ${
                              isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-slate-50/70 border-slate-200/90'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-2.5 min-w-0">
                                {isDraft && (
                                  <input
                                    type="checkbox"
                                    checked={Boolean(selectedLineIds[ln.id])}
                                    onChange={() => toggleLineSelect(ln.id)}
                                    className="mt-1 w-4 h-4 rounded accent-cyan-500 cursor-pointer flex-shrink-0"
                                  />
                                )}
                                <div className="min-w-0">
                                  <span className="text-[10px] font-mono font-bold text-cyan-500">Line #{ln.line_no}</span>
                                  <div className={`text-xs font-bold truncate mt-0.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                                    {ln.product_name || ln.charge_name || '-'}
                                  </div>
                                  {ln.product_code && <div className="text-[10px] font-mono text-slate-400">{ln.product_code}</div>}
                                </div>
                              </div>
                              {isDraft && (
                                <div className="flex items-center gap-1.5 flex-shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => openEditLine(ln)}
                                    title="Edit Line"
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
                                    onClick={() => handleDeleteLine(ln)}
                                    title="Delete Line"
                                    className="p-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                              <div className={`p-2.5 rounded-xl border flex flex-col gap-0.5 ${isDark ? 'bg-slate-950/50 border-slate-800/80' : 'bg-white border-slate-200'}`}>
                                <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">Qty × Price</span>
                                <span className={`font-bold text-xs ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                                  {fmtNum(ln.qty_invoiced, ln.uom_precision ?? 0)} {ln.uom_symbol} × {fmtNum(ln.price_actual, curPrecision)}
                                </span>
                              </div>
                              <div className={`p-2.5 rounded-xl border flex flex-col gap-0.5 ${isDark ? 'bg-slate-950/50 border-slate-800/80' : 'bg-white border-slate-200'}`}>
                                <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">Line Total</span>
                                <span className="font-bold text-xs text-emerald-500">{fmtNum(ln.line_total_amt, curPrecision)}</span>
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
                          <tr className={`border-b text-[10px] font-mono uppercase tracking-wider font-semibold ${isDark ? 'bg-slate-950/60 border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-500'}`}>
                            {isDraft && (
                              <th className="py-3 px-4 w-10 text-center">
                                <input
                                  type="checkbox"
                                  checked={paginatedLines.length > 0 && paginatedLines.every((l) => selectedLineIds[l.id])}
                                  onChange={() => {
                                    const allChecked = paginatedLines.length > 0 && paginatedLines.every((l) => selectedLineIds[l.id]);
                                    setSelectedLineIds((prev) => {
                                      const next = { ...prev };
                                      paginatedLines.forEach((l) => {
                                        next[l.id] = !allChecked;
                                      });
                                      return next;
                                    });
                                  }}
                                  className="w-4 h-4 rounded accent-cyan-500 cursor-pointer"
                                />
                              </th>
                            )}
                            {isDraft && <th className="py-3 px-3 text-center w-24">Action</th>}
                            <th className="py-3 px-3 w-14">Line</th>
                            <th className="py-3 px-4">Product / Charge</th>
                            <th className="py-3 px-4">Receipt / PO</th>
                            <th className="py-3 px-4 text-right">Qty</th>
                            <th className="py-3 px-4 text-right">Unit Price ({header?.currency_code || 'IDR'})</th>
                            <th className="py-3 px-4 text-right">Tax</th>
                            <th className="py-3 px-4 text-right">Line Total ({header?.currency_code || 'IDR'})</th>
                          </tr>
                        </thead>
                        <tbody className={`divide-y ${isDark ? 'divide-slate-800/80' : 'divide-slate-100'}`}>
                          {paginatedLines.length === 0 ? (
                            <tr>
                              <td colSpan={isDraft ? 9 : 7} className="py-12 text-center font-mono text-slate-400">
                                No invoice lines yet. Click &ldquo;Import Receipt Lines&rdquo; or &ldquo;Add Line&rdquo; to begin.
                              </td>
                            </tr>
                          ) : (
                            paginatedLines.map((ln) => (
                              <tr
                                key={ln.id}
                                onClick={() => isDraft && openEditLine(ln)}
                                title={isDraft ? 'Click to edit line' : undefined}
                                className={`transition-colors ${isDraft ? 'cursor-pointer' : ''} ${
                                  selectedLineIds[ln.id]
                                    ? isDark
                                      ? 'bg-cyan-950/30'
                                      : 'bg-cyan-50/50'
                                    : isDark
                                      ? 'hover:bg-slate-800/60'
                                      : 'hover:bg-indigo-50/50'
                                }`}
                              >
                                {isDraft && (
                                  <td className="py-2.5 px-4 text-center whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                                    <input
                                      type="checkbox"
                                      checked={Boolean(selectedLineIds[ln.id])}
                                      onChange={() => toggleLineSelect(ln.id)}
                                      className="w-4 h-4 rounded accent-cyan-500 cursor-pointer"
                                    />
                                  </td>
                                )}
                                {isDraft && (
                                  <td className="py-2.5 px-3 text-center whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                                    <div className="flex items-center justify-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => openEditLine(ln)}
                                        title="Edit Line"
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
                                        onClick={() => handleDeleteLine(ln)}
                                        title="Delete Line"
                                        className="p-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 transition cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </td>
                                )}
                                <td className="py-2.5 px-3 font-mono text-slate-400">{ln.line_no}</td>
                                <td className="py-2.5 px-4">
                                  <div className="font-semibold">{ln.product_name || ln.charge_name || '-'}</div>
                                  {ln.product_code && <div className="text-[10px] font-mono text-slate-400">{ln.product_code}</div>}
                                  {ln.description && <div className="text-[10px] text-slate-400 mt-0.5">{ln.description}</div>}
                                </td>
                                <td className="py-2.5 px-4 text-[11px] font-mono text-slate-500">
                                  {ln.receipt_number && <div>GR: {ln.receipt_number}</div>}
                                  {ln.po_number && <div>PO: {ln.po_number}</div>}
                                  {!ln.receipt_number && !ln.po_number && '-'}
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono whitespace-nowrap">
                                  {fmtNum(ln.qty_invoiced, ln.uom_precision ?? 0)} {ln.uom_symbol}
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono whitespace-nowrap">
                                  {fmtNum(ln.price_actual, curPrecision)}
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono whitespace-nowrap">
                                  <div>{ln.tax_name || '-'}</div>
                                  <div className="text-[10px] text-slate-400">
                                    {fmtNum(ln.tax_amt, curPrecision)}
                                  </div>
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono font-bold whitespace-nowrap">
                                  {fmtNum(ln.line_total_amt, curPrecision)}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Lines Pagination Footer (matching /purchase-orders) */}
                    {totalLineRows > 0 && (
                      <div className="px-5 py-3 border-t border-slate-200/70 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-mono">
                        <div className="flex items-center gap-3">
                          <span className="text-slate-500 dark:text-slate-400">
                            Showing <strong className={isDark ? 'text-white' : 'text-slate-800'}>{lineStartItem}</strong> –{' '}
                            <strong className={isDark ? 'text-white' : 'text-slate-800'}>{lineEndItem}</strong> of{' '}
                            <strong className={isDark ? 'text-white' : 'text-slate-800'}>{totalLineRows}</strong>
                          </span>

                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] text-slate-500 hidden sm:inline">Rows:</span>
                            <select
                              value={lineLimit}
                              onChange={(e) => {
                                setLineLimit(Number(e.target.value));
                                setLinePage(1);
                              }}
                              className={`px-2 py-1 rounded-lg border text-xs font-mono outline-none cursor-pointer ${
                                isDark
                                  ? 'bg-slate-900 border-slate-700 text-slate-200'
                                  : 'bg-white border-slate-200 text-slate-700'
                              }`}
                            >
                              <option value={10}>10</option>
                              <option value={25}>25</option>
                              <option value={50}>50</option>
                              <option value={100}>100</option>
                            </select>
                          </div>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setLinePage((p) => Math.max(1, p - 1))}
                            disabled={linePage <= 1}
                            className={`p-1.5 rounded-lg border text-xs transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                              isDark
                                ? 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100 shadow-sm'
                            }`}
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>

                          {getLinePageNumbers().map((p, idx) =>
                            p === '...' ? (
                              <span key={`ld-${idx}`} className="px-2 py-1 text-slate-500">
                                ...
                              </span>
                            ) : (
                              <button
                                key={p}
                                type="button"
                                onClick={() => setLinePage(p)}
                                className={`min-w-[28px] h-7 px-2 rounded-lg text-xs font-mono font-bold transition cursor-pointer ${
                                  linePage === p
                                    ? 'bg-gradient-to-r from-indigo-500 to-cyan-500 text-white shadow-sm'
                                    : isDark
                                      ? 'bg-slate-900 text-slate-400 hover:bg-slate-800 hover:text-white border border-slate-800'
                                      : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
                                }`}
                              >
                                {p}
                              </button>
                            )
                          )}

                          <button
                            type="button"
                            onClick={() => setLinePage((p) => Math.min(totalLinePages, p + 1))}
                            disabled={linePage >= totalLinePages}
                            className={`p-1.5 rounded-lg border text-xs transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                              isDark
                                ? 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100 shadow-sm'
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

          {/* TAB 3: Purchase Orders */}
          {activeTab === 'orders' && !isCreateMode && (
            <ApInvoiceOrdersTab orders={linkedOrders} loading={ordersLoading} isDark={isDark} />
          )}

          {/* TAB 3B: Receipts */}
          {activeTab === 'receipts' && !isCreateMode && (
            <ApInvoiceReceiptsTab receipts={linkedReceipts} loading={receiptsLoading} isDark={isDark} />
          )}

          {/* TAB: Journals */}
          {activeTab === 'journals' && !isCreateMode && (
            <PaymentJournalsTab
              paymentId={invoiceId}
              isDark={isDark}
              fetchJournals={apInvoiceApi.getJournals}
              onRepost={apInvoiceApi.repostInvoice}
            />
          )}

          {/* TAB 4: Attachments */}
          {activeTab === 'attachments' && !isCreateMode && (
            <ApInvoiceAttachmentsTab
              attachments={attachments}
              loading={attachmentsLoading}
              uploading={attachmentUploading}
              isReadOnly={!isDraft}
              onUpload={handleUploadAttachment}
              onDownload={handleDownloadAttachment}
              onFetchBlob={(fileName) => apInvoiceApi.downloadAttachmentBlob(invoiceId, fileName)}
              onDelete={handleDeleteAttachment}
              isDark={isDark}
            />
          )}

          {/* TAB 5: Discussion (unified OrderChatTab) */}
          {activeTab === 'chat' && !isCreateMode && (
            <OrderChatTab
              orderId={invoiceId}
              displayDocNo={header?.document_no || ''}
              isReadOnly={false}
              session={session}
              isDark={isDark}
              onChatCountChange={(n) => setCounts((c) => ({ ...c, chat: n }))}
              chatApi={{
                getChat: async (id) => {
                  const res = await apInvoiceApi.getChat(id);
                  const list = (res?.data || []).map((m) => ({
                    ...m,
                    cm_chatentry_id: m.cm_chatentry_id ?? m.id,
                    characterdata: m.characterdata ?? m.message ?? '',
                    createdby: m.createdby ?? m.created_by,
                  }));
                  return { data: list };
                },
                sendChatMessage: (id, message, image) => apInvoiceApi.sendChatMessage(id, message, image),
                getChatAttachmentUrl: (entryId, filename) => {
                  const tok = session?.token || '';
                  return `${idempiereConfig.api.baseUrl}/ap-invoices/chat/attachments/${entryId}/${encodeURIComponent(filename)}${
                    tok ? `?token=${encodeURIComponent(tok)}` : ''
                  }`;
                },
              }}
            />
          )}

          {/* TAB 6: Audit Logs */}
          {activeTab === 'changelog' && !isCreateMode && (
            <ApInvoiceAuditLogsTab
              logs={changeLogs}
              loading={logsLoading}
              onRefresh={() => loadTabData('changelog')}
              isDark={isDark}
            />
          )}
            </>
          )}
        </div>
      </motion.div>

      {/* Document Action Modal (matching /material-receipts 2-step confirmation UX) */}
      {showDocActionModal &&
        createPortal(
          <div
            className="fixed inset-0 top-0 left-0 z-[100] w-screen h-screen bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => {
              if (!processing) {
                setShowDocActionModal(false);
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
              <div className={`px-5 py-3.5 border-b flex items-center justify-between ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-cyan-500/10 text-cyan-400 flex items-center justify-center">
                    <Settings className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className={`text-xs font-bold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>Document Action</h3>
                    <span className="text-[10px] text-slate-400">
                      Doc: {displayDocNo} • Status: {header?.doc_status_name}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => {
                    setShowDocActionModal(false);
                    setActionPendingConfirm(null);
                  }}
                  className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer transition disabled:opacity-50"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4">
                {actionPendingConfirm ? (() => {
                  const cfg = {
                    CO: { label: 'Complete', desc: `Complete AP Invoice ${displayDocNo} and generate withholding tax if applicable.`, badge: 'bg-emerald-500/15 text-emerald-500', btn: 'bg-emerald-600 hover:bg-emerald-700', Icon: CheckCircle2 },
                    VO: { label: 'Void', desc: `Void draft AP Invoice ${displayDocNo}. This action cannot be undone.`, badge: 'bg-rose-500/15 text-rose-500', btn: 'bg-rose-600 hover:bg-rose-700', Icon: XCircle },
                    RC: { label: 'Reverse - Correct', desc: `Reverse completed AP Invoice ${displayDocNo} and create a reversal document.`, badge: 'bg-amber-500/15 text-amber-500', btn: 'bg-amber-600 hover:bg-amber-700', Icon: RotateCcw },
                  }[actionPendingConfirm];
                  const ConfirmIcon = cfg?.Icon || CheckCircle2;
                  return (
                    <div className="space-y-4 py-1">
                      <div className="text-center space-y-2">
                        <div className={`w-12 h-12 mx-auto rounded-xl flex items-center justify-center ${cfg?.badge}`}>
                          <ConfirmIcon className="w-6 h-6" />
                        </div>
                        <h4 className={`text-sm font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                          Confirm {cfg?.label}?
                        </h4>
                        <p className="text-xs text-slate-400 leading-relaxed max-w-xs mx-auto">
                          {cfg?.desc}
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
                          onClick={async () => {
                            await handleProcess(actionPendingConfirm, cfg?.label || actionPendingConfirm);
                            setActionPendingConfirm(null);
                          }}
                          className={`flex-1 py-2.5 px-4 rounded-xl text-white text-xs font-bold shadow-sm transition cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-1.5 ${cfg?.btn}`}
                        >
                          {processing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <span>{processing ? 'Processing...' : `Yes, ${cfg?.label}`}</span>
                        </button>
                      </div>
                    </div>
                  );
                })() : (
                  <div className="space-y-2.5">
                    {isDraft && (
                      <>
                        <button
                          type="button"
                          onClick={() => setActionPendingConfirm('CO')}
                          className="w-full p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-500 flex items-center justify-between text-xs font-bold transition cursor-pointer"
                        >
                          <span className="flex items-center gap-2.5 text-left">
                            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                            <span>
                              <span className="block">Complete Document (CO)</span>
                              <span className="block text-[10px] font-normal opacity-80">Process and complete this AP Invoice</span>
                            </span>
                          </span>
                          <ChevronRight className="w-4 h-4 opacity-60 flex-shrink-0" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setActionPendingConfirm('VO')}
                          className="w-full p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 flex items-center justify-between text-xs font-bold transition cursor-pointer"
                        >
                          <span className="flex items-center gap-2.5 text-left">
                            <XCircle className="w-4 h-4 flex-shrink-0" />
                            <span>
                              <span className="block">Void Document (VO)</span>
                              <span className="block text-[10px] font-normal opacity-80">Void this draft AP Invoice</span>
                            </span>
                          </span>
                          <ChevronRight className="w-4 h-4 opacity-60 flex-shrink-0" />
                        </button>
                      </>
                    )}
                    {isCompleted && (
                      <button
                        type="button"
                        onClick={() => setActionPendingConfirm('RC')}
                        className="w-full p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-amber-500 flex items-center justify-between text-xs font-bold transition cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5 text-left">
                          <RotateCcw className="w-4 h-4 flex-shrink-0" />
                          <span>
                            <span className="block">Reverse - Correct (RC)</span>
                            <span className="block text-[10px] font-normal opacity-80">Reverse this completed AP Invoice</span>
                          </span>
                        </span>
                        <ChevronRight className="w-4 h-4 opacity-60 flex-shrink-0" />
                      </button>
                    )}
                    {!isDraft && !isCompleted && (
                      <p className="text-xs text-center text-slate-400 py-4">
                        No document actions available for status {header?.doc_status_name}.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Delete Confirmation Modal (Portal Full-Screen Backdrop) */}
      {showDeleteDocModal &&
        createPortal(
          <div className="fixed inset-0 z-[100] w-screen h-screen bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div className={`w-full max-w-md rounded-2xl sm:rounded-3xl border p-6 space-y-4 shadow-2xl ${isDark ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'}`}>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 flex items-center justify-center">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold">Delete AP Invoice?</h3>
                  <p className="text-xs text-slate-400 font-mono">{displayDocNo}</p>
                </div>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                This action will permanently delete this Draft AP Invoice and its lines in iDempiere. This cannot be undone.
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowDeleteDocModal(false)}
                  className="px-4 py-2 rounded-xl border text-xs font-mono font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deletingDoc}
                  onClick={handleDeleteInvoice}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-mono font-bold cursor-pointer disabled:opacity-50"
                >
                  {deletingDoc ? 'Deleting...' : 'Delete Permanently'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* PDF Print Preview Modal (matching /purchase-orders PrintPreviewModal + PdfJsViewer) */}
      <ApInvoicePrintModal
        isOpen={showPrintModal}
        onClose={() => setShowPrintModal(false)}
        header={header ? { ...header, logo_base64: header.logo_base64 || options.logo_base64 } : null}
        lines={lines}
        companyName={clientDisplayName}
        isDark={isDark}
      />

      {/* Confirm Delete Invoice Line Modal (matching /purchase-orders) */}
      <ConfirmDeleteModal
        isOpen={Boolean(linePendingDelete)}
        onClose={() => !deletingLine && setLinePendingDelete(null)}
        onConfirm={confirmDeleteLine}
        title="Delete Invoice Line?"
        message="Are you sure you want to delete this invoice line? This action cannot be undone."
        itemName={
          linePendingDelete
            ? `Line #${linePendingDelete.line_no} — ${linePendingDelete.product_name || linePendingDelete.charge_name || ''}`
            : ''
        }
        loading={deletingLine}
      />

      {/* Confirm Bulk Delete Invoice Lines Modal */}
      <ConfirmDeleteModal
        isOpen={bulkDeleteOpen}
        onClose={() => !bulkDeleting && setBulkDeleteOpen(false)}
        onConfirm={confirmBulkDeleteLines}
        title={`Delete ${selectedLineIdList.length} Invoice Line(s)?`}
        message="Are you sure you want to permanently delete all selected invoice lines? This action cannot be undone."
        itemName={`${selectedLineIdList.length} selected line item(s)`}
        loading={bulkDeleting}
      />

      {/* Import from Material Receipt Modal (matching /material-receipts ImportPOLinesModal) */}
      <ImportReceiptLinesModal
        isOpen={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        isDark={isDark}
        clientId={clientId}
        vendorId={form.vendor_id}
        invoiceId={invoiceId}
        defaultTaxId={form.tax_id}
        currencyCode={header?.currency_code || 'IDR'}
        currencyPrecision={curPrecision}
        onImported={(count) => {
          showToast(`Imported ${count} line(s) from Material Receipt.`);
          loadData(true);
        }}
      />
    </ModuleLayout>
  );
}
