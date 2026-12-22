import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import Select from 'react-select';
import { getCustomSelectStyles } from '../../components/ui/selectStyles';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { customerShipmentApi } from '../../api/customerShipment';
import { decryptDocumentId, encryptDocumentId } from '../../utils/crypto';
import ModuleLayout from '../../layouts/ModuleLayout';
import PageLoader from '../../components/ui/PageLoader';
import CustomDatePicker from '../../components/ui/CustomDatePicker';
import ConfirmDeleteModal from '../../components/common/ConfirmDeleteModal';
import PdfJsViewer from '../../components/common/PdfJsViewer';
import { ReceiptChatTab, ReceiptChangeLogTab } from '../receipt/create-gr/components/ReceiptTabs';
import { generateCustomerShipmentPdf } from '../../utils/customerShipmentPdfGenerator';
import {
  ArrowLeft,
  Save,
  Settings,
  Trash2,
  CheckCircle2,
  RotateCcw,
  Ban,
  Plus,
  Search,
  Upload,
  Paperclip,
  Download,
  Eye,
  X,
  FileText,
  File,
  Image as ImageIcon,
  Layers,
  AlertCircle,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Lock,
  PackagePlus,
  ListPlus,
  ShoppingCart,
  Warehouse,
  Package,
  Check,
  Edit2,
  MessageSquare,
  History,
  Camera,
  Printer,
} from 'lucide-react';

const todayISO = () => new Date().toISOString().slice(0, 10);

const formatNum = (val, precision = 0) =>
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
    CO: isDark ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' : 'bg-emerald-50 text-emerald-700 border-emerald-200',
    CL: isDark ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' : 'bg-emerald-50 text-emerald-700 border-emerald-200',
    IP: isDark ? 'bg-amber-500/15 text-amber-400 border-amber-500/30' : 'bg-amber-50 text-amber-700 border-amber-200',
    DR: isDark ? 'bg-slate-700/60 text-slate-300 border-slate-600' : 'bg-slate-100 text-slate-700 border-slate-200',
    VO: isDark ? 'bg-rose-500/15 text-rose-400 border-rose-500/30' : 'bg-rose-50 text-rose-700 border-rose-200',
    RE: isDark ? 'bg-rose-500/15 text-rose-400 border-rose-500/30' : 'bg-rose-50 text-rose-700 border-rose-200',
  };
  return map[status] || map.DR;
};

