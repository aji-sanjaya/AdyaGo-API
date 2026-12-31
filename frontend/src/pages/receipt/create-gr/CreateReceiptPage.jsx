import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import Select from '../../../components/ui/SmartSelect';
import AsyncSelect from 'react-select/async';
import { useAuth } from '../../../context/AuthContext';
import { useTheme } from '../../../context/ThemeContext';
import api from '../../../api/client';
import { receiptApi } from '../../../api/receipt';
import { PaymentJournalsTab } from '../../ap-payment/components/ApPaymentTabs';
import { decryptDocumentId, encryptDocumentId } from '../../../utils/crypto';
import { getCustomSelectStyles } from '../../../components/ui/selectStyles';
import CustomDatePicker from '../../../components/ui/CustomDatePicker';
import ModuleLayout from '../../../layouts/ModuleLayout';
import PageLoader from '../../../components/ui/PageLoader';
import InvalidDocumentState from '../../../components/common/InvalidDocumentState';
import ConfirmDeleteModal from '../../../components/common/ConfirmDeleteModal';
import PdfJsViewer from '../../../components/common/PdfJsViewer';
import ReceiptLineForm from './components/ReceiptLineForm';
import ImportPOLinesModal from './components/ImportPOLinesModal';
import {
  LinkedOrdersTab,
  ReceiptChatTab,
  ReceiptChangeLogTab,
  ReceiptPrintModal,
} from './components/ReceiptTabs';
import {
  ArrowLeft,
  Save,
  Settings,
  Printer,
  Trash2,
  Check,
  AlertCircle,
  Loader2,
  FileText,
  List,
  ShoppingBag,
  Paperclip,
  MessageSquare,
  History,
  Plus,
  Search,
  Package,
  Download,
  Upload,
  Eye,
  File,
  Image,
  X,
  CheckCircle2,
  Ban,
  RotateCcw,
  Lock,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ShoppingCart,
} from 'lucide-react';

const STATUS_LABELS = {
  DR: 'Draft',
  IP: 'In Progress',
  IN: 'Invalid',
  CO: 'Completed',
  CL: 'Closed',
  VO: 'Voided',
  RE: 'Reversed',
};

const ACTION_LABELS = {
  CO: 'Complete',
  VO: 'Void',
  RE: 'Reverse / Re-Activate',
  CL: 'Close',
};

const ACTION_CONFIRM_MESSAGES = {
  CO: 'Complete this Material Receipt and update warehouse inventory quantities in iDempiere?',
  VO: 'Void and cancel this Material Receipt permanently? Any received quantities will be reversed.',
  RE: 'Reverse / Re-Activate this Material Receipt? Please confirm before proceeding.',
  CL: 'Close this Material Receipt permanently so no further modifications can be made?',
};

