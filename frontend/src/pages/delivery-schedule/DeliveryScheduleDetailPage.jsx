import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import Select from 'react-select';
import { getCustomSelectStyles } from '../../components/ui/selectStyles';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { deliveryScheduleApi } from '../../api/deliverySchedule';
import { orderApi } from '../../api/order';
import { idempiereConfig } from '../../config/idempiere';
import { decryptDocumentId, encryptDocumentId } from '../../utils/crypto';
import ModuleLayout from '../../layouts/ModuleLayout';
import PageLoader from '../../components/ui/PageLoader';
import CustomDatePicker from '../../components/ui/CustomDatePicker';
import ConfirmDeleteModal from '../../components/common/ConfirmDeleteModal';
import PdfJsViewer from '../../components/common/PdfJsViewer';
import SalesOrderPrintModal from './components/SalesOrderPrintModal';
import SalesOrderImportLinesModal from './components/SalesOrderImportLinesModal';
import OrderChatTab from '../order/create-po/components/OrderChatTab';
import OrderChangeLogTab from '../order/create-po/components/OrderChangeLogTab';
import {
  ArrowLeft,
  Save,
  Settings,
  Trash2,
  Copy,
  Printer,
  CheckCircle2,
  RotateCcw,
  Ban,
  Plus,
  Search,
  Edit3,
  Upload,
  Paperclip,
  Download,
  Eye,
  X,
  FileText,
  File,
  Image as ImageIcon,
  Layers,
  MessageSquare,
  History,
  AlertCircle,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Lock,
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

const formatCurrency = (amount, code = 'IDR', precision = 2) => {
  const num = Number(amount || 0);
  const formatted = num.toLocaleString('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: precision,
  });
  return code === 'IDR' ? `Rp ${formatted}` : `${code} ${formatted}`;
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

export default function DeliveryScheduleDetailPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { session } = useAuth();
  const { isDark } = useTheme();

  const rawDocParam = searchParams.get('documentID') || searchParams.get('document_id') || 'new';
  const isNew = rawDocParam === 'new';
  const orderId = isNew ? null : Number(decryptDocumentId(rawDocParam));

  const clientId = session?.clientId || session?.client_id || 0;
  const sessionOrgId = session?.orgId || session?.org_id || 0;
  const roleId = session?.roleId || session?.role_id || 0;
  const userId = session?.user?.id || session?.user?.userId || session?.userId || 0;

  const [activeTab, setActiveTab] = useState(searchParams.get('tab') || 'header');
  const [tabLoading, setTabLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState(null);
  const [toast, setToast] = useState(null);

  const [options, setOptions] = useState(null);
  const [moduleConfig, setModuleConfig] = useState(null);
  const [warehouses, setWarehouses] = useState([]);
  const [customerLocations, setCustomerLocations] = useState([]);
  const [billLocations, setBillLocations] = useState([]);

  const [order, setOrder] = useState(null);
  const [form, setForm] = useState({
    org_id: sessionOrgId ? String(sessionOrgId) : '',
    warehouse_id: '',
    date_ordered: todayISO(),
    date_promised: todayISO(),
    c_bpartner_id: '',
    c_bpartner_location_id: '',
    bill_bpartner_id: '',
    bill_location_id: '',
    pricelist_id: '',
    c_doctypetarget_id: '1000074',
    c_tax_id: '',
    c_period_id: '',
    order_reference: '',
    description: '',
  });

  // Lines state
  const [lines, setLines] = useState([]);
  const [linesTotal, setLinesTotal] = useState(0);
  const [linesPage, setLinesPage] = useState(1);
  const [linesPerPage, setLinesPerPage] = useState(10);
  const [linesTotalPages, setLinesTotalPages] = useState(1);
  const [linesSearch, setLinesSearch] = useState('');
  const [linesLoading, setLinesLoading] = useState(false);

  // Line Modal state
  const [lineModalOpen, setLineModalOpen] = useState(false);
  const [editingLine, setEditingLine] = useState(null);
  const [lineSaving, setLineSaving] = useState(false);
  const [productQuery, setProductQuery] = useState('');
  const [productResults, setProductResults] = useState([]);
  const [productSearching, setProductSearching] = useState(false);
  const [lineForm, setLineForm] = useState({
    m_product_id: '',
    product_label: '',
    c_uom_id: '',
    uom_symbol: '',
    uom_precision: 0,
    price_precision: 2,
    qty: '1',
    price: '0',
    date_promised: '',
    description: '',
  });

  // Attachments state
  const [attachments, setAttachments] = useState([]);
  const [attLoading, setAttLoading] = useState(false);
  const [attUploading, setAttUploading] = useState(false);
  const [deleteAttTarget, setDeleteAttTarget] = useState(null);
  const [deletingAtt, setDeletingAtt] = useState(false);
  const [previewAtt, setPreviewAtt] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [alertModal, setAlertModal] = useState({ open: false, type: 'error', title: '', message: '' });
  const [confirmModal, setConfirmModal] = useState({
    open: false,
    title: '',
    message: '',
    confirmLabel: 'Confirm',
    tone: 'indigo',
    onConfirm: null,
  });

  const showAlertModal = (title, message, type = 'error') => {
    setAlertModal({ open: true, type, title, message });
  };

  const showConfirmModal = ({ title, message, confirmLabel = 'Confirm', tone = 'indigo', onConfirm }) => {
    setConfirmModal({ open: true, title, message, confirmLabel, tone, onConfirm });
  };

  // Discussion & Audit Logs counts/refresh keys
  const [chatCount, setChatCount] = useState(0);
  const [auditLogCount, setAuditLogCount] = useState(0);
  const [chatRefreshKey, setChatRefreshKey] = useState(0);
  const [logsRefreshKey, setLogsRefreshKey] = useState(0);

  // Modals & Delete States
  const [docActionOpen, setDocActionOpen] = useState(false);
  const [actionPendingConfirm, setActionPendingConfirm] = useState(null);
  const [printOpen, setPrintOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [selectedLineIds, setSelectedLineIds] = useState([]);
  const [deleteLineModalOpen, setDeleteLineModalOpen] = useState(false);
  const [deletingLines, setDeletingLines] = useState(false);
  const [deleteDocModalOpen, setDeleteDocModalOpen] = useState(false);
  const [deletingDoc, setDeletingDoc] = useState(false);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  const customSelectStyles = useMemo(() => getCustomSelectStyles(isDark), [isDark]);

  // Select options
  const orgOptions = useMemo(
    () => (options?.organizations || []).map((o) => ({ value: String(o.id), label: o.text })),
    [options]
  );
  const warehouseOptions = useMemo(
    () => warehouses.map((w) => ({ value: String(w.id), label: w.text })),
    [warehouses]
  );
  const docTypeOptions = useMemo(
    () => (options?.doc_types || []).map((d) => ({ value: String(d.id), label: d.text })),
    [options]
  );
  const customerOptions = useMemo(
    () => (options?.customers || []).map((c) => ({ value: String(c.id), label: c.text })),
    [options]
  );
  const customerLocationOptions = useMemo(
    () => customerLocations.map((l) => ({ value: String(l.id), label: l.text })),
    [customerLocations]
  );
  const billLocationOptions = useMemo(
    () => customerLocations.map((l) => ({ value: String(l.id), label: l.text })),
    [customerLocations]
  );
  const priceListOptions = useMemo(
    () => (options?.pricelists || []).map((p) => ({ value: String(p.id), label: p.text })),
    [options]
  );
  const periodOptions = useMemo(
    () => (options?.periods || []).map((p) => ({ value: String(p.id), label: p.text })),
    [options]
  );
  const taxOptions = useMemo(
    () => (options?.taxes || []).map((t) => ({ value: String(t.id), label: t.text })),
    [options]
  );

  // Load Master Options & Static Module Config (from /delivery-schedule/readiness JSON)
  useEffect(() => {
    deliveryScheduleApi
      .getModuleConfig()
      .then((res) => {
        const params = res?.data?.parameters;
        if (params) {
          setModuleConfig(params);
          if (params.default_page_limit) {
            setLinesPerPage(Number(params.default_page_limit));
          }
          if (isNew && params.default_target_doc_type_id) {
            setForm((prev) => ({
              ...prev,
              c_doctypetarget_id: String(params.default_target_doc_type_id),
            }));
          }
        }
      })
      .catch(() => {});

    deliveryScheduleApi
      .getMasterOptions({ client_id: clientId, role_id: roleId, org_id: sessionOrgId })
      .then((res) => {
        if (res?.success && res.data) {
          setOptions(res.data);
          setWarehouses(res.data.warehouses || []);
          if (isNew) {
            setForm((prev) => ({
              ...prev,
              org_id: prev.org_id || String(res.data.organizations?.[0]?.id || ''),
              warehouse_id: prev.warehouse_id || String(res.data.warehouses?.[0]?.id || ''),
              pricelist_id: prev.pricelist_id || String(res.data.pricelists?.[0]?.id || ''),
              c_period_id: prev.c_period_id || String(res.data.periods?.[0]?.id || ''),
            }));
          }
        }
      })
      .catch(() => {});
  }, [clientId, roleId, sessionOrgId, isNew]);

  // Load Order Detail
  const fetchDetail = useCallback(
    async (silent = false) => {
      if (isNew || !orderId) {
        setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      setError(null);
      try {
        const res = await deliveryScheduleApi.getDetail(orderId);
        if (res?.success && res.data) {
          const d = res.data;
          setOrder(d);
          setForm({
            org_id: d.ad_org_id ? String(d.ad_org_id) : '',
            warehouse_id: d.m_warehouse_id ? String(d.m_warehouse_id) : '',
            date_ordered: d.dateordered || todayISO(),
            date_promised: d.datepromised || todayISO(),
            c_bpartner_id: d.c_bpartner_id ? String(d.c_bpartner_id) : '',
            c_bpartner_location_id: d.c_bpartner_location_id ? String(d.c_bpartner_location_id) : '',
            bill_bpartner_id: d.bill_bpartner_id ? String(d.bill_bpartner_id) : '',
            bill_location_id: d.bill_location_id ? String(d.bill_location_id) : '',
            pricelist_id: d.m_pricelist_id ? String(d.m_pricelist_id) : '',
            c_doctypetarget_id: String(d.c_doctypetarget_id || 1000074),
            c_tax_id: d.c_tax_id ? String(d.c_tax_id) : '',
            c_period_id: d.c_period_id ? String(d.c_period_id) : '',
            order_reference: d.poreference || '',
            description: d.description || '',
          });
          if (d.ad_org_id) {
            deliveryScheduleApi
              .getWarehouses(d.ad_org_id)
              .then((wRes) => setWarehouses(wRes?.data || []))
              .catch(() => {});
          }
          if (d.c_bpartner_id) {
            deliveryScheduleApi
              .getBPartnerLocations(d.c_bpartner_id)
              .then((lRes) => {
                const locs = lRes?.data?.locations || [];
                setCustomerLocations(locs);
                setBillLocations(locs);
                const defaultLocId = locs[0]?.id ? String(locs[0].id) : '';
                setForm((prev) => ({
                  ...prev,
                  bill_bpartner_id: String(d.c_bpartner_id),
                  c_bpartner_location_id: prev.c_bpartner_location_id || defaultLocId,
                  bill_location_id: prev.bill_location_id || defaultLocId,
                }));
              })
              .catch(() => {});
          }
        }
      } catch (err) {
        setError(err?.response?.data?.message || 'Failed to load delivery schedule');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [isNew, orderId]
  );

  useEffect(() => {
    fetchDetail();
  }, [fetchDetail]);

  // Load Lines
  const fetchLines = useCallback(async () => {
    if (isNew || !orderId) return;
    setLinesLoading(true);
    try {
      const res = await deliveryScheduleApi.getLines(orderId, {
        q_lines: linesSearch || undefined,
        page: linesPage,
        per_page: linesPerPage,
      });
      if (res?.success && res.data) {
        setLines(res.data.data || []);
        setLinesTotal(res.data.total || 0);
        setLinesTotalPages(res.data.total_pages || 1);
      }
    } catch {
      // ignore
    } finally {
      setLinesLoading(false);
    }
  }, [isNew, orderId, linesSearch, linesPage, linesPerPage]);

  useEffect(() => {
    if (orderId) {
      fetchLines();
    }
  }, [orderId, fetchLines]);

  // Load Attachments
  const fetchAttachments = useCallback(async () => {
    if (isNew || !orderId) return;
    setAttLoading(true);
    try {
      const res = await deliveryScheduleApi.getAttachments(orderId);
      setAttachments(res?.data || []);
    } catch {
      setAttachments([]);
    } finally {
      setAttLoading(false);
    }
  }, [isNew, orderId]);

  const initialAttachmentsFetched = useRef(false);

  useEffect(() => {
    if (activeTab === 'attachments' && orderId && !initialAttachmentsFetched.current) {
      initialAttachmentsFetched.current = true;
      fetchAttachments();
    }
  }, [activeTab, orderId, fetchAttachments]);

  // Product Search inside Line Modal
  useEffect(() => {
    if (!lineModalOpen) return;
    const t = setTimeout(() => {
      setProductSearching(true);
      deliveryScheduleApi
        .getProducts({ client_id: clientId, q: productQuery, page: 1, per_page: 25 })
        .then((res) => setProductResults(res?.data || []))
        .catch(() => setProductResults([]))
        .finally(() => setProductSearching(false));
    }, 300);
    return () => clearTimeout(t);
  }, [lineModalOpen, productQuery, clientId]);

  const handleOrgChange = async (newOrgId) => {
    setForm((prev) => ({ ...prev, org_id: newOrgId, warehouse_id: '' }));
    if (newOrgId) {
      try {
        const res = await deliveryScheduleApi.getWarehouses(newOrgId);
        const list = res?.data || [];
        setWarehouses(list);
        if (list.length > 0) {
          setForm((prev) => ({ ...prev, warehouse_id: String(list[0].id) }));
        }
      } catch {
        setWarehouses([]);
      }
    } else {
      setWarehouses([]);
    }
  };

  const handleCustomerChange = async (bpId) => {
    setForm((prev) => ({
      ...prev,
      c_bpartner_id: bpId,
      bill_bpartner_id: bpId,
      c_bpartner_location_id: '',
      bill_location_id: '',
    }));
    if (!bpId) {
      setCustomerLocations([]);
      setBillLocations([]);
      return;
    }
    try {
      const res = await deliveryScheduleApi.getBPartnerLocations(bpId);
      const locs = res?.data?.locations || [];
      setCustomerLocations(locs);
      setBillLocations(locs);
      const firstLocId = locs[0]?.id ? String(locs[0].id) : '';
      setForm((prev) => ({
        ...prev,
        bill_bpartner_id: bpId,
        c_bpartner_location_id: firstLocId,
        bill_location_id: firstLocId,
        pricelist_id: res?.data?.m_pricelist_id ? String(res.data.m_pricelist_id) : prev.pricelist_id,
      }));
    } catch {
      setCustomerLocations([]);
      setBillLocations([]);
    }
  };

  const handleSaveHeader = async () => {
    if (
      !form.org_id ||
      !form.warehouse_id ||
      !form.c_bpartner_id ||
      !form.c_bpartner_location_id ||
      !form.bill_location_id ||
      !form.pricelist_id ||
      !form.date_promised
    ) {
      setError(
        'Please complete all required fields (Organization, Warehouse, Customer, Customer Location, Bill-To Location, Price List, Date Promised).'
      );
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload = {
        org_id: Number(form.org_id),
        warehouse_id: Number(form.warehouse_id),
        date_ordered: form.date_ordered,
        date_promised: form.date_promised,
        c_bpartner_id: Number(form.c_bpartner_id),
        c_bpartner_location_id: Number(form.c_bpartner_location_id),
        bill_bpartner_id: Number(form.c_bpartner_id),
        bill_location_id: Number(form.bill_location_id),
        pricelist_id: Number(form.pricelist_id),
        c_doctypetarget_id: Number(form.c_doctypetarget_id) || 1000074,
        c_tax_id: form.c_tax_id ? Number(form.c_tax_id) : 0,
        c_period_id: form.c_period_id ? Number(form.c_period_id) : 0,
        order_reference: form.order_reference,
        description: form.description,
      };

      if (isNew) {
        const res = await deliveryScheduleApi.create(payload, { client_id: clientId, user_id: userId });
        if (res?.success && res.data?.c_order_id) {
          showToast('Delivery Schedule created successfully.');
          const enc = encryptDocumentId(res.data.c_order_id);
          navigate(`/delivery-schedule?documentID=${encodeURIComponent(enc)}`, { replace: true });
        }
      } else {
        await deliveryScheduleApi.update(orderId, payload);
        showToast('Delivery Schedule updated successfully.');
        await fetchDetail();
      }
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to save delivery schedule');
    } finally {
      setSaving(false);
    }
  };

  const executeProcess = async (docAction) => {
    setProcessing(true);
    setError(null);
    try {
      await deliveryScheduleApi.process(orderId, docAction);
      setDocActionOpen(false);
      setActionPendingConfirm(null);
      showToast('Document processed successfully.');
      await fetchDetail();
    } catch (err) {
      setDocActionOpen(false);
      setActionPendingConfirm(null);
      showAlertModal('Process Failed', err?.response?.data?.message || 'Failed to process document.', 'error');
    } finally {
      setProcessing(false);
    }
  };

  const handleDeleteOrder = async () => {
    setDeletingDoc(true);
    try {
      await deliveryScheduleApi.remove(orderId);
      setDeleteDocModalOpen(false);
      navigate('/delivery-schedule');
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to delete delivery schedule');
      setDeletingDoc(false);
      setDeleteDocModalOpen(false);
    }
  };

  const executeCopyOrder = async () => {
    setProcessing(true);
    try {
      const res = await deliveryScheduleApi.copy(orderId, { client_id: clientId, user_id: userId });
      if (res?.success && res.data?.c_order_id) {
        const enc = encryptDocumentId(res.data.c_order_id);
        navigate(`/delivery-schedule?documentID=${encodeURIComponent(enc)}`);
      }
    } catch (err) {
      showAlertModal('Copy Failed', err?.response?.data?.message || 'Failed to copy delivery schedule.', 'error');
    } finally {
      setProcessing(false);
    }
  };

  const handleCopyOrder = () => {
    showConfirmModal({
      title: 'Copy Delivery Schedule?',
      message: 'Copy this Delivery Schedule and all of its lines into a new draft?',
      confirmLabel: 'Yes, Copy Order',
      tone: 'indigo',
      onConfirm: executeCopyOrder,
    });
  };

  // Line Modal Handlers
  const openAddLineModal = () => {
    const defaultPricePrec = order?.price_list_precision ?? 2;
    setEditingLine(null);
    setProductQuery('');
    setLineForm({
      m_product_id: '',
      product_label: '',
      c_uom_id: '',
      uom_symbol: '',
      uom_precision: 0,
      price_precision: defaultPricePrec,
      qty: formatNum(1, 0),
      price: formatNum(0, defaultPricePrec),
      date_promised: form.date_promised || todayISO(),
      description: '',
    });
    setLineModalOpen(true);
  };

  const openEditLineModal = (line) => {
    const uomPrec = line.uom_precision ?? 0;
    const pricePrec = order?.price_list_precision ?? 2;
    setEditingLine(line);
    setProductQuery(line.product_code || line.product_name || '');
    setLineForm({
      m_product_id: line.m_product_id,
      product_label: `${line.product_code ? `${line.product_code} - ` : ''}${line.product_name}`,
      c_uom_id: line.c_uom_id || '',
      uom_symbol: line.uom_name || '',
      uom_precision: uomPrec,
      price_precision: pricePrec,
      qty: formatNum(line.qty ?? 1, uomPrec),
      price: formatNum(line.priceactual ?? 0, pricePrec),
      date_promised: line.datepromised || '',
      description: line.description || '',
    });
    setLineModalOpen(true);
  };

  const handleSelectProduct = async (prod) => {
    if (!prod) {
      setLineForm((prev) => ({
        ...prev,
        m_product_id: '',
        product_label: '',
        c_uom_id: '',
        uom_symbol: '',
        uom_precision: 0,
      }));
      return;
    }
    const uomPrec = prod.uom_precision ?? 0;
    setLineForm((prev) => ({
      ...prev,
      m_product_id: prod.id,
      product_label: prod.text,
      c_uom_id: prod.c_uom_id || '',
      uom_symbol: prod.uom_symbol || '',
      uom_precision: uomPrec,
      qty: formatNum(parseFormattedNum(prev.qty), uomPrec),
    }));
    const plId = Number(form.pricelist_id || order?.m_pricelist_id || 0);
    if (plId > 0) {
      try {
        const pRes = await deliveryScheduleApi.getProductPrice(prod.id, plId);
        if (pRes?.success && pRes.data) {
          const nextPricePrec = pRes.data.price_precision ?? order?.price_list_precision ?? 2;
          setLineForm((prev) => ({
            ...prev,
            price_precision: nextPricePrec,
            price: formatNum(pRes.data.price ?? 0, nextPricePrec),
          }));
        }
      } catch {
        // ignore
      }
    }
  };

  const handleCloseLineForm = async () => {
    setLineModalOpen(false);
    setEditingLine(null);
    if (isNew || !orderId) return;
    setTabLoading(true);
    const startTime = Date.now();
    try {
      await fetchLines();
    } finally {
      const elapsed = Date.now() - startTime;
      setTimeout(() => setTabLoading(false), Math.max(0, 300 - elapsed));
    }
  };

  const handleSaveLine = async (e) => {
    e.preventDefault();
    if (!lineForm.m_product_id) {
      showAlertModal('Product Required', 'Please select a product before saving the line.', 'warning');
      return;
    }
    setLineSaving(true);
    try {
      const payload = {
        m_product_id: Number(lineForm.m_product_id),
        qty: parseFormattedNum(lineForm.qty),
        price: parseFormattedNum(lineForm.price),
        description: lineForm.description || '',
        date_promised: lineForm.date_promised || '',
        c_uom_id: lineForm.c_uom_id ? Number(lineForm.c_uom_id) : 0,
      };
      if (editingLine) {
        await deliveryScheduleApi.updateLine(orderId, editingLine.c_orderline_id, payload);
        showToast('Order line updated successfully.');
      } else {
        await deliveryScheduleApi.createLine(orderId, payload);
        showToast('Order line added successfully.');
      }
      setLineModalOpen(false);
      await Promise.all([fetchLines(), fetchDetail(true)]);
    } catch (err) {
      showAlertModal(
        'Save Line Failed',
        err?.response?.data?.message || 'Failed to save order line.',
        'error'
      );
    } finally {
      setLineSaving(false);
    }
  };

  const handleConfirmDeleteLines = async () => {
    if (selectedLineIds.length === 0) return;
    setDeletingLines(true);
    try {
      await Promise.all(selectedLineIds.map((id) => deliveryScheduleApi.deleteLine(orderId, id)));
      const count = selectedLineIds.length;
      setSelectedLineIds([]);
      setDeleteLineModalOpen(false);
      setLineModalOpen(false);
      showToast(count === 1 ? 'Order line deleted.' : `${count} order lines deleted.`);
      await Promise.all([fetchLines(), fetchDetail()]);
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to delete order line(s)');
      setDeleteLineModalOpen(false);
    } finally {
      setDeletingLines(false);
    }
  };

  // Attachment Handlers
  const handleUploadAttachment = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Client-side security pre-check (double extensions & forbidden executable/script types)
    const lowerName = (file.name || '').toLowerCase();
    const parts = lowerName.split('.');
    const forbiddenExts = new Set([
      'php', 'php3', 'php4', 'php5', 'phtml', 'phar', 'jsp', 'jspx', 'asp', 'aspx',
      'cgi', 'pl', 'py', 'rb', 'sh', 'bash', 'exe', 'dll', 'bat', 'cmd', 'msi',
      'ps1', 'vbs', 'jar', 'war', 'html', 'htm', 'svg', 'js', 'mjs', 'hta', 'scr',
    ]);
    const allowedExts = new Set([
      'pdf', 'jpg', 'jpeg', 'png', 'webp', 'gif', 'xlsx', 'xls', 'csv', 'doc', 'docx', 'txt',
    ]);
    const hasForbiddenExt = parts.slice(1).some((p) => forbiddenExts.has(p));
    const finalExt = parts.length > 1 ? parts[parts.length - 1] : '';
    if (parts.length < 2 || hasForbiddenExt || !allowedExts.has(finalExt)) {
      showAlertModal(
        'Security Check Failed',
        `File "${file.name}" is blocked for security reasons. Only PDF, Images (JPG, PNG, WEBP, GIF), Office (XLS, XLSX, DOC, DOCX, CSV), and TXT files without double extensions are permitted.`,
        'error'
      );
      e.target.value = '';
      return;
    }

    const maxMB = moduleConfig?.max_attachment_size_mb || 10;
    if (file.size > maxMB * 1024 * 1024) {
      showAlertModal(
        'File Too Large',
        `File "${file.name}" (${(file.size / (1024 * 1024)).toFixed(2)} MB) exceeds the maximum allowed size of ${maxMB} MB configured in System Configs.`,
        'warning'
      );
      e.target.value = '';
      return;
    }
    setAttUploading(true);
    try {
      await deliveryScheduleApi.uploadAttachment(orderId, file);
      showToast('Attachment uploaded.');
      await fetchAttachments();
    } catch (err) {
      showAlertModal(
        'Upload Failed',
        err?.response?.data?.message || 'Failed to upload attachment.',
        'error'
      );
    } finally {
      setAttUploading(false);
      e.target.value = '';
    }
  };

  const handleDownloadAttachment = async (name) => {
    try {
      const blob = await deliveryScheduleApi.downloadAttachmentBlob(orderId, name);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.click();
      setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    } catch {
      showAlertModal('Download Failed', `Unable to download "${name}".`, 'error');
    }
  };

  const handlePreviewAttachment = async (fileName) => {
    setPreviewLoading(true);
    setPreviewAtt({ name: fileName, url: null });
    try {
      const blob = await deliveryScheduleApi.downloadAttachmentBlob(orderId, fileName);
      const url = window.URL.createObjectURL(blob);
      setPreviewAtt({ name: fileName, url });
    } catch {
      setPreviewAtt(null);
      showAlertModal('Preview Failed', `Unable to load preview for "${fileName}".`, 'error');
    } finally {
      setPreviewLoading(false);
    }
  };

  const closePreviewAttachment = () => {
    if (previewAtt?.url) window.URL.revokeObjectURL(previewAtt.url);
    setPreviewAtt(null);
  };

  const handleConfirmDeleteAttachment = async () => {
    if (!deleteAttTarget) return;
    setDeletingAtt(true);
    try {
      await deliveryScheduleApi.deleteAttachment(orderId, deleteAttTarget);
      setDeleteAttTarget(null);
      showToast('Attachment deleted.');
      await fetchAttachments();
    } catch (err) {
      setDeleteAttTarget(null);
      showAlertModal(
        'Delete Failed',
        err?.response?.data?.message || 'Failed to delete attachment.',
        'error'
      );
    } finally {
      setDeletingAtt(false);
    }
  };

  const isReadOnly = !isNew && order?.is_read_only;
  const canEditLines = !isNew && order?.is_line_editable;
  const isDraft = !isNew && order?.docstatus === 'DR';

  const availableActions = useMemo(() => {
    if (!order) return [];
    const list = [];
    if (order.docstatus === 'DR' || order.docstatus === 'IP') {
      list.push({
        code: 'CO',
        label: 'Complete',
        desc: 'Complete and finalize this Delivery Schedule',
        icon: CheckCircle2,
        color: 'text-emerald-500',
        confirm: 'Are you sure you want to complete this Delivery Schedule?',
      });
      list.push({
        code: 'VO',
        label: 'Void',
        desc: 'Void this Delivery Schedule permanently',
        icon: Ban,
        color: 'text-rose-500',
        confirm: 'Are you sure you want to void this Delivery Schedule? This action cannot be undone.',
      });
    }
    if (order.docstatus === 'CO' && moduleConfig?.allow_reactivate_completed !== false) {
      list.push({
        code: 'RE',
        label: 'Re-Active',
        desc: 'Re-activate this completed Delivery Schedule for editing',
        icon: RotateCcw,
        color: 'text-amber-500',
        confirm: 'Are you sure you want to re-activate this Delivery Schedule?',
      });
    }
    return list;
  }, [order, moduleConfig]);

  const handleTabChange = async (newTab) => {
    setActiveTab(newTab);
    setLineModalOpen(false);
    setEditingLine(null);
    const next = new URLSearchParams(searchParams);
    next.set('tab', newTab);
    setSearchParams(next, { replace: true });

    if (isNew || !orderId) return;

    setTabLoading(true);
    const startTime = Date.now();
    try {
      if (newTab === 'header') {
        await fetchDetail(true);
      } else if (newTab === 'lines') {
        await fetchLines();
      } else if (newTab === 'attachments') {
        initialAttachmentsFetched.current = true;
        await fetchAttachments();
      } else if (newTab === 'chat') {
        setChatRefreshKey((k) => k + 1);
      } else if (newTab === 'changelogs') {
        setLogsRefreshKey((k) => k + 1);
      }
    } finally {
      const elapsed = Date.now() - startTime;
      setTimeout(() => setTabLoading(false), Math.max(0, 300 - elapsed));
    }
  };

  const tabs = [
    { id: 'header', label: 'Header Details', icon: FileText, disabled: false },
    { id: 'lines', label: 'Order Lines', icon: Layers, count: linesTotal, disabled: isNew },
    { id: 'attachments', label: 'Attachments', icon: Paperclip, count: attachments.length, disabled: isNew },
    { id: 'chat', label: 'Discussion', icon: MessageSquare, count: chatCount, disabled: isNew },
    { id: 'changelogs', label: 'Audit Logs', icon: History, count: auditLogCount, disabled: isNew },
  ];

  // Shared form row classes (matching ApPaymentDetailPage)
  const rowCls = 'grid grid-cols-1 sm:grid-cols-3 sm:items-center gap-2 sm:gap-4';
  const rowLabelCls = `text-xs font-mono font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`;
  const inputCls = `w-full h-[38px] px-3.5 text-xs font-mono border rounded-lg outline-none transition-colors ${
    isDark
      ? 'bg-slate-950/70 border-slate-800 text-slate-200 placeholder:text-slate-500 focus:border-cyan-500/60 disabled:cursor-not-allowed disabled:opacity-70'
      : 'bg-white border-slate-200 text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed'
  }`;
  const readonlyInputCls = `w-full h-[38px] px-3.5 text-xs font-mono border rounded-lg cursor-default ${
    isDark
      ? 'bg-slate-950/70 border-slate-800 text-slate-400'
      : 'bg-slate-50 border-slate-200 text-slate-500'
  }`;

  return (
    <ModuleLayout title={isNew ? 'New Delivery Schedule' : `Delivery Schedule ${order?.documentno || ''}`}>
      <div className="max-w-[1600px] mx-auto space-y-5">
        {loading ? (
          <div className="py-20">
            <PageLoader message="Loading Delivery Schedule..." />
          </div>
        ) : (
          <>
            {/* Top Action Bar (matching ApPaymentDetailPage) */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => navigate('/delivery-schedule')}
                  className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                    isDark
                      ? 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 shadow-sm'
                  }`}
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h1
                      className={`text-lg sm:text-xl font-extrabold font-mono tracking-tight ${
                        isDark ? 'text-white' : 'text-slate-900'
                      }`}
                    >
                      {isNew ? 'New Delivery Schedule' : order?.documentno || `#${orderId}`}
                    </h1>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold border ${getStatusBadge(
                        isNew ? 'DR' : order?.docstatus,
                        isDark
                      )}`}
                    >
                      {isNew ? 'Drafted' : order?.status_label || order?.docstatus}
                    </span>
                  </div>
                  {!isNew && order && (
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                      {order.customer_name} &bull; Grand Total:{' '}
                      <strong className={isDark ? 'text-cyan-400' : 'text-blue-600'}>
                        {formatCurrency(order.grandtotal, order.currency_code, order.price_list_precision)}
                      </strong>
                    </p>
                  )}
                </div>
              </div>

              {/* Icon Action Buttons */}
              <div className="flex items-center gap-2 self-start sm:self-center">
                {!isReadOnly && (
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    type="button"
                    onClick={handleSaveHeader}
                    disabled={saving || processing}
                    title={isNew ? 'Create Delivery Schedule' : 'Save Changes'}
                    aria-label={isNew ? 'Create Delivery Schedule' : 'Save Changes'}
                    className="p-2.5 rounded-xl text-white bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 shadow-md shadow-indigo-500/20 transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center"
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  </motion.button>
                )}

                {orderId && availableActions.length > 0 && (
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    type="button"
                    onClick={() => setDocActionOpen(true)}
                    disabled={saving || processing}
                    title="Document Action"
                    aria-label="Document Action"
                    className={`p-2.5 rounded-xl border transition-all cursor-pointer shadow-sm flex items-center justify-center ${
                      isDark
                        ? 'bg-slate-900 border-slate-800 text-slate-300 hover:text-cyan-400 hover:bg-slate-800'
                        : 'bg-white border-slate-200 text-slate-700 hover:text-cyan-600 hover:bg-slate-50'
                    }`}
                  >
                    {processing ? (
                      <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
                    ) : (
                      <Settings className="w-4 h-4" />
                    )}
                  </motion.button>
                )}

                {orderId && (
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    type="button"
                    onClick={handleCopyOrder}
                    disabled={saving || processing}
                    title="Copy Delivery Schedule"
                    aria-label="Copy Delivery Schedule"
                    className={`p-2.5 rounded-xl border transition-all cursor-pointer shadow-sm flex items-center justify-center ${
                      isDark
                        ? 'bg-slate-900 border-slate-800 text-slate-300 hover:text-cyan-400 hover:bg-slate-800'
                        : 'bg-white border-slate-200 text-slate-700 hover:text-cyan-600 hover:bg-slate-50'
                    }`}
                  >
                    <Copy className="w-4 h-4" />
                  </motion.button>
                )}

                {orderId && (
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    type="button"
                    onClick={() => setPrintOpen(true)}
                    disabled={saving || processing}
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

                {orderId && isDraft && (
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    type="button"
                    onClick={() => setDeleteDocModalOpen(true)}
                    disabled={saving || processing || deletingDoc}
                    title="Delete Delivery Schedule"
                    aria-label="Delete Delivery Schedule"
                    className="p-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 transition-all cursor-pointer shadow-sm flex items-center justify-center"
                  >
                    {deletingDoc ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                  </motion.button>
                )}
              </div>
            </div>

            {toast && (
              <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-mono">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{toast.msg}</span>
              </div>
            )}

            {error && (
              <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-mono">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Unified Tabbed Card (matching ApPaymentDetailPage) */}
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
                        disabled={tab.disabled}
                        onClick={() => handleTabChange(tab.id)}
                        title={tab.label}
                        className={`whitespace-nowrap py-3.5 px-1 border-b-2 text-xs font-mono font-semibold flex items-center gap-1.5 sm:gap-2 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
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

              {/* TAB LOADING OVERLAY */}
              {tabLoading ? (
                <div className="py-16">
                  <PageLoader
                    message={
                      activeTab === 'lines'
                        ? 'Refreshing Order Lines...'
                        : activeTab === 'attachments'
                        ? 'Refreshing Attachments...'
                        : activeTab === 'chat'
                        ? 'Loading Discussion...'
                        : activeTab === 'changelogs'
                        ? 'Loading Audit Logs...'
                        : 'Refreshing Header Details...'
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
                              value={order?.client_name || options?.client_name || ''}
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
                                value={order?.documentno || '** Auto Generated **'}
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
                          </label>
                          <div className="col-span-1 sm:col-span-2">
                            <Select
                              styles={customSelectStyles}
                              menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                              menuPosition="fixed"
                              isDisabled={isReadOnly}
                              options={docTypeOptions}
                              value={docTypeOptions.find((o) => o.value === form.c_doctypetarget_id) || null}
                              onChange={(opt) =>
                                setForm((p) => ({ ...p, c_doctypetarget_id: opt?.value || '1000074' }))
                              }
                              placeholder="Select Document Type..."
                            />
                          </div>
                        </div>

                        {/* Customer */}
                        <div className={rowCls}>
                          <label className={rowLabelCls}>
                            Customer <span className="text-rose-500 ml-0.5">*</span>
                          </label>
                          <div className="col-span-1 sm:col-span-2">
                            <Select
                              styles={customSelectStyles}
                              menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                              menuPosition="fixed"
                              isDisabled={isReadOnly}
                              options={customerOptions}
                              value={customerOptions.find((o) => o.value === form.c_bpartner_id) || null}
                              onChange={(opt) => handleCustomerChange(opt?.value || '')}
                              placeholder="Select Customer..."
                            />
                          </div>
                        </div>

                        {/* Customer Location */}
                        <div className={rowCls}>
                          <label className={rowLabelCls}>
                            Customer Location <span className="text-rose-500 ml-0.5">*</span>
                          </label>
                          <div className="col-span-1 sm:col-span-2">
                            <Select
                              styles={customSelectStyles}
                              menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                              menuPosition="fixed"
                              isDisabled={isReadOnly || !form.c_bpartner_id}
                              options={customerLocationOptions}
                              value={
                                customerLocationOptions.find(
                                  (o) => o.value === form.c_bpartner_location_id
                                ) || null
                              }
                              onChange={(opt) =>
                                setForm((p) => ({ ...p, c_bpartner_location_id: opt?.value || '' }))
                              }
                              placeholder="Select Customer Location..."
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
                              placeholder="Sales order notes or remarks..."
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
                            {!isNew && <Lock className="w-3 h-3 inline ml-1 text-slate-400" />}
                          </label>
                          <div className="col-span-1 sm:col-span-2">
                            <Select
                              styles={customSelectStyles}
                              menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                              menuPosition="fixed"
                              isDisabled={!isNew || isReadOnly}
                              options={orgOptions}
                              value={orgOptions.find((o) => o.value === form.org_id) || null}
                              onChange={(opt) => handleOrgChange(opt?.value || '')}
                              placeholder="Select Organization..."
                            />
                          </div>
                        </div>

                        {/* Warehouse */}
                        <div className={rowCls}>
                          <label className={rowLabelCls}>
                            Warehouse <span className="text-rose-500 ml-0.5">*</span>
                          </label>
                          <div className="col-span-1 sm:col-span-2">
                            <Select
                              styles={customSelectStyles}
                              menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                              menuPosition="fixed"
                              isDisabled={isReadOnly}
                              options={warehouseOptions}
                              value={warehouseOptions.find((o) => o.value === form.warehouse_id) || null}
                              onChange={(opt) => setForm((p) => ({ ...p, warehouse_id: opt?.value || '' }))}
                              placeholder="Select Warehouse..."
                            />
                          </div>
                        </div>

                        {/* Date Ordered */}
                        <div className={rowCls}>
                          <label className={rowLabelCls}>
                            Date Ordered <span className="text-rose-500 ml-0.5">*</span>
                          </label>
                          <div className="col-span-1 sm:col-span-2">
                            <CustomDatePicker
                              value={form.date_ordered}
                              disabled={isReadOnly}
                              isDark={isDark}
                              onChange={(val) => setForm((p) => ({ ...p, date_ordered: val }))}
                            />
                          </div>
                        </div>

                        {/* Date Promised */}
                        <div className={rowCls}>
                          <label className={rowLabelCls}>
                            Date Promised <span className="text-rose-500 ml-0.5">*</span>
                          </label>
                          <div className="col-span-1 sm:col-span-2">
                            <CustomDatePicker
                              value={form.date_promised}
                              disabled={isReadOnly}
                              isDark={isDark}
                              onChange={(val) => setForm((p) => ({ ...p, date_promised: val }))}
                            />
                          </div>
                        </div>

                        {/* Sales Price List */}
                        <div className={rowCls}>
                          <label className={rowLabelCls}>
                            Sales Price List <span className="text-rose-500 ml-0.5">*</span>
                          </label>
                          <div className="col-span-1 sm:col-span-2">
                            <Select
                              styles={customSelectStyles}
                              menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                              menuPosition="fixed"
                              isDisabled={isReadOnly}
                              options={priceListOptions}
                              value={priceListOptions.find((o) => o.value === form.pricelist_id) || null}
                              onChange={(opt) => setForm((p) => ({ ...p, pricelist_id: opt?.value || '' }))}
                              placeholder="Select Price List..."
                            />
                          </div>
                        </div>

                        {/* Period */}
                        <div className={rowCls}>
                          <label className={rowLabelCls}>Period</label>
                          <div className="col-span-1 sm:col-span-2">
                            <Select
                              styles={customSelectStyles}
                              menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                              menuPosition="fixed"
                              isClearable
                              isDisabled={isReadOnly}
                              options={periodOptions}
                              value={periodOptions.find((o) => o.value === form.c_period_id) || null}
                              onChange={(opt) => setForm((p) => ({ ...p, c_period_id: opt?.value || '' }))}
                              placeholder="Select Period..."
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Section 2: Billing & Reference */}
                  <div>
                    <h3
                      className={`text-sm font-bold uppercase tracking-wider font-mono flex items-center mb-2.5 ${
                        isDark ? 'text-slate-200' : 'text-slate-800'
                      }`}
                    >
                      <span className="w-1 h-5 bg-indigo-500 rounded mr-3 inline-block" />
                      Billing &amp; Reference
                    </h3>
                    <div
                      className={`grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3.5 p-5 rounded-xl border shadow-sm ${
                        isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'
                      }`}
                    >
                      {/* Left Column */}
                      <div className="space-y-2.5">
                        <div className={rowCls}>
                          <label className={rowLabelCls}>
                            Bill-To Customer <Lock className="w-3 h-3 inline ml-1 text-slate-400" />
                          </label>
                          <div className="col-span-1 sm:col-span-2">
                            <input
                              type="text"
                              readOnly
                              value={
                                customerOptions.find((o) => o.value === form.c_bpartner_id)?.label ||
                                order?.customer_name ||
                                ''
                              }
                              placeholder="Synced with Customer..."
                              className={readonlyInputCls}
                            />
                          </div>
                        </div>

                        <div className={rowCls}>
                          <label className={rowLabelCls}>
                            Bill-To Location <span className="text-rose-500 ml-0.5">*</span>
                          </label>
                          <div className="col-span-1 sm:col-span-2">
                            <Select
                              styles={customSelectStyles}
                              menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                              menuPosition="fixed"
                              isDisabled={isReadOnly || !form.c_bpartner_id}
                              options={billLocationOptions}
                              value={
                                billLocationOptions.find((o) => o.value === form.bill_location_id) || null
                              }
                              onChange={(opt) =>
                                setForm((p) => ({ ...p, bill_location_id: opt?.value || '' }))
                              }
                              placeholder="Select Bill-To Location..."
                            />
                          </div>
                        </div>
                      </div>

                      {/* Right Column */}
                      <div className="space-y-2.5">
                        <div className={rowCls}>
                          <label className={rowLabelCls}>Tax</label>
                          <div className="col-span-1 sm:col-span-2">
                            <Select
                              styles={customSelectStyles}
                              menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                              menuPosition="fixed"
                              isClearable
                              isDisabled={isReadOnly}
                              options={taxOptions}
                              value={taxOptions.find((o) => o.value === form.c_tax_id) || null}
                              onChange={(opt) => setForm((p) => ({ ...p, c_tax_id: opt?.value || '' }))}
                              placeholder="Default Tax..."
                            />
                          </div>
                        </div>

                        <div className={rowCls}>
                          <label className={rowLabelCls}>Order Reference</label>
                          <div className="col-span-1 sm:col-span-2">
                            <input
                              type="text"
                              disabled={isReadOnly}
                              value={form.order_reference}
                              onChange={(e) => setForm((p) => ({ ...p, order_reference: e.target.value }))}
                              placeholder="Customer PO reference..."
                              className={inputCls}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Section 3: Amount Summary */}
                  {(() => {
                    const totalLines = Number(order?.totallines || 0);
                    const grandTotal = Number(order?.grandtotal || 0);
                    const totalTax = Math.max(0, grandTotal - totalLines);
                    const totalOtherTax = Number(order?.withholding_amount || 0);
                    const grandTotalNet = grandTotal - totalOtherTax;
                    const curCode = order?.currency_code || 'IDR';
                    const prec = order?.price_list_precision ?? 2;

                    return (
                      <div>
                        <h3
                          className={`text-sm font-bold uppercase tracking-wider font-mono flex items-center mb-2.5 ${
                            isDark ? 'text-slate-200' : 'text-slate-800'
                          }`}
                        >
                          <span className="w-1 h-5 bg-emerald-500 rounded mr-3 inline-block" />
                          Amount Summary
                        </h3>
                        <div
                          className={`grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3.5 p-5 rounded-xl border shadow-sm ${
                            isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'
                          }`}
                        >
                          {/* Left Column */}
                          <div className="space-y-2.5">
                            <div className={rowCls}>
                              <label className={rowLabelCls}>Total Amount</label>
                              <div className="col-span-1 sm:col-span-2">
                                <input
                                  type="text"
                                  readOnly
                                  value={formatCurrency(totalLines, curCode, prec)}
                                  className={`${readonlyInputCls} text-right font-semibold`}
                                />
                              </div>
                            </div>

                            <div className={rowCls}>
                              <label className={rowLabelCls}>Total Tax Amount</label>
                              <div className="col-span-1 sm:col-span-2">
                                <input
                                  type="text"
                                  readOnly
                                  value={formatCurrency(totalTax, curCode, prec)}
                                  className={`${readonlyInputCls} text-right font-semibold`}
                                />
                              </div>
                            </div>

                            <div className={rowCls}>
                              <label className={rowLabelCls}>Total Other Tax</label>
                              <div className="col-span-1 sm:col-span-2">
                                <input
                                  type="text"
                                  readOnly
                                  value={formatCurrency(totalOtherTax, curCode, prec)}
                                  className={`${readonlyInputCls} text-right font-semibold`}
                                />
                              </div>
                            </div>
                          </div>

                          {/* Right Column */}
                          <div className="space-y-2.5">
                            <div className={rowCls}>
                              <label className={rowLabelCls}>Grand Total</label>
                              <div className="col-span-1 sm:col-span-2">
                                <input
                                  type="text"
                                  readOnly
                                  value={formatCurrency(grandTotal, curCode, prec)}
                                  className={`w-full h-[38px] px-3.5 text-xs font-mono font-bold text-right border rounded-lg cursor-default ${
                                    isDark
                                      ? 'bg-slate-950/70 border-slate-700 text-cyan-400'
                                      : 'bg-slate-50 border-slate-200 text-blue-600'
                                  }`}
                                />
                              </div>
                            </div>

                            <div className={rowCls}>
                              <label className={rowLabelCls}>Grand Total Net</label>
                              <div className="col-span-1 sm:col-span-2">
                                <input
                                  type="text"
                                  readOnly
                                  value={formatCurrency(grandTotalNet, curCode, prec)}
                                  className={`w-full h-[38px] px-3.5 text-xs font-mono font-bold text-right border rounded-lg cursor-default ${
                                    isDark
                                      ? 'bg-emerald-950/30 border-emerald-500/30 text-emerald-400'
                                      : 'bg-emerald-50/70 border-emerald-200 text-emerald-700'
                                  }`}
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* TAB: ORDER LINES */}
              {activeTab === 'lines' && !isNew && (
                <div className="p-6 sm:p-8 space-y-5 w-full">
                  {lineModalOpen ? (
                    <form onSubmit={handleSaveLine} className="space-y-5">
                      {/* Top Header Card (matching /ap-payment & /ap-invoice inline line form) */}
                      <div
                        className={`p-4 sm:p-5 rounded-2xl border flex items-center gap-3.5 ${
                          isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={handleCloseLineForm}
                          title="Back to Order Lines"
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
                            <h3
                              className={`text-base sm:text-lg font-bold tracking-tight ${
                                isDark ? 'text-white' : 'text-slate-900'
                              }`}
                            >
                              {editingLine ? 'Edit Delivery Schedule Line' : 'Add Delivery Schedule Line'}
                            </h3>
                            {editingLine && (
                              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-cyan-500/15 text-cyan-500 border border-cyan-500/30">
                                Line #{editingLine.line}
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-mono text-slate-400 mt-0.5">
                            {editingLine
                              ? 'Modify product, quantity, unit price, date promised, or line description'
                              : 'Select a sold product and enter quantity, unit price, and delivery date'}
                          </p>
                        </div>
                      </div>

                      {/* Main Inline Form Card */}
                      <div
                        className={`p-5 sm:p-6 rounded-2xl border space-y-5 text-xs font-mono ${
                          isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
                        }`}
                      >
                        {/* Product Select Dropdown */}
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <label className="text-[11px] font-mono uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400">
                              Product <span className="text-rose-500">*</span>
                            </label>
                            {lineForm.uom_symbol && (
                              <span className="text-[11px] font-mono font-bold text-cyan-500 uppercase">
                                UOM: {lineForm.uom_symbol} ({lineForm.uom_precision ?? 0} dec)
                              </span>
                            )}
                          </div>
                          <Select
                            styles={customSelectStyles}
                            menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                            menuPosition="fixed"
                            isClearable
                            isLoading={productSearching}
                            filterOption={() => true}
                            options={productResults.map((p) => ({
                              value: String(p.id),
                              label: p.text,
                              raw: p,
                            }))}
                            value={
                              lineForm.m_product_id
                                ? {
                                    value: String(lineForm.m_product_id),
                                    label: lineForm.product_label || `Product #${lineForm.m_product_id}`,
                                  }
                                : null
                            }
                            onInputChange={(val, meta) => {
                              if (meta.action === 'input-change') {
                                setProductQuery(val);
                              }
                            }}
                            onChange={(opt) => handleSelectProduct(opt?.raw || null)}
                            placeholder="Search and select product..."
                            noOptionsMessage={() =>
                              productSearching ? 'Searching products...' : 'No matching sold products'
                            }
                          />
                        </div>

                        {/* Numeric & Date Fields */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                          <div>
                            <div className="flex items-center justify-between mb-1.5">
                              <label className="text-[11px] font-mono uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400">
                                Quantity <span className="text-rose-500">*</span>
                              </label>
                              <span className="text-[10px] font-mono text-slate-400">
                                ({lineForm.uom_precision ?? 0} dec)
                              </span>
                            </div>
                            <input
                              type="text"
                              inputMode="decimal"
                              required
                              value={lineForm.qty}
                              onChange={(e) => {
                                const raw = e.target.value;
                                if (/^[\d,]*\.?\d*$/.test(raw)) {
                                  setLineForm((f) => ({ ...f, qty: raw }));
                                }
                              }}
                              onBlur={() => {
                                const prec = lineForm.uom_precision ?? 0;
                                setLineForm((f) => ({
                                  ...f,
                                  qty: formatNum(parseFormattedNum(f.qty), prec),
                                }));
                              }}
                              className={`${inputCls} h-[42px] rounded-xl text-right font-bold`}
                            />
                          </div>

                          <div>
                            <div className="flex items-center justify-between mb-1.5">
                              <label className="text-[11px] font-mono uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400">
                                Unit Price ({order?.currency_code || 'IDR'})
                              </label>
                              <span className="text-[10px] font-mono text-slate-400">
                                ({lineForm.price_precision ?? order?.price_list_precision ?? 2} dec)
                              </span>
                            </div>
                            <input
                              type="text"
                              inputMode="decimal"
                              value={lineForm.price}
                              onChange={(e) => {
                                const raw = e.target.value;
                                if (/^[\d,]*\.?\d*$/.test(raw)) {
                                  setLineForm((f) => ({ ...f, price: raw }));
                                }
                              }}
                              onBlur={() => {
                                const prec = lineForm.price_precision ?? order?.price_list_precision ?? 2;
                                setLineForm((f) => ({
                                  ...f,
                                  price: formatNum(parseFormattedNum(f.price), prec),
                                }));
                              }}
                              className={`${inputCls} h-[42px] rounded-xl text-right font-bold`}
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-mono uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                              Line Net (Est.)
                            </label>
                            <input
                              type="text"
                              readOnly
                              value={formatCurrency(
                                parseFormattedNum(lineForm.qty) * parseFormattedNum(lineForm.price),
                                order?.currency_code || 'IDR',
                                lineForm.price_precision ?? order?.price_list_precision ?? 2
                              )}
                              className={`w-full h-[42px] px-3.5 rounded-xl border text-xs font-mono font-bold text-right cursor-default ${
                                isDark
                                  ? 'bg-emerald-950/30 border-emerald-500/30 text-emerald-400'
                                  : 'bg-emerald-50/70 border-emerald-200 text-emerald-700'
                              }`}
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-mono uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                              Date Promised
                            </label>
                            <CustomDatePicker
                              value={lineForm.date_promised}
                              onChange={(val) => setLineForm((f) => ({ ...f, date_promised: val }))}
                              isDark={isDark}
                            />
                          </div>
                        </div>

                        {/* Description */}
                        <div>
                          <label className="block text-[11px] font-mono uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                            Description
                          </label>
                          <input
                            type="text"
                            value={lineForm.description}
                            onChange={(e) => setLineForm((f) => ({ ...f, description: e.target.value }))}
                            placeholder="Optional line notes..."
                            className={`${inputCls} h-[42px] rounded-xl`}
                          />
                        </div>

                        {/* Footer Actions */}
                        <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800">
                          <div>
                            {editingLine && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedLineIds([editingLine.c_orderline_id]);
                                  setDeleteLineModalOpen(true);
                                }}
                                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 text-xs font-mono font-bold transition cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete</span>
                              </button>
                            )}
                          </div>
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={handleCloseLineForm}
                              className={`px-4 py-2.5 rounded-xl border text-xs font-mono font-bold transition cursor-pointer ${
                                isDark
                                  ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              disabled={lineSaving}
                              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white text-xs font-mono font-bold shadow-md shadow-indigo-500/20 transition cursor-pointer disabled:opacity-50"
                            >
                              {lineSaving ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {lineSaving
                                  ? 'Saving...'
                                  : editingLine
                                  ? 'Update Line'
                                  : 'Add Line'}
                              </span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </form>
                  ) : (
                    <>
                  {/* Action Bar (matching /ap-payment & /ap-invoice line items) */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 flex items-center justify-center flex-shrink-0">
                        <Layers className="w-4 h-4" />
                      </div>
                      <h3
                        className={`text-sm sm:text-base font-bold tracking-tight font-mono ${
                          isDark ? 'text-white' : 'text-slate-900'
                        }`}
                      >
                        Order Lines ({linesTotal})
                      </h3>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
                      {/* Search */}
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
                            onClick={() => {
                              setLinesSearch('');
                              setLinesPage(1);
                            }}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer"
                          >
                            ×
                          </button>
                        )}
                      </div>

                      {canEditLines && (
                        <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                          {selectedLineIds.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setDeleteLineModalOpen(true)}
                              className="h-[38px] px-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 text-xs font-mono font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete Selected ({selectedLineIds.length})</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setImportModalOpen(true)}
                            className={`h-[38px] px-3.5 rounded-xl border text-xs font-mono font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer flex-shrink-0 ${
                              isDark
                                ? 'bg-slate-800/90 border-slate-700 text-emerald-400 hover:bg-slate-700'
                                : 'bg-white border-slate-200 text-emerald-600 hover:bg-emerald-50 shadow-xs'
                            }`}
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <span>Import</span>
                          </button>
                          <button
                            type="button"
                            onClick={openAddLineModal}
                            className="h-[38px] px-4 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white text-xs font-mono font-bold shadow-md shadow-indigo-500/20 inline-flex items-center justify-center gap-1.5 transition cursor-pointer flex-shrink-0"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add Line</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Table Container (matching /ap-payment & /ap-invoice) */}
                  <div
                    className={`rounded-xl border transition-all duration-300 overflow-hidden w-full min-w-0 max-w-full ${
                      isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
                    }`}
                  >
                    {/* Mobile Card View (< md) */}
                    <div className="block md:hidden p-3 space-y-3">
                      {linesLoading ? (
                        <div className="py-10 px-4 text-center text-xs font-mono text-slate-400">
                          Loading order lines...
                        </div>
                      ) : lines.length === 0 ? (
                        <div className="py-10 px-4 text-center text-xs font-mono text-slate-400">
                          No order lines found.
                        </div>
                      ) : (
                        lines.map((line) => (
                          <div
                            key={`mob-line-${line.c_orderline_id}`}
                            className={`p-3.5 rounded-2xl border space-y-2.5 ${
                              isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-slate-50/70 border-slate-200/90'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-2.5 min-w-0">
                                {canEditLines && (
                                  <input
                                    type="checkbox"
                                    checked={selectedLineIds.includes(line.c_orderline_id)}
                                    onChange={(e) =>
                                      setSelectedLineIds((prev) =>
                                        e.target.checked
                                          ? [...prev, line.c_orderline_id]
                                          : prev.filter((id) => id !== line.c_orderline_id)
                                      )
                                    }
                                    className="mt-1 w-4 h-4 rounded accent-cyan-500 cursor-pointer flex-shrink-0"
                                  />
                                )}
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-cyan-500/15 text-cyan-500">
                                      #{line.line}
                                    </span>
                                    <span className="text-xs font-mono font-bold text-blue-600 dark:text-cyan-400 truncate">
                                      {line.product_code || '-'}
                                    </span>
                                  </div>
                                  <div
                                    className={`text-xs font-mono font-semibold mt-1 ${
                                      isDark ? 'text-slate-200' : 'text-slate-800'
                                    }`}
                                  >
                                    {line.product_name}
                                  </div>
                                  {line.description && (
                                    <div className="text-[10px] font-mono text-slate-400 truncate mt-0.5">
                                      {line.description}
                                    </div>
                                  )}
                                </div>
                              </div>
                              {canEditLines && (
                                <div className="flex items-center gap-1.5 flex-shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => openEditLineModal(line)}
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
                                    onClick={() => {
                                      setSelectedLineIds([line.c_orderline_id]);
                                      setDeleteLineModalOpen(true);
                                    }}
                                    title="Delete Line"
                                    className="p-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>

                            <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                              <div
                                className={`p-2.5 rounded-xl border flex flex-col gap-0.5 ${
                                  isDark ? 'bg-slate-950/50 border-slate-800/80' : 'bg-white border-slate-200'
                                }`}
                              >
                                <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">
                                  Qty ({line.uom_name || '-'})
                                </span>
                                <span className={`font-bold text-xs ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                                  {Number(line.qty || 0).toLocaleString('id-ID')}
                                </span>
                              </div>
                              <div
                                className={`p-2.5 rounded-xl border flex flex-col gap-0.5 ${
                                  isDark ? 'bg-slate-950/50 border-slate-800/80' : 'bg-white border-slate-200'
                                }`}
                              >
                                <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">
                                  Line Net
                                </span>
                                <span className="font-bold text-xs text-emerald-500">
                                  {formatCurrency(
                                    line.linenetamt,
                                    order?.currency_code,
                                    order?.price_list_precision ?? 2
                                  )}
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
                            {canEditLines && (
                              <th className="py-3 px-4 w-10 text-center">
                                <input
                                  type="checkbox"
                                  checked={
                                    lines.length > 0 &&
                                    lines.every((l) => selectedLineIds.includes(l.c_orderline_id))
                                  }
                                  onChange={(e) => {
                                    const pageIds = lines.map((l) => l.c_orderline_id);
                                    if (e.target.checked) {
                                      setSelectedLineIds((prev) => Array.from(new Set([...prev, ...pageIds])));
                                    } else {
                                      setSelectedLineIds((prev) => prev.filter((id) => !pageIds.includes(id)));
                                    }
                                  }}
                                  className="w-4 h-4 rounded accent-cyan-500 cursor-pointer"
                                />
                              </th>
                            )}
                            {canEditLines && <th className="py-3 px-4 w-24">Action</th>}
                            <th className="py-3 px-3 w-14">Line</th>
                            <th className="py-3 px-4">Product</th>
                            <th className="py-3 px-4 text-right">Qty</th>
                            <th className="py-3 px-3">UOM</th>
                            <th className="py-3 px-4 text-right">Unit Price</th>
                            <th className="py-3 px-4 text-right">Line Net</th>
                            <th className="py-3 px-4 text-right">Delivered</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                          {linesLoading ? (
                            <tr>
                              <td colSpan={9} className="px-4 py-10 text-center text-slate-400 font-mono">
                                Loading order lines...
                              </td>
                            </tr>
                          ) : lines.length === 0 ? (
                            <tr>
                              <td colSpan={9} className="px-4 py-10 text-center text-slate-400 font-mono">
                                No order lines found.
                              </td>
                            </tr>
                          ) : (
                            lines.map((line) => (
                              <tr
                                key={line.c_orderline_id}
                                className={`transition-colors ${
                                  isDark ? 'hover:bg-slate-800/50' : 'hover:bg-slate-50/80'
                                }`}
                              >
                                {canEditLines && (
                                  <td className="px-4 py-2.5 text-center">
                                    <input
                                      type="checkbox"
                                      checked={selectedLineIds.includes(line.c_orderline_id)}
                                      onChange={(e) =>
                                        setSelectedLineIds((prev) =>
                                          e.target.checked
                                            ? [...prev, line.c_orderline_id]
                                            : prev.filter((id) => id !== line.c_orderline_id)
                                        )
                                      }
                                      className="w-4 h-4 rounded accent-cyan-500 cursor-pointer"
                                    />
                                  </td>
                                )}
                                {canEditLines && (
                                  <td className="px-4 py-2.5 whitespace-nowrap">
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => openEditLineModal(line)}
                                        title="Edit Line"
                                        className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                          isDark
                                            ? 'bg-slate-800 hover:bg-slate-700 text-cyan-400 border-slate-700'
                                            : 'bg-white hover:bg-indigo-50 text-indigo-600 border-slate-200'
                                        }`}
                                      >
                                        <Settings className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSelectedLineIds([line.c_orderline_id]);
                                          setDeleteLineModalOpen(true);
                                        }}
                                        title="Delete Line"
                                        className="p-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 transition-colors cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </td>
                                )}
                                <td className="px-3 py-2.5 font-mono text-slate-400">{line.line}</td>
                                <td className="px-4 py-2.5 font-mono">
                                  <div className="font-bold text-blue-600 dark:text-cyan-400">
                                    {line.product_code || '-'}
                                  </div>
                                  <div className={`text-[11px] font-medium ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
                                    {line.product_name}
                                  </div>
                                  {line.description && (
                                    <div className="text-[10px] text-slate-400 mt-0.5 truncate max-w-xs">
                                      {line.description}
                                    </div>
                                  )}
                                </td>
                                <td className="px-4 py-2.5 text-right font-mono font-semibold">
                                  {Number(line.qty || 0).toLocaleString('id-ID')}
                                </td>
                                <td className="px-3 py-2.5 font-mono text-slate-400">
                                  {line.uom_name || '-'}
                                </td>
                                <td className="px-4 py-2.5 text-right font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                  {formatCurrency(
                                    line.priceactual,
                                    order?.currency_code,
                                    order?.price_list_precision ?? 2
                                  )}
                                </td>
                                <td className="px-4 py-2.5 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                                  {formatCurrency(
                                    line.linenetamt,
                                    order?.currency_code,
                                    order?.price_list_precision ?? 2
                                  )}
                                </td>
                                <td className="px-4 py-2.5 text-right font-mono text-slate-400">
                                  {Number(line.qtydelivered || 0).toLocaleString('id-ID')}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Lines Pagination Footer */}
                    <div
                      className={`flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t text-xs font-mono text-slate-500 dark:text-slate-400 ${
                        isDark ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-slate-50/40'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span>
                          Showing{' '}
                          <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>
                            {linesTotal === 0 ? 0 : (linesPage - 1) * linesPerPage + 1}
                          </strong>{' '}
                          to{' '}
                          <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>
                            {Math.min(linesPage * linesPerPage, linesTotal)}
                          </strong>{' '}
                          of{' '}
                          <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>
                            {linesTotal}
                          </strong>{' '}
                          lines
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span>Rows:</span>
                          <select
                            value={linesPerPage}
                            onChange={(e) => {
                              setLinesPerPage(Number(e.target.value));
                              setLinesPage(1);
                            }}
                            className={`px-2 py-1 rounded-lg border text-xs font-mono outline-none ${
                              isDark
                                ? 'bg-slate-950 border-slate-700 text-slate-200'
                                : 'bg-white border-slate-200 text-slate-700'
                            }`}
                          >
                            {[10, 25, 50, 100].map((n) => (
                              <option key={n} value={n}>
                                {n}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={linesPage <= 1}
                          onClick={() => setLinesPage((p) => Math.max(1, p - 1))}
                          className={`w-7 h-7 flex items-center justify-center rounded-lg border disabled:opacity-40 cursor-pointer ${
                            isDark
                              ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-2">
                          Page <strong>{linesPage}</strong> / <strong>{linesTotalPages}</strong>
                        </span>
                        <button
                          type="button"
                          disabled={linesPage >= linesTotalPages}
                          onClick={() => setLinesPage((p) => Math.min(linesTotalPages, p + 1))}
                          className={`w-7 h-7 flex items-center justify-center rounded-lg border disabled:opacity-40 cursor-pointer ${
                            isDark
                              ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                    </>
                  )}
                </div>
              )}

              {/* TAB: ATTACHMENTS */}
              {activeTab === 'attachments' && !isNew && (
                <div className="p-6 sm:p-8 space-y-4">
                  {/* Header Card (matching /ap-payment & /ap-invoice) */}
                  <div
                    className={`flex flex-col sm:flex-row items-center justify-between gap-3 p-4 rounded-xl border ${
                      isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
                    }`}
                  >
                    <div>
                      <h4
                        className={`text-xs font-mono font-bold uppercase tracking-wider ${
                          isDark ? 'text-slate-200' : 'text-slate-800'
                        }`}
                      >
                        Document Attachments ({attachments.length})
                      </h4>
                      <p
                        className={`text-[11px] font-mono mt-0.5 ${
                          isDark ? 'text-slate-400' : 'text-slate-500'
                        }`}
                      >
                        Upload customer POs, quotations, or supporting documents (max {moduleConfig?.max_attachment_size_mb || 10}MB)
                      </p>
                    </div>

                    <label className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white text-xs font-mono font-bold shadow-md shadow-indigo-500/20 transition cursor-pointer">
                      {attUploading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>{attUploading ? 'Uploading...' : 'Upload File'}</span>
                      <input
                        type="file"
                        className="hidden"
                        disabled={attUploading}
                        onChange={handleUploadAttachment}
                      />
                    </label>
                  </div>

                  {/* Attachment Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {attLoading ? (
                      <div className="col-span-full py-12 text-center text-slate-400 font-mono text-xs">
                        <Loader2 className="w-6 h-6 animate-spin mx-auto text-cyan-400 mb-2" />
                        <span>Loading attachments...</span>
                      </div>
                    ) : attachments.length === 0 ? (
                      <div
                        className={`col-span-full py-12 text-center font-mono text-xs border rounded-xl ${
                          isDark
                            ? 'border-slate-800 text-slate-500 bg-slate-900/30'
                            : 'border-slate-200 text-slate-500 bg-white'
                        }`}
                      >
                        <Paperclip className="w-8 h-8 mx-auto mb-2 opacity-30" />
                        <span>No attachments found for this Delivery Schedule.</span>
                      </div>
                    ) : (
                      attachments.map((att, idx) => {
                        const fileName = att.name || 'Attachment';
                        const isPdf = fileName.toLowerCase().endsWith('.pdf');
                        const isImg = ['.jpg', '.jpeg', '.png', '.webp', '.gif'].some((ext) =>
                          fileName.toLowerCase().endsWith(ext)
                        );
                        return (
                          <div
                            key={`${fileName}-${idx}`}
                            className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 font-mono transition-all ${
                              isDark
                                ? 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
                                : 'bg-white border-slate-200 hover:border-slate-300 shadow-xs'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <div
                                className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
                                  isPdf
                                    ? 'bg-rose-500/10 text-rose-500 border border-rose-500/20'
                                    : isImg
                                    ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20'
                                    : 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20'
                                }`}
                              >
                                {isPdf ? (
                                  <FileText className="w-5 h-5" />
                                ) : isImg ? (
                                  <ImageIcon className="w-5 h-5" />
                                ) : (
                                  <File className="w-5 h-5" />
                                )}
                              </div>

                              <div className="min-w-0 flex-1">
                                <p
                                  className={`text-xs font-bold truncate ${
                                    isDark ? 'text-slate-200' : 'text-slate-800'
                                  }`}
                                  title={fileName}
                                >
                                  {fileName}
                                </p>
                                <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-400 mt-0.5">
                                  {isPdf && (
                                    <span className="px-1.5 py-0.2 rounded bg-rose-500/15 text-rose-400 font-bold text-[9px]">
                                      PDF
                                    </span>
                                  )}
                                  {isImg && (
                                    <span className="px-1.5 py-0.2 rounded bg-cyan-500/15 text-cyan-400 font-bold text-[9px]">
                                      IMAGE
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 flex-shrink-0">
                              {(isPdf || isImg) && (
                                <button
                                  type="button"
                                  onClick={() => handlePreviewAttachment(fileName)}
                                  title="Preview"
                                  className={`p-1.5 rounded-lg border transition cursor-pointer ${
                                    isDark
                                      ? 'bg-slate-800 border-slate-700 text-cyan-400 hover:bg-slate-700'
                                      : 'bg-white border-slate-200 text-indigo-600 hover:bg-indigo-50 shadow-xs'
                                  }`}
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDownloadAttachment(fileName)}
                                title="Download"
                                className={`p-1.5 rounded-lg border transition cursor-pointer ${
                                  isDark
                                    ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 shadow-xs'
                                }`}
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteAttTarget(fileName)}
                                title="Delete Attachment"
                                className="p-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 transition cursor-pointer"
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

              {/* TAB: DISCUSSION / CHAT */}
              {activeTab === 'chat' && !isNew && orderId && (
                <div className="p-4 sm:p-6">
                  <OrderChatTab
                    key={`so-chat-${orderId}-${chatRefreshKey}`}
                    orderId={orderId}
                    displayDocNo={order?.documentno || ''}
                    isReadOnly={false}
                    session={session}
                    isDark={isDark}
                    onChatCountChange={setChatCount}
                    chatApi={{
                      getChat: (id) => orderApi.getChat(id),
                      sendChatMessage: (id, message, image) =>
                        orderApi.sendChatMessage(id, message, image, session?.token),
                      getChatAttachmentUrl: (entryId, filename) => {
                        const token = session?.token || '';
                        return `${idempiereConfig.api.baseUrl}/orders/chat/attachments/${entryId}/${encodeURIComponent(filename)}${
                          token ? `?token=${encodeURIComponent(token)}` : ''
                        }`;
                      },
                    }}
                  />
                </div>
              )}

              {/* TAB: AUDIT LOGS */}
              {activeTab === 'changelogs' && !isNew && orderId && (
                <div className="p-4 sm:p-6">
                  <OrderChangeLogTab
                    key={`so-logs-${orderId}-${logsRefreshKey}`}
                    orderId={orderId}
                    isDark={isDark}
                    onTotalLogsChange={setAuditLogCount}
                  />
                </div>
              )}
                </>
              )}
            </div>
          </>
        )}
      </div>

      {/* DOCUMENT ACTION MODAL (matching /ap-payment) */}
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
                      Doc: {order?.documentno} • Status: {order?.status_label}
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
                      : 'bg-amber-500/15 text-amber-500';
                  const btnCls =
                    actionPendingConfirm === 'VO'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : actionPendingConfirm === 'CO'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-amber-600 hover:bg-amber-700';
                  const ConfirmIcon = act?.icon || CheckCircle2;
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
                          {act?.confirm || `Are you sure you want to execute ${actionPendingConfirm} on Delivery Schedule ${order?.documentno}?`}
                        </p>
                      </div>
                      <div className="flex items-center gap-2.5 pt-2">
                        <button
                          type="button"
                          disabled={processing}
                          onClick={() => setActionPendingConfirm(null)}
                          className={`flex-1 py-2.5 px-4 rounded-xl border text-xs font-bold transition cursor-pointer disabled:opacity-50 ${
                            isDark
                              ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          Back
                        </button>
                        <button
                          type="button"
                          disabled={processing}
                          onClick={() => executeProcess(actionPendingConfirm)}
                          className={`flex-1 py-2.5 px-4 rounded-xl text-white text-xs font-bold shadow-sm transition cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-1.5 ${btnCls}`}
                        >
                          {processing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <span>{processing ? 'Processing...' : `Yes, ${act?.label || actionPendingConfirm}`}</span>
                        </button>
                      </div>
                    </div>
                  );
                })() : (
                  <div className="space-y-2">
                    {availableActions.map((act) => {
                      const Icon = act.icon;
                      const iconBoxCls =
                        act.code === 'VO'
                          ? 'bg-rose-500/10 text-rose-500'
                          : act.code === 'CO'
                          ? 'bg-emerald-500/10 text-emerald-500'
                          : 'bg-amber-500/10 text-amber-500';
                      return (
                        <button
                          key={act.code}
                          type="button"
                          onClick={() => setActionPendingConfirm(act.code)}
                          className={`w-full flex items-center justify-between gap-3 p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                            isDark
                              ? 'bg-slate-950/60 border-slate-800 hover:border-cyan-500/50 hover:bg-slate-800/60'
                              : 'bg-slate-50/70 border-slate-200 hover:border-indigo-400 hover:bg-white'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${iconBoxCls}`}>
                              <Icon className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold">{act.label}</div>
                              <div className="text-[10px] text-slate-400 truncate">{act.desc}</div>
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold flex-shrink-0 ${
                              isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-200/70 text-slate-600'
                            }`}
                          >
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
        isOpen={deleteLineModalOpen}
        onClose={() => !deletingLines && setDeleteLineModalOpen(false)}
        onConfirm={handleConfirmDeleteLines}
        title={
          selectedLineIds.length > 1
            ? `Delete ${selectedLineIds.length} Order Lines?`
            : 'Delete Order Line?'
        }
        message={
          selectedLineIds.length > 1
            ? `Are you sure you want to delete ${selectedLineIds.length} selected order lines? This action cannot be undone.`
            : 'Are you sure you want to delete this delivery schedule line? This action cannot be undone.'
        }
        loading={deletingLines}
      />

      <ConfirmDeleteModal
        isOpen={deleteDocModalOpen}
        onClose={() => !deletingDoc && setDeleteDocModalOpen(false)}
        onConfirm={handleDeleteOrder}
        title="Delete Delivery Schedule?"
        message="Are you sure you want to delete this draft Delivery Schedule? This action cannot be undone."
        itemName={order?.documentno || ''}
        loading={deletingDoc}
      />

      <ConfirmDeleteModal
        isOpen={Boolean(deleteAttTarget)}
        onClose={() => !deletingAtt && setDeleteAttTarget(null)}
        onConfirm={handleConfirmDeleteAttachment}
        title="Delete Attachment?"
        message="Are you sure you want to delete this attachment? This action cannot be undone."
        itemName={deleteAttTarget || ''}
        loading={deletingAtt}
      />

      {/* Attachment Preview Modal (matching /requisitions) */}
      {previewAtt &&
        (() => {
          const fileName = previewAtt.name || 'Attachment';
          const isPdf = fileName.toLowerCase().endsWith('.pdf');
          const isImage = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.svg'].some((ext) =>
            fileName.toLowerCase().endsWith(ext)
          );

          return createPortal(
            <div
              className="fixed inset-0 z-[100] flex items-center justify-center p-2 sm:p-4 bg-black/70 backdrop-blur-sm"
              onClick={closePreviewAttachment}
            >
              <div
                className={`w-full ${
                  isPdf ? 'max-w-6xl h-[92vh]' : 'max-w-4xl max-h-[90vh]'
                } rounded-2xl border shadow-2xl flex flex-col overflow-hidden font-mono transition-all ${
                  isDark ? 'bg-slate-900 border-slate-700' : 'bg-white border-slate-200'
                }`}
                onClick={(e) => e.stopPropagation()}
              >
                {/* Modal Header */}
                <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex-shrink-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Paperclip className="w-4 h-4 text-cyan-400 flex-shrink-0" />
                    <div className="min-w-0">
                      <h3
                        className={`text-xs font-bold truncate ${
                          isDark ? 'text-slate-200' : 'text-slate-800'
                        }`}
                      >
                        {fileName}
                      </h3>
                      <span className="text-[10px] text-slate-400">
                        {isPdf ? 'PDF Document' : isImage ? 'Image Attachment' : 'File Attachment'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    <button
                      type="button"
                      onClick={closePreviewAttachment}
                      title="Close preview"
                      className={`p-1.5 rounded-lg border transition cursor-pointer ${
                        isDark
                          ? 'bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200 hover:bg-slate-700'
                          : 'bg-white border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Modal Body */}
                <div
                  className={`flex-1 min-h-0 flex flex-col ${
                    isPdf
                      ? 'p-0 overflow-hidden w-full h-full'
                      : 'p-4 overflow-auto items-center justify-center bg-slate-950/20'
                  }`}
                >
                  {previewLoading ? (
                    <div className="flex-1 w-full h-full flex flex-col items-center justify-center space-y-3 text-slate-400 font-mono py-16">
                      <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
                      <span className="text-xs font-semibold">
                        {isPdf ? 'Loading PDF preview...' : 'Loading preview...'}
                      </span>
                    </div>
                  ) : isImage && previewAtt.url ? (
                    <img
                      src={previewAtt.url}
                      alt={fileName}
                      className="max-h-[70vh] max-w-full object-contain rounded-lg shadow-md"
                    />
                  ) : isPdf && previewAtt.url ? (
                    <div className="w-full h-full flex-1 min-h-0">
                      <PdfJsViewer url={previewAtt.url} fileName={fileName} />
                    </div>
                  ) : (
                    <div className="py-16 text-center space-y-4">
                      <File className="w-16 h-16 mx-auto text-slate-400 opacity-50" />
                      <p className="text-xs text-slate-400">
                        Preview is not supported for this file type directly in the browser.
                      </p>
                      <button
                        type="button"
                        onClick={() => handleDownloadAttachment(fileName)}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-cyan-500 text-slate-900 hover:bg-cyan-400 transition cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                        Download {fileName}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>,
            document.body
          );
        })()}

      {/* Styled Confirm Modal (replaces native browser confirm) */}
      {confirmModal.open &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm"
            onClick={() => setConfirmModal((prev) => ({ ...prev, open: false }))}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-md rounded-2xl sm:rounded-3xl border shadow-2xl p-6 font-mono space-y-4 ${
                isDark
                  ? 'bg-slate-900 border-slate-800 text-slate-100'
                  : 'bg-white border-slate-200 text-slate-900'
              }`}
            >
              <div className="flex items-start gap-3.5">
                <div
                  className={`w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0 ${
                    confirmModal.tone === 'rose'
                      ? 'bg-rose-500/15 text-rose-500 border border-rose-500/30'
                      : confirmModal.tone === 'amber'
                      ? 'bg-amber-500/15 text-amber-500 border border-amber-500/30'
                      : confirmModal.tone === 'emerald'
                      ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                      : 'bg-indigo-500/15 text-indigo-500 border border-indigo-500/30'
                  }`}
                >
                  <AlertCircle className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-bold">{confirmModal.title}</h3>
                  <p className={`text-xs mt-1 leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    {confirmModal.message}
                  </p>
                </div>
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmModal((prev) => ({ ...prev, open: false }))}
                  className={`px-4 py-2 rounded-xl border text-xs font-mono font-bold cursor-pointer ${
                    isDark
                      ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const fn = confirmModal.onConfirm;
                    setConfirmModal((prev) => ({ ...prev, open: false }));
                    if (fn) fn();
                  }}
                  className={`px-5 py-2 rounded-xl text-xs font-mono font-bold text-white shadow-sm cursor-pointer ${
                    confirmModal.tone === 'rose'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : confirmModal.tone === 'amber'
                      ? 'bg-amber-600 hover:bg-amber-700'
                      : confirmModal.tone === 'emerald'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600'
                  }`}
                >
                  {confirmModal.confirmLabel}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Styled Alert Modal (replaces native browser alert) */}
      {alertModal.open &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm"
            onClick={() => setAlertModal((prev) => ({ ...prev, open: false }))}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-md rounded-2xl sm:rounded-3xl border shadow-2xl p-6 font-mono space-y-4 ${
                isDark
                  ? 'bg-slate-900 border-slate-800 text-slate-100'
                  : 'bg-white border-slate-200 text-slate-900'
              }`}
            >
              <div className="flex items-start gap-3.5">
                <div
                  className={`w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0 ${
                    alertModal.type === 'warning'
                      ? 'bg-amber-500/15 text-amber-500 border border-amber-500/30'
                      : 'bg-rose-500/15 text-rose-500 border border-rose-500/30'
                  }`}
                >
                  <AlertCircle className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-bold">{alertModal.title || 'Notice'}</h3>
                  <p className={`text-xs mt-1 leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    {alertModal.message}
                  </p>
                </div>
              </div>
              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setAlertModal((prev) => ({ ...prev, open: false }))}
                  className="px-5 py-2 rounded-xl text-xs font-mono font-bold text-white bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 shadow-sm cursor-pointer"
                >
                  OK
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {printOpen && orderId && (
        <SalesOrderPrintModal orderId={orderId} onClose={() => setPrintOpen(false)} />
      )}

      {orderId && (
        <SalesOrderImportLinesModal
          isOpen={importModalOpen}
          onClose={() => setImportModalOpen(false)}
          orderId={orderId}
          isDark={isDark}
          onComplete={async ({ imported, failed }) => {
            if (failed > 0) {
              showToast(
                `Imported ${imported} line(s), ${failed} failed (error Excel downloaded).`
              );
            } else {
              showToast(`Successfully imported ${imported} line(s).`);
            }
            setTabLoading(true);
            try {
              await Promise.all([fetchLines(), fetchDetail(true)]);
            } finally {
              setTabLoading(false);
            }
          }}
        />
      )}
    </ModuleLayout>
  );
}