export default function CustomerShipmentDetailPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { session } = useAuth();
  const { isDark } = useTheme();

  const rawDocParam = searchParams.get('documentID') || searchParams.get('document_id') || 'new';
  const isNew = rawDocParam === 'new';
  const shipmentId = isNew ? null : Number(decryptDocumentId(rawDocParam));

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
  const [locators, setLocators] = useState([]);
  const [customerLocations, setCustomerLocations] = useState([]);
  const [sourceOrders, setSourceOrders] = useState([]);
  const [sourceOrdersPage, setSourceOrdersPage] = useState(1);
  const [sourceOrdersHasMore, setSourceOrdersHasMore] = useState(false);
  const [sourceOrdersLoading, setSourceOrdersLoading] = useState(false);
  const [sourceOrdersSearch, setSourceOrdersSearch] = useState('');
  const sourceOrderSearchTimerRef = useRef(null);

  const [shipment, setShipment] = useState(null);
  const [form, setForm] = useState({
    org_id: sessionOrgId ? String(sessionOrgId) : '',
    warehouse_id: '',
    movement_date: todayISO(),
    movement_date_rev: '',
    plantime: '',
    c_bpartner_id: '',
    c_bpartner_location_id: '',
    c_order_id: '',
    c_doctype_id: '1000011',
    deliveryviarule: 'S',
    freightcostrule: 'I',
    m_shipper_id: '',
    adw_tms_tnkb_id: '',
    salesrep_id: '',
    poreference: '',
    doreference: '',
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

  // Inline Line Form state
  const [lineFormOpen, setLineFormOpen] = useState(false);
  const [editingLine, setEditingLine] = useState(null);
  const [lineSaving, setLineSaving] = useState(false);
  const [productQuery, setProductQuery] = useState('');
  const [productResults, setProductResults] = useState([]);
  const [productSearching, setProductSearching] = useState(false);
  const [lineForm, setLineForm] = useState({
    m_product_id: '',
    c_orderline_id: 0,
    product_label: '',
    uom_symbol: '',
    uom_precision: 0,
    m_locator_id: '',
    onhand_qty: 0,
    qty: '1',
    description: '',
  });

  // Camera Barcode Scanner state (Add Line)
  const [validSoLines, setValidSoLines] = useState([]);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerError, setScannerError] = useState('');
  const [manualBarcode, setManualBarcode] = useState('');
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const scanTimerRef = useRef(null);

  // Import from Source SO Modal
  const [soImportOpen, setSoImportOpen] = useState(false);
  const [soLines, setSoLines] = useState([]);
  const [soLinesLoading, setSoLinesLoading] = useState(false);
  const [soImporting, setSoImporting] = useState(false);
  const [soSearch, setSoSearch] = useState('');
  const [soLocatorId, setSoLocatorId] = useState('');

  // Attachments state
  const [attachments, setAttachments] = useState([]);
  const [attLoading, setAttLoading] = useState(false);
  const [attUploading, setAttUploading] = useState(false);
  const [deleteAttTarget, setDeleteAttTarget] = useState(null);
  const [deletingAtt, setDeletingAtt] = useState(false);
  const [previewAtt, setPreviewAtt] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const initialAttachmentsFetched = useRef(false);

  // Discussion & Audit Logs state
  const [chatCount, setChatCount] = useState(0);
  const [auditLogCount, setAuditLogCount] = useState(0);
  const [chatRefreshKey, setChatRefreshKey] = useState(0);
  const [logsRefreshKey, setLogsRefreshKey] = useState(0);

  // Print Preview Modal state
  const [printOpen, setPrintOpen] = useState(false);
  const [printTemplates, setPrintTemplates] = useState([]);
  const [selectedPrintTplId, setSelectedPrintTplId] = useState('');
  const [printPdfUrl, setPrintPdfUrl] = useState('');
  const [printLoading, setPrintLoading] = useState(false);
  const printIframeRef = useRef(null);

  // Modals
  const [docActionOpen, setDocActionOpen] = useState(false);
  const [actionPendingConfirm, setActionPendingConfirm] = useState(null);
  const [selectedLineIds, setSelectedLineIds] = useState([]);
  const [deleteLineModalOpen, setDeleteLineModalOpen] = useState(false);
  const [deletingLines, setDeletingLines] = useState(false);
  const [deleteDocModalOpen, setDeleteDocModalOpen] = useState(false);
  const [deletingDoc, setDeletingDoc] = useState(false);
  const [alertModal, setAlertModal] = useState({ open: false, type: 'error', title: '', message: '' });

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };
  const showAlertModal = (title, message, type = 'error') => {
    setAlertModal({ open: true, type, title, message });
  };

  const customSelectStyles = useMemo(() => getCustomSelectStyles(isDark), [isDark]);

  // Load Master Options & Static Config
  useEffect(() => {
    customerShipmentApi
      .getModuleConfig()
      .then((res) => {
        const p = res?.data?.parameters;
        if (p) {
          setModuleConfig(p);
          if (p.default_page_limit) setLinesPerPage(Number(p.default_page_limit));
          if (isNew) {
            setForm((prev) => ({
              ...prev,
              c_doctype_id: String(p.default_doc_type_id || 1000011),
              deliveryviarule: p.default_delivery_via_rule || 'S',
              freightcostrule: p.default_freight_cost_rule || 'I',
            }));
          }
        }
      })
      .catch(() => {});

    customerShipmentApi
      .getMasterOptions({ client_id: clientId, role_id: roleId, org_id: sessionOrgId })
      .then((res) => {
        if (res?.success && res.data) {
          setOptions(res.data);
          const whList = res.data.warehouses || [];
          setWarehouses(whList);
          if (isNew) {
            const preferredWh =
              whList.find((w) => String(w.text || '').toLowerCase().includes('delivery preparation')) ||
              whList[0];
            const defaultWhId = preferredWh?.id ? String(preferredWh.id) : '';
            setForm((prev) => ({
              ...prev,
              org_id: prev.org_id || String(res.data.organizations?.[0]?.id || ''),
              warehouse_id: prev.warehouse_id || defaultWhId,
            }));
          }
        }
      })
      .catch(() => {});
  }, [clientId, roleId, sessionOrgId, isNew]);

  const fetchSourceOrders = useCallback(async (bpId, q = '', page = 1, append = false) => {
    if (!bpId) {
      setSourceOrders([]);
      setSourceOrdersPage(1);
      setSourceOrdersHasMore(false);
      return;
    }
    setSourceOrdersLoading(true);
    try {
      const res = await customerShipmentApi.getSourceSalesOrders(bpId, q, page, 25);
      const list = res?.data || [];
      setSourceOrders((prev) => {
        if (!append) return list;
        const existing = new Set(prev.map((item) => item.id));
        return [...prev, ...list.filter((item) => !existing.has(item.id))];
      });
      setSourceOrdersPage(page);
      setSourceOrdersHasMore(Boolean(res?.has_more));
    } catch {
      if (!append) setSourceOrders([]);
      setSourceOrdersHasMore(false);
    } finally {
      setSourceOrdersLoading(false);
    }
  }, []);

  const fetchDetail = useCallback(
    async (silent = false) => {
      if (isNew || !shipmentId) {
        setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      setError(null);
      try {
        const res = await customerShipmentApi.getDetail(shipmentId);
        if (res?.success && res.data) {
          const d = res.data;
          setShipment(d);
          setForm({
            org_id: d.ad_org_id ? String(d.ad_org_id) : '',
            warehouse_id: d.m_warehouse_id ? String(d.m_warehouse_id) : '',
            movement_date: d.movementdate || todayISO(),
            movement_date_rev: d.movementdaterev || '',
            plantime: d.plantime || '',
            c_bpartner_id: d.c_bpartner_id ? String(d.c_bpartner_id) : '',
            c_bpartner_location_id: d.c_bpartner_location_id ? String(d.c_bpartner_location_id) : '',
            c_order_id: d.c_order_id ? String(d.c_order_id) : '',
            c_doctype_id: d.c_doctype_id ? String(d.c_doctype_id) : '1000011',
            deliveryviarule: d.deliveryviarule || 'D',
            freightcostrule: d.freightcostrule || 'I',
            m_shipper_id: d.m_shipper_id ? String(d.m_shipper_id) : '',
            adw_tms_tnkb_id: d.adw_tms_tnkb_id ? String(d.adw_tms_tnkb_id) : '',
            salesrep_id: d.salesrep_id ? String(d.salesrep_id) : '',
            poreference: d.poreference || '',
            doreference: d.doreference || '',
            description: d.description || '',
          });
          if (d.ad_org_id) {
            customerShipmentApi.getWarehouses(d.ad_org_id).then((w) => setWarehouses(w?.data || [])).catch(() => {});
          }
          if (d.m_warehouse_id) {
            customerShipmentApi.getLocators(d.m_warehouse_id).then((l) => setLocators(l?.data || [])).catch(() => {});
          }
          if (d.c_bpartner_id) {
            customerShipmentApi.getBPartnerLocations(d.c_bpartner_id).then((l) => setCustomerLocations(l?.data || [])).catch(() => {});
            setSourceOrdersSearch('');
            fetchSourceOrders(d.c_bpartner_id, '', 1, false);
          }
        }
      } catch (err) {
        setError(err?.response?.data?.message || 'Failed to load customer shipment');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [isNew, shipmentId]
  );

  useEffect(() => {
    fetchDetail(false);
  }, [fetchDetail]);

  const fetchLines = useCallback(async () => {
    if (isNew || !shipmentId) return;
    setLinesLoading(true);
    try {
      const res = await customerShipmentApi.getLines(shipmentId, {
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
  }, [isNew, shipmentId, linesSearch, linesPage, linesPerPage]);

  useEffect(() => {
    if (shipmentId) fetchLines();
  }, [shipmentId, fetchLines]);

  const fetchAttachments = useCallback(async () => {
    if (isNew || !shipmentId) return;
    setAttLoading(true);
    try {
      const res = await customerShipmentApi.getAttachments(shipmentId);
      setAttachments(res?.data || []);
    } catch {
      setAttachments([]);
    } finally {
      setAttLoading(false);
    }
  }, [isNew, shipmentId]);

  useEffect(() => {
    if (activeTab === 'attachments' && shipmentId && !initialAttachmentsFetched.current) {
      initialAttachmentsFetched.current = true;
      fetchAttachments();
    }
  }, [activeTab, shipmentId, fetchAttachments]);

  useEffect(() => {
    if (!lineFormOpen) return;
    const t = setTimeout(() => {
      setProductSearching(true);
      customerShipmentApi
        .getProducts({ client_id: clientId, q: productQuery })
        .then((res) => setProductResults(res?.data || []))
        .catch(() => setProductResults([]))
        .finally(() => setProductSearching(false));
    }, 300);
    return () => clearTimeout(t);
  }, [lineFormOpen, productQuery, clientId]);

  const handleTabChange = async (newTab) => {
    setActiveTab(newTab);
    setLineFormOpen(false);
    setEditingLine(null);
    const next = new URLSearchParams(searchParams);
    next.set('tab', newTab);
    setSearchParams(next, { replace: true });
    if (isNew || !shipmentId) return;

    setTabLoading(true);
    const startTime = Date.now();
    try {
      if (newTab === 'header') await fetchDetail(true);
      else if (newTab === 'lines') await fetchLines();
      else if (newTab === 'attachments') {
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

  const handleOrgChange = async (orgId) => {
    setForm((p) => ({ ...p, org_id: orgId, warehouse_id: '' }));
    if (orgId) {
      const res = await customerShipmentApi.getWarehouses(orgId).catch(() => ({ data: [] }));
      const list = res?.data || [];
      setWarehouses(list);
      const preferredWh =
        list.find((w) => String(w.text || '').toLowerCase().includes('delivery preparation')) ||
        list[0];
      if (preferredWh?.id) setForm((p) => ({ ...p, warehouse_id: String(preferredWh.id) }));
    } else {
      setWarehouses([]);
    }
  };

  const handleCustomerChange = async (bpId) => {
    setForm((p) => ({ ...p, c_bpartner_id: bpId, c_bpartner_location_id: '', c_order_id: '' }));
    setSourceOrdersSearch('');
    if (!bpId) {
      setCustomerLocations([]);
      setSourceOrders([]);
      setSourceOrdersPage(1);
      setSourceOrdersHasMore(false);
      return;
    }
    const [locRes] = await Promise.all([
      customerShipmentApi.getBPartnerLocations(bpId).catch(() => ({ data: [] })),
      fetchSourceOrders(bpId, '', 1, false),
    ]);
    const locs = locRes?.data || [];
    setCustomerLocations(locs);
  };

  const handleSourceOrderInputChange = (inputValue, actionMeta) => {
    if (actionMeta?.action !== 'input-change') return;
    setSourceOrdersSearch(inputValue);
    if (sourceOrderSearchTimerRef.current) {
      clearTimeout(sourceOrderSearchTimerRef.current);
    }
    sourceOrderSearchTimerRef.current = setTimeout(() => {
      if (form.c_bpartner_id) {
        fetchSourceOrders(form.c_bpartner_id, inputValue, 1, false);
      }
    }, 300);
  };

  const handleSourceOrderScrollToBottom = () => {
    if (!sourceOrdersLoading && sourceOrdersHasMore && form.c_bpartner_id) {
      fetchSourceOrders(form.c_bpartner_id, sourceOrdersSearch, sourceOrdersPage + 1, true);
    }
  };

  const handleSourceOrderChange = (soObj) => {
    if (!soObj) {
      setForm((p) => ({ ...p, c_order_id: '', c_bpartner_location_id: '' }));
      return;
    }
    const locId = soObj.c_bpartner_location_id ? String(soObj.c_bpartner_location_id) : '';
    if (locId) {
      setCustomerLocations((prev) => {
        if (prev.some((l) => String(l.id) === locId)) return prev;
        return [
          { id: soObj.c_bpartner_location_id, text: soObj.location_text || locId },
          ...prev,
        ];
      });
    }
    setForm((p) => ({
      ...p,
      c_order_id: String(soObj.id),
      c_bpartner_location_id: locId,
      poreference: soObj.poreference || p.poreference,
      doreference: soObj.doreference || p.doreference,
    }));
  };

  const handleSaveHeader = async () => {
    if (!form.org_id || !form.warehouse_id || !form.c_bpartner_id || !form.c_order_id || !form.movement_date) {
      showAlertModal(
        'Required Fields Missing',
        'Please complete Organization, Warehouse, Customer, Source Order, and Movement Date.',
        'warning'
      );
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload = {
        org_id: Number(form.org_id),
        warehouse_id: Number(form.warehouse_id),
        movement_date: form.movement_date,
        movement_date_rev: form.movement_date_rev,
        plantime: form.plantime,
        c_bpartner_id: Number(form.c_bpartner_id),
        c_bpartner_location_id: form.c_bpartner_location_id ? Number(form.c_bpartner_location_id) : 0,
        c_order_id: Number(form.c_order_id),
        c_doctype_id: form.c_doctype_id ? Number(form.c_doctype_id) : 1000011,
        deliveryviarule: form.deliveryviarule || 'D',
        freightcostrule: form.freightcostrule || 'I',
        m_shipper_id: form.m_shipper_id ? Number(form.m_shipper_id) : 0,
        adw_tms_tnkb_id: form.adw_tms_tnkb_id ? Number(form.adw_tms_tnkb_id) : 0,
        salesrep_id: form.salesrep_id ? Number(form.salesrep_id) : 0,
        poreference: form.poreference,
        doreference: form.doreference,
        description: form.description,
      };
      if (isNew) {
        const res = await customerShipmentApi.create(payload, { client_id: clientId, user_id: userId });
        if (res?.success && res.data?.m_inout_id) {
          showToast('Customer Shipment created successfully.');
          const enc = encryptDocumentId(res.data.m_inout_id);
          navigate(`/customer-shipment?documentID=${encodeURIComponent(enc)}`, { replace: true });
        }
      } else {
        await customerShipmentApi.update(shipmentId, payload);
        showToast('Customer Shipment updated successfully.');
        await fetchDetail(true);
      }
    } catch (err) {
      showAlertModal('Save Failed', err?.response?.data?.message || 'Failed to save customer shipment.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const executeProcess = async (docAction) => {
    setProcessing(true);
    try {
      const res = await customerShipmentApi.process(shipmentId, docAction);
      setDocActionOpen(false);
      setActionPendingConfirm(null);
      const newId = res?.data?.new_id;
      if (newId) {
        showToast(res?.data?.message || 'Customer Shipment reversed. Opening new draft...');
        const enc = encryptDocumentId(newId);
        navigate(`/customer-shipment?documentID=${encodeURIComponent(enc)}`, { replace: true });
        return;
      }
      showToast('Document processed successfully.');
      await fetchDetail(true);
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
      await customerShipmentApi.remove(shipmentId);
      setDeleteDocModalOpen(false);
      navigate('/customer-shipment');
    } catch (err) {
      setDeleteDocModalOpen(false);
      setDeletingDoc(false);
      showAlertModal('Delete Failed', err?.response?.data?.message || 'Failed to delete shipment.', 'error');
    }
  };

  const stopCamera = useCallback(() => {
    if (scanTimerRef.current) {
      clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const handleBarcodeScanned = useCallback(
    (rawCode) => {
      const code = String(rawCode || '').trim();
      if (!code) return;
      stopCamera();
      setScannerOpen(false);
      setManualBarcode('');

      const lower = code.toLowerCase();
      const matched = validSoLines.find(
        (l) =>
          String(l.product_code || '').trim().toLowerCase() === lower ||
          String(l.product_name || '').trim().toLowerCase() === lower
      );

      if (!matched) {
        setLineForm((prev) => ({
          ...prev,
          m_product_id: '',
          c_orderline_id: 0,
          product_label: '',
          uom_symbol: '',
          uom_precision: 0,
          onhand_qty: 0,
        }));
        showAlertModal(
          'Invalid Product Barcode',
          `Scanned barcode "${code}" was not found in the selected Source Order (${shipment?.so_documentno || '-'}). Please scan a valid product from this Source Order.`,
          'warning'
        );
        return;
      }

      const prec = matched.uom_precision ?? 0;
      const defaultQty = Number(matched.remaining_qty || 0) > 0 ? matched.remaining_qty : 1;
      const locId = lineForm.m_locator_id || (locators[0]?.id ? String(locators[0].id) : '');
      setLineForm((prev) => ({
        ...prev,
        m_product_id: matched.m_product_id,
        c_orderline_id: matched.c_orderline_id || 0,
        product_label: `${matched.product_code ? `${matched.product_code} - ` : ''}${matched.product_name}`,
        uom_symbol: matched.uom_name || '',
        uom_precision: prec,
        m_locator_id: locId,
        qty: formatNum(defaultQty, prec),
        description: prev.description || matched.description || '',
      }));
      if (matched.m_product_id && locId) {
        customerShipmentApi
          .getLocatorOnhand(matched.m_product_id, locId)
          .then((res) => setLineForm((p) => ({ ...p, onhand_qty: res?.data?.onhand_qty ?? 0 })))
          .catch(() => {});
      }
      showToast(`Product "${matched.product_code || matched.product_name}" verified from Source Order.`);
    },
    [validSoLines, shipment?.so_documentno, lineForm.m_locator_id, locators, stopCamera]
  );

  useEffect(() => {
    if (!scannerOpen) {
      stopCamera();
      return;
    }
    let cancelled = false;
    setScannerError('');

    const startCamera = async () => {
      if (!navigator?.mediaDevices?.getUserMedia) {
        setScannerError('Camera API is not available in this browser. Use manual barcode input below.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }

        if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
          const detector = new window.BarcodeDetector({
            formats: [
              'qr_code',
              'code_128',
              'code_39',
              'ean_13',
              'ean_8',
              'upc_a',
              'upc_e',
              'itf',
              'codabar',
              'data_matrix',
            ],
          });
          scanTimerRef.current = setInterval(async () => {
            if (!videoRef.current || videoRef.current.readyState < 2) return;
            try {
              const barcodes = await detector.detect(videoRef.current);
              if (barcodes && barcodes.length > 0 && barcodes[0]?.rawValue) {
                handleBarcodeScanned(barcodes[0].rawValue);
              }
            } catch {
              // ignore frame decode error
            }
          }, 300);
        } else {
          setScannerError(
            'Live barcode detection is not supported in this browser. Please enter or scan barcode into the input below.'
          );
        }
      } catch (err) {
        setScannerError(err?.message || 'Unable to access camera. Check browser permissions or use manual input below.');
      }
    };

    startCamera();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [scannerOpen, stopCamera, handleBarcodeScanned]);

  const openPrintPreview = async () => {
    setPrintOpen(true);
    setPrintLoading(true);
    try {
      const res = await customerShipmentApi.getPrintConfigs();
      const list = res?.data?.templates || [];
      setPrintTemplates(list);
      const def = list.find((t) => t.is_default) || list[0];
      if (def) {
        setSelectedPrintTplId(def.id);
      }
    } catch {
      setPrintTemplates([]);
    } finally {
      setPrintLoading(false);
    }
  };

  useEffect(() => {
    if (!printOpen || !shipment) return;
    const tpl = printTemplates.find((t) => t.id === selectedPrintTplId) || printTemplates[0];
    if (!tpl) return;
    let active = true;
    setPrintLoading(true);
    (async () => {
      try {
        const allLinesRes = await customerShipmentApi.getLines(shipmentId, { page: 1, per_page: 500 });
        const allLines = allLinesRes?.data?.data || lines;
        const doc = await generateCustomerShipmentPdf(shipment, allLines, tpl);
        if (!active) return;
        const url = URL.createObjectURL(doc.output('blob'));
        setPrintPdfUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
      } catch {
        // ignore
      } finally {
        if (active) setPrintLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [printOpen, selectedPrintTplId, printTemplates, shipment, shipmentId, lines]);

  const handleDownloadPrintPdf = async () => {
    const tpl = printTemplates.find((t) => t.id === selectedPrintTplId) || printTemplates[0];
    if (!tpl || !shipment) return;
    const allLinesRes = await customerShipmentApi.getLines(shipmentId, { page: 1, per_page: 500 }).catch(() => null);
    const allLines = allLinesRes?.data?.data || lines;
    const doc = await generateCustomerShipmentPdf(shipment, allLines, tpl);
    doc.save(`Customer_Shipment_${shipment.documentno || shipmentId}.pdf`);
  };

  const handlePrintPdf = () => {
    if (printIframeRef.current && printIframeRef.current.contentWindow) {
      try {
        printIframeRef.current.contentWindow.focus();
        printIframeRef.current.contentWindow.print();
      } catch (e) {
        console.warn('Iframe print failed, falling back to window print:', e);
        if (printPdfUrl) {
          const printWindow = window.open(printPdfUrl, '_blank');
          if (printWindow) {
            printWindow.onload = () => printWindow.print();
          }
        }
      }
    }
  };

  const openAddLine = async () => {
    const orderId = Number(form.c_order_id || shipment?.c_order_id || 0);
    if (!orderId) {
      showAlertModal('No Source Order', 'This shipment is not linked to a Source Sales Order.', 'warning');
      return;
    }
    setEditingLine(null);
    setProductQuery('');
    setLineForm({
      m_product_id: '',
      c_orderline_id: 0,
      product_label: '',
      uom_symbol: '',
      uom_precision: 0,
      m_locator_id: locators[0]?.id ? String(locators[0].id) : '',
      onhand_qty: 0,
      qty: '1',
      description: '',
    });
    setLineFormOpen(true);
    try {
      const res = await customerShipmentApi.getSourceSOLines(orderId);
      setValidSoLines(res?.data || []);
    } catch {
      setValidSoLines([]);
    }
  };

  const openEditLine = (line) => {
    const prec = line.uom_precision ?? 0;
    setEditingLine(line);
    setProductQuery(line.product_code || line.product_name || '');
    setLineForm({
      m_product_id: line.m_product_id,
      product_label: `${line.product_code ? `${line.product_code} - ` : ''}${line.product_name}`,
      uom_symbol: line.uom_name || '',
      uom_precision: prec,
      m_locator_id: line.m_locator_id ? String(line.m_locator_id) : '',
      onhand_qty: line.onhand_qty ?? 0,
      qty: formatNum(line.qty ?? 1, prec),
      description: line.description || '',
    });
    setLineFormOpen(true);
  };

  const refreshOnhand = async (prodId, locId) => {
    if (!prodId || !locId) return;
    try {
      const res = await customerShipmentApi.getLocatorOnhand(prodId, locId);
      setLineForm((p) => ({ ...p, onhand_qty: res?.data?.onhand_qty ?? 0 }));
    } catch {
      // ignore
    }
  };

  const handleSaveLine = async (e) => {
    e.preventDefault();
    if (!lineForm.m_product_id) {
      showAlertModal(
        'Product Required',
        'Please scan a valid product barcode from the selected Source Order before saving.',
        'warning'
      );
      return;
    }
    setLineSaving(true);
    try {
      const payload = {
        m_product_id: Number(lineForm.m_product_id),
        c_orderline_id: Number(lineForm.c_orderline_id || 0),
        qty: parseFormattedNum(lineForm.qty),
        m_locator_id: lineForm.m_locator_id ? Number(lineForm.m_locator_id) : 0,
        description: lineForm.description || '',
      };
      if (editingLine) {
        await customerShipmentApi.updateLine(shipmentId, editingLine.m_inoutline_id, payload);
        showToast('Shipment line updated.');
      } else {
        await customerShipmentApi.createLine(shipmentId, payload);
        showToast('Shipment line added.');
      }
      setLineFormOpen(false);
      await fetchLines();
    } catch (err) {
      showAlertModal('Save Line Failed', err?.response?.data?.message || 'Failed to save shipment line.', 'error');
    } finally {
      setLineSaving(false);
    }
  };

  const handleConfirmDeleteLines = async () => {
    if (selectedLineIds.length === 0) return;
    setDeletingLines(true);
    try {
      await Promise.all(selectedLineIds.map((id) => customerShipmentApi.deleteLine(shipmentId, id)));
      const count = selectedLineIds.length;
      setSelectedLineIds([]);
      setDeleteLineModalOpen(false);
      setLineFormOpen(false);
      showToast(count === 1 ? 'Shipment line deleted.' : `${count} shipment lines deleted.`);
      await fetchLines();
    } catch (err) {
      setDeleteLineModalOpen(false);
      showAlertModal('Delete Failed', err?.response?.data?.message || 'Failed to delete line(s).', 'error');
    } finally {
      setDeletingLines(false);
    }
  };

  const openImportFromSO = async () => {
    const orderId = Number(form.c_order_id || shipment?.c_order_id || 0);
    if (!orderId) {
      showAlertModal('No Source Order', 'This shipment is not linked to a Source Sales Order.', 'warning');
      return;
    }
    setSoSearch('');
    setSoLocatorId(locators[0]?.id ? String(locators[0].id) : '');
    setSoImportOpen(true);
    setSoLinesLoading(true);
    try {
      const res = await customerShipmentApi.getSourceSOLines(orderId);
      setSoLines(
        (res?.data || []).map((l) => ({
          ...l,
          selected: false,
          ship_qty: l.remaining_qty > 0 ? String(l.remaining_qty) : '0',
        }))
      );
    } catch {
      setSoLines([]);
    } finally {
      setSoLinesLoading(false);
    }
  };

  const handleConfirmImportFromSO = async () => {
    const chosen = soLines.filter((l) => l.selected && parseFormattedNum(l.ship_qty) > 0);
    if (chosen.length === 0) return;
    setSoImporting(true);
    let imported = 0;
    const errs = [];
    for (const item of chosen) {
      try {
        await customerShipmentApi.createLine(shipmentId, {
          m_product_id: item.m_product_id,
          m_locator_id: soLocatorId ? Number(soLocatorId) : 0,
          qty: parseFormattedNum(item.ship_qty),
          c_orderline_id: item.c_orderline_id,
          description: item.description || '',
        });
        imported++;
      } catch (err) {
        errs.push(err?.response?.data?.message || item.product_code);
      }
    }
    setSoImporting(false);
    setSoImportOpen(false);
    await fetchLines();
    if (errs.length > 0) {
      showAlertModal('Partial Import', `Imported ${imported} line(s). Errors: ${errs.join('; ')}`, 'warning');
    } else {
      showToast(`Imported ${imported} line(s) from Source Order.`);
    }
  };

  const handleUploadAttachment = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const lowerName = (file.name || '').toLowerCase();
    const parts = lowerName.split('.');
    const forbiddenExts = new Set(['php', 'phtml', 'jsp', 'asp', 'aspx', 'exe', 'sh', 'bat', 'cmd', 'svg', 'html', 'js']);
    const allowedExts = new Set(['pdf', 'jpg', 'jpeg', 'png', 'webp', 'gif', 'xlsx', 'xls', 'csv', 'doc', 'docx', 'txt']);
    const finalExt = parts.length > 1 ? parts[parts.length - 1] : '';
    if (parts.length < 2 || parts.slice(1).some((p) => forbiddenExts.has(p)) || !allowedExts.has(finalExt)) {
      showAlertModal('Security Check Failed', `File "${file.name}" is blocked for security reasons.`, 'error');
      e.target.value = '';
      return;
    }
    const maxMB = moduleConfig?.max_attachment_size_mb || 10;
    if (file.size > maxMB * 1024 * 1024) {
      showAlertModal('File Too Large', `File exceeds the ${maxMB}MB limit configured in System Configs.`, 'warning');
      e.target.value = '';
      return;
    }
    setAttUploading(true);
    try {
      await customerShipmentApi.uploadAttachment(shipmentId, file);
      showToast('Attachment uploaded.');
      await fetchAttachments();
    } catch (err) {
      showAlertModal('Upload Failed', err?.response?.data?.message || 'Failed to upload attachment.', 'error');
    } finally {
      setAttUploading(false);
      e.target.value = '';
    }
  };

  const handleDownloadAttachment = async (name) => {
    try {
      const blob = await customerShipmentApi.downloadAttachmentBlob(shipmentId, name);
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
      const blob = await customerShipmentApi.downloadAttachmentBlob(shipmentId, fileName);
      const url = window.URL.createObjectURL(blob);
      setPreviewAtt({ name: fileName, url });
    } catch {
      setPreviewAtt(null);
      showAlertModal('Preview Failed', `Unable to load preview for "${fileName}".`, 'error');
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleConfirmDeleteAttachment = async () => {
    if (!deleteAttTarget) return;
    setDeletingAtt(true);
    try {
      await customerShipmentApi.deleteAttachment(shipmentId, deleteAttTarget);
      setDeleteAttTarget(null);
      showToast('Attachment deleted.');
      await fetchAttachments();
    } catch (err) {
      setDeleteAttTarget(null);
      showAlertModal('Delete Failed', err?.response?.data?.message || 'Failed to delete attachment.', 'error');
    } finally {
      setDeletingAtt(false);
    }
  };

  const isReadOnly = !isNew && shipment?.is_read_only;
  const canEditLines = !isNew && shipment?.is_line_editable;
  const isDraft = !isNew && shipment?.docstatus === 'DR';
  const hasLines = !isNew && linesTotal > 0;

  const availableActions = useMemo(() => {
    if (!shipment) return [];
    const list = [];
    if (shipment.docstatus === 'DR' || shipment.docstatus === 'IP') {
      list.push({ code: 'CO', label: 'Complete', desc: 'Complete and post this Customer Shipment', icon: CheckCircle2, confirm: 'Are you sure you want to complete this Customer Shipment?' });
      list.push({ code: 'VO', label: 'Void', desc: 'Void this Customer Shipment permanently', icon: Ban, confirm: 'Are you sure you want to void this Customer Shipment?' });
    }
    if (shipment.docstatus === 'CO') {
      list.push({
        code: 'RE',
        label: 'Reverse / Re-Activate',
        desc: 'Void this shipment and create a new editable Draft with the same Document No',
        icon: RotateCcw,
        confirm: 'Reverse / Re-Activate this Customer Shipment? The current document will be voided and a new Draft copy with the same Document No will be created.',
      });
      list.push({ code: 'RC', label: 'Reverse - Correct', desc: 'Reverse this completed Customer Shipment', icon: RotateCcw, confirm: 'Are you sure you want to reverse this completed Customer Shipment?' });
    }
    return list;
  }, [shipment]);

  const rowCls = 'grid grid-cols-1 sm:grid-cols-3 sm:items-center gap-2 sm:gap-4';
  const rowLabelCls = `text-xs font-mono font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`;
  const inputCls = `w-full h-[38px] px-3.5 text-xs font-mono border rounded-lg outline-none transition-colors ${
    isDark
      ? 'bg-slate-950/70 border-slate-800 text-slate-200 placeholder:text-slate-500 focus:border-cyan-500/60 disabled:opacity-70'
      : 'bg-white border-slate-200 text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 disabled:bg-slate-50 disabled:text-slate-500'
  }`;
  const readonlyInputCls = `w-full h-[38px] px-3.5 text-xs font-mono border rounded-lg cursor-default ${
    isDark ? 'bg-slate-950/70 border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-500'
  }`;

  return (
    <ModuleLayout title={isNew ? 'New Customer Shipment' : `Customer Shipment ${shipment?.documentno || ''}`}>
      <div className="max-w-[1600px] mx-auto space-y-5">
        {loading ? (
          <div className="py-20">
            <PageLoader message="Loading Customer Shipment..." />
          </div>
        ) : (
          <>
            {/* Top Action Bar */}
            <motion.div
              initial={{ opacity: 0, y: 12, filter: 'blur(4px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => navigate('/customer-shipment')}
                  className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                    isDark ? 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 shadow-sm'
                  }`}
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h1 className={`text-lg sm:text-xl font-extrabold font-mono tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                      {isNew ? 'New Customer Shipment' : shipment?.documentno || `#${shipmentId}`}
                    </h1>
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold border ${getStatusBadge(isNew ? 'DR' : shipment?.docstatus, isDark)}`}>
                      {isNew ? 'Drafted' : shipment?.status_label || shipment?.docstatus}
                    </span>
                  </div>
                  {!isNew && shipment && (
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                      {shipment.customer_name} &bull; Source SO: <strong className={isDark ? 'text-cyan-400' : 'text-blue-600'}>{shipment.so_documentno || '-'}</strong>
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 self-start sm:self-center">
                {!isReadOnly && (
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    type="button"
                    onClick={handleSaveHeader}
                    disabled={saving || processing}
                    title={isNew ? 'Create Customer Shipment' : 'Save Changes'}
                    className="p-2.5 rounded-xl text-white bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 shadow-md shadow-indigo-500/20 transition-all cursor-pointer disabled:opacity-50"
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  </motion.button>
                )}

                {shipmentId && (
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    type="button"
                    onClick={openPrintPreview}
                    disabled={saving || processing}
                    title="Print Document"
                    className={`p-2.5 rounded-xl border transition-all cursor-pointer shadow-sm ${
                      isDark ? 'bg-slate-900 border-slate-800 text-slate-300 hover:text-indigo-400' : 'bg-white border-slate-200 text-slate-700 hover:text-indigo-600'
                    }`}
                  >
                    <Printer className="w-4 h-4" />
                  </motion.button>
                )}

                {shipmentId && availableActions.length > 0 && (
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    type="button"
                    onClick={() => setDocActionOpen(true)}
                    disabled={saving || processing}
                    title="Document Action"
                    className={`p-2.5 rounded-xl border transition-all cursor-pointer shadow-sm ${
                      isDark ? 'bg-slate-900 border-slate-800 text-slate-300 hover:text-cyan-400' : 'bg-white border-slate-200 text-slate-700 hover:text-cyan-600'
                    }`}
                  >
                    {processing ? <Loader2 className="w-4 h-4 animate-spin text-cyan-400" /> : <Settings className="w-4 h-4" />}
                  </motion.button>
                )}

                {shipmentId && isDraft && (
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    type="button"
                    onClick={() => setDeleteDocModalOpen(true)}
                    disabled={saving || processing || deletingDoc}
                    title="Delete Customer Shipment"
                    className="p-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 transition-all cursor-pointer shadow-sm"
                  >
                    <Trash2 className="w-4 h-4" />
                  </motion.button>
                )}
              </div>
            </motion.div>

            {toast && (
              <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-mono">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{toast}</span>
              </div>
            )}

            {error && (
              <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-mono">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Unified Tabbed Card */}
            <motion.div
              initial={{ opacity: 0, y: 16, filter: 'blur(3px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              transition={{ duration: 0.4, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
              className={`rounded-2xl border shadow-sm overflow-hidden ${isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200'}`}
            >
              <div className={`border-b px-4 sm:px-8 ${isDark ? 'border-slate-800 bg-slate-950/40' : 'border-slate-200 bg-white'}`}>
                <nav className="-mb-px flex space-x-4 sm:space-x-8 overflow-x-auto">
                  {[
                    { id: 'header', label: 'Header Details', icon: FileText, disabled: false },
                    { id: 'lines', label: 'Shipment Lines', icon: Layers, count: linesTotal, disabled: isNew },
                    { id: 'attachments', label: 'Attachments', icon: Paperclip, count: attachments.length, disabled: isNew },
                    { id: 'chat', label: 'Discussion', icon: MessageSquare, count: chatCount, disabled: isNew },
                    { id: 'changelogs', label: 'Audit Logs', icon: History, count: auditLogCount, disabled: isNew },
                  ].map((tab) => {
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

              {tabLoading ? (
                <div className="py-16">
                  <PageLoader
                    message={
                      activeTab === 'lines'
                        ? 'Refreshing Shipment Lines...'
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
                  {/* HEADER TAB */}
                  {activeTab === 'header' && (
                    <div className="p-6 sm:p-8 space-y-6">
                      <div>
                        <h3 className={`text-sm font-bold uppercase tracking-wider font-mono flex items-center mb-2.5 ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                          <span className="w-1 h-5 bg-cyan-400 rounded mr-3 inline-block" />
                          General Information
                        </h3>
                        <div className={`grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3.5 p-5 rounded-xl border shadow-sm ${isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'}`}>
                          <div className="space-y-2.5">
                            <div className={rowCls}>
                              <label className={rowLabelCls}>Client</label>
                              <div className="col-span-1 sm:col-span-2">
                                <input type="text" readOnly value={shipment?.client_name || options?.client_name || ''} className={readonlyInputCls} />
                              </div>
                            </div>
                            <div className={rowCls}>
                              <label className={rowLabelCls}>Document No</label>
                              <div className="col-span-1 sm:col-span-2">
                                <input type="text" readOnly value={shipment?.documentno || '** Auto Generated **'} className={`${readonlyInputCls} font-bold`} />
                              </div>
                            </div>
                            <div className={rowCls}>
                              <label className={rowLabelCls}>
                                Document Type
                                {hasLines && <Lock className="w-3 h-3 inline ml-1 text-slate-400" />}
                              </label>
                              <div className="col-span-1 sm:col-span-2">
                                <Select
                                  styles={customSelectStyles}
                                  menuPortalTarget={document.body}
                                  menuPosition="fixed"
                                  isDisabled={isReadOnly || hasLines}
                                  options={(options?.doc_types || []).map((d) => ({ value: String(d.id), label: d.text }))}
                                  value={(options?.doc_types || []).map((d) => ({ value: String(d.id), label: d.text })).find((o) => o.value === form.c_doctype_id) || null}
                                  onChange={(opt) => setForm((p) => ({ ...p, c_doctype_id: opt?.value || '' }))}
                                />
                              </div>
                            </div>
                            <div className={rowCls}>
                              <label className={rowLabelCls}>
                                Customer <span className="text-rose-500">*</span>
                                {hasLines && <Lock className="w-3 h-3 inline ml-1 text-slate-400" />}
                              </label>
                              <div className="col-span-1 sm:col-span-2">
                                <Select
                                  styles={customSelectStyles}
                                  menuPortalTarget={document.body}
                                  menuPosition="fixed"
                                  isDisabled={isReadOnly || hasLines}
                                  options={(options?.customers || []).map((c) => ({ value: String(c.id), label: c.text }))}
                                  value={(options?.customers || []).map((c) => ({ value: String(c.id), label: c.text })).find((o) => o.value === form.c_bpartner_id) || null}
                                  onChange={(opt) => handleCustomerChange(opt?.value || '')}
                                  placeholder="Select Customer..."
                                />
                              </div>
                            </div>
                            <div className={rowCls}>
                              <label className={rowLabelCls}>
                                Source Order <span className="text-rose-500">*</span>
                                {hasLines && <Lock className="w-3 h-3 inline ml-1 text-slate-400" />}
                              </label>
                              <div className="col-span-1 sm:col-span-2">
                                <Select
                                  styles={customSelectStyles}
                                  menuPortalTarget={document.body}
                                  menuPosition="fixed"
                                  isDisabled={isReadOnly || hasLines || !form.c_bpartner_id}
                                  isLoading={sourceOrdersLoading}
                                  filterOption={() => true}
                                  options={sourceOrders.map((o) => ({ value: String(o.id), label: o.text, raw: o }))}
                                  value={
                                    sourceOrders
                                      .map((o) => ({ value: String(o.id), label: o.text, raw: o }))
                                      .find((o) => o.value === form.c_order_id) ||
                                    (form.c_order_id
                                      ? {
                                          value: form.c_order_id,
                                          label: shipment?.so_documentno || form.c_order_id,
                                          raw: null,
                                        }
                                      : null)
                                  }
                                  onInputChange={handleSourceOrderInputChange}
                                  onMenuScrollToBottom={handleSourceOrderScrollToBottom}
                                  onChange={(opt) => handleSourceOrderChange(opt?.raw || null)}
                                  placeholder="Select Sales Order / Delivery Schedule..."
                                />
                              </div>
                            </div>
                            <div className={rowCls}>
                              <label className={rowLabelCls}>
                                Customer Location
                                {Boolean(form.c_order_id) && <Lock className="w-3 h-3 inline ml-1 text-slate-400" />}
                              </label>
                              <div className="col-span-1 sm:col-span-2">
                                <Select
                                  styles={customSelectStyles}
                                  menuPortalTarget={document.body}
                                  menuPosition="fixed"
                                  isDisabled={isReadOnly || !form.c_bpartner_id || Boolean(form.c_order_id)}
                                  options={customerLocations.map((l) => ({ value: String(l.id), label: l.text }))}
                                  value={
                                    customerLocations
                                      .map((l) => ({ value: String(l.id), label: l.text }))
                                      .find((o) => o.value === form.c_bpartner_location_id) ||
                                    (form.c_bpartner_location_id
                                      ? {
                                          value: form.c_bpartner_location_id,
                                          label: shipment?.location_name || form.c_bpartner_location_id,
                                        }
                                      : null)
                                  }
                                  onChange={(opt) => setForm((p) => ({ ...p, c_bpartner_location_id: opt?.value || '' }))}
                                  placeholder="Auto-filled from Source Order..."
                                />
                              </div>
                            </div>
                          </div>

                          <div className="space-y-2.5">
                            <div className={rowCls}>
                              <label className={rowLabelCls}>
                                Organization <span className="text-rose-500">*</span>
                                {!isNew && <Lock className="w-3 h-3 inline ml-1 text-slate-400" />}
                              </label>
                              <div className="col-span-1 sm:col-span-2">
                                <Select
                                  styles={customSelectStyles}
                                  menuPortalTarget={document.body}
                                  menuPosition="fixed"
                                  isDisabled={!isNew || isReadOnly}
                                  options={(options?.organizations || []).map((o) => ({ value: String(o.id), label: o.text }))}
                                  value={(options?.organizations || []).map((o) => ({ value: String(o.id), label: o.text })).find((o) => o.value === form.org_id) || null}
                                  onChange={(opt) => handleOrgChange(opt?.value || '')}
                                />
                              </div>
                            </div>
                            <div className={rowCls}>
                              <label className={rowLabelCls}>
                                Warehouse <span className="text-rose-500">*</span>
                                {hasLines && <Lock className="w-3 h-3 inline ml-1 text-slate-400" />}
                              </label>
                              <div className="col-span-1 sm:col-span-2">
                                <Select
                                  styles={customSelectStyles}
                                  menuPortalTarget={document.body}
                                  menuPosition="fixed"
                                  isDisabled={isReadOnly || hasLines}
                                  options={warehouses.map((w) => ({ value: String(w.id), label: w.text }))}
                                  value={warehouses.map((w) => ({ value: String(w.id), label: w.text })).find((o) => o.value === form.warehouse_id) || null}
                                  onChange={(opt) => setForm((p) => ({ ...p, warehouse_id: opt?.value || '' }))}
                                />
                              </div>
                            </div>
                            <div className={rowCls}>
                              <label className={rowLabelCls}>Movement Date <span className="text-rose-500">*</span></label>
                              <div className="col-span-1 sm:col-span-2">
                                <CustomDatePicker
                                  value={form.movement_date}
                                  disabled={isReadOnly}
                                  isDark={isDark}
                                  onChange={(val) => setForm((p) => ({ ...p, movement_date: val }))}
                                />
                              </div>
                            </div>
                            <div className={rowCls}>
                              <label className={rowLabelCls}>Movement Date Rev</label>
                              <div className="col-span-1 sm:col-span-2">
                                <CustomDatePicker
                                  value={form.movement_date_rev}
                                  disabled={isReadOnly}
                                  isDark={isDark}
                                  onChange={(val) => setForm((p) => ({ ...p, movement_date_rev: val }))}
                                  placeholder="Optional revision date..."
                                />
                              </div>
                            </div>
                            <div className={rowCls}>
                              <label className={rowLabelCls}>Plan Time</label>
                              <div className="col-span-1 sm:col-span-2">
                                <input
                                  type="time"
                                  disabled={isReadOnly}
                                  value={form.plantime}
                                  onChange={(e) => setForm((p) => ({ ...p, plantime: e.target.value }))}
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
                                  placeholder="Shipment notes..."
                                  className={`w-full px-3.5 py-2 text-xs font-mono border rounded-lg outline-none resize-none ${
                                    isDark ? 'bg-slate-950/70 border-slate-800 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                                  }`}
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Section 2: Shipping & Logistics */}
                      <div>
                        <h3 className={`text-sm font-bold uppercase tracking-wider font-mono flex items-center mb-2.5 ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                          <span className="w-1 h-5 bg-indigo-500 rounded mr-3 inline-block" />
                          Shipping &amp; Logistics
                        </h3>
                        <div className={`grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3.5 p-5 rounded-xl border shadow-sm ${isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'}`}>
                          <div className="space-y-2.5">
                            <div className={rowCls}>
                              <label className={rowLabelCls}>Delivery Via</label>
                              <div className="col-span-1 sm:col-span-2">
                                <Select
                                  styles={customSelectStyles}
                                  menuPortalTarget={document.body}
                                  menuPosition="fixed"
                                  isDisabled={isReadOnly}
                                  options={(options?.delivery_via_rules || []).map((r) => ({ value: r.value, label: r.label }))}
                                  value={(options?.delivery_via_rules || []).map((r) => ({ value: r.value, label: r.label })).find((o) => o.value === form.deliveryviarule) || null}
                                  onChange={(opt) => setForm((p) => ({ ...p, deliveryviarule: opt?.value || 'D' }))}
                                />
                              </div>
                            </div>
                            <div className={rowCls}>
                              <label className={rowLabelCls}>Freight Cost Rule</label>
                              <div className="col-span-1 sm:col-span-2">
                                <Select
                                  styles={customSelectStyles}
                                  menuPortalTarget={document.body}
                                  menuPosition="fixed"
                                  isDisabled={isReadOnly}
                                  options={(options?.freight_cost_rules || []).map((r) => ({ value: r.value, label: r.label }))}
                                  value={(options?.freight_cost_rules || []).map((r) => ({ value: r.value, label: r.label })).find((o) => o.value === form.freightcostrule) || null}
                                  onChange={(opt) => setForm((p) => ({ ...p, freightcostrule: opt?.value || 'I' }))}
                                />
                              </div>
                            </div>
                            <div className={rowCls}>
                              <label className={rowLabelCls}>Shipper</label>
                              <div className="col-span-1 sm:col-span-2">
                                <Select
                                  styles={customSelectStyles}
                                  menuPortalTarget={document.body}
                                  menuPosition="fixed"
                                  isClearable
                                  isDisabled={isReadOnly || form.deliveryviarule !== 'S'}
                                  options={(options?.shippers || []).map((s) => ({ value: String(s.id), label: s.text }))}
                                  value={(options?.shippers || []).map((s) => ({ value: String(s.id), label: s.text })).find((o) => o.value === form.m_shipper_id) || null}
                                  onChange={(opt) => setForm((p) => ({ ...p, m_shipper_id: opt?.value || '' }))}
                                  placeholder="Select Shipper..."
                                />
                              </div>
                            </div>
                            <div className={rowCls}>
                              <label className={rowLabelCls}>Unit</label>
                              <div className="col-span-1 sm:col-span-2">
                                <Select
                                  styles={customSelectStyles}
                                  menuPortalTarget={document.body}
                                  menuPosition="fixed"
                                  isClearable
                                  isDisabled={isReadOnly}
                                  options={(options?.units || []).map((u) => ({ value: String(u.id), label: u.text }))}
                                  value={(options?.units || []).map((u) => ({ value: String(u.id), label: u.text })).find((o) => o.value === form.adw_tms_tnkb_id) || null}
                                  onChange={(opt) => setForm((p) => ({ ...p, adw_tms_tnkb_id: opt?.value || '' }))}
                                  placeholder="Select Unit / Vehicle..."
                                />
                              </div>
                            </div>
                          </div>
                          <div className="space-y-2.5">
                            <div className={rowCls}>
                              <label className={rowLabelCls}>PO Reference</label>
                              <div className="col-span-1 sm:col-span-2">
                                <input type="text" disabled={isReadOnly} value={form.poreference} onChange={(e) => setForm((p) => ({ ...p, poreference: e.target.value }))} className={inputCls} />
                              </div>
                            </div>
                            <div className={rowCls}>
                              <label className={rowLabelCls}>DO Reference</label>
                              <div className="col-span-1 sm:col-span-2">
                                <input type="text" disabled={isReadOnly} value={form.doreference} onChange={(e) => setForm((p) => ({ ...p, doreference: e.target.value }))} className={inputCls} />
                              </div>
                            </div>
                            <div className={rowCls}>
                              <label className={rowLabelCls}>Driver Name</label>
                              <div className="col-span-1 sm:col-span-2">
                                <Select
                                  styles={customSelectStyles}
                                  menuPortalTarget={document.body}
                                  menuPosition="fixed"
                                  isClearable
                                  isDisabled={isReadOnly}
                                  options={(options?.sales_reps || []).map((u) => ({ value: String(u.id), label: u.text }))}
                                  value={(options?.sales_reps || []).map((u) => ({ value: String(u.id), label: u.text })).find((o) => o.value === form.salesrep_id) || null}
                                  onChange={(opt) => setForm((p) => ({ ...p, salesrep_id: opt?.value || '' }))}
                                  placeholder="Select Driver Name..."
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* SHIPMENT LINES TAB */}
                  {activeTab === 'lines' && !isNew && (
                    <div className="p-6 sm:p-8 space-y-5 w-full">
                      {lineFormOpen ? (
                        <form onSubmit={handleSaveLine} className="space-y-5">
                          <div className={`p-4 sm:p-5 rounded-2xl border flex items-center gap-3.5 ${isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-white border-slate-200'}`}>
                            <button
                              type="button"
                              onClick={() => setLineFormOpen(false)}
                              className={`w-9 h-9 rounded-full border flex items-center justify-center cursor-pointer ${isDark ? 'bg-slate-950 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-600'}`}
                            >
                              <ArrowLeft className="w-4 h-4" />
                            </button>
                            <div>
                              <h3 className={`text-base font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                                {editingLine ? `Edit Shipment Line #${editingLine.line}` : 'Add Shipment Line'}
                              </h3>
                              <p className="text-xs font-mono text-slate-400">Update movement quantity and description</p>
                            </div>
                          </div>

                          <div className={`p-5 sm:p-6 rounded-2xl border space-y-5 text-xs font-mono ${isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-white border-slate-200'}`}>
                            <div>
                              <div className="flex items-center justify-between mb-1.5">
                                <label className="text-[11px] uppercase font-semibold text-slate-500">
                                  Product <span className="text-rose-500">*</span>
                                  <Lock className="w-3 h-3 inline ml-1 text-slate-400" />
                                </label>
                                {lineForm.uom_symbol && <span className="text-[11px] font-bold text-cyan-500">UOM: {lineForm.uom_symbol}</span>}
                              </div>
                              <div className="flex items-center gap-2">
                                <div className="flex-1 min-w-0">
                                  <Select
                                    styles={customSelectStyles}
                                    menuPortalTarget={document.body}
                                    menuPosition="fixed"
                                    isDisabled
                                    options={productResults.map((p) => ({ value: String(p.id), label: p.text, raw: p }))}
                                    value={lineForm.m_product_id ? { value: String(lineForm.m_product_id), label: lineForm.product_label } : null}
                                    placeholder={editingLine ? 'Product...' : 'Scan product barcode to select...'}
                                  />
                                </div>
                                {!editingLine && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setManualBarcode('');
                                      setScannerOpen(true);
                                    }}
                                    title="Scan Product Barcode"
                                    className="h-[38px] px-3.5 rounded-lg bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white text-xs font-mono font-bold inline-flex items-center gap-1.5 shadow-sm transition cursor-pointer flex-shrink-0"
                                  >
                                    <Camera className="w-4 h-4" />
                                    <span>Scan</span>
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                              <div>
                                <label className="block text-[11px] uppercase font-semibold text-slate-500 mb-1.5">
                                  Locator
                                  <Lock className="w-3 h-3 inline ml-1 text-slate-400" />
                                </label>
                                <Select
                                  styles={customSelectStyles}
                                  menuPortalTarget={document.body}
                                  menuPosition="fixed"
                                  isDisabled
                                  options={locators.map((l) => ({ value: String(l.id), label: l.text }))}
                                  value={locators.map((l) => ({ value: String(l.id), label: l.text })).find((o) => o.value === lineForm.m_locator_id) || null}
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] uppercase font-semibold text-slate-500 mb-1.5">On-Hand Qty</label>
                                <input type="text" readOnly value={formatNum(lineForm.onhand_qty, lineForm.uom_precision ?? 0)} className={`${readonlyInputCls} text-right font-bold`} />
                              </div>
                              <div>
                                <label className="block text-[11px] uppercase font-semibold text-slate-500 mb-1.5">Movement Qty <span className="text-rose-500">*</span></label>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  required
                                  value={lineForm.qty}
                                  onChange={(e) => /^[\d,]*\.?\d*$/.test(e.target.value) && setLineForm((p) => ({ ...p, qty: e.target.value }))}
                                  onBlur={() => setLineForm((p) => ({ ...p, qty: formatNum(parseFormattedNum(p.qty), p.uom_precision ?? 0) }))}
                                  className={`${inputCls} text-right font-bold`}
                                />
                              </div>
                            </div>

                            <div>
                              <label className="block text-[11px] uppercase font-semibold text-slate-500 mb-1.5">Description</label>
                              <input type="text" value={lineForm.description} onChange={(e) => setLineForm((p) => ({ ...p, description: e.target.value }))} className={inputCls} />
                            </div>

                            <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                              <button type="button" onClick={() => setLineFormOpen(false)} className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-bold cursor-pointer">Cancel</button>
                              <button type="submit" disabled={lineSaving} className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 text-white font-bold cursor-pointer disabled:opacity-50">
                                {lineSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                <span>{editingLine ? 'Update Line' : 'Add Line'}</span>
                              </button>
                            </div>
                          </div>
                        </form>
                      ) : (
                        <>
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 flex items-center justify-center">
                                <Layers className="w-4 h-4" />
                              </div>
                              <h3
                                className={`text-sm sm:text-base font-bold tracking-tight font-mono ${
                                  isDark ? 'text-white' : 'text-slate-900'
                                }`}
                              >
                                Shipment Lines ({linesTotal})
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
                                    onClick={openImportFromSO}
                                    className={`h-[38px] px-3.5 rounded-xl border text-xs font-mono font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer flex-shrink-0 ${
                                      isDark
                                        ? 'bg-slate-800/90 border-slate-700 text-emerald-400 hover:bg-slate-700'
                                        : 'bg-white border-slate-200 text-emerald-600 hover:bg-emerald-50 shadow-xs'
                                    }`}
                                  >
                                    <PackagePlus className="w-3.5 h-3.5" />
                                    <span>Import from SO</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={openAddLine}
                                    className="h-[38px] px-4 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white text-xs font-mono font-bold shadow-md shadow-indigo-500/20 inline-flex items-center justify-center gap-1.5 transition cursor-pointer flex-shrink-0"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>Add Line</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Table Container (matching /delivery-schedule & /sales-order) */}
                          <div
                            className={`rounded-xl border transition-all duration-300 overflow-hidden w-full min-w-0 max-w-full ${
                              isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
                            }`}
                          >
                            {/* Mobile Card View (< md) */}
                            <div className="block md:hidden p-3 space-y-3">
                              {linesLoading ? (
                                <div className="py-10 px-4 text-center text-xs font-mono text-slate-400">
                                  Loading shipment lines...
                                </div>
                              ) : lines.length === 0 ? (
                                <div className="py-10 px-4 text-center text-xs font-mono text-slate-400">
                                  No shipment lines found.
                                </div>
                              ) : (
                                lines.map((line) => (
                                  <div
                                    key={`mob-line-${line.m_inoutline_id}`}
                                    className={`p-3.5 rounded-2xl border space-y-2.5 ${
                                      isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-slate-50/70 border-slate-200/90'
                                    }`}
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="flex items-start gap-2.5 min-w-0">
                                        {canEditLines && (
                                          <input
                                            type="checkbox"
                                            checked={selectedLineIds.includes(line.m_inoutline_id)}
                                            onChange={(e) =>
                                              setSelectedLineIds((prev) =>
                                                e.target.checked
                                                  ? [...prev, line.m_inoutline_id]
                                                  : prev.filter((id) => id !== line.m_inoutline_id)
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
                                            onClick={() => openEditLine(line)}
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
                                              setSelectedLineIds([line.m_inoutline_id]);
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
                                          Movement Qty ({line.uom_name || '-'})
                                        </span>
                                        <span className="font-bold text-xs text-emerald-500">
                                          {formatNum(line.qty, line.uom_precision ?? 0)}
                                        </span>
                                      </div>
                                      <div
                                        className={`p-2.5 rounded-xl border flex flex-col gap-0.5 ${
                                          isDark ? 'bg-slate-950/50 border-slate-800/80' : 'bg-white border-slate-200'
                                        }`}
                                      >
                                        <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">
                                          Locator
                                        </span>
                                        <span className={`font-bold text-xs truncate ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                                          {line.locator_name || '-'}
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
                                            lines.every((l) => selectedLineIds.includes(l.m_inoutline_id))
                                          }
                                          onChange={(e) => {
                                            const pageIds = lines.map((l) => l.m_inoutline_id);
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
                                    <th className="py-3 px-4">Locator</th>
                                    <th className="py-3 px-4 text-right">Movement Qty</th>
                                    <th className="py-3 px-3">UOM</th>
                                    <th className="py-3 px-4 text-right">On-Hand</th>
                                  </tr>
                                </thead>
                                <tbody className={`divide-y ${isDark ? 'divide-slate-800/80' : 'divide-slate-100'}`}>
                                  {linesLoading ? (
                                    <tr>
                                      <td colSpan={8} className="px-4 py-10 text-center text-slate-400 font-mono">
                                        Loading shipment lines...
                                      </td>
                                    </tr>
                                  ) : lines.length === 0 ? (
                                    <tr>
                                      <td colSpan={8} className="px-4 py-10 text-center text-slate-400 font-mono">
                                        No shipment lines found.
                                      </td>
                                    </tr>
                                  ) : (
                                    lines.map((line, lineIdx) => (
                                      <motion.tr
                                        key={line.m_inoutline_id}
                                        initial={{ opacity: 0, x: -8 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        transition={{
                                          duration: 0.24,
                                          delay: Math.min(lineIdx * 0.03, 0.24),
                                          ease: [0.22, 1, 0.36, 1],
                                        }}
                                        className={`transition-colors ${
                                          isDark ? 'hover:bg-slate-800/50' : 'hover:bg-slate-50/80'
                                        }`}
                                      >
                                        {canEditLines && (
                                          <td className="px-4 py-2.5 text-center">
                                            <input
                                              type="checkbox"
                                              checked={selectedLineIds.includes(line.m_inoutline_id)}
                                              onChange={(e) =>
                                                setSelectedLineIds((prev) =>
                                                  e.target.checked
                                                    ? [...prev, line.m_inoutline_id]
                                                    : prev.filter((id) => id !== line.m_inoutline_id)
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
                                                onClick={() => openEditLine(line)}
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
                                                  setSelectedLineIds([line.m_inoutline_id]);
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
                                        <td className={`px-4 py-2.5 font-mono ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                                          {line.locator_name || '-'}
                                        </td>
                                        <td className="px-4 py-2.5 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                                          {formatNum(line.qty, line.uom_precision ?? 0)}
                                        </td>
                                        <td className="px-3 py-2.5 font-mono text-slate-400">
                                          {line.uom_name || '-'}
                                        </td>
                                        <td className="px-4 py-2.5 text-right font-mono text-slate-400">
                                          {formatNum(line.onhand_qty, line.uom_precision ?? 0)}
                                        </td>
                                      </motion.tr>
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

                  {/* ATTACHMENTS TAB */}
                  {activeTab === 'attachments' && !isNew && (
                    <div className="p-6 sm:p-8 space-y-4">
                      <div className={`flex flex-col sm:flex-row items-center justify-between gap-3 p-4 rounded-xl border ${isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-white border-slate-200 shadow-xs'}`}>
                        <div>
                          <h4 className={`text-xs font-mono font-bold uppercase tracking-wider ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                            Document Attachments ({attachments.length})
                          </h4>
                          <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                            Upload delivery notes, POD, or supporting documents (max {moduleConfig?.max_attachment_size_mb || 10}MB)
                          </p>
                        </div>
                        <label className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 text-white text-xs font-mono font-bold shadow-md cursor-pointer">
                          {attUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                          <span>{attUploading ? 'Uploading...' : 'Upload File'}</span>
                          <input type="file" className="hidden" disabled={attUploading} onChange={handleUploadAttachment} />
                        </label>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        {attLoading ? (
                          <div className="col-span-full py-12 text-center text-slate-400 font-mono text-xs">Loading attachments...</div>
                        ) : attachments.length === 0 ? (
                          <div className={`col-span-full py-12 text-center font-mono text-xs border rounded-xl ${isDark ? 'border-slate-800 text-slate-500' : 'border-slate-200 text-slate-500'}`}>
                            <Paperclip className="w-8 h-8 mx-auto mb-2 opacity-30" />
                            <span>No attachments found for this Customer Shipment.</span>
                          </div>
                        ) : (
                          attachments.map((att, idx) => {
                            const fileName = att.name || 'Attachment';
                            const isPdf = fileName.toLowerCase().endsWith('.pdf');
                            const isImg = ['.jpg', '.jpeg', '.png', '.webp', '.gif'].some((ext) => fileName.toLowerCase().endsWith(ext));
                            return (
                              <div key={`${fileName}-${idx}`} className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 font-mono ${isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200 shadow-xs'}`}>
                                <div className="flex items-center gap-3 min-w-0 flex-1">
                                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${isPdf ? 'bg-rose-500/10 text-rose-500' : isImg ? 'bg-cyan-500/10 text-cyan-400' : 'bg-indigo-500/10 text-indigo-400'}`}>
                                    {isPdf ? <FileText className="w-5 h-5" /> : isImg ? <ImageIcon className="w-5 h-5" /> : <File className="w-5 h-5" />}
                                  </div>
                                  <p className={`text-xs font-bold truncate ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>{fileName}</p>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  {(isPdf || isImg) && (
                                    <button type="button" onClick={() => handlePreviewAttachment(fileName)} className={`p-1.5 rounded-lg border cursor-pointer ${isDark ? 'bg-slate-800 border-slate-700 text-cyan-400' : 'bg-white border-slate-200 text-indigo-600'}`}>
                                      <Eye className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  <button type="button" onClick={() => handleDownloadAttachment(fileName)} className={`p-1.5 rounded-lg border cursor-pointer ${isDark ? 'bg-slate-800 border-slate-700 text-slate-300' : 'bg-white border-slate-200 text-slate-700'}`}>
                                    <Download className="w-3.5 h-3.5" />
                                  </button>
                                  <button type="button" onClick={() => setDeleteAttTarget(fileName)} className="p-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-500 cursor-pointer">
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

                  {/* DISCUSSION / CHAT TAB */}
                  {activeTab === 'chat' && !isNew && shipmentId && (
                    <div className="p-4 sm:p-6">
                      <ReceiptChatTab
                        key={`cs-chat-${shipmentId}-${chatRefreshKey}`}
                        receiptId={shipmentId}
                        displayDocNo={shipment?.documentno || ''}
                        isReadOnly={false}
                        session={session}
                        isDark={isDark}
                        onChatCountChange={setChatCount}
                      />
                    </div>
                  )}

                  {/* AUDIT LOGS TAB */}
                  {activeTab === 'changelogs' && !isNew && shipmentId && (
                    <div className="p-4 sm:p-6">
                      <ReceiptChangeLogTab
                        key={`cs-logs-${shipmentId}-${logsRefreshKey}`}
                        receiptId={shipmentId}
                        isDark={isDark}
                        onTotalLogsChange={setAuditLogCount}
                      />
                    </div>
                  )}
                </>
              )}
            </motion.div>
          </>
        )}
      </div>

      {/* PRINT PREVIEW MODAL */}
      {printOpen &&
        createPortal(
          <div className="fixed inset-0 z-[99999] w-screen h-screen flex items-center justify-center p-2 sm:p-4 overflow-hidden">
            {/* Full Backdrop with Blur covering 100% of viewport */}
            <div
              className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm transition-opacity"
              onClick={() => setPrintOpen(false)}
            />

            {/* Modal Dialog Container */}
            <div
              role="dialog"
              aria-modal="true"
              className={`relative z-10 w-full max-w-5xl h-[92vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden transition-all duration-200 ${
                isDark
                  ? 'bg-slate-900 border-slate-700 text-white'
                  : 'bg-white border-slate-200 text-slate-800'
              }`}
            >
              {/* Modal Header */}
              <div
                className={`flex items-center justify-between px-5 py-3 border-b flex-shrink-0 gap-3 ${
                  isDark
                    ? 'bg-slate-950/70 border-slate-800'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className={`p-2 rounded-xl ${
                      isDark ? 'bg-cyan-500/10 text-cyan-400' : 'bg-cyan-50 text-cyan-600'
                    }`}
                  >
                    <FileText className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold tracking-wide uppercase">
                        Print Preview
                      </h3>
                      <span
                        className={`px-2 py-0.5 rounded text-xs font-mono font-bold ${
                          isDark
                            ? 'bg-slate-800 text-cyan-300 border border-slate-700'
                            : 'bg-slate-100 text-cyan-700 border border-slate-300'
                        }`}
                      >
                        {shipment?.documentno || 'Draft'}
                      </span>
                    </div>
                    <p
                      className={`text-[11px] ${
                        isDark ? 'text-slate-400' : 'text-slate-500'
                      }`}
                    >
                      Customer Shipment • PDF Preview
                    </p>
                  </div>
                </div>

                {/* Template selector & Close button */}
                <div className="flex items-center gap-2">
                  {printTemplates.length > 0 && (
                    <div className="w-56">
                      <Select
                        styles={{
                          ...customSelectStyles,
                          menuPortal: (provided) => ({ ...provided, zIndex: 999999 }),
                        }}
                        options={printTemplates.map((t) => ({
                          value: t.id,
                          label: t.name,
                        }))}
                        value={
                          printTemplates
                            .map((t) => ({
                              value: t.id,
                              label: t.name,
                            }))
                            .find((o) => o.value === selectedPrintTplId) || null
                        }
                        onChange={(opt) => {
                          if (opt) setSelectedPrintTplId(opt.value);
                        }}
                        isSearchable={false}
                        placeholder="Select template..."
                        menuPortalTarget={document.body}
                        menuPosition="fixed"
                      />
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setPrintOpen(false)}
                    className={`p-1.5 rounded-xl border transition cursor-pointer ${
                      isDark
                        ? 'border-slate-700 text-slate-400 hover:text-white hover:bg-slate-800'
                        : 'border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-100'
                    }`}
                    title="Close Preview"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Modal Body / PDF.js Viewer */}
              <div className="flex-1 w-full h-full relative bg-slate-950 flex items-center justify-center overflow-hidden">
                {printLoading && (
                  <div className="flex flex-col items-center gap-3 text-slate-400">
                    <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
                    <p className="text-xs font-medium">Generating PDF preview...</p>
                  </div>
                )}

                {!printLoading && printPdfUrl && (
                  <>
                    <PdfJsViewer
                      url={printPdfUrl}
                      fileName={`Customer_Shipment_${shipment?.documentno || 'Draft'}.pdf`}
                      onPrint={handlePrintPdf}
                      onDownload={handleDownloadPrintPdf}
                    />
                    <iframe
                      ref={printIframeRef}
                      src={printPdfUrl}
                      title={`Customer Shipment ${shipment?.documentno || ''} Print Frame`}
                      className="hidden"
                      style={{ display: 'none' }}
                    />
                  </>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* CAMERA BARCODE SCANNER MODAL */}
      {scannerOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
            onClick={() => setScannerOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden font-mono ${
                isDark ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
              }`}
            >
              <div className={`px-5 py-3.5 border-b flex items-center justify-between ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-cyan-500/15 text-cyan-400 flex items-center justify-center">
                    <Camera className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold">Scan Product Barcode</h3>
                    <p className="text-[10px] text-slate-400">
                      Validated against SO: {shipment?.so_documentno || '-'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setScannerOpen(false)}
                  className="text-slate-400 hover:text-slate-200 p-1 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 space-y-3">
                <div className="relative rounded-xl overflow-hidden bg-black aspect-video flex items-center justify-center">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                  <div className="pointer-events-none absolute inset-6 border-2 border-cyan-400/70 rounded-xl shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
                </div>

                {scannerError && (
                  <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-[11px] flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <span>{scannerError}</span>
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (manualBarcode.trim()) handleBarcodeScanned(manualBarcode);
                  }}
                  className="space-y-1.5"
                >
                  <label className="block text-[10px] uppercase font-bold text-slate-400">
                    Manual / USB Scanner Input
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      autoFocus
                      value={manualBarcode}
                      onChange={(e) => setManualBarcode(e.target.value)}
                      placeholder="Scan or type product code..."
                      className={`${inputCls} flex-1`}
                    />
                    <button
                      type="submit"
                      className="px-4 h-[38px] rounded-lg bg-gradient-to-r from-indigo-500 to-cyan-500 text-white text-xs font-bold cursor-pointer"
                    >
                      Verify
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* IMPORT FROM SOURCE SO MODAL */}
      {soImportOpen &&
        createPortal(
          (() => {
            const q = soSearch.trim().toLowerCase();
            const filteredSoLines = soLines.filter((l) => {
              if (!q) return true;
              return (
                String(l.product_code || '').toLowerCase().includes(q) ||
                String(l.product_name || '').toLowerCase().includes(q) ||
                String(l.description || '').toLowerCase().includes(q)
              );
            });
            const selectableSoLines = filteredSoLines.filter((l) => Number(l.remaining_qty || 0) > 0);
            const selectedSoLines = soLines.filter((l) => l.selected && Number(l.remaining_qty || 0) > 0);
            const selectedCount = selectedSoLines.length;
            const isAllSelectableChecked =
              selectableSoLines.length > 0 && selectableSoLines.every((l) => l.selected);

            const toggleSoLine = (orderLineId) => {
              if (soImporting) return;
              setSoLines((prev) =>
                prev.map((x) =>
                  x.c_orderline_id === orderLineId ? { ...x, selected: !x.selected } : x
                )
              );
            };

            const handleToggleSelectAllSo = () => {
              if (soImporting || selectableSoLines.length === 0) return;
              const targetIds = new Set(selectableSoLines.map((l) => l.c_orderline_id));
              setSoLines((prev) =>
                prev.map((x) =>
                  targetIds.has(x.c_orderline_id) ? { ...x, selected: !isAllSelectableChecked } : x
                )
              );
            };

            const locatorOpts = locators.map((l) => ({ value: String(l.id), label: l.text }));

            return (
              <div
                className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm"
                onClick={() => !soImporting && setSoImportOpen(false)}
              >
                <div
                  role="dialog"
                  aria-modal="true"
                  onClick={(e) => e.stopPropagation()}
                  className={`relative z-10 w-full max-w-3xl max-h-[90vh] rounded-2xl sm:rounded-3xl border shadow-2xl flex flex-col overflow-hidden transition-all duration-200 ${
                    isDark
                      ? 'bg-slate-900 border-slate-800 text-slate-100 shadow-cyan-950/20'
                      : 'bg-white border-slate-200 text-slate-800 shadow-slate-900/15'
                  }`}
                >
                  {/* Modal Header */}
                  <div
                    className={`flex items-center justify-between px-5 sm:px-6 py-4 border-b flex-shrink-0 ${
                      isDark ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400 flex-shrink-0">
                        <ListPlus className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-bold text-sm sm:text-base leading-tight">
                            Import Source Order Lines
                          </h3>
                          {shipment?.so_documentno ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
                              <ShoppingCart className="w-3 h-3" />
                              <span>SO: {shipment.so_documentno}</span>
                            </span>
                          ) : null}
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                          Check one or multiple items from the Source Order selected on Header
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSoImportOpen(false)}
                      disabled={soImporting}
                      aria-label="Close modal"
                      className={`p-2 rounded-xl transition-colors cursor-pointer disabled:opacity-50 ${
                        isDark
                          ? 'hover:bg-slate-800 text-slate-400 hover:text-white'
                          : 'hover:bg-slate-100 text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  {/* Filter & Target Locator Bar */}
                  <div
                    className={`p-4 border-b flex-shrink-0 ${
                      isDark ? 'border-slate-800/60 bg-slate-950/30' : 'border-slate-100 bg-slate-50/60'
                    }`}
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                          Filter SO Items
                        </label>
                        <div className="relative">
                          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-cyan-400" />
                          <input
                            type="text"
                            placeholder="Search product code, name, desc..."
                            value={soSearch}
                            onChange={(e) => setSoSearch(e.target.value)}
                            className={`w-full h-[38px] pl-9 pr-7 rounded-xl border text-xs outline-none transition-all ${
                              isDark
                                ? 'bg-slate-800/80 border-slate-700 text-slate-200 placeholder:text-slate-500 focus:border-cyan-500'
                                : 'bg-white border-slate-200 text-slate-800 placeholder:text-slate-400 focus:border-indigo-500'
                            }`}
                          />
                          {soSearch && (
                            <button
                              type="button"
                              onClick={() => setSoSearch('')}
                              title="Reset filter"
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div>
                        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1 flex items-center gap-1">
                          <Warehouse className="w-3 h-3 text-indigo-400" />
                          <span>Target Warehouse Locator</span>
                        </label>
                        <Select
                          options={locatorOpts}
                          value={
                            locatorOpts.find((l) => String(l.value) === String(soLocatorId)) ||
                            locatorOpts[0] ||
                            null
                          }
                          onChange={(opt) => setSoLocatorId(opt ? String(opt.value) : '')}
                          placeholder="Select Warehouse Locator..."
                          styles={customSelectStyles}
                          menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                          menuPosition="fixed"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Select All Bar */}
                  <div
                    className={`px-5 py-2.5 border-b flex items-center justify-between text-xs select-none flex-shrink-0 ${
                      isDark
                        ? 'border-slate-800/60 bg-slate-900/80 text-slate-300'
                        : 'border-slate-100 bg-white text-slate-700'
                    }`}
                  >
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isAllSelectableChecked}
                        onChange={handleToggleSelectAllSo}
                        disabled={selectableSoLines.length === 0 || soImporting}
                        className="w-4 h-4 rounded text-cyan-500 focus:ring-cyan-500/20 cursor-pointer accent-cyan-500 disabled:opacity-40"
                      />
                      <span className="font-bold">
                        {isAllSelectableChecked ? 'Deselect All Open Lines' : 'Select All Open Lines'}
                      </span>
                    </label>

                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-slate-400">
                        {selectableSoLines.length} open line{selectableSoLines.length === 1 ? '' : 's'}
                      </span>
                      {selectedCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
                          {selectedCount} selected
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Scrollable Card List */}
                  <div className="flex-1 overflow-y-auto p-4 space-y-2.5 min-h-[240px]">
                    {soLinesLoading ? (
                      <div className="py-14 flex flex-col items-center justify-center text-slate-500 text-xs">
                        <Loader2 className="w-6 h-6 animate-spin text-cyan-400 mb-2" />
                        <span>Loading Source Order lines...</span>
                      </div>
                    ) : filteredSoLines.length === 0 ? (
                      <div className="py-14 text-center text-slate-400 text-xs space-y-1">
                        <Package className="w-8 h-8 mx-auto mb-2 opacity-30" />
                        <p className="font-bold text-slate-300">
                          {soSearch
                            ? 'No SO lines matched your search.'
                            : 'No Source Order lines found.'}
                        </p>
                      </div>
                    ) : (
                      filteredSoLines.map((l) => {
                        const id = l.c_orderline_id;
                        const prec = Number(l.uom_precision ?? 0);
                        const isSelected = Boolean(l.selected);
                        const isFullyShipped = Number(l.remaining_qty || 0) <= 0;

                        return (
                          <div
                            key={id}
                            onClick={() => !isFullyShipped && toggleSoLine(id)}
                            className={`p-3.5 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 select-none ${
                              isFullyShipped
                                ? isDark
                                  ? 'bg-slate-900/40 border-slate-800/60 opacity-55 cursor-not-allowed'
                                  : 'bg-slate-50 border-slate-200 opacity-60 cursor-not-allowed'
                                : isSelected
                                ? isDark
                                  ? 'bg-cyan-500/10 border-cyan-500/50 ring-1 ring-cyan-500/30 cursor-pointer'
                                  : 'bg-cyan-50/70 border-cyan-300 ring-1 ring-cyan-300/40 cursor-pointer'
                                : isDark
                                ? 'bg-slate-800/50 border-slate-700/60 hover:bg-slate-800 hover:border-cyan-500/40 cursor-pointer'
                                : 'bg-white border-slate-200 hover:bg-slate-50 hover:border-indigo-300 shadow-xs cursor-pointer'
                            }`}
                          >
                            {/* Left: Checkbox & Product Details */}
                            <div className="flex items-start gap-3 min-w-0 flex-1">
                              <div className="pt-0.5 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  disabled={isFullyShipped || soImporting}
                                  onChange={() => toggleSoLine(id)}
                                  className="w-4 h-4 rounded text-cyan-500 focus:ring-cyan-500/20 cursor-pointer accent-cyan-500 disabled:opacity-40"
                                />
                              </div>

                              <div className="space-y-1 min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 flex-shrink-0">
                                    Line #{l.line}
                                  </span>
                                  {l.product_code && (
                                    <span
                                      className={`text-xs font-bold truncate ${
                                        isDark ? 'text-slate-200' : 'text-slate-800'
                                      }`}
                                    >
                                      {l.product_code}
                                    </span>
                                  )}
                                  {isFullyShipped && (
                                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                                      Fully Shipped
                                    </span>
                                  )}
                                </div>

                                <p
                                  className={`text-xs font-semibold leading-snug ${
                                    isDark ? 'text-slate-200' : 'text-slate-800'
                                  }`}
                                >
                                  {l.product_name}
                                </p>

                                {l.description && (
                                  <p className="text-[11px] italic text-slate-400 truncate">
                                    {l.description}
                                  </p>
                                )}

                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400 pt-0.5">
                                  <span>
                                    Ordered:{' '}
                                    <strong className={isDark ? 'text-slate-200' : 'text-slate-700'}>
                                      {formatNum(l.qty_ordered, prec)} {l.uom_name}
                                    </strong>
                                  </span>
                                  <span>·</span>
                                  <span>
                                    Shipped:{' '}
                                    <strong className={isDark ? 'text-slate-300' : 'text-slate-700'}>
                                      {formatNum(l.already_shipped, prec)}
                                    </strong>
                                  </span>
                                  <span>·</span>
                                  <span>
                                    Open:{' '}
                                    <strong className="text-emerald-400">
                                      {formatNum(l.remaining_qty, prec)} {l.uom_name}
                                    </strong>
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* Right: Ship Quantity Input (when selected) or Open Qty Summary */}
                            <div
                              className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-2 pl-7 sm:pl-3 flex-shrink-0"
                              onClick={(e) => isSelected && e.stopPropagation()}
                            >
                              {isSelected ? (
                                <div className="w-36">
                                  <label className="block text-[10px] text-cyan-400 font-bold uppercase tracking-wider mb-1 text-right">
                                    Qty to Ship ({prec} dec)
                                  </label>
                                  <div className="relative">
                                    <input
                                      type="text"
                                      inputMode="decimal"
                                      value={l.ship_qty ?? ''}
                                      onChange={(e) =>
                                        setSoLines((prev) =>
                                          prev.map((x) =>
                                            x.c_orderline_id === id
                                              ? { ...x, ship_qty: e.target.value }
                                              : x
                                          )
                                        )
                                      }
                                      onBlur={() =>
                                        setSoLines((prev) =>
                                          prev.map((x) => {
                                            if (x.c_orderline_id !== id) return x;
                                            const n = Math.min(
                                              Math.max(0, parseFormattedNum(x.ship_qty)),
                                              Number(x.remaining_qty || 0)
                                            );
                                            return { ...x, ship_qty: formatNum(n, prec) };
                                          })
                                        )
                                      }
                                      disabled={soImporting}
                                      className={`w-full h-[34px] pl-2.5 ${
                                        l.uom_name ? 'pr-11' : 'pr-2.5'
                                      } text-xs font-bold text-right rounded-xl border outline-none transition ${
                                        isDark
                                          ? 'bg-slate-950 border-cyan-500/60 text-white focus:border-cyan-400'
                                          : 'bg-white border-cyan-400 text-slate-900 focus:border-indigo-500'
                                      }`}
                                    />
                                    {l.uom_name && (
                                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[9px] font-bold text-cyan-400 uppercase pointer-events-none">
                                        {l.uom_name}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              ) : (
                                <div className="text-right">
                                  <span
                                    className={`text-xs font-bold block ${
                                      isDark ? 'text-slate-100' : 'text-slate-900'
                                    }`}
                                  >
                                    {formatNum(l.remaining_qty, prec)} {l.uom_name}
                                  </span>
                                  <span className="text-[10px] text-slate-400 flex items-center justify-end gap-1 mt-1">
                                    <span>{isFullyShipped ? 'Closed' : 'Check to import'}</span>
                                    {!isFullyShipped && <Check className="w-3 h-3 opacity-40" />}
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Modal Footer */}
                  <div
                    className={`px-5 sm:px-6 py-3.5 border-t flex flex-col sm:flex-row items-center justify-between gap-3 flex-shrink-0 ${
                      isDark ? 'border-slate-800/80 bg-slate-900/90' : 'border-slate-100 bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-start">
                      <span className="text-xs">
                        Selected:{' '}
                        <strong className={isDark ? 'text-cyan-400' : 'text-indigo-600'}>
                          {selectedCount}
                        </strong>{' '}
                        line item{selectedCount === 1 ? '' : 's'}
                      </span>
                      {selectedCount > 0 && !soImporting && (
                        <button
                          type="button"
                          onClick={() =>
                            setSoLines((prev) => prev.map((x) => ({ ...x, selected: false })))
                          }
                          className="text-[11px] text-slate-400 hover:text-rose-400 transition underline cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
                      <button
                        type="button"
                        onClick={() => setSoImportOpen(false)}
                        disabled={soImporting}
                        className={`px-4 h-[38px] rounded-xl border text-xs font-bold transition cursor-pointer disabled:opacity-50 ${
                          isDark
                            ? 'border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800'
                            : 'border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                        }`}
                      >
                        Cancel
                      </button>

                      <button
                        type="button"
                        onClick={handleConfirmImportFromSO}
                        disabled={selectedCount === 0 || soImporting}
                        className="flex items-center gap-2 px-5 h-[38px] rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white text-xs font-bold shadow-md shadow-indigo-500/20 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        {soImporting ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Importing...</span>
                          </>
                        ) : (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>
                              {selectedCount > 1
                                ? `Import Selected (${selectedCount} Lines)`
                                : selectedCount === 1
                                ? 'Import Selected Line'
                                : 'Select Lines to Import'}
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })(),
          document.body
        )}

      {/* DOCUMENT ACTION MODAL */}
      {docActionOpen &&
        createPortal(
          <div className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => !processing && (setDocActionOpen(false), setActionPendingConfirm(null))}>
            <div onClick={(e) => e.stopPropagation()} className={`w-full max-w-md rounded-2xl border overflow-hidden shadow-2xl font-mono ${isDark ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'}`}>
              <div className={`px-5 py-3.5 border-b flex items-center justify-between ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-cyan-500/10 text-cyan-400 flex items-center justify-center"><Settings className="w-4 h-4" /></div>
                  <div>
                    <h3 className="text-xs font-bold">Document Action</h3>
                    <span className="text-[10px] text-slate-400">Doc: {shipment?.documentno} • Status: {shipment?.status_label}</span>
                  </div>
                </div>
                <button type="button" disabled={processing} onClick={() => (setDocActionOpen(false), setActionPendingConfirm(null))} className="text-slate-400 p-1 cursor-pointer"><X className="w-4 h-4" /></button>
              </div>
              <div className="p-4">
                {actionPendingConfirm ? (() => {
                  const act = availableActions.find((a) => a.code === actionPendingConfirm);
                  const ConfirmIcon = act?.icon || CheckCircle2;
                  return (
                    <div className="space-y-4 py-1 text-center">
                      <div className="w-12 h-12 mx-auto rounded-xl bg-cyan-500/15 text-cyan-500 flex items-center justify-center"><ConfirmIcon className="w-6 h-6" /></div>
                      <h4 className="text-sm font-bold">Confirm {act?.label}?</h4>
                      <p className="text-xs text-slate-400">{act?.confirm}</p>
                      <div className="flex gap-2.5 pt-2">
                        <button type="button" disabled={processing} onClick={() => setActionPendingConfirm(null)} className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer">Back</button>
                        <button type="button" disabled={processing} onClick={() => executeProcess(actionPendingConfirm)} className="flex-1 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer">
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
                        <button key={act.code} type="button" onClick={() => setActionPendingConfirm(act.code)} className={`w-full flex items-center justify-between gap-3 p-3.5 rounded-xl border text-left cursor-pointer ${isDark ? 'bg-slate-950/60 border-slate-800 hover:border-cyan-500/50' : 'bg-slate-50/70 border-slate-200 hover:border-indigo-400'}`}>
                          <div className="flex items-center gap-3">
                            <Icon className="w-4 h-4 text-cyan-500" />
                            <div>
                              <div className="text-xs font-bold">{act.label}</div>
                              <div className="text-[10px] text-slate-400">{act.desc}</div>
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-[10px] font-bold">{act.code}</span>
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

      {/* ATTACHMENT PREVIEW MODAL */}
      {previewAtt &&
        createPortal(
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-2 sm:p-4 bg-black/70 backdrop-blur-sm" onClick={() => { if (previewAtt.url) window.URL.revokeObjectURL(previewAtt.url); setPreviewAtt(null); }}>
            <div onClick={(e) => e.stopPropagation()} className={`w-full max-w-6xl h-[90vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden font-mono ${isDark ? 'bg-slate-900 border-slate-700' : 'bg-white border-slate-200'}`}>
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
                <span className="text-xs font-bold truncate">{previewAtt.name}</span>
                <button type="button" onClick={() => { if (previewAtt.url) window.URL.revokeObjectURL(previewAtt.url); setPreviewAtt(null); }} className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"><X className="w-4 h-4" /></button>
              </div>
              <div className="flex-1 min-h-0 flex items-center justify-center bg-slate-950/20">
                {previewLoading ? (
                  <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
                ) : previewAtt.name.toLowerCase().endsWith('.pdf') && previewAtt.url ? (
                  <div className="w-full h-full"><PdfJsViewer url={previewAtt.url} fileName={previewAtt.name} /></div>
                ) : previewAtt.url ? (
                  <img src={previewAtt.url} alt={previewAtt.name} className="max-h-[75vh] max-w-full object-contain rounded-lg" />
                ) : null}
              </div>
            </div>
          </div>,
          document.body
        )}

      <ConfirmDeleteModal
        isOpen={deleteLineModalOpen}
        onClose={() => !deletingLines && setDeleteLineModalOpen(false)}
        onConfirm={handleConfirmDeleteLines}
        title={selectedLineIds.length > 1 ? `Delete ${selectedLineIds.length} Shipment Lines?` : 'Delete Shipment Line?'}
        loading={deletingLines}
      />
      <ConfirmDeleteModal
        isOpen={deleteDocModalOpen}
        onClose={() => !deletingDoc && setDeleteDocModalOpen(false)}
        onConfirm={handleDeleteOrder}
        title="Delete Customer Shipment?"
        itemName={shipment?.documentno || ''}
        loading={deletingDoc}
      />
      <ConfirmDeleteModal
        isOpen={Boolean(deleteAttTarget)}
        onClose={() => !deletingAtt && setDeleteAttTarget(null)}
        onConfirm={handleConfirmDeleteAttachment}
        title="Delete Attachment?"
        itemName={deleteAttTarget || ''}
        loading={deletingAtt}
      />

      {alertModal.open &&
        createPortal(
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm" onClick={() => setAlertModal((p) => ({ ...p, open: false }))}>
            <div onClick={(e) => e.stopPropagation()} className={`w-full max-w-md rounded-2xl border shadow-2xl p-6 font-mono space-y-4 ${isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'}`}>
              <div className="flex items-start gap-3">
                <AlertCircle className={`w-5 h-5 shrink-0 ${alertModal.type === 'warning' ? 'text-amber-500' : 'text-rose-500'}`} />
                <div>
                  <h3 className="text-sm font-bold">{alertModal.title}</h3>
                  <p className="text-xs text-slate-400 mt-1">{alertModal.message}</p>
                </div>
              </div>
              <div className="flex justify-end">
                <button type="button" onClick={() => setAlertModal((p) => ({ ...p, open: false }))} className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-indigo-500 to-cyan-500 cursor-pointer">OK</button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </ModuleLayout>
  );
}