function formatFileSize(bytes) {
  const b = Number(bytes) || 0;
  if (b <= 0) return '0 B';
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(2)} MB`;
}

function formatAttachmentDate(val) {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function CreateReceiptPage({ documentIdParam }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { session } = useAuth();
  const { isDark } = useTheme();

  const clientId = Number(session?.clientId || session?.client_id || 0);
  const defaultOrgId = Number(session?.orgId || session?.org_id || 0);

  const rawParam =
    documentIdParam ||
    searchParams.get('documentID') ||
    searchParams.get('document_id') ||
    'new';
  const isNew = rawParam === 'new';

  const { targetId, invalidToken } = useMemo(() => {
    if (isNew) return { targetId: 0, invalidToken: false };
    const dec = decryptDocumentId(rawParam);
    const num = Number(dec);
    if (!dec || !num || num <= 0) {
      return { targetId: 0, invalidToken: true };
    }
    return { targetId: num, invalidToken: false };
  }, [rawParam, isNew]);

  const customSelectStyles = useMemo(() => getCustomSelectStyles(isDark), [isDark]);

  // Tabs & Loading States
  const validTabs = ['header', 'lines', 'orders', 'journals', 'attachments', 'chat', 'changelog'];
  const initialTabParam = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState(
    validTabs.includes(initialTabParam) ? initialTabParam : 'header'
  );
  const [loading, setLoading] = useState(true);
  const [tabLoading, setTabLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [processingAction, setProcessingAction] = useState(false);
  const [deletingDoc, setDeletingDoc] = useState(false);
  const [copyingPO, setCopyingPO] = useState(false);

  const [error, setError] = useState(null);
  const [successMessage, setSuccessMessage] = useState(null);

  // Master Options
  const [options, setOptions] = useState({
    client_name: '',
    orgs: [],
    doc_types: [],
    warehouses: [],
    locators: [],
    vendors: [],
    cost_centers: [],
    projects: [],
    users: [],
    open_orders: [],
  });

  // Document Header State
  const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [docHeader, setDocHeader] = useState(null);
  const [orgId, setOrgId] = useState(defaultOrgId ? String(defaultOrgId) : '');
  const [docTypeId, setDocTypeId] = useState('');
  const [movementDate, setMovementDate] = useState(todayStr);
  const [dateAcct, setDateAcct] = useState(todayStr);
  const [poReference, setPoReference] = useState('');
  const [projectId, setProjectId] = useState('');
  const [description, setDescription] = useState('');

  const [vendorId, setVendorId] = useState('');
  const [vendorOption, setVendorOption] = useState(null); // { value, label } for AsyncSelect display
  const [orderId, setOrderId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [costCenterId, setCostCenterId] = useState('');
  const [checkedById, setCheckedById] = useState('');
  const [approvedById, setApprovedById] = useState('');

  // Lines State
  const [docLines, setDocLines] = useState([]);
  const [loadingLines, setLoadingLines] = useState(false);
  const [showLineForm, setShowLineForm] = useState(false);
  const [selectedLineForEdit, setSelectedLineForEdit] = useState(null);
  const [linePendingDelete, setLinePendingDelete] = useState(null);
  const [deletingLineId, setDeletingLineId] = useState(null);
  const [lineSearch, setLineSearch] = useState('');
  const [lineSortBy, setLineSortBy] = useState('line');
  const [lineSortDir, setLineSortDir] = useState('asc');
  const [linePage, setLinePage] = useState(1);
  const lineLimit = 10;

  // Tab Counts
  const [totalLineCount, setTotalLineCount] = useState(0);
  const [orderCount, setOrderCount] = useState(0);
  const [totalAttachmentCount, setTotalAttachmentCount] = useState(0);
  const [chatCount, setChatCount] = useState(0);
  const [changeLogCount, setChangeLogCount] = useState(0);

  // Attachments State
  const fileInputRef = useRef(null);
  const [moduleConfig, setModuleConfig] = useState(null);
  const [attachments, setAttachments] = useState([]);
  const [loadingAttachments, setLoadingAttachments] = useState(false);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [attachmentError, setAttachmentError] = useState(null);
  const [previewAttachment, setPreviewAttachment] = useState(null);
  const [pdfBlobUrl, setPdfBlobUrl] = useState(null);
  const [loadingPdf, setLoadingPdf] = useState(false);
  const [attachmentPendingDelete, setAttachmentPendingDelete] = useState(null);
  const [deletingAttachment, setDeletingAttachment] = useState(false);

  // Modals State
  const [showDocActionModal, setShowDocActionModal] = useState(false);
  const [actionPendingConfirm, setActionPendingConfirm] = useState(null);
  const [showDeleteDocModal, setShowDeleteDocModal] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [showImportPOModal, setShowImportPOModal] = useState(false);

  const currentDocStatus = (docHeader?.docstatus || 'DR').toUpperCase();
  const isReadOnly = !isNew && !['DR', 'IP', 'IN'].includes(currentDocStatus);
  const hasLines = docLines.length > 0 || totalLineCount > 0;

  const displayDocNo = isNew
    ? '** New **'
    : docHeader?.documentno || `#${targetId}`;

  const displayStatus = isNew
    ? 'Draft'
    : docHeader?.status_label ||
      STATUS_LABELS[currentDocStatus] ||
      currentDocStatus;

  const clientDisplayName =
    docHeader?.client_name ||
    options?.client_name ||
    session?.clientName ||
    session?.client_name ||
    'ADYAWINSA';

  const applyHeaderToForm = useCallback((h) => {
    if (!h) return;
    setDocHeader(h);
    setOrgId(h.ad_org_id ? String(h.ad_org_id) : '');
    setDocTypeId(h.c_doctype_id ? String(h.c_doctype_id) : '');
    setMovementDate(
      h.movementdate ? String(h.movementdate).slice(0, 10) : new Date().toISOString().slice(0, 10)
    );
    setDateAcct(
      h.dateacct
        ? String(h.dateacct).slice(0, 10)
        : h.movementdate
        ? String(h.movementdate).slice(0, 10)
        : new Date().toISOString().slice(0, 10)
    );
    setPoReference(h.poreference || '');
    setProjectId(h.c_project_id ? String(h.c_project_id) : '');
    setDescription(h.description || '');
    setVendorId(h.c_bpartner_id ? String(h.c_bpartner_id) : '');
    setVendorOption(h.c_bpartner_id
      ? { value: String(h.c_bpartner_id), label: h.vendor_name || String(h.c_bpartner_id) }
      : null);
    setOrderId(h.c_order_id ? String(h.c_order_id) : '');
    setWarehouseId(h.m_warehouse_id ? String(h.m_warehouse_id) : '');
    setCostCenterId(h.c_costcenter_id ? String(h.c_costcenter_id) : '');
    setCheckedById(h.adw_ad_user_checked_id ? String(h.adw_ad_user_checked_id) : '');
    setApprovedById(h.adw_ad_user_approved_id ? String(h.adw_ad_user_approved_id) : '');
  }, []);

  const refreshCounts = useCallback(async (id) => {
    if (!id) return;
    try {
      const res = await receiptApi.getReceiptCounts(id);
      const c = res?.data || {};
      if (typeof c.lines === 'number') setTotalLineCount(c.lines);
      if (typeof c.orders === 'number') setOrderCount(c.orders);
      if (typeof c.attachments === 'number') setTotalAttachmentCount(c.attachments);
      if (typeof c.chats === 'number') setChatCount(c.chats);
      if (typeof c.change_logs === 'number') setChangeLogCount(c.change_logs);
    } catch {
      // non-fatal
    }
  }, []);

  const refreshReceiptDetail = useCallback(
    async (id = targetId) => {
      if (!id) return;
      const res = await receiptApi.getReceiptDetail(id);
      const data = res?.data || {};
      if (data.header) {
        applyHeaderToForm(data.header);
      }
      const fetchedLines = data.lines || [];
      setDocLines(fetchedLines);
      setTotalLineCount(fetchedLines.length);
      refreshCounts(id);
    },
    [targetId, applyHeaderToForm, refreshCounts]
  );

  const refreshReceiptLines = useCallback(async () => {
    if (!targetId) return;
    setLoadingLines(true);
    try {
      const res = await receiptApi.getReceiptLines(targetId);
      const list = res?.data || [];
      setDocLines(list);
      setTotalLineCount(list.length);
      refreshCounts(targetId);
    } catch (err) {
      setError(err?.response?.data?.message || err?.response?.data?.error || err.message || 'Failed to load receipt lines.');
    } finally {
      setLoadingLines(false);
    }
  }, [targetId, refreshCounts]);

  const loadAttachments = useCallback(async () => {
    if (!targetId) return;
    setLoadingAttachments(true);
    setAttachmentError(null);
    try {
      const res = await receiptApi.getAttachments(targetId);
      const list = res?.data || [];
      setAttachments(list);
      setTotalAttachmentCount(list.length);
    } catch (err) {
      setAttachmentError(
        err?.response?.data?.message || err?.response?.data?.error || err.message || 'Failed to load attachments.'
      );
    } finally {
      setLoadingAttachments(false);
    }
  }, [targetId]);

  // Initial Load
  useEffect(() => {
    let mounted = true;
    if (invalidToken) {
      setLoading(false);
      return;
    }

    const init = async () => {
      setLoading(true);
      setError(null);
      try {
        const optPromise = receiptApi.getMasterOptions({ client_id: clientId });
        const detailPromise = !isNew && targetId ? receiptApi.getReceiptDetail(targetId) : null;
        const countsPromise = !isNew && targetId ? receiptApi.getReceiptCounts(targetId).catch(() => null) : null;

        const [optRes, detailRes, countsRes] = await Promise.all([
          optPromise,
          detailPromise,
          countsPromise,
        ]);

        if (!mounted) return;

        const optData = optRes?.data || {};
        setOptions({
          client_name: optData.client_name || '',
          orgs: optData.orgs || [],
          doc_types: optData.doc_types || [],
          warehouses: optData.warehouses || [],
          locators: optData.locators || [],
          vendors: optData.vendors || [],
          cost_centers: optData.cost_centers || [],
          projects: optData.projects || [],
          users: optData.users || [],
          open_orders: optData.open_orders || [],
        });

        if (isNew) {
          const initialOrg =
            defaultOrgId || (optData.orgs?.[0]?.id ? Number(optData.orgs[0].id) : 0);
          const preferredDocType = (optData.doc_types || []).find((d) => Number(d.id) === 1000014);
          const initialDocType = preferredDocType?.id
            ? String(preferredDocType.id)
            : optData.doc_types?.[0]?.id
              ? String(optData.doc_types[0].id)
              : '';
          const matchingWh =
            (optData.warehouses || []).find(
              (w) => !initialOrg || Number(w.extra_id) === Number(initialOrg)
            ) || optData.warehouses?.[0];

          setOrgId(initialOrg ? String(initialOrg) : '');
          setDocTypeId(initialDocType);
          if (matchingWh?.id) {
            setWarehouseId(String(matchingWh.id));
          }
        } else if (detailRes?.data) {
          applyHeaderToForm(detailRes.data.header);
          const fetchedLines = detailRes.data.lines || [];
          setDocLines(fetchedLines);
          setTotalLineCount(fetchedLines.length);
        }

        if (countsRes?.data) {
          const c = countsRes.data;
          if (typeof c.lines === 'number') setTotalLineCount(c.lines);
          if (typeof c.orders === 'number') setOrderCount(c.orders);
          if (typeof c.attachments === 'number') setTotalAttachmentCount(c.attachments);
          if (typeof c.chats === 'number') setChatCount(c.chats);
          if (typeof c.change_logs === 'number') setChangeLogCount(c.change_logs);
        }
      } catch (err) {
        if (mounted) {
          setError(
            err?.response?.data?.message || err?.response?.data?.error ||
              err.message ||
              'Failed to load Material Receipt details.'
          );
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    init();
    return () => {
      mounted = false;
    };
  }, [isNew, targetId, invalidToken, clientId, defaultOrgId, applyHeaderToForm]);

  // Load PDF blob when previewing a PDF attachment
  useEffect(() => {
    let activeUrl = null;
    if (!previewAttachment || !targetId) {
      setPdfBlobUrl(null);
      return;
    }
    const fileName = previewAttachment.file_name || previewAttachment.filename || '';
    const isPdf =
      previewAttachment.is_pdf || fileName.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      setPdfBlobUrl(null);
      return;
    }

    let cancelled = false;
    setLoadingPdf(true);
    api
      .get(`/receipts/${targetId}/attachments/${encodeURIComponent(fileName)}`, {
        responseType: 'blob',
      })
      .then((res) => {
        if (cancelled) return;
        activeUrl = window.URL.createObjectURL(
          new Blob([res.data], { type: 'application/pdf' })
        );
        setPdfBlobUrl(activeUrl);
      })
      .catch(() => {
        if (!cancelled) setPdfBlobUrl(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingPdf(false);
      });

    return () => {
      cancelled = true;
      if (activeUrl) window.URL.revokeObjectURL(activeUrl);
    };
  }, [previewAttachment, targetId]);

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
    setShowLineForm(false);
    setSelectedLineForEdit(null);
    if (!isNew && targetId) {
      setTabLoading(true);
      const startTime = Date.now();
      try {
        if (nextTab === 'attachments') {
          await loadAttachments();
        } else if (nextTab === 'lines') {
          await refreshReceiptLines();
        } else {
          await receiptApi.getCounts(targetId);
        }
      } catch (err) {
        console.error('Failed to refresh tab data on switch:', err);
      } finally {
        const elapsed = Date.now() - startTime;
        setTimeout(() => setTabLoading(false), Math.max(0, 250 - elapsed));
      }
    }
  };

  // Convert master options for SmartSelect
  const orgSelectOptions = useMemo(
    () => (options.orgs || []).map((o) => ({ value: String(o.id), label: o.text })),
    [options.orgs]
  );

  const docTypeSelectOptions = useMemo(
    () => (options.doc_types || []).map((d) => ({ value: String(d.id), label: d.text })),
    [options.doc_types]
  );

  const projectSelectOptions = useMemo(
    () => (options.projects || []).map((p) => ({ value: String(p.id), label: p.text })),
    [options.projects]
  );

  // Server-side async vendor search — load 25 at a time, search by name/value
  const loadVendorOptions = useCallback(
    (inputValue, callback) => {
      const params = { limit: 25, page: 1 };
      if (clientId) params.client_id = clientId;
      if (inputValue) params.search = inputValue;
      receiptApi
        .getVendors(params)
        .then((res) => {
          const opts = (res?.data || []).map((v) => ({
            value: String(v.id),
            label: v.text,
          }));
          callback(opts);
        })
        .catch(() => callback([]));
    },
    [clientId]
  );

  // vendorOption is kept in state so the label updates immediately when user picks a new vendor

  const poSelectOptions = useMemo(() => {
    const filtered = (options.open_orders || []).filter(
      (po) => !vendorId || !po.extra_id || String(po.extra_id) === String(vendorId)
    );
    const mapped = filtered.map((po) => ({
      value: String(po.id),
      label: po.text,
      vendorId: po.extra_id ? String(po.extra_id) : '',
      warehouseId: po.m_warehouse_id ? String(po.m_warehouse_id) : '',
      costCenterId: po.c_costcenter_id ? String(po.c_costcenter_id) : '',
    }));
    if (
      orderId &&
      docHeader?.order_docno &&
      !mapped.some((o) => o.value === String(orderId))
    ) {
      mapped.unshift({
        value: String(orderId),
        label: `${docHeader.order_docno}${
          docHeader.vendor_name ? ` — ${docHeader.vendor_name}` : ''
        }`,
      });
    }
    return mapped;
  }, [options.open_orders, vendorId, orderId, docHeader]);

  const warehouseSelectOptions = useMemo(() => {
    const all = options.warehouses || [];
    const byOrg = orgId
      ? all.filter((w) => !w.extra_id || String(w.extra_id) === String(orgId))
      : all;
    const source = byOrg.length > 0 ? byOrg : all;
    const mapped = source.map((w) => ({ value: String(w.id), label: w.text }));
    if (
      warehouseId &&
      docHeader?.warehouse_name &&
      !mapped.some((o) => o.value === String(warehouseId))
    ) {
      mapped.unshift({ value: String(warehouseId), label: docHeader.warehouse_name });
    }
    return mapped;
  }, [options.warehouses, orgId, warehouseId, docHeader]);

  const locatorOptionsForWarehouse = useMemo(() => {
    const all = options.locators || [];
    const filtered = warehouseId
      ? all.filter((l) => !l.extra_id || String(l.extra_id) === String(warehouseId))
      : all;
    const source = filtered.length > 0 ? filtered : all;
    return source.map((l) => ({ value: String(l.id), label: l.text }));
  }, [options.locators, warehouseId]);

  const costCenterSelectOptions = useMemo(
    () => (options.cost_centers || []).map((c) => ({ value: String(c.id), label: c.text })),
    [options.cost_centers]
  );

  const userSelectOptions = useMemo(
    () => (options.users || []).map((u) => ({ value: String(u.id), label: u.text })),
    [options.users]
  );

  const totalQtyReceived = useMemo(() => {
    if (docLines.length > 0) {
      return docLines.reduce(
        (acc, l) => acc + (Number(l.movementqty ?? l.qtyentered) || 0),
        0
      );
    }
    return Number(docHeader?.total_qty || 0);
  }, [docLines, docHeader]);

  // Save / Create Header
  const handleSubmit = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    if (isReadOnly) return;

    setError(null);
    setSuccessMessage(null);

    if (!orgId || !docTypeId || !vendorId || !warehouseId) {
      setError('Organization, Document Type, Vendor, and Warehouse are required.');
      setActiveTab('header');
      return;
    }

    const payload = {
      ad_org_id: Number(orgId),
      c_doctype_id: Number(docTypeId),
      m_warehouse_id: Number(warehouseId),
      c_bpartner_id: Number(vendorId),
      c_order_id: orderId ? Number(orderId) : 0,
      c_costcenter_id: costCenterId ? Number(costCenterId) : 0,
      c_project_id: projectId ? Number(projectId) : 0,
      adw_ad_user_checked_id: checkedById ? Number(checkedById) : undefined,
      adw_ad_user_approved_id: approvedById ? Number(approvedById) : undefined,
      movementdate: movementDate,
      dateacct: dateAcct || movementDate,
      poreference: poReference,
      description,
    };

    setSubmitting(true);
    try {
      if (isNew) {
        const res = await receiptApi.createReceipt(payload);
        const createdId = Number(
          res?.data?.id || res?.data?.M_InOut_ID || res?.data?.m_inout_id || 0
        );
        if (createdId > 0) {
          navigate(`/material-receipts?documentID=${encryptDocumentId(createdId)}`, {
            replace: true,
          });
        } else {
          setSuccessMessage('Material Receipt created successfully.');
        }
      } else {
        await receiptApi.updateReceipt(targetId, payload);
        await refreshReceiptDetail(targetId);
        setSuccessMessage('Material Receipt header changes saved successfully.');
      }
    } catch (err) {
      setError(
        err?.response?.data?.message || err?.response?.data?.error ||
          err.message ||
          'Failed to save Material Receipt.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Import Checked Lines from Selected PO Modal
  const handleConfirmImportPOLines = async ({ locatorId: chosenLocatorId, selectedLines }) => {
    const activePoId = Number(orderId || docHeader?.c_order_id || 0);
    if (!activePoId || !targetId || !selectedLines?.length) return;

    setCopyingPO(true);
    setError(null);
    setSuccessMessage(null);
    try {
      // If user selected PO on Header tab without clicking Save yet, persist c_order_id first
      if (orderId && Number(docHeader?.c_order_id || 0) !== Number(orderId) && docLines.length === 0) {
        await receiptApi.updateReceipt(targetId, {
          ad_org_id: Number(orgId),
          c_doctype_id: Number(docTypeId),
          m_warehouse_id: Number(warehouseId),
          c_bpartner_id: Number(vendorId),
          c_order_id: Number(orderId),
          c_costcenter_id: costCenterId ? Number(costCenterId) : 0,
          c_project_id: projectId ? Number(projectId) : 0,
          movementdate: movementDate,
          dateacct: dateAcct || movementDate,
          poreference: poReference,
          description,
        });
      }

      const defaultLocId =
        chosenLocatorId ||
        (locatorOptionsForWarehouse?.[0]?.value
          ? Number(locatorOptionsForWarehouse[0].value)
          : 0);

      const res = await receiptApi.copyLinesFromPO(targetId, {
        c_order_id: activePoId,
        m_locator_id: defaultLocId,
        selected_lines: selectedLines,
      });
      const copied = res?.data?.copied_count ?? res?.created ?? 0;
      setShowImportPOModal(false);
      await refreshReceiptDetail(targetId);
      setSuccessMessage(
        copied > 0
          ? `Successfully imported ${copied} selected line(s) from Purchase Order.`
          : 'No lines were imported from Purchase Order.'
      );
    } catch (err) {
      setError(
        err?.response?.data?.message || err?.response?.data?.error ||
          err.message ||
          'Failed to import lines from Purchase Order.'
      );
    } finally {
      setCopyingPO(false);
    }
  };

  // Document Workflow Action Execution
  const handleExecuteDocAction = async (actionCode) => {
    if (!targetId || !actionCode) return;
    setProcessingAction(true);
    setError(null);
    setSuccessMessage(null);
    try {
      const result = await receiptApi.processReceipt(targetId, actionCode);
      setShowDocActionModal(false);
      setActionPendingConfirm(null);

      // Reverse (RE) creates a new draft document — navigate to it
      const newId = result?.new_id ?? result?.data?.new_id;
      if (actionCode === 'RE' && newId) {
        navigate(`/material-receipts?documentID=${encryptDocumentId(newId)}`, { replace: true });
        return;
      }

      setTabLoading(true);
      await refreshReceiptDetail(targetId);
      setSuccessMessage(
        `Document action "${ACTION_LABELS[actionCode] || actionCode}" executed successfully.`
      );
    } catch (err) {
      setError(
        err?.response?.data?.message || err?.response?.data?.error ||
          err.message ||
          'Failed to execute document action.'
      );
      setShowDocActionModal(false);
      setActionPendingConfirm(null);
    } finally {
      setProcessingAction(false);
      setTabLoading(false);
    }
  };

  // Delete Entire Receipt
  const handleDeleteDocument = async () => {
    if (!targetId) return;
    setDeletingDoc(true);
    setError(null);
    try {
      await receiptApi.deleteReceipt(targetId);
      setShowDeleteDocModal(false);
      navigate('/material-receipts', { replace: true });
    } catch (err) {
      setError(
        err?.response?.data?.message || err?.response?.data?.error ||
          err.message ||
          'Failed to delete Material Receipt.'
      );
      setShowDeleteDocModal(false);
    } finally {
      setDeletingDoc(false);
    }
  };

  // Delete Line Item
  const handleConfirmDeleteLine = async () => {
    if (!linePendingDelete || !targetId) return;
    const lineId = linePendingDelete.id || linePendingDelete.m_inoutline_id;
    setDeletingLineId(lineId);
    setError(null);
    try {
      await receiptApi.deleteReceiptLine(targetId, lineId);
      setLinePendingDelete(null);
      await refreshReceiptDetail(targetId);
      setSuccessMessage('Receipt line item removed.');
    } catch (err) {
      setError(
        err?.response?.data?.message || err?.response?.data?.error ||
          err.message ||
          'Failed to delete receipt line.'
      );
    } finally {
      setDeletingLineId(null);
    }
  };

  const handleLineSaved = async (mode) => {
    await refreshReceiptDetail(targetId);
    setSuccessMessage(
      mode === 'deleted'
        ? 'Receipt line item removed.'
        : mode === 'updated'
        ? 'Receipt line updated successfully.'
        : 'Receipt line added successfully.'
    );
  };

  useEffect(() => {
    receiptApi
      .getModuleConfig()
      .then((res) => {
        if (res?.data?.parameters) setModuleConfig(res.data.parameters);
      })
      .catch(() => {});
  }, []);

  // Attachment Upload & Delete
  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (e.target) e.target.value = '';
    if (!file || !targetId) return;

    const maxMB = moduleConfig?.max_attachment_size_mb || 10;
    if (file.size > maxMB * 1024 * 1024) {
      setAttachmentError(`File size exceeds maximum ${maxMB}MB limit configured in System Configs.`);
      return;
    }

    setUploadingAttachment(true);
    setAttachmentError(null);
    try {
      await receiptApi.uploadAttachment(targetId, file);
      await loadAttachments();
      refreshCounts(targetId);
    } catch (err) {
      setAttachmentError(
        err?.response?.data?.message || err?.response?.data?.error || err.message || 'Failed to upload attachment.'
      );
    } finally {
      setUploadingAttachment(false);
    }
  };

  const handleDeleteAttachment = async () => {
    if (!attachmentPendingDelete || !targetId) return;
    const fileName =
      attachmentPendingDelete.file_name || attachmentPendingDelete.filename;
    setDeletingAttachment(true);
    setAttachmentError(null);
    try {
      await receiptApi.deleteAttachment(targetId, fileName);
      setAttachmentPendingDelete(null);
      await loadAttachments();
      refreshCounts(targetId);
    } catch (err) {
      setAttachmentError(
        err?.response?.data?.message || err?.response?.data?.error || err.message || 'Failed to delete attachment.'
      );
      setAttachmentPendingDelete(null);
    } finally {
      setDeletingAttachment(false);
    }
  };

  // Lines Filtering, Sorting, and Pagination
  const filteredSortedLines = useMemo(() => {
    const q = lineSearch.trim().toLowerCase();
    const filtered = q
      ? docLines.filter(
          (l) =>
            (l.product_name || '').toLowerCase().includes(q) ||
            (l.product_code || '').toLowerCase().includes(q) ||
            (l.locator_name || '').toLowerCase().includes(q) ||
            (l.description || '').toLowerCase().includes(q) ||
            (l.po_documentno || '').toLowerCase().includes(q)
        )
      : [...docLines];

    filtered.sort((a, b) => {
      const dir = lineSortDir === 'asc' ? 1 : -1;
      if (lineSortBy === 'line') {
        return ((Number(a.line) || 0) - (Number(b.line) || 0)) * dir;
      }
      if (lineSortBy === 'movementqty' || lineSortBy === 'qtyordered') {
        return ((Number(a[lineSortBy]) || 0) - (Number(b[lineSortBy]) || 0)) * dir;
      }
      const av = String(a[lineSortBy] || '').toLowerCase();
      const bv = String(b[lineSortBy] || '').toLowerCase();
      return av.localeCompare(bv) * dir;
    });

    return filtered;
  }, [docLines, lineSearch, lineSortBy, lineSortDir]);

  const totalLineRows = filteredSortedLines.length;
  const totalLinePages = Math.max(1, Math.ceil(totalLineRows / lineLimit));
  const paginatedLines = useMemo(() => {
    const start = (linePage - 1) * lineLimit;
    return filteredSortedLines.slice(start, start + lineLimit);
  }, [filteredSortedLines, linePage]);

  const toggleLineSort = (col) => {
    if (lineSortBy === col) {
      setLineSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setLineSortBy(col);
      setLineSortDir('asc');
    }
  };

  const renderLineSortHeader = (label, col, align = 'left', widthCls = '') => {
    const active = lineSortBy === col;
    const justifyCls =
      align === 'right'
        ? 'justify-end text-right'
        : align === 'center'
        ? 'justify-center text-center'
        : 'justify-start text-left';

    return (
      <th
        onClick={() => toggleLineSort(col)}
        className={`px-5 py-3.5 font-semibold cursor-pointer select-none transition-colors hover:text-cyan-400 ${widthCls}`}
      >
        <div className={`inline-flex items-center gap-1 w-full ${justifyCls}`}>
          <span className={active ? 'text-cyan-400' : ''}>{label}</span>
          {active ? (
            lineSortDir === 'asc' ? (
              <ArrowUp className="w-3 h-3 text-cyan-400 flex-shrink-0" />
            ) : (
              <ArrowDown className="w-3 h-3 text-cyan-400 flex-shrink-0" />
            )
          ) : (
            <ArrowUpDown className="w-3 h-3 opacity-35 flex-shrink-0" />
          )}
        </div>
      </th>
    );
  };

  const getLinePageNumbers = () => {
    const pages = [];
    if (totalLinePages <= 5) {
      for (let i = 1; i <= totalLinePages; i += 1) pages.push(i);
    } else {
      pages.push(1);
      if (linePage > 3) pages.push('...');
      for (
        let i = Math.max(2, linePage - 1);
        i <= Math.min(totalLinePages - 1, linePage + 1);
        i += 1
      ) {
        pages.push(i);
      }
      if (linePage < totalLinePages - 2) pages.push('...');
      pages.push(totalLinePages);
    }
    return pages;
  };

  return (
    <ModuleLayout
      pageTitle={isNew ? 'Create Material Receipt' : `Receipt ${displayDocNo}`}
      rootMenuId={1000000}
      rootMenuName="Procurement"
    >
      {loading ? (
        <PageLoader
          message="Loading Material Receipt Details..."
          subtext="Authenticating record and master options from Enterprise Core"
        />
      ) : invalidToken ? (
        <InvalidDocumentState
          moduleName="Material Receipt"
          backUrl="/material-receipts"
          backLabel="Back to Material Receipt List"
          createUrl="/material-receipts/new"
          createLabel="Create New Receipt"
          rawToken={rawParam}
        />
      ) : (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="space-y-6 w-full min-w-0"
        >
          {/* Top Header / Breadcrumb */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div>
                <h1
                  className={`text-xl sm:text-2xl font-bold tracking-tight ${
                    isDark ? 'text-white' : 'text-slate-900'
                  }`}
                >
                  {isNew ? 'New Material Receipt' : displayDocNo}
                </h1>
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-2">
                  {!isNew && (
                    <>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-blue-500/15 text-blue-400 border border-blue-500/30">
                        {displayStatus}
                      </span>
                      <span className="hidden sm:inline">•</span>
                    </>
                  )}
                  <span className="hidden sm:inline">
                    {isNew
                      ? 'Create a new material receipt details'
                      : 'Manage material receipt header, lines, and linked records'}
                  </span>
                </p>
              </div>
            </div>

            {/* Top Right Action Icons Bar */}
            <div className="flex items-center gap-2 sm:gap-2.5 flex-shrink-0">
              {/* Back to List */}
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                type="button"
                onClick={() => navigate('/material-receipts')}
                disabled={submitting || processingAction || deletingDoc}
                title={isNew ? 'Cancel & Back to List' : 'Back to Receipt List'}
                aria-label="Back to List"
                className={`p-2.5 rounded-xl border transition-all cursor-pointer shadow-sm flex items-center justify-center ${
                  isDark
                    ? 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800 hover:text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <ArrowLeft className="w-4 h-4" />
              </motion.button>

              {/* Save Changes / Create Receipt */}
              {!isReadOnly && (
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  type="button"
                  onClick={handleSubmit}
                  disabled={submitting || processingAction || deletingDoc}
                  title={isNew ? 'Create Material Receipt' : 'Save Changes'}
                  aria-label={isNew ? 'Create Material Receipt' : 'Save Changes'}
                  className="p-2.5 rounded-xl text-white bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 shadow-md shadow-indigo-500/20 transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                </motion.button>
              )}

              {/* Document Action (Gear Icon) */}
              {!isNew && (
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  type="button"
                  onClick={() => {
                    setActionPendingConfirm(null);
                    setShowDocActionModal(true);
                  }}
                  disabled={submitting || processingAction || deletingDoc}
                  title="Document Action"
                  aria-label="Document Action"
                  className={`p-2.5 rounded-xl border transition-all cursor-pointer shadow-sm flex items-center justify-center ${
                    isDark
                      ? 'bg-slate-900 border-slate-800 text-slate-300 hover:text-cyan-400 hover:bg-slate-800'
                      : 'bg-white border-slate-200 text-slate-700 hover:text-cyan-600 hover:bg-slate-50'
                  }`}
                >
                  {processingAction ? (
                    <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
                  ) : (
                    <Settings className="w-4 h-4" />
                  )}
                </motion.button>
              )}

              {/* Print Document (Printer Icon) */}
              {!isNew && (
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  type="button"
                  onClick={() => setShowPrintModal(true)}
                  disabled={submitting || processingAction || deletingDoc}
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
              {!isNew && !isReadOnly && (
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  type="button"
                  onClick={() => setShowDeleteDocModal(true)}
                  disabled={submitting || processingAction || deletingDoc}
                  title="Delete Receipt Document"
                  aria-label="Delete Receipt Document"
                  className="p-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 transition-all cursor-pointer shadow-sm flex items-center justify-center"
                >
                  {deletingDoc ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Trash2 className="w-4 h-4" />
                  )}
                </motion.button>
              )}
            </div>
          </div>

          {/* Success Banner */}
          {successMessage && (
            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 dark:text-emerald-400 text-xs font-mono flex items-center gap-3">
              <Check className="w-4 h-4 flex-shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* Error Banner */}
          {error && (
            <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs font-mono flex items-center gap-3">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Main Card with Tabs */}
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
                  onClick={() => !isNew && handleTabChange('lines')}
                  disabled={isNew}
                  title="Receipt Lines"
                  className={`whitespace-nowrap py-3.5 px-1 border-b-2 text-xs font-mono font-semibold flex items-center gap-1.5 sm:gap-2 transition-colors ${
                    isNew
                      ? 'border-transparent text-slate-500 cursor-not-allowed opacity-50'
                      : activeTab === 'lines'
                      ? 'border-cyan-400 text-cyan-400 cursor-pointer'
                      : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer'
                  }`}
                >
                  <List className="w-4 h-4 flex-shrink-0" />
                  <span className="hidden sm:inline">Receipt Lines</span>
                  {!isNew && totalLineCount > 0 && (
                    <span className="px-1.5 py-0.2 sm:px-2 sm:py-0.5 rounded-full text-[9px] sm:text-[10px] font-mono font-bold bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                      {totalLineCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => !isNew && handleTabChange('orders')}
                  disabled={isNew}
                  title="Purchase Orders"
                  className={`whitespace-nowrap py-3.5 px-1 border-b-2 text-xs font-mono font-semibold flex items-center gap-1.5 sm:gap-2 transition-colors ${
                    isNew
                      ? 'border-transparent text-slate-500 cursor-not-allowed opacity-50'
                      : activeTab === 'orders'
                      ? 'border-cyan-400 text-cyan-400 cursor-pointer'
                      : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer'
                  }`}
                >
                  <ShoppingBag className="w-4 h-4 flex-shrink-0" />
                  <span className="hidden sm:inline">Purchase Orders</span>
                  {!isNew && orderCount > 0 && (
                    <span className="px-1.5 py-0.2 sm:px-2 sm:py-0.5 rounded-full text-[9px] sm:text-[10px] font-mono font-bold bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                      {orderCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => !isNew && handleTabChange('journals')}
                  disabled={isNew}
                  title="Journals"
                  className={`whitespace-nowrap py-3.5 px-1 border-b-2 text-xs font-mono font-semibold flex items-center gap-1.5 sm:gap-2 transition-colors ${
                    isNew
                      ? 'border-transparent text-slate-500 cursor-not-allowed opacity-50'
                      : activeTab === 'journals'
                      ? 'border-cyan-400 text-cyan-400 cursor-pointer'
                      : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer'
                  }`}
                >
                  <BookOpen className="w-4 h-4 flex-shrink-0" />
                  <span className="hidden sm:inline">Journals</span>
                </button>

                <button
                  type="button"
                  onClick={() => !isNew && handleTabChange('attachments')}
                  disabled={isNew}
                  title="Attachments"
                  className={`whitespace-nowrap py-3.5 px-1 border-b-2 text-xs font-mono font-semibold flex items-center gap-1.5 sm:gap-2 transition-colors ${
                    isNew
                      ? 'border-transparent text-slate-500 cursor-not-allowed opacity-50'
                      : activeTab === 'attachments'
                      ? 'border-cyan-400 text-cyan-400 cursor-pointer'
                      : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer'
                  }`}
                >
                  <Paperclip className="w-4 h-4 flex-shrink-0" />
                  <span className="hidden sm:inline">Attachments</span>
                  {!isNew && totalAttachmentCount > 0 && (
                    <span className="px-1.5 py-0.2 sm:px-2 sm:py-0.5 rounded-full text-[9px] sm:text-[10px] font-mono font-bold bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                      {totalAttachmentCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => !isNew && handleTabChange('chat')}
                  disabled={isNew}
                  title="Discussions"
                  className={`whitespace-nowrap py-3.5 px-1 border-b-2 text-xs font-mono font-semibold flex items-center gap-1.5 sm:gap-2 transition-colors ${
                    isNew
                      ? 'border-transparent text-slate-500 cursor-not-allowed opacity-50'
                      : activeTab === 'chat'
                      ? 'border-cyan-400 text-cyan-400 cursor-pointer'
                      : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer'
                  }`}
                >
                  <MessageSquare className="w-4 h-4 flex-shrink-0" />
                  <span className="hidden sm:inline">Discussions</span>
                  {!isNew && chatCount > 0 && (
                    <span className="px-1.5 py-0.2 sm:px-2 sm:py-0.5 rounded-full text-[9px] sm:text-[10px] font-mono font-bold bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                      {chatCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => !isNew && handleTabChange('changelog')}
                  disabled={isNew}
                  title="Audit Logs"
                  className={`whitespace-nowrap py-3.5 px-1 border-b-2 text-xs font-mono font-semibold flex items-center gap-1.5 sm:gap-2 transition-colors ${
                    isNew
                      ? 'border-transparent text-slate-500 cursor-not-allowed opacity-50'
                      : activeTab === 'changelog'
                      ? 'border-cyan-400 text-cyan-400 cursor-pointer'
                      : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer'
                  }`}
                >
                  <History className="w-4 h-4 flex-shrink-0" />
                  <span className="hidden sm:inline">Audit Logs</span>
                  {!isNew && changeLogCount > 0 && (
                    <span className="px-1.5 py-0.2 sm:px-2 sm:py-0.5 rounded-full text-[9px] sm:text-[10px] font-mono font-bold bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                      {changeLogCount}
                    </span>
                  )}
                </button>
              </nav>
            </div>

            {/* Tab Loading Overlay */}
            {tabLoading && (
              <div className="py-16">
                <PageLoader
                  message={
                    activeTab === 'lines'
                      ? 'Refreshing Receipt Lines...'
                      : activeTab === 'orders'
                      ? 'Loading Linked Purchase Orders...'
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
            )}

            {/* TAB CONTENT: HEADER DETAILS */}
            {!tabLoading && activeTab === 'header' && (
              <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-6">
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
                      <div className="grid grid-cols-1 sm:grid-cols-3 sm:items-center gap-2 sm:gap-4">
                        <label className="text-left sm:text-right text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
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
                      <div className="grid grid-cols-1 sm:grid-cols-3 sm:items-center gap-2 sm:gap-4">
                        <label className="text-left sm:text-right text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                          Document No
                        </label>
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
                      <div className="grid grid-cols-1 sm:grid-cols-3 sm:items-center gap-2 sm:gap-4">
                        <label className="text-left sm:text-right text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                          Document Type <span className="text-rose-500 ml-0.5">*</span>
                        </label>
                        <div className="col-span-1 sm:col-span-2">
                          <Select
                            options={docTypeSelectOptions}
                            value={
                              docTypeSelectOptions.find((o) => o.value === String(docTypeId)) ||
                              null
                            }
                            onChange={(opt) => setDocTypeId(opt ? opt.value : '')}
                            isDisabled={!isNew || isReadOnly}
                            placeholder="Select Document Type..."
                            styles={customSelectStyles}
                            menuPortalTarget={document.body}
                            menuPosition="fixed"
                          />
                        </div>
                      </div>

                      {/* Order Reference (Delivery Note) */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 sm:items-center gap-2 sm:gap-4">
                        <label className="text-left sm:text-right text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                          Order Reference
                        </label>
                        <div className="col-span-1 sm:col-span-2">
                          <input
                            type="text"
                            value={poReference}
                            onChange={(e) => setPoReference(e.target.value)}
                            readOnly={isReadOnly}
                            placeholder="Supplier DN No..."
                            className={`w-full h-[38px] px-3.5 text-xs font-mono border rounded-lg outline-none transition-colors ${
                              isReadOnly ? 'cursor-not-allowed opacity-70' : ''
                            } ${
                              isDark
                                ? 'bg-slate-950/70 border-slate-800 text-slate-200 placeholder:text-slate-500 focus:border-cyan-500/60'
                                : 'bg-white border-slate-200 text-slate-800 placeholder:text-slate-400 focus:border-indigo-500'
                            }`}
                          />
                        </div>
                      </div>

                      {/* Description */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 sm:items-start gap-2 sm:gap-4">
                        <label className="text-left sm:text-right text-xs font-mono font-semibold text-slate-500 dark:text-slate-400 sm:pt-2">
                          Description
                        </label>
                        <div className="col-span-1 sm:col-span-2">
                          <textarea
                            rows={3}
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            readOnly={isReadOnly}
                            placeholder="Receipt remarks, gate pass notes, or vehicle info..."
                            className={`w-full px-3.5 py-2 text-xs font-mono border rounded-lg outline-none transition-colors resize-none ${
                              isReadOnly ? 'cursor-not-allowed opacity-70' : ''
                            } ${
                              isDark
                                ? 'bg-slate-950/70 border-slate-800 text-slate-200 placeholder:text-slate-500 focus:border-cyan-500/60'
                                : 'bg-white border-slate-200 text-slate-800 placeholder:text-slate-400 focus:border-indigo-500'
                            }`}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Right Column */}
                    <div className="space-y-2.5">
                      {/* Organization */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 sm:items-center gap-2 sm:gap-4">
                        <label className="text-left sm:text-right text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                          Organization <span className="text-rose-500 ml-0.5">*</span>
                        </label>
                        <div className="col-span-1 sm:col-span-2">
                          <Select
                            options={orgSelectOptions}
                            value={
                              orgSelectOptions.find((o) => o.value === String(orgId)) || null
                            }
                            onChange={(opt) => {
                              const nextOrg = opt ? opt.value : '';
                              setOrgId(nextOrg);
                              const matchWh = (options.warehouses || []).find(
                                (w) => String(w.extra_id) === String(nextOrg)
                              );
                              if (matchWh) setWarehouseId(String(matchWh.id));
                            }}
                            isDisabled={!isNew || hasLines || isReadOnly}
                            placeholder="Select Organization..."
                            styles={customSelectStyles}
                            menuPortalTarget={document.body}
                            menuPosition="fixed"
                          />
                        </div>
                      </div>

                      {/* Movement Date */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 sm:items-center gap-2 sm:gap-4">
                        <label className="text-left sm:text-right text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                          Movement Date <span className="text-rose-500 ml-0.5">*</span>
                        </label>
                        <div className="col-span-1 sm:col-span-2">
                          <CustomDatePicker
                            value={movementDate}
                            onChange={(val) => {
                              setMovementDate(val);
                              if (!dateAcct || dateAcct === movementDate) {
                                setDateAcct(val);
                              }
                            }}
                            disabled={isReadOnly}
                            isDark={isDark}
                          />
                        </div>
                      </div>

                      {/* Accounting Date */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 sm:items-center gap-2 sm:gap-4">
                        <label className="text-left sm:text-right text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                          Accounting Date <span className="text-rose-500 ml-0.5">*</span>
                        </label>
                        <div className="col-span-1 sm:col-span-2">
                          <CustomDatePicker
                            value={dateAcct}
                            onChange={(val) => setDateAcct(val)}
                            disabled={isReadOnly}
                            isDark={isDark}
                          />
                        </div>
                      </div>

                      {/* Project */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 sm:items-center gap-2 sm:gap-4">
                        <label className="text-left sm:text-right text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                          Project
                        </label>
                        <div className="col-span-1 sm:col-span-2">
                          <Select
                            options={projectSelectOptions}
                            value={
                              projectSelectOptions.find(
                                (o) => o.value === String(projectId)
                              ) || null
                            }
                            onChange={(opt) => setProjectId(opt ? opt.value : '')}
                            isClearable
                            isDisabled={isReadOnly}
                            placeholder="Optional Project..."
                            styles={customSelectStyles}
                            menuPortalTarget={document.body}
                            menuPosition="fixed"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Section 2: Material Receipt Details */}
                <div>
                  <h3
                    className={`text-sm font-bold uppercase tracking-wider font-mono flex items-center mb-2.5 ${
                      isDark ? 'text-slate-200' : 'text-slate-800'
                    }`}
                  >
                    <span className="w-1 h-5 bg-blue-500 rounded mr-3 inline-block" />
                    Material Receipt Details
                  </h3>

                  <div
                    className={`grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3.5 p-5 rounded-xl border shadow-sm ${
                      isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'
                    }`}
                  >
                    {/* Left Column */}
                    <div className="space-y-2.5">
                      {/* Vendor */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 sm:items-center gap-2 sm:gap-4">
                        <label className="text-left sm:text-right text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                          Vendor <span className="text-rose-500 ml-0.5">*</span>
                        </label>
                        <div className="col-span-1 sm:col-span-2">
                          <AsyncSelect
                            cacheOptions
                            defaultOptions
                            loadOptions={loadVendorOptions}
                            value={vendorOption}
                            onChange={(opt) => {
                              setVendorOption(opt);
                              const nextVendor = opt ? opt.value : '';
                              setVendorId(nextVendor);
                              if (orderId) {
                                const curPo = (options.open_orders || []).find(
                                  (p) => String(p.id) === String(orderId)
                                );
                                if (
                                  curPo &&
                                  nextVendor &&
                                  String(curPo.extra_id) !== String(nextVendor)
                                ) {
                                  setOrderId('');
                                }
                              }
                            }}
                            isDisabled={isReadOnly || hasLines}
                            placeholder="Search vendor / supplier..."
                            styles={customSelectStyles}
                            menuPortalTarget={document.body}
                            menuPosition="fixed"
                            noOptionsMessage={({ inputValue }) =>
                              inputValue ? 'No vendor found' : 'Type to search...'
                            }
                            loadingMessage={() => 'Loading...'}
                          />
                        </div>
                      </div>

                      {/* Purchase Order */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 sm:items-center gap-2 sm:gap-4">
                        <label className="text-left sm:text-right text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                          Purchase Order
                        </label>
                        <div className="col-span-1 sm:col-span-2">
                          <Select
                            options={poSelectOptions}
                            value={
                              poSelectOptions.find((o) => o.value === String(orderId)) ||
                              null
                            }
                            onChange={(opt) => {
                              if (!opt) {
                                setOrderId('');
                                return;
                              }
                              setOrderId(opt.value);
                              if (opt.vendorId) setVendorId(opt.vendorId);
                              if (opt.warehouseId) setWarehouseId(opt.warehouseId);
                              if (opt.costCenterId && Number(opt.costCenterId) > 0) {
                                setCostCenterId(opt.costCenterId);
                              }
                            }}
                            isClearable
                            isDisabled={isReadOnly || hasLines}
                            placeholder="Optional completed PO..."
                            styles={customSelectStyles}
                            menuPortalTarget={document.body}
                            menuPosition="fixed"
                          />
                        </div>
                      </div>

                      {/* Warehouse */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 sm:items-center gap-2 sm:gap-4">
                        <label className="text-left sm:text-right text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                          Warehouse <span className="text-rose-500 ml-0.5">*</span>
                        </label>
                        <div className="col-span-1 sm:col-span-2">
                          <Select
                            options={warehouseSelectOptions}
                            value={
                              warehouseSelectOptions.find(
                                (o) => o.value === String(warehouseId)
                              ) || null
                            }
                            onChange={(opt) => setWarehouseId(opt ? opt.value : '')}
                            isDisabled={isReadOnly || hasLines}
                            placeholder="Select Warehouse..."
                            styles={customSelectStyles}
                            menuPortalTarget={document.body}
                            menuPosition="fixed"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Right Column */}
                    <div className="space-y-2.5">
                      {/* Cost Center */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 sm:items-center gap-2 sm:gap-4">
                        <label className="text-left sm:text-right text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                          Cost Center
                        </label>
                        <div className="col-span-1 sm:col-span-2">
                          <Select
                            options={costCenterSelectOptions}
                            value={
                              costCenterSelectOptions.find(
                                (o) => o.value === String(costCenterId)
                              ) || null
                            }
                            onChange={(opt) => setCostCenterId(opt ? opt.value : '')}
                            isClearable
                            isDisabled={isReadOnly}
                            placeholder="Select Cost Center..."
                            styles={customSelectStyles}
                            menuPortalTarget={document.body}
                            menuPosition="fixed"
                          />
                        </div>
                      </div>

                      {/* Total Qty Received */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 sm:items-center gap-2 sm:gap-4">
                        <label className="text-left sm:text-right text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                          Total Qty Received
                        </label>
                        <div className="col-span-1 sm:col-span-2">
                          <input
                            type="text"
                            readOnly
                            value={Number(totalQtyReceived).toLocaleString('en-US', {
                              minimumFractionDigits: 0,
                              maximumFractionDigits: 4,
                            })}
                            className={`w-full h-[38px] px-3.5 text-right text-xs font-mono font-bold border rounded-lg cursor-default ${
                              isDark
                                ? 'bg-slate-950/70 border-slate-800 text-emerald-400'
                                : 'bg-slate-50 border-slate-200 text-emerald-600'
                            }`}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </form>
            )}

            {/* TAB CONTENT: RECEIPT LINES */}
            {!tabLoading && activeTab === 'lines' && !isNew && (
              <div className="p-6 sm:p-8 space-y-5 w-full">
                {showLineForm ? (
                  <ReceiptLineForm
                    isEdit={Boolean(selectedLineForEdit)}
                    lineData={selectedLineForEdit}
                    receiptId={targetId}
                    clientId={clientId}
                    orderId={Number(orderId || docHeader?.c_order_id || 0)}
                    locators={locatorOptionsForWarehouse}
                    isDark={isDark}
                    onCancel={() => {
                      setShowLineForm(false);
                      setSelectedLineForEdit(null);
                      refreshReceiptLines();
                    }}
                    onSuccess={(mode) => {
                      setShowLineForm(false);
                      setSelectedLineForEdit(null);
                      handleLineSaved(mode);
                    }}
                  />
                ) : (
                  <>
                    {/* Lines Action Bar */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 flex items-center justify-center flex-shrink-0">
                          <List className="w-4 h-4" />
                        </div>
                        <div>
                          <h3
                            className={`text-sm sm:text-base font-bold tracking-tight font-mono ${
                              isDark ? 'text-white' : 'text-slate-900'
                            }`}
                          >
                            Receipt Line Items ({totalLineCount})
                          </h3>
                        </div>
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
                              onClick={() => {
                                setLineSearch('');
                                setLinePage(1);
                              }}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 text-xs font-bold cursor-pointer"
                            >
                              ×
                            </button>
                          )}
                        </div>

                        {!isReadOnly && (
                          <div className="flex items-center gap-2 flex-shrink-0">
                            <button
                              type="button"
                              onClick={() => setShowImportPOModal(true)}
                              disabled={copyingPO}
                              title={
                                Number(orderId || docHeader?.c_order_id || 0) > 0
                                  ? 'Select & Import Lines from Linked Purchase Order'
                                  : 'Select a Purchase Order on Header tab first'
                              }
                              className="h-[38px] px-4 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white text-xs font-mono font-bold shadow-md shadow-indigo-500/20 inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                            >
                              {copyingPO ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <ShoppingCart className="w-3.5 h-3.5" />
                              )}
                              <span>Import PO Lines</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Lines Table Container */}
                    <div
                      className={`rounded-xl border transition-all duration-300 overflow-hidden w-full min-w-0 max-w-full ${
                        isDark
                          ? 'bg-slate-900/80 border-slate-800'
                          : 'bg-white border-slate-200 shadow-sm'
                      }`}
                    >
                      {/* Mobile Lines Card View */}
                      <div className="block md:hidden divide-y divide-slate-100 dark:divide-slate-800/40">
                        {loadingLines ? (
                          <div className="p-8 text-center font-mono text-slate-400 space-y-2">
                            <Loader2 className="w-8 h-8 mx-auto animate-spin text-cyan-400" />
                            <p className="text-xs">Loading receipt line items...</p>
                          </div>
                        ) : paginatedLines.length === 0 ? (
                          <div className="p-8 text-center font-mono text-slate-400 space-y-2">
                            <Package className="w-8 h-8 mx-auto opacity-30 text-slate-400" />
                            <p className="text-xs">
                              {docLines.length === 0
                                ? 'No material receipt lines found.'
                                : 'No matching line items found for your search.'}
                            </p>
                          </div>
                        ) : (
                          paginatedLines.map((line, idx) => (
                            <div
                              key={line.id || idx}
                              className={`p-4 transition-colors space-y-3 ${
                                isDark
                                  ? 'bg-slate-900/30 hover:bg-slate-900/70'
                                  : 'bg-white hover:bg-slate-50/80'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0 flex-1">
                                  <span className="px-2 py-0.5 rounded-lg bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 text-[10px] font-mono font-bold flex-shrink-0">
                                    #{line.line || (idx + 1) * 10}
                                  </span>
                                  <span className="font-mono text-xs font-semibold text-slate-400 truncate">
                                    {line.product_code || 'Item'}
                                  </span>
                                </div>

                                {!isReadOnly && (
                                  <div className="flex items-center gap-1.5 flex-shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedLineForEdit(line);
                                        setShowLineForm(true);
                                      }}
                                      className={`p-1.5 rounded-lg border transition cursor-pointer ${
                                        isDark
                                          ? 'bg-slate-800 hover:bg-slate-700 text-cyan-400 border-slate-700'
                                          : 'bg-white hover:bg-slate-100 text-indigo-600 border-slate-200 shadow-sm'
                                      }`}
                                      title="Edit Line"
                                    >
                                      <Settings className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setLinePendingDelete(line)}
                                      className="p-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 transition cursor-pointer"
                                      title="Delete Line"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                )}
                              </div>

                              <div>
                                <h4
                                  onClick={() => {
                                    if (!isReadOnly) {
                                      setSelectedLineForEdit(line);
                                      setShowLineForm(true);
                                    }
                                  }}
                                  className={`text-xs sm:text-sm font-mono font-bold leading-tight ${
                                    !isReadOnly
                                      ? 'cursor-pointer hover:underline text-cyan-400'
                                      : isDark
                                      ? 'text-slate-100'
                                      : 'text-slate-900'
                                  }`}
                                >
                                  {line.product_name || 'Line Item'}
                                </h4>
                                {line.description && (
                                  <p className="text-[11px] font-mono text-slate-400 mt-1 line-clamp-2">
                                    {line.description}
                                  </p>
                                )}
                                {line.c_orderline_id && (
                                  <span className="inline-flex items-center gap-1 mt-1 text-[10px] bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 px-2 py-0.5 rounded font-mono">
                                    PO #{line.po_documentno || line.c_orderline_id}
                                  </span>
                                )}
                              </div>

                              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs font-mono">
                                <div
                                  className={`p-2.5 rounded-xl border flex flex-col gap-0.5 ${
                                    isDark
                                      ? 'bg-slate-950/50 border-slate-800/80'
                                      : 'bg-white border-slate-200'
                                  }`}
                                >
                                  <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">
                                    Locator
                                  </span>
                                  <span
                                    className={`font-bold text-xs truncate ${
                                      isDark ? 'text-slate-200' : 'text-slate-800'
                                    }`}
                                  >
                                    {line.locator_name || '-'}
                                  </span>
                                </div>

                                <div
                                  className={`p-2.5 rounded-xl border flex flex-col gap-0.5 ${
                                    isDark
                                      ? 'bg-slate-950/50 border-slate-800/80'
                                      : 'bg-white border-slate-200'
                                  }`}
                                >
                                  <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">
                                    PO Ordered
                                  </span>
                                  <span
                                    className={`font-bold text-xs ${
                                      isDark ? 'text-slate-200' : 'text-slate-800'
                                    }`}
                                  >
                                    {line.c_orderline_id
                                      ? Number(line.qtyordered || 0).toLocaleString('en-US')
                                      : '-'}
                                  </span>
                                </div>

                                <div
                                  className={`col-span-2 sm:col-span-1 p-2.5 rounded-xl border flex flex-col gap-0.5 ${
                                    isDark
                                      ? 'bg-slate-950/50 border-slate-800/80'
                                      : 'bg-white border-slate-200'
                                  }`}
                                >
                                  <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">
                                    Qty Received
                                  </span>
                                  <span className="font-bold text-xs text-emerald-400">
                                    {Number(
                                      line.movementqty ?? line.qtyentered ?? 0
                                    ).toLocaleString('en-US', {
                                      minimumFractionDigits: 0,
                                      maximumFractionDigits: line.uom_precision ?? 4,
                                    })}{' '}
                                    <span className="text-cyan-400">
                                      {line.uom_name || ''}
                                    </span>
                                  </span>
                                </div>
                              </div>
                            </div>
                          ))
                        )}
                      </div>

                      {/* Desktop / Tablet Table View */}
                      <div className="hidden md:block overflow-x-auto w-full max-w-full touch-pan-x">
                        <table className="w-full text-left text-xs min-w-[700px]">
                          <thead>
                            <tr
                              className={`border-b text-[10px] font-mono uppercase tracking-wider font-semibold ${
                                isDark
                                  ? 'border-slate-800 text-slate-400 bg-slate-950/40'
                                  : 'border-slate-200 text-slate-500 bg-slate-50/70'
                              }`}
                            >
                              {!isReadOnly && (
                                <th className="px-5 py-3.5 font-semibold text-center w-16">
                                  Action
                                </th>
                              )}
                              {renderLineSortHeader('Line', 'line', 'center', 'w-16')}
                              {renderLineSortHeader('Product / Description', 'product_name')}
                              {renderLineSortHeader('Locator', 'locator_name', 'left', 'w-36')}
                              {renderLineSortHeader('PO Qty', 'qtyordered', 'right', 'w-28')}
                              {renderLineSortHeader('Qty Received', 'movementqty', 'right', 'w-32')}
                              <th className="px-5 py-3.5 font-semibold text-center w-20">UOM</th>
                            </tr>
                          </thead>
                          <tbody
                            className={`divide-y ${
                              isDark ? 'divide-slate-800/60' : 'divide-slate-100'
                            }`}
                          >
                            {loadingLines ? (
                              <tr>
                                <td
                                  colSpan={isReadOnly ? 6 : 7}
                                  className="py-16 text-center font-mono text-slate-400"
                                >
                                  <Loader2 className="w-8 h-8 mx-auto mb-2 animate-spin text-cyan-400" />
                                  Loading receipt line items...
                                </td>
                              </tr>
                            ) : paginatedLines.length > 0 ? (
                              paginatedLines.map((line, idx) => (
                                <tr
                                  key={line.id || idx}
                                  onClick={() => {
                                    if (!isReadOnly) {
                                      setSelectedLineForEdit(line);
                                      setShowLineForm(true);
                                    }
                                  }}
                                  title={!isReadOnly ? 'Click to edit line' : undefined}
                                  className={`transition-colors ${
                                    !isReadOnly ? 'cursor-pointer' : ''
                                  } ${
                                    isDark
                                      ? 'hover:bg-slate-800/60'
                                      : 'hover:bg-[rgb(238_242_255_/_0.7)]'
                                  }`}
                                >
                                  {!isReadOnly && (
                                    <td
                                      className="px-5 py-2 text-center whitespace-nowrap"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <div className="flex items-center justify-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setSelectedLineForEdit(line);
                                            setShowLineForm(true);
                                          }}
                                          className={`p-1.5 rounded-lg border transition cursor-pointer ${
                                            isDark
                                              ? 'bg-slate-800 hover:bg-slate-700 text-cyan-400 border-slate-700'
                                              : 'bg-white hover:bg-slate-100 text-indigo-600 border-slate-200 shadow-xs'
                                          }`}
                                          title="Edit Line"
                                        >
                                          <Settings className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setLinePendingDelete(line)}
                                          className="p-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 transition cursor-pointer"
                                          title="Delete Line"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </td>
                                  )}
                                  <td
                                    className={`px-5 py-2 font-mono text-[10px] text-center ${
                                      isDark ? 'text-slate-400' : 'text-slate-500'
                                    }`}
                                  >
                                    {line.line || (idx + 1) * 10}
                                  </td>
                                  <td
                                    className={`px-5 py-2 font-mono text-[10px] ${
                                      isDark ? 'text-slate-300' : 'text-slate-700'
                                    }`}
                                  >
                                    <div className="flex items-center gap-2">
                                      <span className="font-semibold">
                                        {line.product_name || 'Item'}
                                      </span>
                                      {line.c_orderline_id ? (
                                        <span className="inline-flex items-center gap-1 text-[9px] bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 px-1.5 py-0.5 rounded font-mono font-bold flex-shrink-0">
                                          PO #{line.po_documentno || line.c_orderline_id}
                                        </span>
                                      ) : null}
                                    </div>
                                    {line.product_code && (
                                      <span className="text-[10px] text-slate-400 block font-mono">
                                        {line.product_code}
                                      </span>
                                    )}
                                    {line.description && (
                                      <div className="text-[10px] text-slate-500 italic mt-0.5">
                                        {line.description}
                                      </div>
                                    )}
                                  </td>
                                  <td
                                    className={`px-5 py-2 font-mono text-[10px] ${
                                      isDark ? 'text-slate-400' : 'text-slate-500'
                                    }`}
                                  >
                                    {line.locator_name || '-'}
                                  </td>
                                  <td
                                    className={`px-5 py-2 text-right font-mono text-[10px] ${
                                      isDark ? 'text-slate-400' : 'text-slate-500'
                                    }`}
                                  >
                                    {line.c_orderline_id
                                      ? Number(line.qtyordered || 0).toLocaleString('en-US', {
                                          minimumFractionDigits: 0,
                                          maximumFractionDigits: line.uom_precision ?? 4,
                                        })
                                      : '-'}
                                  </td>
                                  <td
                                    className={`px-5 py-2 text-right font-mono text-[10px] font-bold ${
                                      isDark ? 'text-emerald-400' : 'text-emerald-600'
                                    }`}
                                  >
                                    {Number(
                                      line.movementqty ?? line.qtyentered ?? 0
                                    ).toLocaleString('en-US', {
                                      minimumFractionDigits: 0,
                                      maximumFractionDigits: line.uom_precision ?? 4,
                                    })}
                                  </td>
                                  <td
                                    className={`px-5 py-2 font-mono text-[10px] text-center ${
                                      isDark ? 'text-slate-400' : 'text-slate-500'
                                    }`}
                                  >
                                    {line.uom_name || '-'}
                                  </td>
                                </tr>
                              ))
                            ) : (
                              <tr>
                                <td
                                  colSpan={isReadOnly ? 6 : 7}
                                  className="py-12 text-center text-slate-500 font-mono"
                                >
                                  <Package className="w-8 h-8 mx-auto mb-2 opacity-30" />
                                  <span>No line items found.</span>
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>

                      {/* Lines Pagination */}
                      <div
                        className={`px-4 py-3 border-t flex flex-col sm:flex-row items-center justify-between gap-3 font-mono text-xs ${
                          isDark
                            ? 'border-slate-800 bg-slate-950/40 text-slate-400'
                            : 'border-slate-200 bg-white text-slate-600'
                        }`}
                      >
                        <div>
                          Showing{' '}
                          <strong className={isDark ? 'text-white' : 'text-slate-900'}>
                            {totalLineRows === 0 ? 0 : (linePage - 1) * lineLimit + 1}
                          </strong>{' '}
                          to{' '}
                          <strong className={isDark ? 'text-white' : 'text-slate-900'}>
                            {Math.min(linePage * lineLimit, totalLineRows)}
                          </strong>{' '}
                          of{' '}
                          <strong className={isDark ? 'text-white' : 'text-slate-900'}>
                            {totalLineRows}
                          </strong>{' '}
                          lines
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setLinePage((p) => Math.max(1, p - 1))}
                            disabled={linePage <= 1}
                            className={`p-1.5 rounded-lg border text-xs transition cursor-pointer disabled:opacity-30 ${
                              isDark
                                ? 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>

                          {getLinePageNumbers().map((p, idx) =>
                            p === '...' ? (
                              <span key={`ldots-${idx}`} className="px-2 py-1 text-slate-500">
                                ...
                              </span>
                            ) : (
                              <button
                                key={`lpage-${p}`}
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
                            onClick={() =>
                              setLinePage((p) => Math.min(totalLinePages, p + 1))
                            }
                            disabled={linePage >= totalLinePages}
                            className={`p-1.5 rounded-lg border text-xs transition cursor-pointer disabled:opacity-30 ${
                              isDark
                                ? 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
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

            {/* TAB CONTENT: LINKED PURCHASE ORDERS */}
            {!tabLoading && activeTab === 'orders' && !isNew && (
              <div className="p-6 sm:p-8">
                <LinkedOrdersTab
                  receiptId={targetId}
                  isDark={isDark}
                  onTotalCountChange={setOrderCount}
                />
              </div>
            )}

            {/* TAB CONTENT: ATTACHMENTS */}
            {!tabLoading && activeTab === 'journals' && !isNew && (
              <PaymentJournalsTab
                paymentId={targetId}
                isDark={isDark}
                fetchJournals={receiptApi.getJournals}
                onRepost={receiptApi.repostReceipt}
              />
            )}

            {!tabLoading && activeTab === 'attachments' && !isNew && (
              <div className="p-6 sm:p-8 space-y-4">
                <div
                  className={`flex flex-col sm:flex-row items-center justify-between gap-3 p-4 rounded-xl border ${
                    isDark
                      ? 'bg-slate-950/40 border-slate-800'
                      : 'bg-white border-slate-200 shadow-xs'
                  }`}
                >
                  <div>
                    <h4
                      className={`text-xs font-mono font-bold uppercase tracking-wider ${
                        isDark ? 'text-slate-200' : 'text-slate-800'
                      }`}
                    >
                      Document Attachments ({totalAttachmentCount})
                    </h4>
                    <p
                      className={`text-[11px] font-mono mt-0.5 ${
                        isDark ? 'text-slate-400' : 'text-slate-500'
                      }`}
                    >
                      Upload delivery notes, packing lists, or inspection photos (max {moduleConfig?.max_attachment_size_mb || 10}MB)
                    </p>
                  </div>

                  {!isReadOnly && (
                    <div>
                      <input
                        type="file"
                        ref={fileInputRef}
                        accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploadingAttachment}
                        className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white text-xs font-mono font-bold shadow-md shadow-indigo-500/20 transition cursor-pointer disabled:opacity-50"
                      >
                        {uploadingAttachment ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        <span>Upload File</span>
                      </button>
                    </div>
                  )}
                </div>

                {attachmentError && (
                  <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs font-mono">
                    {attachmentError}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {loadingAttachments ? (
                    <div className="col-span-full py-12 text-center text-slate-400 font-mono">
                      <Loader2 className="w-6 h-6 animate-spin mx-auto text-cyan-400 mb-2" />
                      <span>Loading attachments...</span>
                    </div>
                  ) : attachments.length === 0 ? (
                    <div
                      className={`col-span-full py-12 text-center font-mono border rounded-xl ${
                        isDark
                          ? 'border-slate-800 text-slate-500 bg-slate-900/30'
                          : 'border-slate-200 text-slate-500 bg-white'
                      }`}
                    >
                      <Paperclip className="w-8 h-8 mx-auto mb-2 opacity-30" />
                      <span>No attachments found for this material receipt.</span>
                    </div>
                  ) : (
                    attachments.map((att, idx) => {
                      const fileName = att.file_name || att.filename || 'Attachment';
                      const fileSize = att.file_size || att.filesize || 0;
                      const isPdf =
                        att.is_pdf || fileName.toLowerCase().endsWith('.pdf');
                      const isImg =
                        att.is_image ||
                        ['.jpg', '.jpeg', '.png', '.webp', '.gif'].some((ext) =>
                          fileName.toLowerCase().endsWith(ext)
                        );
                      const createdAt = att.created_at || att.created;

                      return (
                        <div
                          key={att.id || att.attachment_id || idx}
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
                                <Image className="w-5 h-5" />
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
                                <span className="font-semibold text-slate-400 dark:text-slate-500">
                                  {formatFileSize(fileSize)}
                                </span>
                                {createdAt && (
                                  <>
                                    <span>•</span>
                                    <span>{formatAttachmentDate(createdAt)}</span>
                                  </>
                                )}
                                {isPdf && (
                                  <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-rose-500/10 text-rose-400 border border-rose-500/20">
                                    PDF
                                  </span>
                                )}
                                {isImg && (
                                  <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                                    IMAGE
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 flex-shrink-0">
                            <button
                              type="button"
                              onClick={() => setPreviewAttachment(att)}
                              className={`p-2 rounded-lg border transition cursor-pointer ${
                                isDark
                                  ? 'border-slate-800 hover:bg-slate-800 text-slate-300 hover:text-cyan-400'
                                  : 'border-slate-200 hover:bg-slate-100 text-slate-600 hover:text-cyan-600'
                              }`}
                              title="Preview Attachment"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                receiptApi.downloadAttachment(targetId, fileName)
                              }
                              className={`p-2 rounded-lg border transition cursor-pointer ${
                                isDark
                                  ? 'border-slate-800 hover:bg-slate-800 text-slate-300 hover:text-white'
                                  : 'border-slate-200 hover:bg-slate-100 text-slate-600 hover:text-slate-900'
                              }`}
                              title="Download Attachment"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>

                            {!isReadOnly && (
                              <button
                                type="button"
                                onClick={() => setAttachmentPendingDelete(att)}
                                className="p-2 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 transition cursor-pointer"
                                title="Delete Attachment"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* TAB CONTENT: DISCUSSIONS */}
            {!tabLoading && activeTab === 'chat' && !isNew && (
              <ReceiptChatTab
                receiptId={targetId}
                displayDocNo={docHeader?.documentno}
                isReadOnly={isReadOnly}
                session={session}
                isDark={isDark}
                onChatCountChange={(count) => setChatCount(count)}
              />
            )}

            {/* TAB CONTENT: AUDIT LOGS */}
            {!tabLoading && activeTab === 'changelog' && !isNew && (
              <div className="p-6 sm:p-8">
                <ReceiptChangeLogTab
                  receiptId={targetId}
                  isDark={isDark}
                  onTotalLogsChange={setChangeLogCount}
                />
              </div>
            )}
          </div>
        </motion.div>
      )}

      {/* Delete Line Modal */}
      <ConfirmDeleteModal
        isOpen={!!linePendingDelete}
        onClose={() => setLinePendingDelete(null)}
        onConfirm={handleConfirmDeleteLine}
        title="Remove Receipt Line Item"
        message={`Are you sure you want to delete line #${linePendingDelete?.line} (${linePendingDelete?.product_name || 'Item'})?`}
        loading={
          deletingLineId ===
          (linePendingDelete?.id || linePendingDelete?.m_inoutline_id)
        }
      />

      {/* Preview Attachment Modal */}
      {previewAttachment &&
        (() => {
          const fileName =
            previewAttachment.file_name || previewAttachment.filename;
          const fileSize =
            previewAttachment.file_size || previewAttachment.filesize;
          const isPdf =
            previewAttachment.is_pdf ||
            (fileName || '').toLowerCase().endsWith('.pdf');
          const isImage =
            previewAttachment.is_image ||
            ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.svg'].some((ext) =>
              (fileName || '').toLowerCase().endsWith(ext)
            );

          return createPortal(
            <div
              className="fixed inset-0 z-[115] flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200 font-mono"
              onClick={() => setPreviewAttachment(null)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className={`w-full ${
                  isPdf ? 'max-w-6xl h-[92vh]' : 'max-w-4xl max-h-[90vh]'
                } flex flex-col rounded-2xl border shadow-2xl overflow-hidden transition-all ${
                  isDark
                    ? 'bg-slate-900 border-slate-700'
                    : 'bg-white border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex-shrink-0">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="w-8 h-8 rounded-lg bg-cyan-500/10 text-cyan-400 flex items-center justify-center flex-shrink-0">
                      <Eye className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3
                        className={`text-xs font-bold truncate ${
                          isDark ? 'text-slate-100' : 'text-slate-900'
                        }`}
                      >
                        {fileName}
                      </h3>
                      <span className="text-[10px] text-slate-400">
                        {formatFileSize(fileSize)}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setPreviewAttachment(null)}
                    className={`p-1.5 rounded-lg border transition cursor-pointer ${
                      isDark
                        ? 'bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200 hover:bg-slate-700'
                        : 'bg-white border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div
                  className={`flex-1 min-h-0 flex flex-col ${
                    isPdf
                      ? 'p-0 overflow-hidden w-full h-full'
                      : 'p-4 overflow-auto items-center justify-center bg-slate-950/20 min-h-[300px]'
                  }`}
                >
                  {isImage ? (
                    <img
                      src={receiptApi.getAttachmentDownloadUrl(
                        targetId,
                        fileName,
                        false
                      )}
                      alt={fileName}
                      className="max-h-[70vh] max-w-full object-contain rounded-lg shadow-md mx-auto"
                    />
                  ) : isPdf ? (
                    loadingPdf ? (
                      <div className="flex-1 w-full h-full flex flex-col items-center justify-center space-y-3 text-slate-400 font-mono">
                        <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
                        <span className="text-xs font-semibold">
                          Loading PDF preview...
                        </span>
                      </div>
                    ) : (
                      <div className="w-full h-full flex-1 min-h-0">
                        <PdfJsViewer
                          url={
                            pdfBlobUrl ||
                            receiptApi.getAttachmentDownloadUrl(
                              targetId,
                              fileName,
                              false
                            )
                          }
                          fileName={fileName}
                        />
                      </div>
                    )
                  ) : (
                    <div className="py-16 text-center space-y-4 font-mono">
                      <File className="w-16 h-16 mx-auto text-slate-400 opacity-50" />
                      <p className="text-xs text-slate-400">
                        Preview is not supported for this file type directly in the browser.
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          receiptApi.downloadAttachment(targetId, fileName)
                        }
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-cyan-500 text-slate-900 hover:bg-cyan-400 transition cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                        <span>Download {fileName}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>,
            document.body
          );
        })()}

      {/* Delete Attachment Modal */}
      <ConfirmDeleteModal
        isOpen={!!attachmentPendingDelete}
        onClose={() => !deletingAttachment && setAttachmentPendingDelete(null)}
        onConfirm={handleDeleteAttachment}
        title="Delete Attachment?"
        message="Are you sure you want to remove this attached file from iDempiere? This action cannot be undone."
        itemName={
          attachmentPendingDelete?.file_name ||
          attachmentPendingDelete?.filename ||
          ''
        }
        loading={deletingAttachment}
      />

      {/* Delete Entire Document Modal */}
      <ConfirmDeleteModal
        isOpen={showDeleteDocModal}
        onClose={() => !deletingDoc && setShowDeleteDocModal(false)}
        onConfirm={handleDeleteDocument}
        title="Delete Material Receipt?"
        message={`Are you sure you want to delete material receipt ${displayDocNo}? This action cannot be undone and will permanently remove the receipt and its lines.`}
        loading={deletingDoc}
      />

      {/* Document Action Modal */}
      {showDocActionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200 font-mono">
          <div
            className={`w-full max-w-sm rounded-2xl border shadow-2xl overflow-hidden transition-all ${
              isDark ? 'bg-slate-900 border-slate-700' : 'bg-white border-slate-200'
            }`}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-cyan-500/10 text-cyan-400 flex items-center justify-center">
                  <Settings className="w-4 h-4" />
                </div>
                <div>
                  <h3
                    className={`text-xs font-bold ${
                      isDark ? 'text-slate-100' : 'text-slate-900'
                    }`}
                  >
                    Document Action
                  </h3>
                  <span className="text-[10px] text-slate-400">
                    Doc: {displayDocNo} • Status: {displayStatus}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowDocActionModal(false);
                  setActionPendingConfirm(null);
                }}
                disabled={processingAction}
                className="text-slate-400 hover:text-slate-200 p-1 cursor-pointer transition disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-4">
              {actionPendingConfirm ? (
                <div className="space-y-4 py-1 animate-in fade-in zoom-in-95 duration-150">
                  <div className="text-center space-y-2">
                    <div
                      className={`w-12 h-12 mx-auto rounded-xl flex items-center justify-center ${
                        actionPendingConfirm === 'VO'
                          ? 'bg-rose-500/15 text-rose-500'
                          : actionPendingConfirm === 'CO'
                          ? 'bg-emerald-500/15 text-emerald-500'
                          : actionPendingConfirm === 'RE'
                          ? 'bg-blue-500/15 text-blue-500'
                          : 'bg-amber-500/15 text-amber-500'
                      }`}
                    >
                      {actionPendingConfirm === 'VO' ? (
                        <Ban className="w-6 h-6" />
                      ) : actionPendingConfirm === 'CO' ? (
                        <CheckCircle2 className="w-6 h-6" />
                      ) : actionPendingConfirm === 'RE' ? (
                        <RotateCcw className="w-6 h-6" />
                      ) : (
                        <Lock className="w-6 h-6" />
                      )}
                    </div>
                    <div>
                      <h4
                        className={`text-sm font-bold ${
                          isDark ? 'text-white' : 'text-slate-900'
                        }`}
                      >
                        Confirm Action:{' '}
                        {ACTION_LABELS[actionPendingConfirm] || actionPendingConfirm}
                      </h4>
                      <p className="text-xs text-slate-400 mt-1">
                        {ACTION_CONFIRM_MESSAGES[actionPendingConfirm] ||
                          'Are you sure you want to proceed with this document action?'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setActionPendingConfirm(null)}
                      disabled={processingAction}
                      className={`flex-1 py-2 px-3 text-xs rounded-xl border font-semibold transition cursor-pointer disabled:opacity-50 ${
                        isDark
                          ? 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
                          : 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExecuteDocAction(actionPendingConfirm)}
                      disabled={processingAction}
                      className={`flex-1 py-2 px-3 text-xs rounded-xl text-white font-bold transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-md ${
                        actionPendingConfirm === 'VO'
                          ? 'bg-rose-600 hover:bg-rose-700 shadow-rose-600/20'
                          : actionPendingConfirm === 'CO'
                          ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20'
                          : actionPendingConfirm === 'RE'
                          ? 'bg-blue-600 hover:bg-blue-700 shadow-blue-600/20'
                          : 'bg-amber-600 hover:bg-amber-700 shadow-amber-600/20'
                      }`}
                    >
                      {processingAction ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Processing...</span>
                        </>
                      ) : (
                        <span>Confirm</span>
                      )}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {['DR', 'IP', 'IN'].includes(currentDocStatus) ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setActionPendingConfirm('CO')}
                        disabled={processingAction}
                        className={`w-full p-3 rounded-xl border text-left flex items-center justify-between transition group cursor-pointer ${
                          isDark
                            ? 'border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400'
                            : 'border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-emerald-500/20 text-emerald-500">
                            <CheckCircle2 className="w-4 h-4" />
                          </div>
                          <div>
                            <p className="text-xs font-bold">Complete</p>
                            <p className="text-[10px] text-slate-400">
                              Complete receipt and post inventory quantities
                            </p>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 opacity-50 group-hover:opacity-100 transition" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setActionPendingConfirm('VO')}
                        disabled={processingAction}
                        className={`w-full p-3 rounded-xl border text-left flex items-center justify-between transition group cursor-pointer ${
                          isDark
                            ? 'border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400'
                            : 'border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-rose-500/20 text-rose-500">
                            <Ban className="w-4 h-4" />
                          </div>
                          <div>
                            <p className="text-xs font-bold">Void</p>
                            <p className="text-[10px] text-slate-400">
                              Void and cancel this material receipt permanently
                            </p>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 opacity-50 group-hover:opacity-100 transition" />
                      </button>
                    </>
                  ) : currentDocStatus === 'CO' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setActionPendingConfirm('RE')}
                        disabled={processingAction}
                        className={`w-full p-3 rounded-xl border text-left flex items-center justify-between transition group cursor-pointer ${
                          isDark
                            ? 'border-blue-500/30 bg-blue-500/10 hover:bg-blue-500/20 text-blue-400'
                            : 'border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-blue-500/20 text-blue-500">
                            <RotateCcw className="w-4 h-4" />
                          </div>
                          <div>
                            <p className="text-xs font-bold">Reverse / Re-Activate</p>
                            <p className="text-[10px] text-slate-400">
                              Reverse completed receipt transaction
                            </p>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 opacity-50 group-hover:opacity-100 transition" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setActionPendingConfirm('CL')}
                        disabled={processingAction}
                        className={`w-full p-3 rounded-xl border text-left flex items-center justify-between transition group cursor-pointer ${
                          isDark
                            ? 'border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400'
                            : 'border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-700'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-amber-500/20 text-amber-500">
                            <Lock className="w-4 h-4" />
                          </div>
                          <div>
                            <p className="text-xs font-bold">Close</p>
                            <p className="text-[10px] text-slate-400">
                              Close receipt document permanently
                            </p>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 opacity-50 group-hover:opacity-100 transition" />
                      </button>
                    </>
                  ) : (
                    <div className="p-3 text-center text-xs text-slate-400">
                      No further document actions available for status &quot;{displayStatus}&quot;.
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Import PO Lines Multi-Select Modal */}
      <ImportPOLinesModal
        isOpen={showImportPOModal}
        onClose={() => !copyingPO && setShowImportPOModal(false)}
        isDark={isDark}
        orderId={Number(orderId || docHeader?.c_order_id || 0)}
        orderDocNo={
          docHeader?.order_docno ||
          poSelectOptions.find((o) => String(o.value) === String(orderId))?.label?.split(' — ')[0] ||
          ''
        }
        locators={locatorOptionsForWarehouse}
        existingLines={docLines}
        importing={copyingPO}
        onConfirmImport={handleConfirmImportPOLines}
      />

      {/* Print Preview Modal */}
      <ReceiptPrintModal
        isOpen={showPrintModal}
        onClose={() => setShowPrintModal(false)}
        header={{
          ...docHeader,
          id: targetId || docHeader?.id,
          m_inout_id: targetId || docHeader?.id,
          client_name: clientDisplayName,
        }}
        lines={docLines}
        isDark={isDark}
      />
    </ModuleLayout>
  );
}
