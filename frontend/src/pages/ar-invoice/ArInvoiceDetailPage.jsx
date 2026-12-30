import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Select from 'react-select';
import { getCustomSelectStyles } from '../../components/ui/selectStyles';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { arInvoiceApi } from '../../api/arInvoice';
import { apInvoiceApi } from '../../api/apInvoice';
import { idempiereConfig } from '../../config/idempiere';
import OrderChatTab from '../order/create-po/components/OrderChatTab';
import { PaymentJournalsTab } from '../ap-payment/components/ApPaymentTabs';
import { decryptDocumentId, encryptDocumentId } from '../../utils/crypto';
import { generateArInvoicePdf } from '../../utils/arInvoicePdfGenerator';
import ModuleLayout from '../../layouts/ModuleLayout';
import PageLoader from '../../components/ui/PageLoader';
import CustomDatePicker from '../../components/ui/CustomDatePicker';
import ConfirmDeleteModal from '../../components/common/ConfirmDeleteModal';
import PdfJsViewer from '../../components/common/PdfJsViewer';
import ImportShipmentLinesModal from './components/ImportShipmentLinesModal';
import ArInvoiceAuditLogsTab from './components/ArInvoiceAuditLogsTab';
import {
  ArrowLeft,
  Save,
  Settings,
  Trash2,
  CheckCircle2,
  RotateCcw,
  Ban,
  Plus,
  Printer,
  X,
  Loader2,
  FileText,
  Receipt,
  Paperclip,
  Upload,
  Download,
  Truck,
  Search,
  Lock,
  Layers,
  Check,
  ShoppingCart,
  Tag,
  Pencil,
  ChevronLeft,
  ChevronRight,
  Eye,
  Image as ImageIcon,
  File,
  BookOpen,
  MessageSquare,
  ArrowUpDown,
  History,
} from 'lucide-react';

const todayISO = () => new Date().toISOString().slice(0, 10);

const parseFormattedNum = (val) => {
  if (val === null || val === undefined || val === '') return 0;
  const cleaned = String(val).replace(/,/g, '').trim();
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
};

const formatNum = (val, prec = 2) => {
  const n = parseFormattedNum(val);
  const p = Math.max(0, Math.min(6, Number(prec ?? 2)));
  return n.toLocaleString('en-US', {
    minimumFractionDigits: p,
    maximumFractionDigits: p,
  });
};

const fmtMoney = (n, cur = 'IDR', prec = 2) =>
  `${cur} ${formatNum(n, prec)}`;

export default function ArInvoiceDetailPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { session } = useAuth();
  const { isDark } = useTheme();

  const clientId = session?.clientId || session?.client_id || 0;
  const orgId = session?.orgId || session?.org_id || 0;

  const rawDocParam = searchParams.get('documentID') || searchParams.get('document_id') || '';
  const isNew = rawDocParam === 'new' || !rawDocParam;
  const invoiceId = useMemo(() => {
    if (isNew) return 0;
    const dec = decryptDocumentId(rawDocParam);
    const n = Number(dec || rawDocParam);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }, [isNew, rawDocParam]);

  const customSelectStyles = useMemo(() => {
    const base = getCustomSelectStyles(isDark);
    return { ...base, menuPortal: (p) => ({ ...p, zIndex: 999999 }) };
  }, [isDark]);

  const [loading, setLoading] = useState(!isNew);
  const [tabLoading, setTabLoading] = useState(false);
  const [lineFormLoading, setLineFormLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [toast, setToast] = useState(null);

  const [options, setOptions] = useState(null);
  const [bpLocations, setBpLocations] = useState([]);
  const [bpContacts, setBpContacts] = useState([]);

  const [invoice, setInvoice] = useState(null);
  const [lines, setLines] = useState([]);
  const [attachments, setAttachments] = useState([]);
  const [chatCount, setChatCount] = useState(0);
  const [auditCount, setAuditCount] = useState(0);
  const [activeTab, setActiveTab] = useState(() => searchParams.get('tab') || 'header');
  const [linesSearch, setLinesSearch] = useState('');
  const [linesSortCol, setLinesSortCol] = useState('line');
  const [linesSortDir, setLinesSortDir] = useState('asc');
  const [linesPage, setLinesPage] = useState(1);
  const [linesPerPage, setLinesPerPage] = useState(10);
  const [selectedLineIds, setSelectedLineIds] = useState([]);

  const linesPerPageOptions = useMemo(
    () => [
      { value: 10, label: '10' },
      { value: 25, label: '25' },
      { value: 50, label: '50' },
    ],
    []
  );

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    setAddLineOpen(false);
    setEditingLine(null);
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    navigate(`?${next.toString()}`, { replace: true });
    if (!isNew && invoiceId) {
      fetchDetail(true);
    }
  };

  const handleSortLines = (col) => {
    if (linesSortCol === col) {
      setLinesSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setLinesSortCol(col);
      setLinesSortDir('asc');
    }
    setLinesPage(1);
  };

  const filteredLines = useMemo(() => {
    const q = linesSearch.trim().toLowerCase();
    const base = !q
      ? [...lines]
      : lines.filter(
          (ln) =>
            (ln.product_code || '').toLowerCase().includes(q) ||
            (ln.product_name || '').toLowerCase().includes(q) ||
            (ln.charge_name || '').toLowerCase().includes(q) ||
            (ln.shipment_docno || '').toLowerCase().includes(q) ||
            (ln.description || '').toLowerCase().includes(q)
        );
    const dir = linesSortDir === 'desc' ? -1 : 1;
    base.sort((a, b) => {
      let va;
      let vb;
      switch (linesSortCol) {
        case 'product':
          va = (a.m_product_id > 0 ? a.product_name : a.charge_name || '').toLowerCase();
          vb = (b.m_product_id > 0 ? b.product_name : b.charge_name || '').toLowerCase();
          return va.localeCompare(vb) * dir;
        case 'shipment':
          va = (a.shipment_docno || '').toLowerCase();
          vb = (b.shipment_docno || '').toLowerCase();
          return va.localeCompare(vb) * dir;
        case 'qty':
          return (Number(a.qtyinvoiced || 0) - Number(b.qtyinvoiced || 0)) * dir;
        case 'uom':
          return (a.uom_name || '').toLowerCase().localeCompare((b.uom_name || '').toLowerCase()) * dir;
        case 'price':
          return (Number(a.priceactual || 0) - Number(b.priceactual || 0)) * dir;
        case 'total':
          return (Number(a.linenetamt || 0) - Number(b.linenetamt || 0)) * dir;
        case 'line':
        default:
          return (Number(a.line || 0) - Number(b.line || 0)) * dir;
      }
    });
    return base;
  }, [lines, linesSearch, linesSortCol, linesSortDir]);

  const linesTotalPages = Math.max(1, Math.ceil(filteredLines.length / linesPerPage));
  const safeLinesPage = Math.min(linesPage, linesTotalPages);
  const paginatedLines = useMemo(() => {
    const start = (safeLinesPage - 1) * linesPerPage;
    return filteredLines.slice(start, start + linesPerPage);
  }, [filteredLines, safeLinesPage, linesPerPage]);

  const getLinesPageNumbers = () => {
    if (linesTotalPages <= 5) return Array.from({ length: linesTotalPages }, (_, i) => i + 1);
    if (safeLinesPage <= 3) return [1, 2, 3, 4, '...', linesTotalPages];
    if (safeLinesPage >= linesTotalPages - 2) {
      return [1, '...', linesTotalPages - 3, linesTotalPages - 2, linesTotalPages - 1, linesTotalPages];
    }
    return [1, '...', safeLinesPage - 1, safeLinesPage, safeLinesPage + 1, '...', linesTotalPages];
  };

  const [form, setForm] = useState({
    ad_org_id: orgId || '',
    c_doctype_id: '',
    c_bpartner_id: '',
    c_bpartner_location_id: '',
    ad_user_id: '',
    dateinvoiced: todayISO(),
    dateacct: todayISO(),
    datereceived: '',
    c_currency_id: '',
    c_paymentterm_id: '',
    c_tax_id: '',
    c_project_id: '',
    poreference: '',
    vatno: '',
    description: '',
  });

  // Modals & Inline Line Form
  const [docActionOpen, setDocActionOpen] = useState(false);
  const [actionPending, setActionPending] = useState(null);
  const [addLineOpen, setAddLineOpen] = useState(false);
  const [editingLine, setEditingLine] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [confirmModal, setConfirmModal] = useState({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: null,
  });
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [attUploading, setAttUploading] = useState(false);
  const [previewAtt, setPreviewAtt] = useState(null);
  const [previewAttLoading, setPreviewAttLoading] = useState(false);
  const [inlineQtyLineId, setInlineQtyLineId] = useState(null);
  const [inlineQtyVal, setInlineQtyVal] = useState('');
  const [inlineQtySaving, setInlineQtySaving] = useState(false);
  const [inlinePriceLineId, setInlinePriceLineId] = useState(null);
  const [inlinePriceVal, setInlinePriceVal] = useState('');
  const [inlinePriceSaving, setInlinePriceSaving] = useState(false);
  const [shipmentLines, setShipmentLines] = useState([]);
  const [shipmentSearch, setShipmentSearch] = useState('');
  const [shipmentLoading, setShipmentLoading] = useState(false);
  const [selectedImportIds, setSelectedImportIds] = useState([]);

  // Add/Edit line form
  const [lineForm, setLineForm] = useState({
    mode: 'product',
    m_product_id: '',
    c_charge_id: '',
    qty: '1',
    unit_price: '0',
    c_tax_id: '',
    is_withholding: false,
    withholding_rate: 2,
    uom_precision: 0,
    uom_name: 'Each',
    description: '',
  });
  const [productOptions, setProductOptions] = useState([]);

  // Print preview modal
  const [printOpen, setPrintOpen] = useState(false);
  const [printPdfUrl, setPrintPdfUrl] = useState('');
  const [printPdfDoc, setPrintPdfDoc] = useState(null);
  const [printLoading, setPrintLoading] = useState(false);
  const printIframeRef = useRef(null);

  const showToast = (text, type = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    arInvoiceApi.getMasterOptions({ client_id: clientId }).then((res) => {
      if (res?.success && res.data) {
        setOptions(res.data);
        if (isNew) {
          const defaultDocType =
            res.data.default_doc_type_id ||
            res.data.doc_types?.find((d) => Number(d.id) === 1000002)?.id ||
            res.data.doc_types?.[0]?.id ||
            1000002;
          const defaultCurrency =
            res.data.default_currency_id ||
            res.data.currencies?.[0]?.id ||
            '';
          setForm((prev) => ({
            ...prev,
            ad_org_id: prev.ad_org_id || res.data.organizations?.[0]?.id || '',
            c_doctype_id: prev.c_doctype_id || defaultDocType,
            c_currency_id: prev.c_currency_id || defaultCurrency,
            c_paymentterm_id: prev.c_paymentterm_id || res.data.payment_terms?.[0]?.id || '',
            c_tax_id: prev.c_tax_id || res.data.taxes?.[0]?.id || '',
          }));
        }
      }
    }).catch(() => {});
  }, [clientId, isNew]);

  const loadBPartnerMeta = useCallback(async (bpId, autoSelect = false) => {
    if (!bpId) {
      setBpLocations([]);
      setBpContacts([]);
      return;
    }
    try {
      const res = await arInvoiceApi.getBPartnerDetails(bpId);
      if (res?.success && res.data) {
        setBpLocations(res.data.locations || []);
        setBpContacts(res.data.contacts || []);
        if (autoSelect) {
          setForm((prev) => ({
            ...prev,
            c_bpartner_location_id: res.data.locations?.[0]?.id || '',
            ad_user_id: res.data.contacts?.[0]?.id || '',
            c_paymentterm_id: res.data.c_paymentterm_id || prev.c_paymentterm_id,
          }));
        }
      }
    } catch {
      // ignore
    }
  }, []);

  const fetchDetail = useCallback(async (isTabRefresh = false) => {
    if (!invoiceId) return;
    if (isTabRefresh) setTabLoading(true);
    else setLoading(true);
    try {
      const [detRes, linesRes, attRes] = await Promise.all([
        arInvoiceApi.getDetail(invoiceId),
        arInvoiceApi.getLines(invoiceId, { page: 1, per_page: 200 }),
        arInvoiceApi.getAttachments(invoiceId).catch(() => ({ data: [] })),
      ]);
      if (detRes?.success && detRes.data) {
        const d = detRes.data;
        setInvoice(d);
        setForm({
          ad_org_id: d.ad_org_id || '',
          c_doctype_id: d.c_doctype_id || '',
          c_bpartner_id: d.c_bpartner_id || '',
          c_bpartner_location_id: d.c_bpartner_location_id || '',
          ad_user_id: d.ad_user_id || '',
          dateinvoiced: d.dateinvoiced || todayISO(),
          dateacct: d.dateacct || todayISO(),
          datereceived: d.datereceived || '',
          c_currency_id: d.c_currency_id || '',
          c_paymentterm_id: d.c_paymentterm_id || '',
          c_tax_id: d.c_tax_id || '',
          c_project_id: d.c_project_id || '',
          poreference: d.poreference || '',
          vatno: d.vatno || '',
          description: d.description || '',
        });
        loadBPartnerMeta(d.c_bpartner_id, false);
      }
      if (linesRes?.success && linesRes.data) {
        setLines(linesRes.data.data || []);
      }
      setAttachments(attRes?.data || []);
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to load AR Invoice', 'error');
    } finally {
      if (isTabRefresh) setTabLoading(false);
      else setLoading(false);
    }
  }, [invoiceId, loadBPartnerMeta]);

  useEffect(() => {
    if (!isNew && invoiceId) fetchDetail();
  }, [isNew, invoiceId, fetchDetail]);

  const isReadOnly = !isNew && Boolean(invoice?.is_read_only);

  const computedDueDate = useMemo(() => {
    if (!form.datereceived) return '-';
    const base = new Date(`${form.datereceived}T00:00:00`);
    if (Number.isNaN(base.getTime())) return '-';
    const pt = (options?.payment_terms || []).find((o) => Number(o.id) === Number(form.c_paymentterm_id));
    const days = Number(pt?.net_days || 0);
    const due = new Date(base.getTime() + days * 24 * 60 * 60 * 1000);
    const formatted = due.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    return days > 0 ? `${formatted} (+${days} days)` : formatted;
  }, [form.datereceived, form.c_paymentterm_id, options]);

  const handleSave = async (e) => {
    e?.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ad_client_id: Number(clientId),
        ad_org_id: Number(form.ad_org_id),
        c_doctype_id: Number(form.c_doctype_id),
        c_bpartner_id: Number(form.c_bpartner_id),
        c_bpartner_location_id: Number(form.c_bpartner_location_id || 0),
        ad_user_id: Number(form.ad_user_id || 0),
        dateinvoiced: form.dateinvoiced,
        dateacct: form.dateacct || form.dateinvoiced,
        datereceived: form.datereceived || '',
        c_currency_id: Number(form.c_currency_id),
        c_paymentterm_id: Number(form.c_paymentterm_id),
        c_tax_id: Number(form.c_tax_id || 0),
        c_project_id: Number(form.c_project_id || 0),
        poreference: form.poreference,
        vatno: form.vatno,
        description: form.description,
      };
      if (isNew) {
        const res = await arInvoiceApi.create(payload);
        const newId = res?.data?.c_invoice_id;
        showToast('AR Invoice created successfully.');
        if (newId) {
          navigate(`/ar-invoice?documentID=${encodeURIComponent(encryptDocumentId(newId))}`, { replace: true });
        }
      } else {
        await arInvoiceApi.update(invoiceId, payload);
        showToast('AR Invoice updated successfully.');
        await fetchDetail();
      }
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to save AR Invoice', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleProcess = async (code) => {
    setProcessing(true);
    try {
      await arInvoiceApi.process(invoiceId, code);
      setDocActionOpen(false);
      setActionPending(null);
      showToast('Document processed successfully.');
      await fetchDetail();
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to process document', 'error');
    } finally {
      setProcessing(false);
    }
  };

  const handleDeleteDoc = () => {
    setConfirmModal({
      isOpen: true,
      title: `Delete Draft AR Invoice ${invoice?.documentno || ''}?`,
      message: 'This action will permanently delete this Draft AR Invoice and cannot be undone.',
      onConfirm: async () => {
        setConfirmLoading(true);
        try {
          await arInvoiceApi.remove(invoiceId);
          setConfirmModal((p) => ({ ...p, isOpen: false }));
          navigate('/ar-invoice');
        } catch (err) {
          setConfirmModal((p) => ({ ...p, isOpen: false }));
          showToast(err?.response?.data?.message || 'Failed to delete AR Invoice', 'error');
        } finally {
          setConfirmLoading(false);
        }
      },
    });
  };

  const openImportModal = async () => {
    setImportOpen(true);
    setSelectedImportIds([]);
    setShipmentLoading(true);
    try {
      const res = await arInvoiceApi.getShipmentLines(invoiceId, { q: shipmentSearch });
      setShipmentLines(res?.data || []);
    } catch {
      setShipmentLines([]);
    } finally {
      setShipmentLoading(false);
    }
  };

  const handleImportSelected = async () => {
    const picked = shipmentLines.filter((sl) => selectedImportIds.includes(sl.m_inoutline_id));
    if (picked.length === 0) return;
    setSaving(true);
    try {
      for (const sl of picked) {
        await arInvoiceApi.createLine(invoiceId, {
          m_product_id: sl.m_product_id,
          c_uom_id: sl.c_uom_id,
          qty: sl.remaining_qty,
          unit_price: sl.unit_price,
          c_tax_id: sl.c_tax_id || Number(form.c_tax_id || 0),
          m_inoutline_id: sl.m_inoutline_id,
          c_orderline_id: sl.c_orderline_id,
          description: `Shipment ${sl.shipment_docno}`,
        });
      }
      setImportOpen(false);
      showToast(`Imported ${picked.length} shipment line(s).`);
      await fetchDetail();
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to import shipment lines', 'error');
    } finally {
      setSaving(false);
    }
  };

  const curPrecision = Number(invoice?.currency_precision ?? 2);

  const closeLineForm = () => {
    setAddLineOpen(false);
    setEditingLine(null);
    if (!isNew && invoiceId) {
      fetchDetail(true);
    }
  };

  const openAddLineForm = () => {
    const defaultWhtRate = Number(options?.module_config?.default_withholding_rate ?? 2);
    setEditingLine(null);
    setLineForm({
      mode: 'product',
      m_product_id: '',
      c_charge_id: '',
      qty: formatNum(1, 0),
      unit_price: formatNum(0, curPrecision),
      c_tax_id: form.c_tax_id || '',
      is_withholding: false,
      withholding_rate: defaultWhtRate,
      uom_precision: 0,
      uom_name: 'Each',
      description: '',
    });
    setAddLineOpen(true);
    setLineFormLoading(true);
    setTimeout(() => setLineFormLoading(false), 220);
  };

  const openEditLineForm = (ln) => {
    const uomPrec = ln.c_charge_id > 0 ? 0 : Number(ln.uom_precision ?? 0);
    setEditingLine(ln);
    setLineForm({
      mode: ln.c_charge_id > 0 ? 'charge' : 'product',
      m_product_id: ln.m_product_id || '',
      c_charge_id: ln.c_charge_id || '',
      qty: formatNum(ln.qtyinvoiced || ln.qtyentered || 1, uomPrec),
      unit_price: formatNum(ln.priceactual || ln.priceentered || 0, curPrecision),
      c_tax_id: ln.c_tax_id || form.c_tax_id || '',
      is_withholding: Boolean(ln.is_withholding),
      withholding_rate: Number(ln.withholding_rate || 2),
      uom_precision: uomPrec,
      uom_name: ln.uom_name || 'Each',
      description: ln.description || '',
    });
    setAddLineOpen(true);
    setLineFormLoading(true);
    setTimeout(() => setLineFormLoading(false), 220);
  };

  const handleAddLine = async (e) => {
    e.preventDefault();
    const qtyVal = parseFormattedNum(lineForm.qty);
    if (editingLine?.m_inoutline_id > 0 && editingLine?.max_shipment_qty > 0 && qtyVal > editingLine.max_shipment_qty) {
      showToast(
        `Quantity (${qtyVal}) cannot exceed remaining shipment line quantity (${editingLine.max_shipment_qty}).`,
        'error'
      );
      return;
    }
    setSaving(true);
    try {
      const payload = {
        m_product_id: lineForm.mode === 'product' ? Number(lineForm.m_product_id) : 0,
        c_charge_id: lineForm.mode === 'charge' ? Number(lineForm.c_charge_id) : 0,
        qty: parseFormattedNum(lineForm.qty),
        unit_price: parseFormattedNum(lineForm.unit_price),
        c_tax_id: Number(lineForm.c_tax_id || form.c_tax_id || 0),
        is_withholding: Boolean(lineForm.is_withholding),
        withholding_rate: lineForm.is_withholding ? Number(lineForm.withholding_rate || 0) : 0,
        description: lineForm.description,
      };
      if (editingLine) {
        await arInvoiceApi.updateLine(invoiceId, editingLine.c_invoiceline_id, payload);
        showToast('Invoice line updated.');
      } else {
        await arInvoiceApi.createLine(invoiceId, payload);
        showToast('Invoice line added.');
      }
      setAddLineOpen(false);
      setEditingLine(null);
      setLineForm({ mode: 'product', m_product_id: '', c_charge_id: '', qty: '1', unit_price: '0', c_tax_id: '', description: '' });
      await fetchDetail();
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to save line', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveInlineQty = async (ln) => {
    const newQty = parseFormattedNum(inlineQtyVal);
    const oldQty = Number(ln.qtyinvoiced || ln.qtyentered || 0);
    setInlineQtyLineId(null);
    if (newQty <= 0) {
      showToast('Quantity must be greater than 0.', 'error');
      return;
    }
    if (Math.abs(newQty - oldQty) < 1e-6) return;
    if (ln.m_inoutline_id > 0 && ln.max_shipment_qty > 0 && newQty > ln.max_shipment_qty) {
      showToast(
        `Quantity (${newQty}) cannot exceed remaining shipment line quantity (${ln.max_shipment_qty}).`,
        'error'
      );
      return;
    }
    setInlineQtySaving(true);
    try {
      await arInvoiceApi.updateLine(invoiceId, ln.c_invoiceline_id, {
        m_product_id: ln.m_product_id || 0,
        c_charge_id: ln.c_charge_id || 0,
        qty: newQty,
        unit_price: Number(ln.priceactual || ln.priceentered || 0),
        c_tax_id: ln.c_tax_id || Number(form.c_tax_id || 0),
        is_withholding: Boolean(ln.is_withholding),
        withholding_rate: Number(ln.withholding_rate || 0),
        description: ln.description || '',
      });
      showToast(`Line #${ln.line} quantity updated.`);
      await fetchDetail(true);
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to update quantity', 'error');
    } finally {
      setInlineQtySaving(false);
    }
  };

  const handleSaveInlinePrice = async (ln) => {
    const newPrice = parseFormattedNum(inlinePriceVal);
    const oldPrice = Number(ln.priceactual || ln.priceentered || 0);
    setInlinePriceLineId(null);
    if (ln.c_charge_id === 0 && newPrice < 0) {
      showToast('Unit price cannot be negative for product lines.', 'error');
      return;
    }
    if (Math.abs(newPrice - oldPrice) < 1e-6) return;
    setInlinePriceSaving(true);
    try {
      await arInvoiceApi.updateLine(invoiceId, ln.c_invoiceline_id, {
        m_product_id: ln.m_product_id || 0,
        c_charge_id: ln.c_charge_id || 0,
        qty: Number(ln.qtyinvoiced || ln.qtyentered || 1),
        unit_price: newPrice,
        c_tax_id: ln.c_tax_id || Number(form.c_tax_id || 0),
        is_withholding: Boolean(ln.is_withholding),
        withholding_rate: Number(ln.withholding_rate || 0),
        description: ln.description || '',
      });
      showToast(`Line #${ln.line} unit price updated.`);
      await fetchDetail(true);
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to update unit price', 'error');
    } finally {
      setInlinePriceSaving(false);
    }
  };

  const handleDeleteSelectedLines = () => {
    if (selectedLineIds.length === 0) return;
    const count = selectedLineIds.length;
    setConfirmModal({
      isOpen: true,
      title: `Delete ${count} Selected Invoice Line${count > 1 ? 's' : ''}?`,
      message: 'Are you sure you want to remove the selected line items from this AR Invoice?',
      onConfirm: async () => {
        setConfirmLoading(true);
        try {
          for (const lid of selectedLineIds) {
            await arInvoiceApi.deleteLine(invoiceId, lid);
          }
          setSelectedLineIds([]);
          setConfirmModal((p) => ({ ...p, isOpen: false }));
          showToast(`Deleted ${count} line(s).`);
          await fetchDetail();
        } catch (err) {
          setConfirmModal((p) => ({ ...p, isOpen: false }));
          showToast(err?.response?.data?.message || 'Failed to delete selected lines', 'error');
        } finally {
          setConfirmLoading(false);
        }
      },
    });
  };

  const handleDeleteLine = (lineId) => {
    setConfirmModal({
      isOpen: true,
      title: 'Delete Invoice Line?',
      message: 'Are you sure you want to remove this line item from the AR Invoice?',
      onConfirm: async () => {
        setConfirmLoading(true);
        try {
          await arInvoiceApi.deleteLine(invoiceId, lineId);
          setSelectedLineIds((p) => p.filter((x) => x !== lineId));
          setConfirmModal((p) => ({ ...p, isOpen: false }));
          showToast('Line deleted.');
          await fetchDetail();
        } catch (err) {
          setConfirmModal((p) => ({ ...p, isOpen: false }));
          showToast(err?.response?.data?.message || 'Failed to delete line', 'error');
        } finally {
          setConfirmLoading(false);
        }
      },
    });
  };

  const openPrintPreview = async () => {
    setPrintOpen(true);
    setPrintLoading(true);
    setPrintPdfUrl('');
    try {
      const tplRes = await arInvoiceApi.getPrintTemplates().catch(() => null);
      const tpls = tplRes?.data?.templates || [];
      const defTpl = tpls.find((t) => t.is_default) || tpls[0] || null;
      const invWithLogo = {
        ...invoice,
        logo_base64: invoice?.logo_base64 || tplRes?.data?.logo_base64 || '',
      };
      const doc = await generateArInvoicePdf(invWithLogo, lines, defTpl);
      const url = URL.createObjectURL(doc.output('blob'));
      setPrintPdfDoc(doc);
      setPrintPdfUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
    } catch {
      showToast('Failed to generate PDF preview', 'error');
    } finally {
      setPrintLoading(false);
    }
  };

  const availableActions = useMemo(() => {
    if (!invoice) return [];
    const list = [];
    if (invoice.docstatus === 'DR' || invoice.docstatus === 'IP') {
      list.push({ code: 'CO', label: 'Complete', desc: 'Complete and post this AR Invoice', icon: CheckCircle2 });
      list.push({ code: 'VO', label: 'Void', desc: 'Void this AR Invoice permanently', icon: Ban });
    }
    if (invoice.docstatus === 'CO') {
      list.push({ code: 'RC', label: 'Reverse - Correct', desc: 'Reverse this completed AR Invoice', icon: RotateCcw });
    }
    return list;
  }, [invoice]);

  const rowCls = 'grid grid-cols-1 sm:grid-cols-3 sm:items-center gap-2 sm:gap-4';
  const rowLabelCls = `text-xs font-mono font-semibold sm:text-right ${isDark ? 'text-slate-300' : 'text-slate-600'}`;
  const inputCls = `w-full h-[38px] px-3.5 text-xs font-mono border rounded-lg outline-none transition-colors ${
    isDark
      ? 'bg-slate-950/70 border-slate-800 text-slate-200 placeholder:text-slate-500 focus:border-cyan-500/60 disabled:cursor-not-allowed disabled:opacity-70'
      : 'bg-white border-slate-200 text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed'
  }`;
  const isOrgDocTypeLocked = isReadOnly || !isNew;

  if (loading) {
    return (
      <ModuleLayout title="AR Invoice">
        <div className="py-20">
          <PageLoader message="Loading AR Invoice..." />
        </div>
      </ModuleLayout>
    );
  }

  return (
    <ModuleLayout title={isNew ? 'New AR Invoice' : `AR Invoice ${invoice?.documentno || ''}`}>
      <div className="max-w-[1500px] mx-auto space-y-4">
        {/* Clean Transparent Top Header Bar (matching /ap-invoice screenshot) */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <div>
            <h1 className={`text-2xl font-extrabold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
              {isNew ? 'New AR Invoice' : invoice?.documentno || `#${invoiceId}`}
            </h1>
            <div className="flex items-center gap-2 mt-1">
              {!isNew && (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-cyan-500/15 text-cyan-500">
                  {invoice?.status_label || invoice?.docstatus}
                </span>
              )}
              <span className="text-xs font-mono text-slate-400">
                • Manage AR invoice header, lines, and linked records
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/ar-invoice')}
              title="Back to AR Invoices"
              className={`p-2.5 rounded-xl border transition cursor-pointer ${
                isDark ? 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 shadow-xs'
              }`}
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            {!isNew && availableActions.length > 0 && (
              <button
                type="button"
                onClick={() => setDocActionOpen(true)}
                title="Document Action"
                className={`p-2.5 rounded-xl border transition cursor-pointer ${
                  isDark ? 'bg-slate-900 border-slate-800 text-slate-300 hover:text-cyan-400' : 'bg-white border-slate-200 text-slate-600 hover:text-cyan-600 shadow-xs'
                }`}
              >
                <Settings className="w-4 h-4" />
              </button>
            )}
            {!isNew && (
              <button
                type="button"
                onClick={openPrintPreview}
                title="Print Preview"
                className={`p-2.5 rounded-xl border transition cursor-pointer ${
                  isDark ? 'bg-slate-900 border-slate-800 text-slate-300 hover:text-amber-400' : 'bg-white border-slate-200 text-slate-600 hover:text-amber-600 shadow-xs'
                }`}
              >
                <Printer className="w-4 h-4" />
              </button>
            )}
            {!isNew && invoice?.docstatus === 'DR' && (
              <button
                type="button"
                onClick={handleDeleteDoc}
                title="Delete Draft"
                className={`p-2.5 rounded-xl border transition cursor-pointer ${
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
                <span>{isNew ? 'Create Invoice' : 'Save'}</span>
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
            {toast.text}
          </div>
        )}

        {/* Unified Tabbed Container Card (matching /ap-invoice screenshot) */}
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
              className={`py-3.5 text-xs font-mono font-bold inline-flex items-center gap-1.5 sm:gap-2 border-b-2 transition cursor-pointer whitespace-nowrap ${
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
                  title="Invoice Lines"
                  onClick={() => handleTabChange('lines')}
                  className={`py-3.5 text-xs font-mono font-bold inline-flex items-center gap-1.5 sm:gap-2 border-b-2 transition cursor-pointer whitespace-nowrap ${
                    activeTab === 'lines'
                      ? 'border-cyan-500 text-cyan-500'
                      : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                  }`}
                >
                  <Receipt className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  <span className="hidden sm:inline">Invoice Lines</span>
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-cyan-500/15 text-cyan-500">{lines.length}</span>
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
                  {attachments.length > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-cyan-500/15 text-cyan-500">{attachments.length}</span>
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
                  {chatCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-cyan-500/15 text-cyan-500">{chatCount}</span>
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
                  {auditCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-cyan-500/15 text-cyan-500">{auditCount}</span>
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
                  activeTab === 'lines'
                    ? 'Refreshing Invoice Lines...'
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
                        <input type="text" disabled value={invoice?.client_name || session?.clientName || 'PT. Adyawinsa'} className={inputCls} />
                      </div>
                    </div>

                    {!isNew && (
                      <div className={rowCls}>
                        <label className={rowLabelCls}>Document No</label>
                        <div className="col-span-1 sm:col-span-2">
                          <div className={`${inputCls} flex items-center gap-2 font-bold`}>
                            <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{invoice?.documentno || '-'}</span>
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
                          options={(options?.doc_types || []).map((o) => ({ value: o.id, label: o.text }))}
                          value={
                            (options?.doc_types || [])
                              .map((o) => ({ value: o.id, label: o.text }))
                              .find((o) => o.value === Number(form.c_doctype_id)) ||
                            (form.c_doctype_id
                              ? { value: Number(form.c_doctype_id), label: invoice?.doctype_name || `#${form.c_doctype_id}` }
                              : null)
                          }
                          onChange={(opt) => setForm((p) => ({ ...p, c_doctype_id: opt?.value || '' }))}
                          placeholder="Select Document Type..."
                          menuPortalTarget={document.body}
                          menuPosition="fixed"
                        />
                      </div>
                    </div>

                    <div className={rowCls}>
                      <label className={rowLabelCls}>PO Reference</label>
                      <div className="col-span-1 sm:col-span-2">
                        <input
                          type="text"
                          disabled={isReadOnly}
                          value={form.poreference}
                          onChange={(e) => setForm((p) => ({ ...p, poreference: e.target.value }))}
                          placeholder="Customer PO Reference..."
                          className={inputCls}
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
                          options={(options?.organizations || []).map((o) => ({ value: o.id, label: o.text }))}
                          value={(options?.organizations || []).map((o) => ({ value: o.id, label: o.text })).find((o) => o.value === Number(form.ad_org_id)) || null}
                          onChange={(opt) => setForm((p) => ({ ...p, ad_org_id: opt?.value || '' }))}
                          placeholder="Select Organization..."
                          menuPortalTarget={document.body}
                          menuPosition="fixed"
                        />
                      </div>
                    </div>

                    <div className={rowCls}>
                      <label className={rowLabelCls}>Invoice Date <span className="text-rose-500">*</span></label>
                      <div className="col-span-1 sm:col-span-2">
                        <CustomDatePicker value={form.dateinvoiced} onChange={(val) => setForm((p) => ({ ...p, dateinvoiced: val }))} isDark={isDark} disabled={isReadOnly} placeholder="Invoice Date" />
                      </div>
                    </div>

                    <div className={rowCls}>
                      <label className={rowLabelCls}>Accounting Date <span className="text-rose-500">*</span></label>
                      <div className="col-span-1 sm:col-span-2">
                        <CustomDatePicker value={form.dateacct} onChange={(val) => setForm((p) => ({ ...p, dateacct: val }))} isDark={isDark} disabled={isReadOnly} placeholder="Accounting Date" />
                      </div>
                    </div>

                    <div className={rowCls}>
                      <label className={rowLabelCls}>Date Received</label>
                      <div className="col-span-1 sm:col-span-2">
                        <CustomDatePicker value={form.datereceived} onChange={(val) => setForm((p) => ({ ...p, datereceived: val }))} isDark={isDark} disabled={isReadOnly} placeholder="Date Received" />
                      </div>
                    </div>

                    <div className={rowCls}>
                      <label className={rowLabelCls}>Project</label>
                      <div className="col-span-1 sm:col-span-2">
                        <Select
                          isDisabled={isReadOnly}
                          isClearable
                          styles={customSelectStyles}
                          options={(options?.projects || []).map((o) => ({ value: o.id, label: o.text }))}
                          value={(options?.projects || []).map((o) => ({ value: o.id, label: o.text })).find((o) => o.value === Number(form.c_project_id)) || null}
                          onChange={(opt) => setForm((p) => ({ ...p, c_project_id: opt?.value || '' }))}
                          placeholder="Optional Project..."
                          menuPortalTarget={document.body}
                          menuPosition="fixed"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 2: CUSTOMER INFORMATION */}
              <div>
                <h3 className={`text-xs font-bold uppercase tracking-wider font-mono flex items-center mb-3 ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                  <span className="w-1 h-4 bg-indigo-500 rounded mr-2.5 inline-block" />
                  Customer Information
                </h3>

                <div className={`grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-3 p-5 rounded-xl border ${isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-white border-slate-200/90'}`}>
                  {/* Left Column */}
                  <div className="space-y-3">
                    <div className={rowCls}>
                      <label className={rowLabelCls}>Customer <span className="text-rose-500">*</span></label>
                      <div className="col-span-1 sm:col-span-2">
                        <Select
                          isDisabled={isReadOnly}
                          styles={customSelectStyles}
                          options={(options?.customers || []).map((o) => ({ value: o.id, label: o.text }))}
                          value={(options?.customers || []).map((o) => ({ value: o.id, label: o.text })).find((o) => o.value === Number(form.c_bpartner_id)) || null}
                          onChange={(opt) => {
                            const id = opt?.value || '';
                            setForm((p) => ({ ...p, c_bpartner_id: id }));
                            loadBPartnerMeta(id, true);
                          }}
                          placeholder="Select Customer..."
                          menuPortalTarget={document.body}
                          menuPosition="fixed"
                        />
                      </div>
                    </div>

                    <div className={rowCls}>
                      <label className={rowLabelCls}>Customer Address</label>
                      <div className="col-span-1 sm:col-span-2">
                        <Select
                          isDisabled={isReadOnly}
                          styles={customSelectStyles}
                          options={bpLocations.map((o) => ({ value: o.id, label: o.text }))}
                          value={bpLocations.map((o) => ({ value: o.id, label: o.text })).find((o) => o.value === Number(form.c_bpartner_location_id)) || null}
                          onChange={(opt) => setForm((p) => ({ ...p, c_bpartner_location_id: opt?.value || '' }))}
                          placeholder="Select Customer Address..."
                          menuPortalTarget={document.body}
                          menuPosition="fixed"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Right Column */}
                  <div className="space-y-3">
                    <div className={rowCls}>
                      <label className={rowLabelCls}>Customer Contact</label>
                      <div className="col-span-1 sm:col-span-2">
                        <Select
                          isDisabled={isReadOnly}
                          styles={customSelectStyles}
                          options={bpContacts.map((o) => ({ value: o.id, label: o.text }))}
                          value={bpContacts.map((o) => ({ value: o.id, label: o.text })).find((o) => o.value === Number(form.ad_user_id)) || null}
                          onChange={(opt) => setForm((p) => ({ ...p, ad_user_id: opt?.value || '' }))}
                          placeholder="Select Contact..."
                          menuPortalTarget={document.body}
                          menuPosition="fixed"
                        />
                      </div>
                    </div>

                    <div className={rowCls}>
                      <label className={rowLabelCls}>VAT / Tax Inv No</label>
                      <div className="col-span-1 sm:col-span-2">
                        <input
                          type="text"
                          disabled={isReadOnly}
                          value={form.vatno}
                          onChange={(e) => setForm((p) => ({ ...p, vatno: e.target.value }))}
                          placeholder="Faktur Pajak / VAT No..."
                          className={inputCls}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 3: BILLING & TAX TERMS */}
              <div>
                <h3 className={`text-xs font-bold uppercase tracking-wider font-mono flex items-center mb-3 ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                  <span className="w-1 h-4 bg-blue-500 rounded mr-2.5 inline-block" />
                  Billing &amp; Tax Terms
                </h3>

                <div className={`grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-3 p-5 rounded-xl border ${isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-white border-slate-200/90'}`}>
                  {/* Left Column */}
                  <div className="space-y-3">
                    <div className={rowCls}>
                      <label className={rowLabelCls}>Currency <span className="text-rose-500">*</span></label>
                      <div className="col-span-1 sm:col-span-2">
                        <Select
                          isDisabled={isReadOnly}
                          styles={customSelectStyles}
                          options={(options?.currencies || []).map((o) => ({ value: o.id, label: o.text }))}
                          value={(options?.currencies || []).map((o) => ({ value: o.id, label: o.text })).find((o) => o.value === Number(form.c_currency_id)) || null}
                          onChange={(opt) => setForm((p) => ({ ...p, c_currency_id: opt?.value || '' }))}
                          placeholder="Select Currency..."
                          menuPortalTarget={document.body}
                          menuPosition="fixed"
                        />
                      </div>
                    </div>

                    <div className={rowCls}>
                      <label className={rowLabelCls}>Payment Term <span className="text-rose-500">*</span></label>
                      <div className="col-span-1 sm:col-span-2">
                        <Select
                          isDisabled={isReadOnly}
                          styles={customSelectStyles}
                          options={(options?.payment_terms || []).map((o) => ({ value: o.id, label: o.text }))}
                          value={(options?.payment_terms || []).map((o) => ({ value: o.id, label: o.text })).find((o) => o.value === Number(form.c_paymentterm_id)) || null}
                          onChange={(opt) => setForm((p) => ({ ...p, c_paymentterm_id: opt?.value || '' }))}
                          placeholder="Select Payment Term..."
                          menuPortalTarget={document.body}
                          menuPosition="fixed"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Right Column */}
                  <div className="space-y-3">
                    <div className={rowCls}>
                      <label className={rowLabelCls}>Default Tax</label>
                      <div className="col-span-1 sm:col-span-2">
                        <Select
                          isDisabled={isReadOnly}
                          styles={customSelectStyles}
                          options={(options?.taxes || []).map((o) => ({ value: o.id, label: `${o.text} (${o.rate}%)` }))}
                          value={(options?.taxes || []).map((o) => ({ value: o.id, label: `${o.text} (${o.rate}%)` })).find((o) => o.value === Number(form.c_tax_id)) || null}
                          onChange={(opt) => setForm((p) => ({ ...p, c_tax_id: opt?.value || '' }))}
                          placeholder="Select Tax..."
                          menuPortalTarget={document.body}
                          menuPosition="fixed"
                        />
                      </div>
                    </div>

                    <div className={rowCls}>
                      <label className={rowLabelCls}>Due Date</label>
                      <div className="col-span-1 sm:col-span-2">
                        <input
                          type="text"
                          readOnly
                          disabled
                          value={computedDueDate}
                          title="Calculated from Date Received + Payment Term Net Days"
                          className={`${inputCls} font-semibold`}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 4: AMOUNT SUMMARY */}
              {!isNew && (
                <div>
                  <h3 className={`text-xs font-bold uppercase tracking-wider font-mono flex items-center mb-3 ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                    <span className="w-1 h-4 bg-emerald-500 rounded mr-2.5 inline-block" />
                    Amount Summary
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    <div className={`p-4 rounded-xl border font-mono ${isDark ? 'bg-slate-950/50 border-slate-800' : 'bg-slate-50/70 border-slate-200'}`}>
                      <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Sub Total</div>
                      <div className={`text-sm font-bold mt-1 ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>
                        {fmtMoney(invoice?.totallines, invoice?.currency_code, curPrecision)}
                      </div>
                    </div>

                    <div className={`p-4 rounded-xl border font-mono ${isDark ? 'bg-slate-950/50 border-slate-800' : 'bg-slate-50/70 border-slate-200'}`}>
                      <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Total Tax</div>
                      <div className={`text-sm font-bold mt-1 ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>
                        {fmtMoney(invoice?.tax_total, invoice?.currency_code, curPrecision)}
                      </div>
                    </div>

                    <div className={`p-4 rounded-xl border font-mono ${isDark ? 'bg-amber-950/20 border-amber-500/25' : 'bg-amber-50/60 border-amber-200/80'}`}>
                      <div className="text-[10px] uppercase tracking-wider text-amber-500 font-semibold">Other Tax</div>
                      <div className="text-sm font-bold text-amber-500 mt-1">
                        {fmtMoney(invoice?.other_tax || 0, invoice?.currency_code, curPrecision)}
                      </div>
                    </div>

                    <div className={`p-4 rounded-xl border font-mono ${isDark ? 'bg-emerald-950/30 border-emerald-500/30' : 'bg-emerald-50/70 border-emerald-200'}`}>
                      <div className="text-[10px] uppercase tracking-wider text-emerald-500 font-semibold">Grand Total</div>
                      <div className="text-base font-extrabold text-emerald-500 mt-1">
                        {fmtMoney(invoice?.grandtotal, invoice?.currency_code, curPrecision)}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </form>
          )}

          {activeTab === 'lines' && !isNew && (
            <div className="p-6 sm:p-8 space-y-5 w-full">
              {addLineOpen ? (lineFormLoading ? (
                <div className="py-16">
                  <PageLoader message={editingLine ? 'Loading Invoice Line...' : 'Preparing Line Form...'} />
                </div>
              ) : (() => {
                const isEditMode = Boolean(editingLine);
                const isItemLocked = Boolean(editingLine && (editingLine.m_inoutline_id > 0 || editingLine.c_orderline_id > 0));
                const qtyNum = parseFormattedNum(lineForm.qty);
                const priceNum = parseFormattedNum(lineForm.unit_price);
                const netNum = qtyNum * priceNum;
                const selTax = (options?.taxes || []).find((t) => Number(t.id) === Number(lineForm.c_tax_id));
                const taxRate = Number(selTax?.rate || 0);
                const taxNum = netNum * (taxRate / 100);
                const whtRate = lineForm.is_withholding ? Number(lineForm.withholding_rate || 0) : 0;
                const whtNum = lineForm.is_withholding ? netNum * (whtRate / 100) : 0;
                const totalNum = netNum + taxNum;
                const curCode = invoice?.currency_code || 'IDR';
                const lockedLabel =
                  lineForm.mode === 'charge'
                    ? editingLine?.charge_name || '-'
                    : `${editingLine?.product_code ? `${editingLine.product_code} - ` : ''}${editingLine?.product_name || '-'}`;

                return (
                  <form onSubmit={handleAddLine} className="space-y-5">
                    {/* Top Header Card */}
                    <div className={`p-4 sm:p-5 rounded-2xl border flex items-center gap-3.5 ${isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-white border-slate-200 shadow-xs'}`}>
                      <button
                        type="button"
                        onClick={closeLineForm}
                        title="Back to Invoice Lines"
                        className={`w-9 h-9 rounded-full border flex items-center justify-center transition cursor-pointer flex-shrink-0 ${
                          isDark ? 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800' : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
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
                              Line #{editingLine.line}
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-mono text-slate-400 mt-0.5">
                          Modify line item quantity, pricing, tax, or specifications
                        </p>
                      </div>
                    </div>

                    {/* Main Form Card */}
                    <div className={`p-5 sm:p-6 rounded-2xl border space-y-5 ${isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-white border-slate-200 shadow-xs'}`}>
                      {/* Product / Charge Segmented Box */}
                      <div className={`p-4 rounded-xl border space-y-3 ${isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-50/40 border-slate-200'}`}>
                        <div className={`inline-flex p-1 rounded-xl border ${isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-100 border-slate-200'}`}>
                          <button
                            type="button"
                            disabled={isItemLocked}
                            onClick={() => setLineForm((p) => ({ ...p, mode: 'product' }))}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-mono font-bold transition ${isItemLocked ? 'cursor-not-allowed' : 'cursor-pointer'} ${
                              lineForm.mode === 'product'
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
                            onClick={() => setLineForm((p) => ({ ...p, mode: 'charge' }))}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-mono font-bold transition ${isItemLocked ? 'cursor-not-allowed' : 'cursor-pointer'} ${
                              lineForm.mode === 'charge'
                                ? 'bg-gradient-to-r from-indigo-500 to-cyan-500 text-white shadow-sm'
                                : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
                            }`}
                          >
                            <Tag className="w-3.5 h-3.5" />
                            <span>Charge / Expense</span>
                          </button>
                        </div>

                        <div>
                          <label className="text-[11px] font-mono uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mb-1.5">
                            <span>{lineForm.mode === 'product' ? 'Product Item' : 'Charge / Expense'}</span>
                            <span className="text-rose-500">*</span>
                            {isItemLocked && (
                              <span className="inline-flex items-center gap-1 text-[10px] normal-case text-slate-400 font-normal">
                                <Lock className="w-3 h-3" /> (Locked — linked to Shipment/SO)
                              </span>
                            )}
                          </label>
                          {isItemLocked ? (
                            <div className={`${inputCls} flex items-center opacity-75`}>{lockedLabel}</div>
                          ) : lineForm.mode === 'product' ? (
                            <Select
                              styles={customSelectStyles}
                              options={productOptions}
                              value={productOptions.find((o) => Number(o.value) === Number(lineForm.m_product_id)) || (editingLine?.m_product_id ? { value: editingLine.m_product_id, label: lockedLabel } : null)}
                              onInputChange={(val) => {
                                if (val.length >= 2) {
                                  arInvoiceApi.getProducts({ client_id: clientId, q: val }).then((r) => {
                                    setProductOptions((r?.data || []).map((p) => ({ value: p.id, label: p.text })));
                                  });
                                }
                              }}
                              onChange={(opt) => setLineForm((p) => ({ ...p, m_product_id: opt?.value || '' }))}
                              placeholder="Type 2+ chars to search product..."
                              menuPortalTarget={document.body}
                              menuPosition="fixed"
                            />
                          ) : (
                            <Select
                              styles={customSelectStyles}
                              options={(options?.charges || []).map((c) => ({ value: c.id, label: c.text }))}
                              value={(options?.charges || []).map((c) => ({ value: c.id, label: c.text })).find((o) => Number(o.value) === Number(lineForm.c_charge_id)) || null}
                              onChange={(opt) => setLineForm((p) => ({ ...p, c_charge_id: opt?.value || '' }))}
                              placeholder="Select Charge / Expense..."
                              menuPortalTarget={document.body}
                              menuPosition="fixed"
                            />
                          )}
                        </div>
                      </div>

                      {/* Quantity, Unit Price & Tax */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <label className="text-[11px] font-mono uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400">
                              Quantity <span className="text-rose-500">*</span>
                            </label>
                            <span className="text-[10px] font-mono text-slate-400">
                              ({lineForm.uom_precision ?? 0} dec)
                            </span>
                          </div>
                          <div className="relative">
                            <input
                              type="text"
                              inputMode="decimal"
                              required
                              value={lineForm.qty}
                              onChange={(e) => {
                                if (/^[\d,]*\.?\d*$/.test(e.target.value)) {
                                  setLineForm((p) => ({ ...p, qty: e.target.value }));
                                }
                              }}
                              onBlur={() =>
                                setLineForm((p) => ({ ...p, qty: formatNum(p.qty, p.uom_precision ?? 0) }))
                              }
                              className={`${inputCls} rounded-xl pr-16 text-right font-bold`}
                            />
                            <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[11px] font-mono font-bold text-cyan-400 uppercase pointer-events-none select-none">
                              {lineForm.uom_name || 'Each'}
                            </span>
                          </div>
                        </div>
                        <div>
                          <label className="block text-[11px] font-mono uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                            Unit Price ({curCode}) <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="text"
                            inputMode="decimal"
                            required
                            value={lineForm.unit_price}
                            onChange={(e) => {
                              if (/^-?[\d,]*\.?\d*$/.test(e.target.value)) {
                                setLineForm((p) => ({ ...p, unit_price: e.target.value }));
                              }
                            }}
                            onBlur={() =>
                              setLineForm((p) => ({ ...p, unit_price: formatNum(p.unit_price, curPrecision) }))
                            }
                            className={`${inputCls} text-right font-bold`}
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-mono uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                            Tax
                          </label>
                          <Select
                            styles={customSelectStyles}
                            options={(options?.taxes || []).map((t) => ({ value: t.id, label: `${t.text} (${t.rate}%)` }))}
                            value={(options?.taxes || []).map((t) => ({ value: t.id, label: `${t.text} (${t.rate}%)` })).find((o) => Number(o.value) === Number(lineForm.c_tax_id)) || null}
                            onChange={(opt) => setLineForm((p) => ({ ...p, c_tax_id: opt?.value || '' }))}
                            placeholder="Select Tax..."
                            menuPortalTarget={document.body}
                            menuPosition="fixed"
                          />
                        </div>
                      </div>

                      {/* Withholding Tax (PPh) Box */}
                      <div
                        className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-50/50 border-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              setLineForm((p) => ({
                                ...p,
                                is_withholding: !p.is_withholding,
                                withholding_rate: p.withholding_rate || 2,
                              }))
                            }
                            aria-label="Toggle Withholding Tax"
                            className={`w-5 h-5 rounded-md border flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                              lineForm.is_withholding
                                ? 'bg-gradient-to-br from-amber-500 to-orange-500 border-transparent text-white shadow-sm'
                                : isDark
                                ? 'bg-slate-900 border-slate-700 hover:border-amber-500/60'
                                : 'bg-white border-slate-300 hover:border-amber-400'
                            }`}
                          >
                            {lineForm.is_withholding && <Check className="w-3 h-3 stroke-[3]" />}
                          </button>
                          <div>
                            <div className={`text-xs font-mono font-bold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                              Apply Withholding Tax (PPh)
                            </div>
                            <div className="text-[10px] font-mono text-slate-400">
                              Deduct withholding tax percentage from line net amount
                            </div>
                          </div>
                        </div>

                        {lineForm.is_withholding && (
                          <div className="flex items-center gap-2 self-end sm:self-center">
                            <span className="text-[11px] font-mono text-slate-400">Rate (%):</span>
                            <input
                              type="number"
                              step="0.5"
                              min="0"
                              max="100"
                              value={lineForm.withholding_rate}
                              onChange={(e) => setLineForm((p) => ({ ...p, withholding_rate: e.target.value }))}
                              className={`${inputCls} w-24 text-right font-bold`}
                            />
                          </div>
                        )}
                      </div>

                      {/* Live Calculation Preview Strip */}
                      <div className={`grid grid-cols-1 ${lineForm.is_withholding ? 'sm:grid-cols-4' : 'sm:grid-cols-3'} gap-3`}>
                        <div className={`p-3 rounded-xl border font-mono ${isDark ? 'bg-slate-950/50 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                          <div className="text-[10px] uppercase text-slate-400">Line Net</div>
                          <div className="text-sm font-bold mt-0.5">{fmtMoney(netNum, curCode, curPrecision)}</div>
                        </div>
                        <div className={`p-3 rounded-xl border font-mono ${isDark ? 'bg-slate-950/50 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                          <div className="text-[10px] uppercase text-slate-400">Tax ({taxRate}%)</div>
                          <div className="text-sm font-bold mt-0.5">{fmtMoney(taxNum, curCode, curPrecision)}</div>
                        </div>
                        {lineForm.is_withholding && (
                          <div className={`p-3 rounded-xl border font-mono ${isDark ? 'bg-amber-950/30 border-amber-500/30' : 'bg-amber-50/70 border-amber-200'}`}>
                            <div className="text-[10px] uppercase text-amber-500">Withholding ({whtRate}%)</div>
                            <div className="text-sm font-bold text-amber-500 mt-0.5">-{fmtMoney(whtNum, curCode, curPrecision)}</div>
                          </div>
                        )}
                        <div className={`p-3 rounded-xl border font-mono ${isDark ? 'bg-emerald-950/30 border-emerald-500/30' : 'bg-emerald-50/70 border-emerald-200'}`}>
                          <div className="text-[10px] uppercase text-emerald-500">Line Total</div>
                          <div className="text-sm font-extrabold text-emerald-500 mt-0.5">{fmtMoney(totalNum, curCode, curPrecision)}</div>
                        </div>
                      </div>

                      {/* Description */}
                      <div>
                        <label className="block text-[11px] font-mono uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                          Description / Specification
                        </label>
                        <input
                          type="text"
                          value={lineForm.description}
                          onChange={(e) => setLineForm((p) => ({ ...p, description: e.target.value }))}
                          placeholder="Optional line remarks..."
                          className={inputCls}
                        />
                      </div>

                      {/* Footer Buttons */}
                      <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={closeLineForm}
                          className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={saving}
                          className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white text-xs font-mono font-bold shadow-sm cursor-pointer disabled:opacity-50"
                        >
                          {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <span>{isEditMode ? 'Update Line' : 'Add Line'}</span>
                        </button>
                      </div>
                    </div>
                  </form>
                );
              })()) : (
                <>
              {/* Lines Header Bar (matching /customer-shipment?tab=lines) */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 flex items-center justify-center">
                    <Layers className="w-4 h-4" />
                  </div>
                  <h3 className={`text-sm sm:text-base font-bold tracking-tight font-mono ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    Invoice Lines ({lines.length})
                  </h3>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={linesSearch}
                      onChange={(e) => {
                        setLinesSearch(e.target.value);
                        setLinesPage(1);
                      }}
                      placeholder="Search product code, name..."
                      className={`w-full h-[38px] pl-9 pr-7 rounded-xl text-xs font-mono border outline-none transition ${
                        isDark
                          ? 'bg-slate-950/70 border-slate-800 text-slate-200 placeholder:text-slate-500 focus:border-cyan-500/60'
                          : 'bg-slate-50 border-slate-200 text-slate-800 placeholder:text-slate-400 focus:border-indigo-500'
                      }`}
                    />
                    {linesSearch && (
                      <button
                        type="button"
                        onClick={() => setLinesSearch('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer"
                      >
                        ×
                      </button>
                    )}
                  </div>

                  {!isReadOnly && (
                    <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                      {selectedLineIds.length > 0 && (
                        <button
                          type="button"
                          onClick={handleDeleteSelectedLines}
                          className="h-[38px] px-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 text-xs font-mono font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete Selected ({selectedLineIds.length})</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={openImportModal}
                        className="h-[38px] px-3.5 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white text-xs font-mono font-bold inline-flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer flex-shrink-0"
                      >
                        <Truck className="w-3.5 h-3.5" />
                        <span>Import Shipment Lines</span>
                      </button>
                      <button
                        type="button"
                        onClick={openAddLineForm}
                        className={`h-[38px] px-3.5 rounded-xl border text-xs font-mono font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer flex-shrink-0 ${
                          isDark
                            ? 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 shadow-xs'
                        }`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Line</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Lines Table Card */}
              <div className={`rounded-2xl border overflow-hidden ${isDark ? 'border-slate-800 bg-slate-950/40' : 'border-slate-200 bg-white'}`}>
                {/* Mobile Line Cards (< md) */}
                <div className="md:hidden p-3 space-y-2.5">
                  {paginatedLines.length === 0 ? (
                    <div className="py-8 text-center text-xs font-mono text-slate-400">
                      No invoice lines found.
                    </div>
                  ) : (
                    paginatedLines.map((ln) => (
                      <div key={`mob-ln-${ln.c_invoiceline_id}`} className={`p-3 rounded-xl border space-y-2 text-xs font-mono ${isDark ? 'border-slate-800 bg-slate-900/60' : 'border-slate-200 bg-slate-50/70'}`}>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="text-[10px] text-slate-400">#{ln.line}</span>
                            <div className="font-bold">{ln.m_product_id > 0 ? ln.product_code : ln.charge_name}</div>
                            <div className="text-[10px] text-slate-400">{ln.m_product_id > 0 ? ln.product_name : ln.description}</div>
                            {ln.m_product_id > 0 && ln.description && (
                              <div className="text-[10px] text-slate-400 italic mt-0.5">{ln.description}</div>
                            )}
                          </div>
                          {!isReadOnly && (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => openEditLineForm(ln)}
                                title="Edit Line"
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
                                onClick={() => handleDeleteLine(ln.c_invoiceline_id)}
                                title="Delete Line"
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
                          <span>Qty: <strong>{formatNum(ln.qtyinvoiced || 0, ln.uom_precision ?? 0)} {ln.uom_name}</strong></span>
                          <span className="font-bold text-emerald-500">{Number(ln.linenetamt || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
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
                                setSelectedLineIds(
                                  filteredLines.length > 0 && selectedLineIds.length === filteredLines.length
                                    ? []
                                    : filteredLines.map((l) => l.c_invoiceline_id)
                                )
                              }
                              aria-label="Select all lines"
                              className={`w-5 h-5 mx-auto rounded-md border flex items-center justify-center transition-all cursor-pointer ${
                                filteredLines.length > 0 && selectedLineIds.length === filteredLines.length
                                  ? 'bg-gradient-to-br from-indigo-500 to-cyan-500 border-transparent text-white shadow-sm shadow-cyan-500/30'
                                  : isDark
                                  ? 'bg-slate-900 border-slate-700 hover:border-cyan-500/60'
                                  : 'bg-white border-slate-300 hover:border-indigo-400'
                              }`}
                            >
                              {filteredLines.length > 0 && selectedLineIds.length === filteredLines.length && (
                                <Check className="w-3 h-3 stroke-[3]" />
                              )}
                            </button>
                          </th>
                        )}
                        {!isReadOnly && <th className="px-3 py-3 text-center w-24">Action</th>}
                        <th className="px-4 py-3 text-center w-14">
                          <button type="button" onClick={() => handleSortLines('line')} className={`inline-flex items-center gap-1 cursor-pointer ${linesSortCol === 'line' ? 'text-cyan-500' : ''}`}>
                            Line <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                        <th className="px-4 py-3 text-left">
                          <button type="button" onClick={() => handleSortLines('product')} className={`inline-flex items-center gap-1 cursor-pointer ${linesSortCol === 'product' ? 'text-cyan-500' : ''}`}>
                            Product / Charge <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                        <th className="px-4 py-3 text-left">
                          <button type="button" onClick={() => handleSortLines('shipment')} className={`inline-flex items-center gap-1 cursor-pointer ${linesSortCol === 'shipment' ? 'text-cyan-500' : ''}`}>
                            Shipment <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                        <th className="px-4 py-3 text-right">
                          <button type="button" onClick={() => handleSortLines('qty')} className={`inline-flex items-center gap-1 cursor-pointer ${linesSortCol === 'qty' ? 'text-cyan-500' : ''}`}>
                            Qty <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                        <th className="px-4 py-3 text-center">
                          <button type="button" onClick={() => handleSortLines('uom')} className={`inline-flex items-center gap-1 cursor-pointer ${linesSortCol === 'uom' ? 'text-cyan-500' : ''}`}>
                            UOM <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                        <th className="px-4 py-3 text-right">
                          <button type="button" onClick={() => handleSortLines('price')} className={`inline-flex items-center gap-1 cursor-pointer ${linesSortCol === 'price' ? 'text-cyan-500' : ''}`}>
                            Unit Price ({invoice?.currency_code || 'IDR'}) <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                        <th className="px-4 py-3 text-right">
                          <button type="button" onClick={() => handleSortLines('total')} className={`inline-flex items-center gap-1 cursor-pointer ${linesSortCol === 'total' ? 'text-cyan-500' : ''}`}>
                            Line Total ({invoice?.currency_code || 'IDR'}) <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y ${isDark ? 'divide-slate-800/80' : 'divide-slate-100'}`}>
                      {paginatedLines.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="py-10 text-center text-slate-400">
                            No invoice lines yet. Import from Completed Customer Shipments or add a line manually.
                          </td>
                        </tr>
                      ) : (
                        paginatedLines.map((ln) => {
                          const checked = selectedLineIds.includes(ln.c_invoiceline_id);
                          return (
                            <tr key={ln.c_invoiceline_id} className={isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50/70'}>
                              {!isReadOnly && (
                                <td className="px-3 py-2.5 text-center">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSelectedLineIds((p) =>
                                        checked ? p.filter((x) => x !== ln.c_invoiceline_id) : [...p, ln.c_invoiceline_id]
                                      )
                                    }
                                    aria-label={`Select line ${ln.line}`}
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
                                      onClick={() => openEditLineForm(ln)}
                                      title="Edit Line"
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
                                      onClick={() => handleDeleteLine(ln.c_invoiceline_id)}
                                      title="Delete Line"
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
                              <td className="px-4 py-2.5 text-center text-slate-400">{ln.line}</td>
                              <td className="px-4 py-2.5">
                                <div className="font-bold">{ln.m_product_id > 0 ? ln.product_name : ln.charge_name}</div>
                                <div className="text-[10px] text-slate-400">{ln.m_product_id > 0 ? ln.product_code : ln.description}</div>
                                {ln.m_product_id > 0 && ln.description && (
                                  <div className="text-[10px] text-slate-400 italic mt-0.5 truncate max-w-xs" title={ln.description}>
                                    {ln.description}
                                  </div>
                                )}
                              </td>
                              <td className="px-4 py-2.5 text-cyan-400">{ln.shipment_docno || '-'}</td>
                              <td className="px-4 py-2.5 text-right font-bold whitespace-nowrap">
                                {!isReadOnly && inlineQtyLineId === ln.c_invoiceline_id ? (
                                  <input
                                    type="text"
                                    inputMode="decimal"
                                    autoFocus
                                    disabled={inlineQtySaving}
                                    value={inlineQtyVal}
                                    onChange={(e) => {
                                      if (/^[\d,]*\.?\d*$/.test(e.target.value)) setInlineQtyVal(e.target.value);
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleSaveInlineQty(ln);
                                      } else if (e.key === 'Escape') {
                                        setInlineQtyLineId(null);
                                      }
                                    }}
                                    onBlur={() => handleSaveInlineQty(ln)}
                                    className={`w-24 h-7 px-2 rounded-lg border text-xs text-right font-mono font-bold outline-none ${
                                      isDark
                                        ? 'bg-slate-950 border-cyan-500 text-white'
                                        : 'bg-white border-indigo-500 text-slate-900'
                                    }`}
                                  />
                                ) : !isReadOnly ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setInlineQtyLineId(ln.c_invoiceline_id);
                                      setInlineQtyVal(formatNum(ln.qtyinvoiced || 0, ln.uom_precision ?? 0));
                                    }}
                                    title="Click to edit quantity inline"
                                    className="px-1.5 py-0.5 rounded hover:bg-cyan-500/15 hover:text-cyan-400 border-b border-dashed border-slate-400/60 transition cursor-pointer"
                                  >
                                    {formatNum(ln.qtyinvoiced || 0, ln.uom_precision ?? 0)}
                                  </button>
                                ) : (
                                  formatNum(ln.qtyinvoiced || 0, ln.uom_precision ?? 0)
                                )}
                              </td>
                              <td className="px-4 py-2.5 text-center">{ln.uom_name}</td>
                              <td className="px-4 py-2.5 text-right whitespace-nowrap">
                                {!isReadOnly && inlinePriceLineId === ln.c_invoiceline_id ? (
                                  <input
                                    type="text"
                                    inputMode="decimal"
                                    autoFocus
                                    disabled={inlinePriceSaving}
                                    value={inlinePriceVal}
                                    onChange={(e) => {
                                      if (/^-?[\d,]*\.?\d*$/.test(e.target.value)) setInlinePriceVal(e.target.value);
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleSaveInlinePrice(ln);
                                      } else if (e.key === 'Escape') {
                                        setInlinePriceLineId(null);
                                      }
                                    }}
                                    onBlur={() => handleSaveInlinePrice(ln)}
                                    className={`w-28 h-7 px-2 rounded-lg border text-xs text-right font-mono font-bold outline-none ${
                                      isDark
                                        ? 'bg-slate-950 border-cyan-500 text-white'
                                        : 'bg-white border-indigo-500 text-slate-900'
                                    }`}
                                  />
                                ) : !isReadOnly ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setInlinePriceLineId(ln.c_invoiceline_id);
                                      setInlinePriceVal(formatNum(ln.priceactual || 0, curPrecision));
                                    }}
                                    title="Click to edit unit price inline"
                                    className="px-1.5 py-0.5 rounded hover:bg-cyan-500/15 hover:text-cyan-400 border-b border-dashed border-slate-400/60 transition cursor-pointer"
                                  >
                                    {formatNum(ln.priceactual || 0, curPrecision)}
                                  </button>
                                ) : (
                                  formatNum(ln.priceactual || 0, curPrecision)
                                )}
                              </td>
                              <td className="px-4 py-2.5 text-right font-bold">{formatNum(ln.linenetamt || 0, curPrecision)}</td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Bar (matching /ap-invoice & /customer-shipment) */}
                <div
                  className={`flex flex-col sm:flex-row items-center justify-between gap-3 px-5 py-3 border-t ${
                    isDark ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-white'
                  }`}
                >
                  <div className="flex items-center gap-4 text-xs font-mono text-slate-500 dark:text-slate-400">
                    <span>
                      Showing{' '}
                      <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>
                        {filteredLines.length === 0 ? 0 : (safeLinesPage - 1) * linesPerPage + 1}
                      </strong>{' '}
                      –{' '}
                      <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>
                        {Math.min(safeLinesPage * linesPerPage, filteredLines.length)}
                      </strong>{' '}
                      of <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>{filteredLines.length}</strong>
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span>Rows:</span>
                      <div className="w-20">
                        <Select
                          styles={customSelectStyles}
                          options={linesPerPageOptions}
                          value={linesPerPageOptions.find((o) => o.value === linesPerPage) || linesPerPageOptions[0]}
                          onChange={(opt) => {
                            if (opt) {
                              setLinesPerPage(opt.value);
                              setLinesPage(1);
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
                      disabled={safeLinesPage <= 1}
                      onClick={() => setLinesPage((p) => Math.max(1, p - 1))}
                      className={`w-7 h-7 flex items-center justify-center rounded-lg border text-xs disabled:opacity-40 cursor-pointer ${
                        isDark ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    {getLinesPageNumbers().map((num, idx) =>
                      num === '...' ? (
                        <span key={`le-${idx}`} className="px-1.5 text-xs text-slate-400">...</span>
                      ) : (
                        <button
                          key={num}
                          type="button"
                          onClick={() => setLinesPage(num)}
                          className={`min-w-[28px] h-7 px-2 rounded-lg text-xs font-mono font-semibold cursor-pointer ${
                            num === safeLinesPage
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
                      disabled={safeLinesPage >= linesTotalPages}
                      onClick={() => setLinesPage((p) => Math.min(linesTotalPages, p + 1))}
                      className={`w-7 h-7 flex items-center justify-center rounded-lg border text-xs disabled:opacity-40 cursor-pointer ${
                        isDark ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className={`px-5 py-4 border-t flex justify-end ${isDark ? 'border-slate-800 bg-slate-950/60' : 'border-slate-100 bg-slate-50/70'}`}>
                  <div className="w-72 space-y-1.5 text-xs font-mono">
                    <div className="flex justify-between text-slate-400">
                      <span>Sub Total</span>
                      <span>{fmtMoney(invoice?.totallines, invoice?.currency_code)}</span>
                    </div>
                    <div className="flex justify-between text-slate-400">
                      <span>Total Tax</span>
                      <span>{fmtMoney(invoice?.tax_total, invoice?.currency_code)}</span>
                    </div>
                    <div className="flex justify-between text-slate-400">
                      <span>Other Tax</span>
                      <span>{fmtMoney(invoice?.other_tax || 0, invoice?.currency_code)}</span>
                    </div>
                    <div className={`flex justify-between font-bold text-sm pt-1.5 border-t ${isDark ? 'border-slate-800 text-white' : 'border-slate-200 text-slate-900'}`}>
                      <span>Grand Total</span>
                      <span className="text-emerald-500">{fmtMoney(invoice?.grandtotal, invoice?.currency_code)}</span>
                    </div>
                  </div>
                </div>
              </div>
                </>
              )}
            </div>
          )}

          {activeTab === 'journals' && !isNew && (
            <PaymentJournalsTab
              paymentId={invoiceId}
              isDark={isDark}
              fetchJournals={apInvoiceApi.getJournals}
              onRepost={apInvoiceApi.repostInvoice}
            />
          )}

          {activeTab === 'attachments' && !isNew && (
            <div className="p-6 sm:p-8 space-y-4">
              <div className={`flex flex-col sm:flex-row items-center justify-between gap-3 p-4 rounded-xl border ${isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-white border-slate-200 shadow-xs'}`}>
                <div>
                  <h4 className={`text-xs font-mono font-bold uppercase tracking-wider ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                    Document Attachments ({attachments.length})
                  </h4>
                  <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                    Upload tax invoices, delivery receipts, or supporting documents (max {options?.module_config?.max_attachment_size_mb || 10}MB)
                  </p>
                </div>
                <label className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white text-xs font-mono font-bold shadow-md cursor-pointer transition">
                  {attUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                  <span>{attUploading ? 'Uploading...' : 'Upload File'}</span>
                  <input
                    type="file"
                    className="hidden"
                    disabled={attUploading}
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (!f) return;
                      const maxMB = options?.module_config?.max_attachment_size_mb || 10;
                      if (f.size > maxMB * 1024 * 1024) {
                        showToast(`File size exceeds the ${maxMB}MB limit.`, 'error');
                        return;
                      }
                      setAttUploading(true);
                      try {
                        await arInvoiceApi.uploadAttachment(invoiceId, f);
                        showToast('Attachment uploaded.');
                        await fetchDetail(true);
                      } catch (err) {
                        showToast(err?.response?.data?.message || 'Failed to upload attachment.', 'error');
                      } finally {
                        setAttUploading(false);
                      }
                    }}
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {attachments.length === 0 ? (
                  <div className={`col-span-full py-12 text-center font-mono text-xs border rounded-xl ${isDark ? 'border-slate-800 text-slate-500' : 'border-slate-200 text-slate-500'}`}>
                    <Paperclip className="w-8 h-8 mx-auto mb-2 opacity-30" />
                    <span>No attachments found for this AR Invoice.</span>
                  </div>
                ) : (
                  attachments.map((att, idx) => {
                    const fileName = att.name || 'Attachment';
                    const isPdf = fileName.toLowerCase().endsWith('.pdf');
                    const isImg = ['.jpg', '.jpeg', '.png', '.webp', '.gif'].some((ext) => fileName.toLowerCase().endsWith(ext));
                    return (
                      <div
                        key={`${fileName}-${idx}`}
                        className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 font-mono ${
                          isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
                              isPdf
                                ? 'bg-rose-500/10 text-rose-500'
                                : isImg
                                ? 'bg-cyan-500/10 text-cyan-400'
                                : 'bg-indigo-500/10 text-indigo-400'
                            }`}
                          >
                            {isPdf ? <FileText className="w-5 h-5" /> : isImg ? <ImageIcon className="w-5 h-5" /> : <File className="w-5 h-5" />}
                          </div>
                          <p className={`text-xs font-bold truncate ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                            {fileName}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {(isPdf || isImg) && (
                            <button
                              type="button"
                              title="Preview Attachment"
                              onClick={async () => {
                                setPreviewAtt({ name: fileName, url: null });
                                setPreviewAttLoading(true);
                                try {
                                  const blob = await arInvoiceApi.downloadAttachment(invoiceId, fileName);
                                  const url = URL.createObjectURL(blob);
                                  setPreviewAtt({ name: fileName, url });
                                } catch {
                                  setPreviewAtt(null);
                                  showToast('Failed to preview attachment.', 'error');
                                } finally {
                                  setPreviewAttLoading(false);
                                }
                              }}
                              className={`p-1.5 rounded-lg border cursor-pointer transition ${
                                isDark ? 'bg-slate-800 border-slate-700 text-cyan-400 hover:bg-slate-700' : 'bg-white border-slate-200 text-indigo-600 hover:bg-indigo-50'
                              }`}
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            title="Download Attachment"
                            onClick={async () => {
                              try {
                                const blob = await arInvoiceApi.downloadAttachment(invoiceId, fileName);
                                const url = URL.createObjectURL(blob);
                                const a = document.createElement('a');
                                a.href = url;
                                a.download = fileName;
                                document.body.appendChild(a);
                                a.click();
                                document.body.removeChild(a);
                                URL.revokeObjectURL(url);
                              } catch {
                                showToast('Failed to download attachment.', 'error');
                              }
                            }}
                            className={`p-1.5 rounded-lg border cursor-pointer transition ${
                              isDark ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Delete Attachment"
                            onClick={() =>
                              setConfirmModal({
                                isOpen: true,
                                title: 'Delete Attachment?',
                                message: `Are you sure you want to permanently delete "${fileName}"?`,
                                onConfirm: async () => {
                                  setConfirmLoading(true);
                                  try {
                                    await arInvoiceApi.deleteAttachment(invoiceId, fileName);
                                    setConfirmModal((p) => ({ ...p, isOpen: false }));
                                    showToast('Attachment deleted.');
                                    await fetchDetail(true);
                                  } catch {
                                    setConfirmModal((p) => ({ ...p, isOpen: false }));
                                    showToast('Failed to delete attachment.', 'error');
                                  } finally {
                                    setConfirmLoading(false);
                                  }
                                },
                              })
                            }
                            className="p-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 cursor-pointer transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {activeTab === 'chat' && !isNew && (
            <div className="p-4 sm:p-6">
              <OrderChatTab
                orderId={invoiceId}
                displayDocNo={invoice?.documentno || ''}
                isReadOnly={false}
                session={session}
                isDark={isDark}
                onChatCountChange={setChatCount}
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
            </div>
          )}

          {activeTab === 'audit' && !isNew && (
            <div className="p-4 sm:p-6">
              <ArInvoiceAuditLogsTab
                invoiceId={invoiceId}
                isDark={isDark}
                onTotalLogsChange={setAuditCount}
              />
            </div>
          )}
            </>
          )}
        </div>
      </div>

      {/* IMPORT SHIPMENT LINES MODAL (grouped accordion style matching /ap-invoice) */}
      <ImportShipmentLinesModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        isDark={isDark}
        invoiceId={invoiceId}
        defaultTaxId={form.c_tax_id}
        currencyCode={invoice?.currency_code || 'IDR'}
        currencyPrecision={curPrecision}
        onImported={(count) => {
          showToast(`Imported ${count} shipment line(s).`);
          fetchDetail(true);
        }}
      />

      {/* DOCUMENT ACTION MODAL (matching /customer-shipment & /ap-invoice) */}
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
                    <h3 className="text-xs font-bold">Document Action</h3>
                    <span className="text-[10px] text-slate-400">
                      Doc: {invoice?.documentno} • Status: {invoice?.status_label}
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
                        Are you sure you want to {act?.label?.toLowerCase()} AR Invoice{' '}
                        <strong>{invoice?.documentno}</strong>?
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

      {/* PRINT PREVIEW MODAL */}
      {printOpen &&
        createPortal(
          <div className="fixed inset-0 z-[99999] w-screen h-screen flex items-center justify-center p-2 sm:p-4 overflow-hidden">
            <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setPrintOpen(false)} />
            <div
              role="dialog"
              aria-modal="true"
              className={`relative z-10 w-full max-w-5xl h-[92vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden ${
                isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-800'
              }`}
            >
              <div className={`flex items-center justify-between px-5 py-3 border-b ${isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                <div className="flex items-center gap-2.5">
                  <div className={`p-2 rounded-xl ${isDark ? 'bg-cyan-500/10 text-cyan-400' : 'bg-cyan-50 text-cyan-600'}`}>
                    <FileText className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold tracking-wide uppercase">Print Preview</h3>
                      <span className={`px-2 py-0.5 rounded text-xs font-mono font-bold ${isDark ? 'bg-slate-800 text-cyan-300 border border-slate-700' : 'bg-slate-100 text-cyan-700 border border-slate-300'}`}>
                        {invoice?.documentno || 'Draft'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">AR Invoice • PDF Preview</p>
                  </div>
                </div>
                <button type="button" onClick={() => setPrintOpen(false)} className="p-1.5 rounded-xl border border-slate-700 text-slate-400 hover:text-white cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 w-full h-full relative bg-slate-950 flex items-center justify-center overflow-hidden">
                {printLoading ? (
                  <div className="flex flex-col items-center gap-3 text-slate-400">
                    <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
                    <p className="text-xs">Generating PDF preview...</p>
                  </div>
                ) : printPdfUrl ? (
                  <>
                    <PdfJsViewer
                      url={printPdfUrl}
                      fileName={`AR_Invoice_${invoice?.documentno || 'Draft'}.pdf`}
                      onPrint={() => printIframeRef.current?.contentWindow?.print()}
                      onDownload={() => printPdfDoc?.save(`AR_Invoice_${invoice?.documentno || 'Draft'}.pdf`)}
                    />
                    <iframe ref={printIframeRef} src={printPdfUrl} title="AR Invoice Print Frame" className="hidden" style={{ display: 'none' }} />
                  </>
                ) : null}
              </div>
            </div>
          </div>,
          document.body
        )}
      {/* ATTACHMENT PREVIEW MODAL */}
      {previewAtt &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-sm"
            onClick={() => {
              if (previewAtt.url) URL.revokeObjectURL(previewAtt.url);
              setPreviewAtt(null);
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-6xl h-[90vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden font-mono ${
                isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
              }`}
            >
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
                <span className="text-xs font-bold truncate">{previewAtt.name}</span>
                <button
                  type="button"
                  onClick={() => {
                    if (previewAtt.url) URL.revokeObjectURL(previewAtt.url);
                    setPreviewAtt(null);
                  }}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 min-h-0 flex items-center justify-center bg-slate-950/30">
                {previewAttLoading ? (
                  <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
                ) : previewAtt.name.toLowerCase().endsWith('.pdf') && previewAtt.url ? (
                  <div className="w-full h-full">
                    <PdfJsViewer url={previewAtt.url} fileName={previewAtt.name} />
                  </div>
                ) : previewAtt.url ? (
                  <img src={previewAtt.url} alt={previewAtt.name} className="max-h-[75vh] max-w-full object-contain rounded-lg" />
                ) : null}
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
    </ModuleLayout>
  );
}
