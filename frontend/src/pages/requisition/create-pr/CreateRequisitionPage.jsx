import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import Select from 'react-select';
import {
  ArrowLeft,
  Save,
  Check,
  AlertCircle,
  FileText,
  List,
  Paperclip,
  MessageSquare,
  Package,
  RefreshCw,
  Loader2,
  Plus,
  Trash2,
  Edit2,
  Search,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Upload,
  UploadCloud,
  Download,
  Eye,
  File,
  Image,
  ExternalLink,
  X,
  Settings,
  Printer,
  CheckCircle2,
  RotateCcw,
  Ban,
  Lock,
  History,
  ShoppingBag,
  FileSpreadsheet,
  ShieldCheck,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import Swal from 'sweetalert2';
import { idempiereConfig } from '../../../config/idempiere';
import { useAuth } from '../../../context/AuthContext';
import { useTheme } from '../../../context/ThemeContext';
import ModuleLayout from '../../../layouts/ModuleLayout';
import PageLoader from '../../../components/ui/PageLoader';
import { requisitionApi } from '../../../api/requisition';
import { getCustomSelectStyles } from '../../../components/ui/selectStyles';
import CustomDatePicker from '../../../components/ui/CustomDatePicker';
import { decryptDocumentId, encryptDocumentId } from '../../../utils/crypto';
import ReauthModal from '../../../components/common/ReauthModal';
import ConfirmDeleteModal from '../../../components/common/ConfirmDeleteModal';
import RequisitionLineForm from './components/RequisitionLineForm';
import UploadLinesModal from './components/UploadLinesModal';
import ChatTab from './components/ChatTab';
import ChangeLogTab from './components/ChangeLogTab';
import OrderTab from './components/OrderTab';
import ApprovalTab from './components/ApprovalTab';
import PrintPreviewModal from './components/PrintPreviewModal';
import InvalidDocumentState from '../../../components/common/InvalidDocumentState';
import PdfJsViewer from '../../../components/common/PdfJsViewer';

export default function CreateRequisitionPage({ documentIdParam: propDocId }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { session } = useAuth();
  const { isDark } = useTheme();

  // Resolve document ID from prop or URL param
  const rawParam =
    propDocId ||
    searchParams.get('documentID') ||
    searchParams.get('document_id') ||
    'new';

  const decryptedDocId = decryptDocumentId(rawParam);
  const isNew = !rawParam || rawParam === 'new' || decryptedDocId === 'new';
  const targetId = isNew ? null : decryptedDocId;

  const todayStr = new Date().toISOString().split('T')[0];
  const clientId = session?.clientId || session?.client_id || 0;
  const orgIdDefault =
    session?.orgId !== undefined && session?.orgId !== null && session?.orgId !== ''
      ? Number(session.orgId)
      : session?.org_id !== undefined && session?.org_id !== null && session?.org_id !== ''
      ? Number(session.org_id)
      : 0;
  const warehouseIdDefault =
    session?.warehouseId !== undefined && session?.warehouseId !== null && session?.warehouseId !== ''
      ? Number(session.warehouseId)
      : session?.warehouse_id !== undefined && session?.warehouse_id !== null && session?.warehouse_id !== ''
      ? Number(session.warehouse_id)
      : 0;
  const userId = session?.user?.id || session?.user?.userId || 0;

  // Active tab state
  const [activeTab, setActiveTab] = useState('header');

  // Master options state
  const [options, setOptions] = useState(null);
  const [loading, setLoading] = useState(true);
  const [invalidToken, setInvalidToken] = useState(false);

  // Document data for existing requisition
  const [docHeader, setDocHeader] = useState(null);
  const [docLines, setDocLines] = useState([]);
  const [loadingLines, setLoadingLines] = useState(false);
  const [linesLoaded, setLinesLoaded] = useState(false);

  // Form Fields State (default to context org and warehouse when new)
  const [orgId, setOrgId] = useState(isNew && orgIdDefault ? orgIdDefault : '');
  const [warehouseId, setWarehouseId] = useState(isNew && warehouseIdDefault ? warehouseIdDefault : '');
  const [pricelistId, setPricelistId] = useState(idempiereConfig.createPr.defaults.pricelistId);
  const [priorityRule, setPriorityRule] = useState(idempiereConfig.createPr.defaults.priorityRule);
  const [dateDoc, setDateDoc] = useState(todayStr);
  const [dateRequired, setDateRequired] = useState(todayStr);
  const [costCenterId, setCostCenterId] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [periodId, setPeriodId] = useState('');
  const [checkedById, setCheckedById] = useState('');
  const [approvedById, setApprovedById] = useState('');
  const [description, setDescription] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [successMessage, setSuccessMessage] = useState(null);
  const [showReauthModal, setShowReauthModal] = useState(false);
  const [tabLoading, setTabLoading] = useState(false);
  const [showLineForm, setShowLineForm] = useState(false);
  const [selectedLineForEdit, setSelectedLineForEdit] = useState(null);
  const [deletingLineId, setDeletingLineId] = useState(null);
  const [linePendingDelete, setLinePendingDelete] = useState(null);

  // Attachments state
  const [attachments, setAttachments] = useState([]);
  const [attachmentCount, setAttachmentCount] = useState(0);
  const [loadingAttachments, setLoadingAttachments] = useState(false);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [attachmentError, setAttachmentError] = useState(null);
  const [attachmentPendingDelete, setAttachmentPendingDelete] = useState(null);
  const [deletingAttachment, setDeletingAttachment] = useState(false);
  const [previewAttachment, setPreviewAttachment] = useState(null);
  const [pdfBlobUrl, setPdfBlobUrl] = useState(null);
  const [loadingPdf, setLoadingPdf] = useState(false);
  const [chatCount, setChatCount] = useState(0);
  const [changeLogCount, setChangeLogCount] = useState(0);
  const [orderCount, setOrderCount] = useState(0);
  const [approvalCount, setApprovalCount] = useState(0);
  const [lineCount, setLineCount] = useState(0);

  const totalLineCount = linesLoaded ? docLines.length : (lineCount || docHeader?.line_count || 0);
  const totalAttachmentCount = attachments.length > 0 ? attachments.length : attachmentCount;
  const fileInputRef = React.useRef(null);
  const lineFileInputRef = React.useRef(null);

  const handleLineFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSuccessMessage(`File "${file.name}" ready for line item import.`);
    setTimeout(() => setSuccessMessage(null), 4000);
    if (lineFileInputRef.current) {
      lineFileInputRef.current.value = '';
    }
  };

  // Document Action, Print, and Delete modals
  const [showDocActionModal, setShowDocActionModal] = useState(false);
  const [actionPendingConfirm, setActionPendingConfirm] = useState(null);
  const [processingAction, setProcessingAction] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [showDeleteDocModal, setShowDeleteDocModal] = useState(false);
  const [deletingDoc, setDeletingDoc] = useState(false);
  const [showUploadLinesModal, setShowUploadLinesModal] = useState(false);
  const [isUploadingExcel, setIsUploadingExcel] = useState(false);
  const [excelUploadProgress, setExcelUploadProgress] = useState({
    total: 0,
    current: 0,
    percent: 0,
    success: 0,
    failed: 0,
    currentRowCode: '',
  });

  // Line items Search, Sort, and Pagination states
  const [lineSearch, setLineSearch] = useState('');
  const [lineSortField, setLineSortField] = useState('line');
  const [lineSortDir, setLineSortDir] = useState('asc');
  const [linePage, setLinePage] = useState(1);
  const [lineLimit, setLineLimit] = useState(10);

  const handleLineSort = (field) => {
    if (lineSortField === field) {
      setLineSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setLineSortField(field);
      setLineSortDir('asc');
    }
  };

  const filteredLines = useMemo(() => {
    if (!docLines || docLines.length === 0) return [];
    if (!lineSearch.trim()) return docLines;
    const q = lineSearch.toLowerCase().trim();
    return docLines.filter(
      (l) =>
        (l.product_code || '').toLowerCase().includes(q) ||
        (l.product_name || '').toLowerCase().includes(q) ||
        (l.description || '').toLowerCase().includes(q) ||
        String(l.line || '').includes(q) ||
        (l.uom_name || '').toLowerCase().includes(q)
    );
  }, [docLines, lineSearch]);

  const sortedLines = useMemo(() => {
    if (!filteredLines || filteredLines.length === 0) return [];
    return [...filteredLines].sort((a, b) => {
      let aVal = a[lineSortField];
      let bVal = b[lineSortField];

      if (['line', 'qty', 'priceactual'].includes(lineSortField)) {
        aVal = Number(aVal) || 0;
        bVal = Number(bVal) || 0;
      } else {
        aVal = (aVal || '').toString().toLowerCase();
        bVal = (bVal || '').toString().toLowerCase();
      }

      if (aVal < bVal) return lineSortDir === 'asc' ? -1 : 1;
      if (aVal > bVal) return lineSortDir === 'asc' ? 1 : -1;
      return 0;
    });
  }, [filteredLines, lineSortField, lineSortDir]);

  const totalLineRows = sortedLines.length;
  const totalLinePages = Math.max(1, Math.ceil(totalLineRows / lineLimit));

  const paginatedLines = useMemo(() => {
    const start = (linePage - 1) * lineLimit;
    return sortedLines.slice(start, start + lineLimit);
  }, [sortedLines, linePage, lineLimit]);

  const getLinePageNumbers = () => {
    const pages = [];
    if (totalLinePages <= 5) {
      for (let i = 1; i <= totalLinePages; i++) pages.push(i);
    } else {
      if (linePage <= 3) {
        pages.push(1, 2, 3, 4, '...', totalLinePages);
      } else if (linePage >= totalLinePages - 2) {
        pages.push(1, '...', totalLinePages - 3, totalLinePages - 2, totalLinePages - 1, totalLinePages);
      } else {
        pages.push(1, '...', linePage - 1, linePage, linePage + 1, '...', totalLinePages);
      }
    }
    return pages;
  };

  const renderLineSortHeader = (label, field, align = 'left', customWidth = '') => {
    const isActive = lineSortField === field;
    return (
      <th
        onClick={() => handleLineSort(field)}
        className={`px-5 py-3.5 font-semibold cursor-pointer select-none transition-colors group ${customWidth} ${
          align === 'center'
            ? 'text-center'
            : align === 'right'
            ? 'text-right'
            : 'text-left'
        } ${
          isActive
            ? isDark
              ? 'text-cyan-400 bg-cyan-950/20'
              : 'text-indigo-600 bg-indigo-50/50'
            : isDark
            ? 'hover:text-slate-200'
            : 'hover:text-slate-800'
        }`}
      >
        <div
          className={`flex items-center gap-1.5 w-full ${
            align === 'center'
              ? 'justify-center text-center'
              : align === 'right'
              ? 'justify-end text-right'
              : 'justify-start text-left'
          }`}
        >
          <span>{label}</span>
          {isActive ? (
            lineSortDir === 'asc' ? (
              <ArrowUp className="w-3.5 h-3.5 text-cyan-400 flex-shrink-0" />
            ) : (
              <ArrowDown className="w-3.5 h-3.5 text-cyan-400 flex-shrink-0" />
            )
          ) : (
            <ArrowUpDown className="w-3 h-3 text-slate-500 opacity-30 group-hover:opacity-100 transition-opacity flex-shrink-0" />
          )}
        </div>
      </th>
    );
  };

  const handleLineSaved = async (mode = 'created') => {
    if (!targetId) return;
    try {
      const [detailRes, linesRes] = await Promise.all([
        requisitionApi.getRequisitionDetail(targetId),
        requisitionApi.getRequisitionLines(targetId),
      ]);
      if (detailRes && detailRes.data) {
        applyRecordData(detailRes.data.header, linesRes?.data || [], false);
      }
      let msg = 'Requisition line item added successfully.';
      if (mode === 'updated') {
        msg = 'Requisition line updated successfully.';
      } else if (mode === 'deleted') {
        msg = 'Requisition line item deleted successfully.';
      }
      setSuccessMessage(msg);
      setTimeout(() => setSuccessMessage(null), 4000);
    } catch (err) {
      console.error('Failed to reload lines after saving:', err);
    }
  };

  const handleDeleteLine = (line) => {
    if (!line?.id) return;
    setLinePendingDelete(line);
  };

  const handleConfirmDelete = async () => {
    if (!targetId || !linePendingDelete?.id) return;

    setDeletingLineId(linePendingDelete.id);
    try {
      await requisitionApi.deleteRequisitionLine(targetId, linePendingDelete.id, session?.token);
      setShowLineForm(false);
      setSelectedLineForEdit(null);
      await handleLineSaved('deleted');
      setLinePendingDelete(null);
    } catch (err) {
      console.error('Failed to delete requisition line:', err);
      const errMsg =
        err.response?.data?.message ||
        err.message ||
        'Failed to delete line item via API Engine.';
      if (
        err.response?.status === 401 ||
        errMsg.includes('Token has expired') ||
        errMsg.includes('401')
      ) {
        setLinePendingDelete(null);
        setShowReauthModal(true);
      } else {
        alert(errMsg);
      }
    } finally {
      setDeletingLineId(null);
    }
  };

  const handleExecuteExcelImport = async (parsedRows) => {
    if (!parsedRows || parsedRows.length === 0 || !targetId) return;

    // Immediately switch to Lines tab and close import modal so user views real-time progress on the table
    setActiveTab('lines');
    setShowUploadLinesModal(false);
    setIsUploadingExcel(true);

    const total = parsedRows.length;
    let success = 0;
    let failed = 0;
    const failedRows = [];

    setExcelUploadProgress({
      total,
      current: 0,
      percent: 0,
      success: 0,
      failed: 0,
      currentRowCode: '',
    });

    for (let i = 0; i < parsedRows.length; i++) {
      const row = parsedRows[i];
      const current = i + 1;
      const percent = Math.round((current / total) * 100);
      const rowCode = row.product_code || `Row #${row.rowNumber}`;

      setExcelUploadProgress({
        total,
        current,
        percent,
        success,
        failed,
        currentRowCode: rowCode,
      });

      // Validation
      if (!row.product_code) {
        failed++;
        failedRows.push({
          ...row,
          error: 'Product Code is empty / required.',
        });
        continue;
      }

      if (!row.qty || Number(row.qty) <= 0) {
        failed++;
        failedRows.push({
          ...row,
          error: 'Quantity must be a positive number greater than 0.',
        });
        continue;
      }

      try {
        await requisitionApi.createRequisitionLine(
          targetId,
          {
            product_code: row.product_code,
            qty: Number(row.qty),
            priceactual: Number(row.price || 0),
            description: row.description || '',
          },
          session?.token
        );
        success++;
      } catch (err) {
        console.error(`Error importing row ${row.rowNumber}:`, err);
        const errMsg =
          err.response?.data?.message ||
          err.message ||
          'Failed to add line item via API Engine';
        failed++;
        failedRows.push({
          ...row,
          error: errMsg,
        });
      }
    }

    // Keep loading effect active while fetching the newly created requisition lines
    setLoadingLines(true);
    try {
      const [detailRes, linesRes] = await Promise.all([
        requisitionApi.getRequisitionDetail(targetId),
        requisitionApi.getRequisitionLines(targetId),
      ]);
      if (detailRes && detailRes.data) {
        applyRecordData(detailRes.data.header, linesRes?.data || [], false);
      }
    } catch (err) {
      console.error('Failed to refresh requisition lines after import:', err);
    } finally {
      setIsUploadingExcel(false);
      setLoadingLines(false);
    }

    // Report results to user
    if (failedRows.length > 0) {
      // Auto-generate error excel
      try {
        const errorHeaders = [
          'Product Code',
          'Quantity',
          'Price',
          'Description',
          'Error Details',
        ];
        const errorData = failedRows.map((fr) => [
          fr.product_code,
          fr.qty,
          fr.price,
          fr.description,
          fr.error,
        ]);
        const errWs = XLSX.utils.aoa_to_sheet([errorHeaders, ...errorData]);
        errWs['!cols'] = [
          { wch: 22 },
          { wch: 12 },
          { wch: 16 },
          { wch: 36 },
          { wch: 48 },
        ];
        const errWb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(errWb, errWs, 'Failed Rows');
        const filename = `requisition-import-errors-${Date.now()}.xlsx`;
        XLSX.writeFile(errWb, filename);
      } catch (dlErr) {
        console.error('Failed to auto-download error excel:', dlErr);
      }

      await Swal.fire({
        icon: 'warning',
        title: 'Import Completed with Errors',
        html: `
          <div style="font-family: monospace; font-size: 13px; text-align: left; line-height: 1.6;">
            <p>Processed total <b>${total}</b> rows:</p>
            <p style="color: #10b981;">✓ Success: <b>${success}</b> rows</p>
            <p style="color: #ef4444;">✗ Failed: <b>${failed}</b> rows</p>
            <div style="margin-top: 12px; padding: 10px; background: ${
              isDark ? '#1e293b' : '#f1f5f9'
            }; border-radius: 8px; font-size: 12px; color: #f59e0b;">
              ⚠️ An Excel report containing the failed rows with the specific error reasons in the rightmost column has been automatically downloaded to your device.
            </div>
          </div>
        `,
        confirmButtonText: 'Understood',
        confirmButtonColor: '#4f46e5',
        background: isDark ? '#0f172a' : '#ffffff',
        color: isDark ? '#f8fafc' : '#0f172a',
      });
    } else {
      await Swal.fire({
        icon: 'success',
        title: 'Import Successful!',
        html: `
          <div style="font-family: monospace; font-size: 13px; text-align: center; line-height: 1.6;">
            <p>All <b>${total}</b> line items have been successfully created and linked to this requisition.</p>
          </div>
        `,
        confirmButtonText: 'Great!',
        confirmButtonColor: '#10b981',
        background: isDark ? '#0f172a' : '#ffffff',
        color: isDark ? '#f8fafc' : '#0f172a',
      });
    }
  };

  const handleExecuteDocAction = async (docAction) => {
    if (!targetId || !docAction) return;
    setProcessingAction(true);
    setError(null);
    try {
      await requisitionApi.processRequisition(
        targetId,
        docAction,
        session?.token
      );
      setSuccessMessage(`Document action "${docAction}" executed successfully.`);
      setTimeout(() => setSuccessMessage(null), 4000);
      setShowDocActionModal(false);
      setActionPendingConfirm(null);

      // Refresh document details & lines
      const [detailRes, linesRes] = await Promise.all([
        requisitionApi.getRequisitionDetail(targetId),
        requisitionApi.getRequisitionLines(targetId),
      ]);
      if (detailRes && detailRes.data) {
        const header = detailRes.data.header || detailRes.data;
        const lines = (linesRes && linesRes.data && linesRes.data.length > 0)
          ? linesRes.data
          : (detailRes.data.lines || []);
        applyRecordData(header, lines, true);
      }
    } catch (err) {
      console.error('Failed to execute document action:', err);
      const errMsg =
        err.response?.data?.message ||
        err.message ||
        'Failed to execute document action via API Engine.';
      if (
        err.response?.status === 401 ||
        errMsg.includes('Token has expired') ||
        errMsg.includes('401')
      ) {
        setShowReauthModal(true);
      } else {
        setError(errMsg);
      }
    } finally {
      setProcessingAction(false);
    }
  };

  const handleDeleteDocument = async () => {
    if (!targetId) return;
    setDeletingDoc(true);
    setError(null);
    try {
      await requisitionApi.deleteRequisition(targetId, session?.token);
      setShowDeleteDocModal(false);
      navigate('/create-pr', { replace: true });
    } catch (err) {
      console.error('Failed to delete requisition:', err);
      const errMsg =
        err.response?.data?.message ||
        err.message ||
        'Failed to delete requisition document via API Engine.';
      if (
        err.response?.status === 401 ||
        errMsg.includes('Token has expired') ||
        errMsg.includes('401')
      ) {
        setShowDeleteDocModal(false);
        setShowReauthModal(true);
      } else {
        setError(errMsg);
      }
    } finally {
      setDeletingDoc(false);
    }
  };

  const applyRecordData = (header, lines, populateForm = true) => {
    if (header) {
      setDocHeader(header);
      if (populateForm) {
        setOrgId(header.org_id ? Number(header.org_id) : (orgIdDefault ? Number(orgIdDefault) : ''));
        setWarehouseId(header.warehouse_id ? Number(header.warehouse_id) : (warehouseIdDefault ? Number(warehouseIdDefault) : ''));
        setPricelistId(header.pricelist_id || idempiereConfig.createPr.defaults.pricelistId);
        setPriorityRule(header.priority_rule || idempiereConfig.createPr.defaults.priorityRule);
        setDateDoc(header.datedoc ? header.datedoc.split('T')[0] : todayStr);
        setDateRequired(
          header.daterequired ? header.daterequired.split('T')[0] : todayStr
        );
        setCostCenterId(header.cost_center_id || '');
        setCustomerId(header.c_bpartner_id || '');
        setPeriodId(header.c_period_id || '');
        setDescription(header.description || '');
      }
    }
    if (lines && Array.isArray(lines)) {
      setDocLines(lines);
      setLinesLoaded(true);
    }
  };

  const loadLines = async (force = false) => {
    if (isNew || !targetId) return;
    if (linesLoaded && !force) return;
    setLoadingLines(true);
    try {
      const res = await requisitionApi.getRequisitionLines(targetId);
      if (res && res.data) {
        setDocLines(res.data);
        setLinesLoaded(true);
        setLineCount(res.data.length);
      }
    } catch (err) {
      console.error('Failed to load requisition lines:', err);
    } finally {
      setLoadingLines(false);
    }
  };

  const handleOpenPrintModal = async () => {
    if (!linesLoaded && !isNew && targetId) {
      await loadLines(true);
    }
    setShowPrintModal(true);
  };

  const loadAttachments = async () => {
    if (isNew || !targetId) return;
    setLoadingAttachments(true);
    setAttachmentError(null);
    try {
      const res = await requisitionApi.getAttachments(targetId);
      if (res && res.data) {
        setAttachments(res.data);
        setAttachmentCount(res.data.length);
      } else {
        setAttachments([]);
        setAttachmentCount(0);
      }
    } catch (err) {
      console.error('Failed to load attachments:', err);
      setAttachmentError('Failed to load attachments from iDempiere.');
    } finally {
      setLoadingAttachments(false);
    }
  };

  const formatFileSize = (bytes) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  const formatAttachmentDate = (dateStr) => {
    if (!dateStr) return '-';
    try {
      const d = new Date(dateStr);
      return d.toLocaleString('en-US', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return dateStr;
    }
  };

  const handleFileUpload = async (e) => {
    const files = e.target.files || e.dataTransfer?.files;
    if (!files || files.length === 0) return;

    const file = files[0];
    if (file.size > 10 * 1024 * 1024) {
      setAttachmentError('File size exceeds the 10 MB limit.');
      return;
    }

    // Security validation: strictly allow only genuine PDF and Image files
    const allowedExtensions = ['.pdf', '.jpg', '.jpeg', '.png', '.webp'];
    const fileExt = '.' + (file.name.split('.').pop() || '').toLowerCase();
    const allowedMimes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

    if (!allowedExtensions.includes(fileExt) || (file.type && !allowedMimes.includes(file.type.toLowerCase()))) {
      setAttachmentError('Security validation failed: Only PDF and Image files (JPG, PNG, WEBP) are allowed.');
      return;
    }

    setUploadingAttachment(true);
    setAttachmentError(null);
    try {
      await requisitionApi.uploadAttachment(targetId, file, session?.token);
      setSuccessMessage(`File "${file.name}" uploaded successfully.`);
      setTimeout(() => setSuccessMessage(null), 4000);
      await loadAttachments();
    } catch (err) {
      console.error('Failed to upload attachment:', err);
      const errMsg =
        err.response?.data?.message ||
        err.message ||
        'Failed to upload attachment.';
      if (
        errMsg.includes('401') ||
        errMsg.includes('Token has expired') ||
        errMsg.includes('token')
      ) {
        setShowReauthModal(true);
      } else {
        setAttachmentError(errMsg);
      }
    } finally {
      setUploadingAttachment(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleConfirmDeleteAttachment = async () => {
    if (!attachmentPendingDelete) return;
    setDeletingAttachment(true);
    setAttachmentError(null);
    try {
      await requisitionApi.deleteAttachment(
        targetId,
        attachmentPendingDelete.file_name,
        session?.token
      );
      setSuccessMessage(
        `Attachment "${attachmentPendingDelete.file_name}" deleted successfully.`
      );
      setTimeout(() => setSuccessMessage(null), 4000);
      setAttachmentPendingDelete(null);
      await loadAttachments();
    } catch (err) {
      console.error('Failed to delete attachment:', err);
      const errMsg =
        err.response?.data?.message ||
        err.message ||
        'Failed to delete attachment.';
      if (
        errMsg.includes('401') ||
        errMsg.includes('Token has expired') ||
        errMsg.includes('token')
      ) {
        setShowReauthModal(true);
      } else {
        setAttachmentError(errMsg);
      }
    } finally {
      setDeletingAttachment(false);
    }
  };

  // Manage PDF preview blob URL
  useEffect(() => {
    if (previewAttachment && previewAttachment.is_pdf) {
      let active = true;
      setLoadingPdf(true);
      const url = requisitionApi.getAttachmentDownloadUrl(
        targetId,
        previewAttachment.file_name,
        false
      );
      fetch(url)
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP error ${res.status}`);
          return res.blob();
        })
        .then((blob) => {
          if (!active) return;
          const blobUrl = URL.createObjectURL(blob);
          setPdfBlobUrl(blobUrl);
        })
        .catch((err) => {
          console.error('Failed to load PDF preview as blob, falling back to direct URL:', err);
          if (active) setPdfBlobUrl(url);
        })
        .finally(() => {
          if (active) setLoadingPdf(false);
        });

      return () => {
        active = false;
        setPdfBlobUrl((prev) => {
          if (prev && prev.startsWith('blob:')) {
            URL.revokeObjectURL(prev);
          }
          return null;
        });
      };
    } else {
      setPdfBlobUrl((prev) => {
        if (prev && prev.startsWith('blob:')) {
          URL.revokeObjectURL(prev);
        }
        return null;
      });
      setLoadingPdf(false);
    }
  }, [previewAttachment, targetId]);

  const handleTabChange = async (newTab) => {
    if (newTab === activeTab) {
      if (newTab === 'lines' && !isNew && targetId) {
        setShowLineForm(false);
        setSelectedLineForEdit(null);
        setTabLoading(true);
        const startTime = Date.now();
        try {
          await loadLines(true);
        } catch (err) {
          console.error('Failed to reload lines on tab click:', err);
        } finally {
          const elapsed = Date.now() - startTime;
          setTimeout(() => setTabLoading(false), Math.max(0, 350 - elapsed));
        }
      } else if (newTab === 'attachments' && !isNew && targetId) {
        setTabLoading(true);
        const startTime = Date.now();
        try {
          await loadAttachments();
        } catch (err) {
          console.error('Failed to reload attachments on tab click:', err);
        } finally {
          const elapsed = Date.now() - startTime;
          setTimeout(() => setTabLoading(false), Math.max(0, 200 - elapsed));
        }
      }
      return;
    }

    if (newTab !== 'lines') {
      setShowLineForm(false);
      setSelectedLineForEdit(null);
    }
    setActiveTab(newTab);

    // Refresh record data from backend when switching tabs (only for inline tabs)
    if (!isNew && targetId) {
      if (newTab === 'lines') {
        setShowLineForm(false);
        setSelectedLineForEdit(null);
        setTabLoading(true);
        const startTime = Date.now();
        try {
          await loadLines(true);
        } catch (err) {
          console.error('Failed to retrieve lines on tab switch:', err);
        } finally {
          const elapsed = Date.now() - startTime;
          setTimeout(() => setTabLoading(false), Math.max(0, 350 - elapsed));
        }
      } else if (newTab === 'attachments') {
        setTabLoading(true);
        const startTime = Date.now();
        try {
          await loadAttachments();
        } catch (err) {
          console.error('Failed to retrieve attachments on tab switch:', err);
        } finally {
          const elapsed = Date.now() - startTime;
          setTimeout(() => setTabLoading(false), Math.max(0, 200 - elapsed));
        }
      } else if (newTab === 'header') {
        setTabLoading(true);
        const startTime = Date.now();
        try {
          const detailRes = await requisitionApi.getRequisitionDetail(targetId);
          if (detailRes && detailRes.data) {
            applyRecordData(detailRes.data.header, null, true);
          }
        } catch (err) {
          console.error('Failed to retrieve header details on tab switch:', err);
        } finally {
          const elapsed = Date.now() - startTime;
          setTimeout(() => setTabLoading(false), Math.max(0, 200 - elapsed));
        }
      }
      // Note: 'chat', 'order', and 'changelog' tabs are self-contained components with their own
      // loaders and fetch lifecycle. Bypassing redundant parent fetch avoids duplicate API hits.
    }
  };

  // Load master options & requisition detail
  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    setError(null);

    // If an encrypted token is provided but cannot be decrypted
    if (!isNew && !targetId) {
      setInvalidToken(true);
      setLoading(false);
      return;
    }

    const loadOptions = requisitionApi.getMasterOptions({
      client_id: clientId,
      org_id: orgIdDefault,
    });

    const loadDetail =
      !isNew && targetId
        ? requisitionApi.getRequisitionDetail(targetId)
        : Promise.resolve(null);

    const loadCounts =
      !isNew && targetId
        ? requisitionApi.getRequisitionCounts(targetId).catch(() => ({ data: null }))
        : Promise.resolve({ data: null });

    Promise.all([loadOptions, loadDetail, loadCounts])
      .then(([optRes, detailRes, countsRes]) => {
        if (!isMounted) return;
        const optData = optRes.data || {};
        setOptions(optData);

        if (countsRes && countsRes.data) {
          const counts = countsRes.data;
          setAttachmentCount(counts.attachments || 0);
          setChatCount(counts.chats || 0);
          setChangeLogCount(counts.change_logs || 0);
          setOrderCount(counts.orders || 0);
          setApprovalCount(counts.approvals || 0);
          if (counts.lines !== undefined) {
            setLineCount(counts.lines);
          }
        }

        if (detailRes && detailRes.data) {
          const header = detailRes.data.header || detailRes.data;
          applyRecordData(header, null, true);
        } else {
          // Defaults for new record: set default according to active context
          if (optData.organizations?.length > 0) {
            const targetOrgId = Number(orgIdDefault);
            const matchedOrg = targetOrgId
              ? optData.organizations.find((o) => Number(o.id) === targetOrgId)
              : null;

            const matchedOrgByName =
              !matchedOrg &&
              session?.contextDetails?.orgName &&
              session.contextDetails.orgName !== '* (All)'
                ? optData.organizations.find(
                    (o) =>
                      o.text.trim().toLowerCase() ===
                      session.contextDetails.orgName.trim().toLowerCase()
                  )
                : null;

            const defaultOrg = matchedOrg || matchedOrgByName || optData.organizations[0];
            if (defaultOrg) {
              setOrgId(defaultOrg.id);
            }
          }

          if (optData.warehouses?.length > 0) {
            const targetWhId = Number(warehouseIdDefault);
            const matchedWh = targetWhId
              ? optData.warehouses.find((w) => Number(w.id) === targetWhId)
              : null;

            const matchedWhByName =
              !matchedWh &&
              session?.contextDetails?.warehouseName &&
              session.contextDetails.warehouseName !== '-'
                ? optData.warehouses.find(
                    (w) =>
                      w.text.trim().toLowerCase() ===
                      session.contextDetails.warehouseName.trim().toLowerCase()
                  )
                : null;

            const defaultWh = matchedWh || matchedWhByName || optData.warehouses[0];
            if (defaultWh) {
              setWarehouseId(defaultWh.id);
            }
          }

          if (optData.pricelists?.length > 0) {
            const purchaseIdr = optData.pricelists.find((pl) =>
              pl.text.toLowerCase().includes('purchase idr')
            );
            setPricelistId(purchaseIdr ? purchaseIdr.id : optData.pricelists[0].id);
          }
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        console.error('Failed to load requisition data:', err);
        setError('Failed to load master data or requisition details.');
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [clientId, orgIdDefault, warehouseIdDefault, isNew, targetId]);

  const handleOrgChange = async (newOrgId) => {
    setOrgId(newOrgId);
    if (!newOrgId) return;
    try {
      const res = await requisitionApi.getMasterOptions({
        client_id: clientId,
        org_id: newOrgId,
      });
      if (res.data?.warehouses) {
        setOptions((prev) => ({
          ...prev,
          warehouses: res.data.warehouses,
        }));
        // If current warehouse is no longer valid in the new org, check if context warehouse exists, otherwise default to first
        const stillValid = res.data.warehouses.some(
          (w) => Number(w.id) === Number(warehouseId)
        );
        if (!stillValid && res.data.warehouses.length > 0) {
          const matchedWh = warehouseIdDefault
            ? res.data.warehouses.find(
                (w) => Number(w.id) === Number(warehouseIdDefault)
              )
            : null;
          setWarehouseId(matchedWh ? matchedWh.id : res.data.warehouses[0].id);
        }
      }
    } catch (err) {
      console.warn('Failed to update warehouses for selected organization:', err);
    }
  };

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    setError(null);

    if (!orgId || !warehouseId || !pricelistId || !priorityRule || !costCenterId) {
      setError(
        'Please fill in all mandatory fields (Organization, Warehouse, Price List, Priority, Cost Center).'
      );
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        org_id: Number(orgId),
        warehouse_id: Number(warehouseId),
        pricelist_id: Number(pricelistId),
        priority_rule: String(priorityRule),
        datedoc: dateDoc,
        date_required: dateRequired,
        cost_center_id: costCenterId ? Number(costCenterId) : null,
        description: description.trim(),
        c_bpartner_id: customerId ? Number(customerId) : null,
        c_period_id: periodId ? Number(periodId) : null,
      };

      if (isNew) {
        const res = await requisitionApi.createRequisition(
          payload,
          { client_id: clientId, user_id: userId },
          session?.token
        );
        const newId =
          res?.data?.id ||
          res?.data?.recordID ||
          res?.data?.m_requisition_id ||
          res?.id;
        setSuccessMessage('Requisition created successfully!');
        if (newId) {
          const encId = encryptDocumentId(String(newId));
          navigate(`/create-pr?documentID=${encId}`, { replace: true });
        } else {
          navigate('/create-pr', { replace: true });
        }
      } else {
        await requisitionApi.updateRequisition(
          targetId,
          payload,
          session?.token
        );
        // Force-refresh authorizers from ADW_DocumentAuthorizer matrix
        requisitionApi.getAuthorizers(targetId, true).then((aRes) => {
          if (aRes?.data && Array.isArray(aRes.data)) {
            setApprovalCount(aRes.data.length);
          }
        }).catch(() => {});
        requisitionApi.getRequisitionCounts(targetId).then((cRes) => {
          if (cRes?.data?.approvals !== undefined) {
            setApprovalCount(cRes.data.approvals);
          }
        }).catch(() => {});
        setSuccessMessage('Requisition header updated successfully.');
        setTimeout(() => setSuccessMessage(null), 4000);
      }
    } catch (err) {
      console.error('Failed to save requisition:', err);
      const errMsg =
        err.response?.data?.message ||
        err.message ||
        'Failed to process requisition via API Engine.';

      if (
        err.response?.status === 401 ||
        errMsg.includes('Token has expired') ||
        errMsg.includes('401')
      ) {
        setShowReauthModal(true);
      } else {
        setError(errMsg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleReauthSuccess = async (newToken) => {
    setShowReauthModal(false);
    setError(null);
    setSuccessMessage('Token refreshed! Resuming and saving changes...');

    // Automatically re-submit the requisition header save with the fresh token
    setSubmitting(true);
    try {
      const payload = {
        org_id: Number(orgId),
        warehouse_id: Number(warehouseId),
        pricelist_id: Number(pricelistId),
        priority_rule: String(priorityRule),
        datedoc: dateDoc,
        date_required: dateRequired,
        cost_center_id: costCenterId ? Number(costCenterId) : null,
        description: description.trim(),
        c_bpartner_id: customerId ? Number(customerId) : null,
        c_period_id: periodId ? Number(periodId) : null,
      };

      if (isNew) {
        const res = await requisitionApi.createRequisition(
          payload,
          { client_id: clientId, user_id: userId },
          newToken
        );
        const newId =
          res?.data?.id ||
          res?.data?.recordID ||
          res?.data?.m_requisition_id ||
          res?.id;
        setSuccessMessage('Requisition created successfully!');
        if (newId) {
          const encId = encryptDocumentId(String(newId));
          navigate(`/create-pr?documentID=${encId}`, { replace: true });
        } else {
          navigate('/create-pr', { replace: true });
        }
      } else {
        await requisitionApi.updateRequisition(targetId, payload, newToken);
        requisitionApi.getRequisitionCounts(targetId).then((cRes) => {
          if (cRes?.data?.approvals !== undefined) {
            setApprovalCount(cRes.data.approvals);
          }
        }).catch(() => {});
        setSuccessMessage('Requisition header updated successfully.');
        setTimeout(() => setSuccessMessage(null), 4000);
      }
    } catch (retryErr) {
      console.error('Retry save failed:', retryErr);
      setError(
        retryErr.response?.data?.message ||
          retryErr.message ||
          'Failed to save requisition after token refresh.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Form Select Styles aligned with the index page monospace font
  const formSelectStyles = getCustomSelectStyles(isDark, {
    borderRadius: '0.5rem',
    minHeight: '38px',
    fontSize: '0.75rem',
  });

  const allOrgList = useMemo(
    () => options?.organizations?.map((org) => ({ value: org.id, label: org.text })) || [],
    [options?.organizations]
  );

  const isAllOrgsContext =
    !orgIdDefault ||
    orgIdDefault === 0 ||
    session?.contextDetails?.orgName === '* (All)' ||
    session?.contextDetails?.orgName === '*';

  const orgOptions = useMemo(() => {
    // If not a new record, ensure the saved record's org is in options so label displays correctly
    if (!isNew) {
      if (isAllOrgsContext) return allOrgList;
      const filtered = allOrgList.filter(
        (org) => Number(org.value) === Number(orgIdDefault)
      );
      if (orgId) {
        const docOrg = allOrgList.find((org) => Number(org.value) === Number(orgId));
        if (docOrg && !filtered.some((f) => Number(f.value) === Number(docOrg.value))) {
          return [...filtered, docOrg];
        }
      }
      return filtered.length > 0 ? filtered : allOrgList;
    }

    // Creating new record:
    if (isAllOrgsContext) {
      return allOrgList;
    }

    const filtered = allOrgList.filter(
      (org) => Number(org.value) === Number(orgIdDefault)
    );
    if (filtered.length > 0) {
      return filtered;
    }

    // Try matching by contextDetails.orgName if ID wasn't matched
    if (session?.contextDetails?.orgName && session.contextDetails.orgName !== '* (All)') {
      const byName = allOrgList.filter(
        (org) =>
          org.label.trim().toLowerCase() ===
          session.contextDetails.orgName.trim().toLowerCase()
      );
      if (byName.length > 0) return byName;
    }

    return allOrgList;
  }, [allOrgList, isAllOrgsContext, orgIdDefault, session?.contextDetails?.orgName, isNew, orgId]);
  const warehouseOptions =
    options?.warehouses?.map((wh) => ({ value: wh.id, label: wh.text })) || [];
  const pricelistOptions =
    options?.pricelists?.map((pl) => ({
      value: pl.id,
      label: pl.text,
      precision: pl.precision ?? 2,
    })) || [];
  const priorityOptions =
    options?.priorities?.map((prio) => ({
      value: String(prio.value),
      label: prio.name,
    })) || [];
  const costCenterOptions = [
    { value: '', label: '- Select -' },
    ...(options?.cost_centers?.map((cc) => ({ value: cc.id, label: cc.text })) || []),
  ];
  const customerOptions = [
    { value: '', label: '- Select Customer -' },
    ...(options?.customers?.map((cust) => ({ value: cust.id, label: cust.text })) || []),
  ];
  const periodOptions = [
    { value: '', label: '- Select -' },
    ...(options?.periods?.map((per) => ({ value: per.id, label: per.text })) || []),
  ];
  const userOptions = [
    { value: '', label: '- Select -' },
    ...(options?.users?.map((u) => ({ value: u.id, label: u.text })) || []),
  ];

  const clientDisplayName =
    options?.client_name || session?.clientName || idempiereConfig.tenant.name;

  const selectedOrg = orgOptions.find((o) => o.value === Number(orgId)) || null;
  const selectedWh = warehouseOptions.find((w) => w.value === Number(warehouseId)) || null;
  const selectedPl = pricelistOptions.find((p) => p.value === Number(pricelistId)) || null;
  const activePricePrecision =
    selectedPl?.precision ??
    docHeader?.pricelist_precision ??
    2;
  const selectedPrio =
    priorityOptions.find((p) => p.value === String(priorityRule)) || null;
  const selectedCc =
    costCenterOptions.find((c) => c.value === Number(costCenterId)) || costCenterOptions[0];
  const selectedCustomer =
    customerOptions.find((c) => c.value === Number(customerId)) || customerOptions[0];
  const selectedPeriod =
    periodOptions.find((p) => p.value === Number(periodId)) || periodOptions[0];
  const selectedCheckedBy =
    userOptions.find((u) => u.value === Number(checkedById)) || userOptions[0];
  const selectedApprovedBy =
    userOptions.find((u) => u.value === Number(approvedById)) || userOptions[0];

  const displayDocNo = isNew ? '** New **' : docHeader?.documentno || '** View **';
  const displayStatus = isNew ? idempiereConfig.createPr.defaults.documentStatusLabel : docHeader?.status_label || idempiereConfig.createPr.defaults.documentStatusLabel;

  // Read-only logic configured centrally in idempiereConfig:
  const currentDocStatus = (docHeader?.docstatus || 'DR').toUpperCase();
  const readOnlyStatuses = idempiereConfig.createPr.statuses.readOnly;
  const isReadOnly = !isNew && readOnlyStatuses.includes(currentDocStatus);

  return (
    <ModuleLayout
      pageTitle={isNew ? 'Create Purchase Requisition' : `Requisition ${displayDocNo}`}
      rootMenuId={1000000}
      rootMenuName="Procurement"
    >
      {loading ? (
        <PageLoader
          message="Loading Requisition Details..."
          subtext="Authenticating record and master options from Enterprise Core"
        />
      ) : invalidToken ? (
        <InvalidDocumentState
          moduleName="Purchase Requisition"
          backUrl="/create-pr"
          backLabel="Back to Requisition List"
          createUrl="/create-pr/new"
          createLabel="Create New PR"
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
                  {isNew ? 'New Requisition' : displayDocNo}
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
                      ? 'Create a new purchase requisition details'
                      : 'Manage requisition details and lines'}
                  </span>
                </p>
              </div>
            </div>

            {/* Top Right Action Icons Bar */}
            <div className="flex items-center gap-2 sm:gap-2.5 flex-shrink-0">
              {/* Back to List (Icon only) */}
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                type="button"
                onClick={() => navigate('/create-pr')}
                disabled={submitting || processingAction || deletingDoc}
                title={isNew ? 'Cancel & Back to List' : 'Back to Requisition List'}
                aria-label="Back to List"
                className={`p-2.5 rounded-xl border transition-all cursor-pointer shadow-sm flex items-center justify-center ${
                  isDark
                    ? 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800 hover:text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <ArrowLeft className="w-4 h-4" />
              </motion.button>

              {/* Save Changes / Create Requisition (Icon only) */}
              {!isReadOnly && (
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  type="button"
                  onClick={handleSubmit}
                  disabled={submitting || processingAction || deletingDoc}
                  title={isNew ? 'Create Requisition' : 'Save Changes'}
                  aria-label={isNew ? 'Create Requisition' : 'Save Changes'}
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
                  onClick={handleOpenPrintModal}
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
                  title="Delete Requisition Document"
                  aria-label="Delete Requisition Document"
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
                isDark
                  ? 'border-slate-800 bg-slate-950/40'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <nav className="-mb-px flex space-x-4 sm:space-x-8" aria-label="Tabs">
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
                  title="Requisition Lines"
                  className={`whitespace-nowrap py-3.5 px-1 border-b-2 text-xs font-mono font-semibold flex items-center gap-1.5 sm:gap-2 transition-colors ${
                    isNew
                      ? 'border-transparent text-slate-500 cursor-not-allowed opacity-50'
                      : activeTab === 'lines'
                      ? 'border-cyan-400 text-cyan-400 cursor-pointer'
                      : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer'
                  }`}
                >
                  <List className="w-4 h-4 flex-shrink-0" />
                  <span className="hidden sm:inline">Requisition Lines</span>
                  {!isNew && totalLineCount > 0 && (
                    <span className="px-1.5 py-0.2 sm:px-2 sm:py-0.5 rounded-full text-[9px] sm:text-[10px] font-mono font-bold bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                      {totalLineCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => !isNew && handleTabChange('approval')}
                  disabled={isNew}
                  title="Approval Status"
                  className={`whitespace-nowrap py-3.5 px-1 border-b-2 text-xs font-mono font-semibold flex items-center gap-1.5 sm:gap-2 transition-colors ${
                    isNew
                      ? 'border-transparent text-slate-500 cursor-not-allowed opacity-50'
                      : activeTab === 'approval'
                      ? 'border-cyan-400 text-cyan-400 cursor-pointer'
                      : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4 flex-shrink-0" />
                  <span className="hidden sm:inline">Approval</span>
                  {!isNew && approvalCount > 0 && (
                    <span className="px-1.5 py-0.2 sm:px-2 sm:py-0.5 rounded-full text-[9px] sm:text-[10px] font-mono font-bold bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                      {approvalCount}
                    </span>
                  )}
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
                  title="Chat"
                  className={`whitespace-nowrap py-3.5 px-1 border-b-2 text-xs font-mono font-semibold flex items-center gap-1.5 sm:gap-2 transition-colors ${
                    isNew
                      ? 'border-transparent text-slate-500 cursor-not-allowed opacity-50'
                      : activeTab === 'chat'
                      ? 'border-cyan-400 text-cyan-400 cursor-pointer'
                      : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer'
                  }`}
                >
                  <MessageSquare className="w-4 h-4 flex-shrink-0" />
                  <span className="hidden sm:inline">Chat</span>
                  {!isNew && chatCount > 0 && (
                    <span className="px-1.5 py-0.2 sm:px-2 sm:py-0.5 rounded-full text-[9px] sm:text-[10px] font-mono font-bold bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                      {chatCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => !isNew && handleTabChange('order')}
                  disabled={isNew}
                  title="Order"
                  className={`whitespace-nowrap py-3.5 px-1 border-b-2 text-xs font-mono font-semibold flex items-center gap-1.5 sm:gap-2 transition-colors ${
                    isNew
                      ? 'border-transparent text-slate-500 cursor-not-allowed opacity-50'
                      : activeTab === 'order'
                      ? 'border-cyan-400 text-cyan-400 cursor-pointer'
                      : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer'
                  }`}
                >
                  <ShoppingBag className="w-4 h-4 flex-shrink-0" />
                  <span className="hidden sm:inline">Order</span>
                  {!isNew && orderCount > 0 && (
                    <span className="px-1.5 py-0.2 sm:px-2 sm:py-0.5 rounded-full text-[9px] sm:text-[10px] font-mono font-bold bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                      {orderCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => !isNew && handleTabChange('changelog')}
                  disabled={isNew}
                  title="Change Log"
                  className={`whitespace-nowrap py-3.5 px-1 border-b-2 text-xs font-mono font-semibold flex items-center gap-1.5 sm:gap-2 transition-colors ${
                    isNew
                      ? 'border-transparent text-slate-500 cursor-not-allowed opacity-50'
                      : activeTab === 'changelog'
                      ? 'border-cyan-400 text-cyan-400 cursor-pointer'
                      : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer'
                  }`}
                >
                  <History className="w-4 h-4 flex-shrink-0" />
                  <span className="hidden sm:inline">Change Log</span>
                  {!isNew && changeLogCount > 0 && (
                    <span className="px-1.5 py-0.2 sm:px-2 sm:py-0.5 rounded-full text-[9px] sm:text-[10px] font-mono font-bold bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                      {changeLogCount}
                    </span>
                  )}
                </button>
              </nav>
            </div>

            {/* Card Body with Tab Loading Effect */}
            {tabLoading ? (
              <div className="p-12 sm:p-20 flex flex-col items-center justify-center min-h-[380px] space-y-4 animate-fadeIn font-mono">
                <div className="relative">
                  <div className="w-12 h-12 rounded-full border-2 border-cyan-500/20 border-t-cyan-400 animate-spin" />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <RefreshCw className="w-5 h-5 text-cyan-400 animate-pulse" />
                  </div>
                </div>
                <div className="text-center space-y-1.5">
                  <p
                    className={`text-xs font-bold uppercase tracking-wider ${
                      isDark ? 'text-slate-200' : 'text-slate-800'
                    }`}
                  >
                    Loading {activeTab === 'header' ? 'Header Details' : activeTab === 'lines' ? 'Requisition Lines' : activeTab === 'approval' ? 'Approval Workflow' : activeTab === 'attachments' ? 'Attachments' : activeTab === 'chat' ? 'Discussions' : activeTab === 'order' ? 'Linked Orders' : 'Change Log'}...
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Retrieving latest real-time ERP data from backend
                  </p>
                </div>
              </div>
            ) : (
              <>

            {/* Tab Content: Header Tab */}
            {activeTab === 'header' && (
              <form
                onSubmit={handleSubmit}
                className="p-4 sm:p-6 space-y-5 w-full"
              >
                {/* Section 1: General Information */}
                <div>
                  <h3
                    className={`text-sm font-bold uppercase tracking-wider font-mono flex items-center mb-2.5 ${
                      isDark ? 'text-slate-200' : 'text-slate-800'
                    }`}
                  >
                    <span className="w-1 h-5 bg-blue-500 rounded mr-3 inline-block" />
                    General Information
                  </h3>

                  <div
                    className={`grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3.5 p-5 rounded-xl border shadow-sm ${
                      isDark
                        ? 'bg-slate-900/60 border-slate-800'
                        : 'bg-white border-slate-200'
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

                      {/* Customer */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 sm:items-center gap-2 sm:gap-4">
                        <label className="text-left sm:text-right text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                          Customer
                        </label>
                        <div className="col-span-1 sm:col-span-2">
                          <Select
                            value={selectedCustomer}
                            onChange={(opt) => setCustomerId(opt ? opt.value : '')}
                            options={customerOptions}
                            styles={formSelectStyles}
                            placeholder="- Select Customer -"
                            isDisabled={isReadOnly}
                            isSearchable
                            menuPlacement="auto"
                            minMenuHeight={280}
                            menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                            menuPosition="fixed"
                          />
                        </div>
                      </div>

                      {/* Periode */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 sm:items-center gap-2 sm:gap-4">
                        <label className="text-left sm:text-right text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                          Periode
                        </label>
                        <div className="col-span-1 sm:col-span-2">
                          <Select
                            value={selectedPeriod}
                            onChange={(opt) => setPeriodId(opt ? opt.value : '')}
                            options={periodOptions}
                            styles={formSelectStyles}
                            placeholder="- Select -"
                            isDisabled={isReadOnly}
                            isSearchable
                            menuPlacement="auto"
                            minMenuHeight={280}
                            menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                            menuPosition="fixed"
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
                            value={selectedOrg}
                            onChange={(opt) => handleOrgChange(opt ? opt.value : '')}
                            options={orgOptions}
                            styles={formSelectStyles}
                            placeholder="- Select Organization -"
                            isDisabled={isReadOnly || !isNew}
                            isSearchable
                            menuPlacement="auto"
                            minMenuHeight={280}
                            menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                            menuPosition="fixed"
                          />
                        </div>
                      </div>

                      {/* Priority */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 sm:items-center gap-2 sm:gap-4">
                        <label className="text-left sm:text-right text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                          Priority <span className="text-rose-500 ml-0.5">*</span>
                        </label>
                        <div className="col-span-1 sm:col-span-2">
                          <Select
                            value={selectedPrio}
                            onChange={(opt) => setPriorityRule(opt ? opt.value : '')}
                            options={priorityOptions}
                            styles={formSelectStyles}
                            placeholder="- Select Priority -"
                            isDisabled={isReadOnly}
                            isSearchable={false}
                            menuPlacement="auto"
                            minMenuHeight={280}
                            menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                            menuPosition="fixed"
                          />
                        </div>
                      </div>

                      {/* Date Required */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 sm:items-center gap-2 sm:gap-4">
                        <label className="text-left sm:text-right text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                          Date Required <span className="text-rose-500 ml-0.5">*</span>
                        </label>
                        <div className="col-span-1 sm:col-span-2">
                          <CustomDatePicker
                            value={dateRequired}
                            onChange={(val) => setDateRequired(val)}
                            placeholder="Select Date"
                            isDark={isDark}
                            iconPosition="right"
                            displayFormat="D MMM YYYY"
                            inputClassName="font-mono text-xs"
                            disabled={isReadOnly}
                            required
                          />
                        </div>
                      </div>

                      {/* Date Doc */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 sm:items-center gap-2 sm:gap-4">
                        <label className="text-left sm:text-right text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                          Date Doc <span className="text-rose-500 ml-0.5">*</span>
                        </label>
                        <div className="col-span-1 sm:col-span-2">
                          <CustomDatePicker
                            value={dateDoc}
                            onChange={(val) => setDateDoc(val)}
                            placeholder="Select Date"
                            isDark={isDark}
                            iconPosition="right"
                            displayFormat="D MMM YYYY"
                            inputClassName="font-mono text-xs"
                            disabled={isReadOnly}
                            required
                          />
                        </div>
                      </div>
                    </div>

                    {/* Description (Full Width) */}
                    <div className="col-span-1 md:col-span-2 pt-2 border-t border-slate-200/60 dark:border-slate-800/60">
                      <div className="grid grid-cols-1 sm:grid-cols-6 sm:items-start gap-2 sm:gap-4">
                        <label className="text-left sm:text-right text-xs font-mono font-semibold text-slate-500 dark:text-slate-400 mt-2 sm:col-span-1">
                          Description
                        </label>
                        <div className="col-span-1 sm:col-span-5">
                          <textarea
                            rows={2}
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            readOnly={isReadOnly}
                            placeholder="Enter document description..."
                            className={`w-full px-3.5 py-2.5 text-xs font-mono rounded-lg border outline-none resize-none transition-colors ${
                              isReadOnly
                                ? isDark
                                  ? 'bg-slate-950/70 border-slate-800 text-slate-300 cursor-not-allowed'
                                  : 'bg-slate-50 border-slate-200 text-slate-600 cursor-not-allowed'
                                : isDark
                                ? 'bg-slate-950 border-slate-800 text-slate-200 placeholder-slate-500 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20'
                                : 'bg-white border-slate-200 text-slate-800 placeholder-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20'
                            }`}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Section 2: Request Details */}
                <div>
                  <h3
                    className={`text-sm font-bold uppercase tracking-wider font-mono flex items-center mb-2.5 ${
                      isDark ? 'text-slate-200' : 'text-slate-800'
                    }`}
                  >
                    <span className="w-1 h-5 bg-blue-500 rounded mr-3 inline-block" />
                    Request Details
                  </h3>

                  <div
                    className={`grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3.5 p-5 rounded-xl border shadow-sm ${
                      isDark
                        ? 'bg-slate-900/60 border-slate-800'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    {/* Left Column */}
                    <div className="space-y-2.5">
                      {/* Warehouse */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 sm:items-center gap-2 sm:gap-4">
                        <label className="text-left sm:text-right text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                          Warehouse <span className="text-rose-500 ml-0.5">*</span>
                        </label>
                        <div className="col-span-1 sm:col-span-2">
                          <Select
                            value={selectedWh}
                            onChange={(opt) => setWarehouseId(opt ? opt.value : '')}
                            options={warehouseOptions}
                            styles={formSelectStyles}
                            placeholder="- Select Warehouse -"
                            isDisabled={isReadOnly}
                            isSearchable
                            menuPlacement="top"
                            menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                            menuPosition="fixed"
                          />
                        </div>
                      </div>

                      {/* Price List */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 sm:items-center gap-2 sm:gap-4">
                        <label className="text-left sm:text-right text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                          Price List <span className="text-rose-500 ml-0.5">*</span>
                        </label>
                        <div className="col-span-1 sm:col-span-2">
                          <Select
                            value={selectedPl}
                            onChange={(opt) => setPricelistId(opt ? opt.value : '')}
                            options={pricelistOptions}
                            styles={formSelectStyles}
                            placeholder="- Select Price List -"
                            isDisabled={isReadOnly}
                            isSearchable
                            menuPlacement="top"
                            menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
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
                          Cost Center <span className="text-rose-500 ml-0.5">*</span>
                        </label>
                        <div className="col-span-1 sm:col-span-2">
                          <Select
                            value={selectedCc}
                            onChange={(opt) => setCostCenterId(opt ? opt.value : '')}
                            options={costCenterOptions}
                            styles={formSelectStyles}
                            placeholder="- Select -"
                            isDisabled={isReadOnly}
                            isSearchable
                            menuPlacement="top"
                            menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                            menuPosition="fixed"
                          />
                        </div>
                      </div>

                      {/* Status */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 sm:items-center gap-2 sm:gap-4">
                        <label className="text-left sm:text-right text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                          Status
                        </label>
                        <div className="col-span-1 sm:col-span-2 flex items-center h-[38px]">
                          <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-mono font-bold bg-blue-500/15 text-blue-400 border border-blue-500/30">
                            {displayStatus}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </form>
            )}

            {/* Tab Content: Lines Tab */}
            {activeTab === 'lines' && (
              <div className="p-6 sm:p-8 space-y-5 w-full">
                {showLineForm ? (
                  <RequisitionLineForm
                    isEdit={Boolean(selectedLineForEdit)}
                    lineData={selectedLineForEdit}
                    requisitionId={Number(targetId)}
                    pricePrecision={activePricePrecision}
                    session={session}
                    isDark={isDark}
                    onCancel={() => {
                      setShowLineForm(false);
                      setSelectedLineForEdit(null);
                      loadLines(true);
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
                            Requisition Line Items ({totalLineCount})
                          </h3>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
                        {/* Search Box to the left of Add Line button */}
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
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs font-bold"
                            >
                              ×
                            </button>
                          )}
                        </div>

                        {!isReadOnly && !isNew && (
                          <div className="flex items-center gap-2 flex-shrink-0">
                            {/* Add Line Action (Icon Only) */}
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedLineForEdit(null);
                                setShowLineForm(true);
                              }}
                              title="Add Line Item"
                              aria-label="Add Line Item"
                              className="h-[38px] w-[38px] rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white shadow-md shadow-indigo-500/20 transition cursor-pointer flex items-center justify-center flex-shrink-0"
                            >
                              <Plus className="w-4 h-4 flex-shrink-0" />
                            </button>

                        {/* Upload Lines Action (Opens Large Import Modal) */}
                        <button
                          type="button"
                          onClick={() => setShowUploadLinesModal(true)}
                          title="Upload Lines (Excel / CSV)"
                          aria-label="Upload Lines"
                          className={`h-[38px] w-[38px] rounded-xl border transition cursor-pointer flex items-center justify-center flex-shrink-0 shadow-sm ${
                            isDark
                              ? 'bg-slate-900 border-slate-800 text-slate-300 hover:text-cyan-400 hover:bg-slate-800'
                              : 'bg-white border-slate-200 text-slate-700 hover:text-indigo-600 hover:bg-slate-50'
                          }`}
                        >
                          <Upload className="w-4 h-4 flex-shrink-0" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Table Container styled identically to front table with compact border radius */}
                <div
                  className={`rounded-xl border transition-all duration-300 overflow-hidden w-full min-w-0 max-w-full ${
                    isDark
                      ? 'bg-slate-900/80 border-slate-800'
                      : 'bg-white border-slate-200 shadow-sm'
                  }`}
                >
                  {/* Mobile Lines Card View (Visible only on < md screens) */}
                  <div className="block md:hidden divide-y divide-slate-800/40">
                    {isUploadingExcel ? (
                      <div className="p-6 text-center font-mono">
                        <div className="max-w-md mx-auto space-y-4 px-2 animate-fadeIn">
                          <div className="relative inline-flex items-center justify-center">
                            <div className="w-14 h-14 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shadow-xl shadow-cyan-500/20">
                              <FileSpreadsheet className="w-7 h-7 text-emerald-400 animate-pulse" />
                            </div>
                            <Loader2 className="w-16 h-16 absolute text-cyan-400 animate-spin opacity-80" />
                          </div>
                          <div>
                            <h4
                              className={`text-sm font-bold tracking-tight ${
                                isDark ? 'text-white' : 'text-slate-900'
                              }`}
                            >
                              Importing Excel Lines...
                            </h4>
                            <p className="text-[11px] text-slate-400 mt-1">
                              Row <b>{excelUploadProgress.current}</b> of{' '}
                              <b>{excelUploadProgress.total}</b> ({excelUploadProgress.percent}%)
                            </p>
                          </div>
                          <div className="h-2 w-full bg-slate-800 rounded-full overflow-hidden p-0.5 border border-slate-700/50">
                            <div
                              className="h-full bg-gradient-to-r from-emerald-500 via-cyan-500 to-indigo-500 rounded-full transition-all duration-300"
                              style={{ width: `${excelUploadProgress.percent}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    ) : loadingLines ? (
                      <div className="p-8 text-center font-mono text-slate-400 space-y-2">
                        <Loader2 className="w-6 h-6 mx-auto animate-spin text-cyan-400" />
                        <p className="text-xs">Loading requisition line items...</p>
                      </div>
                    ) : paginatedLines.length === 0 ? (
                      <div className="p-8 text-center font-mono text-slate-400 space-y-2">
                        <Package className="w-8 h-8 mx-auto opacity-30 text-slate-400" />
                        <p className="text-xs">
                          {docLines.length === 0
                            ? 'No requisition line items found.'
                            : 'No matching line items found for your search.'}
                        </p>
                      </div>
                    ) : (
                      paginatedLines.map((line) => {
                        const lineTotal =
                          Number(line.qty || 0) * Number(line.priceactual || 0);
                        return (
                          <div
                            key={line.id}
                            className={`p-4 transition-colors space-y-3 ${
                              isDark
                                ? 'bg-slate-900/30 hover:bg-slate-900/70'
                                : 'bg-white hover:bg-slate-50/80'
                            }`}
                          >
                            {/* Card Header: Line Badge, Product Code, PO-Linked, Delete */}
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                <span className="px-2 py-0.5 rounded-lg bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 text-[10px] font-mono font-bold flex-shrink-0">
                                  #{line.line}
                                </span>
                                <span className="font-mono text-xs font-semibold text-slate-400 truncate">
                                  {line.product_code || 'No Code'}
                                </span>
                              </div>

                              <div className="flex items-center gap-1.5 flex-shrink-0">
                                {line.is_po_linked && (
                                  <span
                                    className="px-1.5 py-0.5 text-[9px] font-mono font-bold rounded bg-amber-500/15 text-amber-500 border border-amber-500/30"
                                    title={`Linked to PO. Ordered: ${Number(
                                      line.total_ordered_qty || 0
                                    ).toLocaleString('en-US')}`}
                                  >
                                    PO Linked
                                  </span>
                                )}

                                {!isReadOnly && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleDeleteLine(line);
                                    }}
                                    disabled={
                                      deletingLineId === line.id || line.is_po_linked
                                    }
                                    className={`p-1.5 rounded-lg border transition ${
                                      line.is_po_linked
                                        ? 'opacity-40 cursor-not-allowed border-slate-700/60 text-slate-500'
                                        : isDark
                                        ? 'cursor-pointer border-slate-800 text-slate-400 hover:text-rose-400 hover:border-rose-500/30 hover:bg-rose-500/10'
                                        : 'cursor-pointer border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-300 hover:bg-rose-50'
                                    }`}
                                    title={
                                      line.is_po_linked
                                        ? 'Cannot delete line linked to PO'
                                        : 'Delete line item'
                                    }
                                  >
                                    {deletingLineId === line.id ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-500" />
                                    ) : (
                                      <Trash2 className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Product Name */}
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
                                {line.product_name || '-'}
                              </h4>
                              {line.description && (
                                <p className="text-[11px] font-mono text-slate-400 mt-1 line-clamp-2">
                                  {line.description}
                                </p>
                              )}
                            </div>

                            {/* Metrics Grid: Qty/UOM, Unit Price, Line Total */}
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs font-mono">
                              {/* Quantity & UOM */}
                              <div
                                className={`p-2.5 rounded-xl border flex flex-col gap-0.5 ${
                                  isDark
                                    ? 'bg-slate-950/50 border-slate-800/80'
                                    : 'bg-white border-slate-200'
                                }`}
                              >
                                <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">
                                  Quantity
                                </span>
                                <span
                                  className={`font-bold text-xs ${
                                    isDark ? 'text-slate-200' : 'text-slate-800'
                                  }`}
                                >
                                  {Number(line.qty).toLocaleString('en-US', {
                                    minimumFractionDigits: line.uom_precision ?? 0,
                                    maximumFractionDigits: line.uom_precision ?? 0,
                                  })}{' '}
                                  <span className="text-cyan-400 font-semibold">
                                    {line.uom_name || ''}
                                  </span>
                                </span>
                              </div>

                              {/* Unit Price */}
                              <div
                                className={`p-2.5 rounded-xl border flex flex-col gap-0.5 ${
                                  isDark
                                    ? 'bg-slate-950/50 border-slate-800/80'
                                    : 'bg-white border-slate-200'
                                }`}
                              >
                                <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">
                                  Unit Price
                                </span>
                                <span
                                  className={`font-bold text-xs ${
                                    isDark ? 'text-slate-200' : 'text-slate-800'
                                  }`}
                                >
                                  Rp{' '}
                                  {Number(line.priceactual || 0).toLocaleString('en-US', {
                                    minimumFractionDigits: activePricePrecision,
                                    maximumFractionDigits: activePricePrecision,
                                  })}
                                </span>
                              </div>

                              {/* Line Total */}
                              <div
                                className={`col-span-2 sm:col-span-1 p-2.5 rounded-xl border flex flex-col gap-0.5 ${
                                  isDark
                                    ? 'bg-slate-950/50 border-slate-800/80'
                                    : 'bg-white border-slate-200'
                                }`}
                              >
                                <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">
                                  Line Total
                                </span>
                                <span className="font-bold text-xs text-emerald-400">
                                  Rp{' '}
                                  {lineTotal.toLocaleString('en-US', {
                                    minimumFractionDigits: activePricePrecision,
                                    maximumFractionDigits: activePricePrecision,
                                  })}
                                </span>
                              </div>
                            </div>

                            {/* Card Footer: Edit Action */}
                            {!isReadOnly && (
                              <div className="pt-0.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedLineForEdit(line);
                                    setShowLineForm(true);
                                  }}
                                  className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/25 text-cyan-400 text-xs font-mono font-bold transition active:scale-[0.99] cursor-pointer"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                  <span>Edit Line Item</span>
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Desktop / Tablet Table View (Visible only on md+ screens) */}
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
                          {renderLineSortHeader('Line', 'line', 'center', 'w-16')}
                          {renderLineSortHeader('Product Code', 'product_code')}
                          {renderLineSortHeader('Product Name', 'product_name')}
                          {renderLineSortHeader('Qty', 'qty', 'right')}
                          {renderLineSortHeader('UOM', 'uom_name')}
                          {renderLineSortHeader('Unit Price', 'priceactual', 'right')}
                          {renderLineSortHeader('Description', 'description')}
                          <th className="px-5 py-3.5 text-center w-14 font-semibold">Action</th>
                        </tr>
                      </thead>
                      <tbody
                        className={`divide-y ${
                          isDark ? 'divide-slate-800/60' : 'divide-slate-100'
                        }`}
                      >
                        {isUploadingExcel ? (
                          <tr>
                            <td
                              colSpan={8}
                              className="py-14 text-center font-mono"
                            >
                              <div className="max-w-md mx-auto space-y-4 px-4 animate-fadeIn">
                                <div className="relative inline-flex items-center justify-center">
                                  <div className="w-16 h-16 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shadow-xl shadow-cyan-500/20">
                                    <FileSpreadsheet className="w-8 h-8 text-emerald-400 animate-pulse" />
                                  </div>
                                  <Loader2 className="w-20 h-20 absolute text-cyan-400 animate-spin opacity-80" />
                                </div>

                                <div>
                                  <h4 className={`text-sm sm:text-base font-bold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                                    Importing Excel Requisition Lines...
                                  </h4>
                                  <p className="text-[11px] text-slate-400 mt-1">
                                    Processing row <b>{excelUploadProgress.current}</b> of <b>{excelUploadProgress.total}</b> ({excelUploadProgress.percent}%)
                                  </p>
                                </div>

                                {/* Real-time Progress Bar */}
                                <div className="space-y-1.5 text-left">
                                  <div className="h-2.5 w-full bg-slate-800 rounded-full overflow-hidden p-0.5 border border-slate-700/50">
                                    <div
                                      className="h-full bg-gradient-to-r from-emerald-500 via-cyan-500 to-indigo-500 rounded-full transition-all duration-300 shadow-md shadow-cyan-500/20"
                                      style={{ width: `${excelUploadProgress.percent}%` }}
                                    />
                                  </div>
                                  <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono">
                                    <span className="truncate max-w-[240px]">
                                      {excelUploadProgress.currentRowCode ? `Processing: ${excelUploadProgress.currentRowCode}` : 'Preparing import...'}
                                    </span>
                                    <span className="font-bold text-cyan-400">
                                      {excelUploadProgress.percent}% Completed
                                    </span>
                                  </div>
                                </div>

                                {/* Live Counters */}
                                <div className="flex items-center justify-center gap-3 pt-1">
                                  <span className="px-3 py-1 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                                    ✓ {excelUploadProgress.success} Success
                                  </span>
                                  {excelUploadProgress.failed > 0 && (
                                    <span className="px-3 py-1 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30">
                                      ✗ {excelUploadProgress.failed} Failed
                                    </span>
                                  )}
                                </div>

                                <p className="text-[10px] text-slate-500">
                                  Requisition lines will populate automatically upon completion.
                                </p>
                              </div>
                            </td>
                          </tr>
                        ) : loadingLines ? (
                          <tr>
                            <td
                              colSpan={8}
                              className="py-16 text-center font-mono text-slate-400"
                            >
                              <Loader2 className="w-8 h-8 mx-auto mb-2 animate-spin text-cyan-400" />
                              Loading requisition line items...
                            </td>
                          </tr>
                        ) : paginatedLines.length === 0 ? (
                          <tr>
                            <td
                              colSpan={8}
                              className="py-12 text-center font-mono text-slate-400"
                            >
                              <Package className="w-8 h-8 mx-auto mb-2 opacity-30" />
                              {docLines.length === 0
                                ? 'No requisition line items found.'
                                : 'No matching line items found for your search.'}
                            </td>
                          </tr>
                        ) : (
                          paginatedLines.map((line) => (
                            <tr
                              key={line.id}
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
                              <td
                                className={`px-5 py-2 font-mono text-[10px] text-center ${
                                  isDark ? 'text-slate-400' : 'text-slate-500'
                                }`}
                              >
                                {line.line}
                              </td>
                              <td
                                className={`px-5 py-2 font-mono text-[10px] ${
                                  isDark ? 'text-slate-400' : 'text-slate-500'
                                }`}
                              >
                                {line.product_code || '-'}
                              </td>
                              <td
                                className={`px-5 py-2 font-mono text-[10px] ${
                                  isDark ? 'text-slate-400' : 'text-slate-500'
                                }`}
                              >
                                <div className="flex items-center gap-2">
                                  <span>{line.product_name}</span>
                                  {line.is_po_linked && (
                                    <span
                                      className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[9px] font-mono font-bold rounded bg-amber-500/15 text-amber-500 border border-amber-500/30 flex-shrink-0"
                                      title={`Linked to PO line(s). Ordered qty: ${Number(line.total_ordered_qty || 0).toLocaleString('en-US')}`}
                                    >
                                      PO Linked
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td
                                className={`px-5 py-2 text-right font-mono text-[10px] ${
                                  isDark ? 'text-slate-400' : 'text-slate-500'
                                }`}
                              >
                                {Number(line.qty).toLocaleString('en-US', {
                                  minimumFractionDigits: line.uom_precision ?? 0,
                                  maximumFractionDigits: line.uom_precision ?? 0,
                                })}
                              </td>
                              <td
                                className={`px-5 py-2 font-mono text-[10px] ${
                                  isDark ? 'text-slate-400' : 'text-slate-500'
                                }`}
                              >
                                {line.uom_name || '-'}
                              </td>
                              <td
                                className={`px-5 py-2 text-right font-mono text-[10px] ${
                                  isDark ? 'text-slate-400' : 'text-slate-500'
                                }`}
                              >
                                Rp {Number(line.priceactual || 0).toLocaleString('en-US', {
                                  minimumFractionDigits: activePricePrecision,
                                  maximumFractionDigits: activePricePrecision,
                                })}
                              </td>
                              <td
                                className={`px-5 py-2 font-mono text-[10px] max-w-xs truncate ${
                                  isDark ? 'text-slate-400' : 'text-slate-500'
                                }`}
                              >
                                {line.description || '-'}
                              </td>
                              <td
                                className="px-5 py-2 text-center"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {!isReadOnly && (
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
                                      <Edit2 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteLine(line)}
                                      disabled={deletingLineId === line.id || line.is_po_linked}
                                      className={`p-1.5 rounded-lg border transition ${
                                        line.is_po_linked
                                          ? 'opacity-40 cursor-not-allowed border-slate-700/60 text-slate-500'
                                          : isDark
                                          ? 'cursor-pointer border-slate-800 text-slate-400 hover:text-rose-400 hover:border-rose-500/30 hover:bg-rose-500/10'
                                          : 'cursor-pointer border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-300 hover:bg-rose-50'
                                      }`}
                                      title={line.is_po_linked ? 'Cannot delete line linked to Purchase Order' : 'Delete line item'}
                                    >
                                      {deletingLineId === line.id ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-500" />
                                      ) : (
                                        <Trash2 className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Pagination Footer */}
                  <div
                    className={`p-3.5 sm:p-4 border-t flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs font-mono w-full ${
                      isDark
                        ? 'border-slate-800 text-slate-400'
                        : 'border-slate-200 text-slate-500'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between sm:justify-start gap-2 sm:gap-4 w-full md:w-auto">
                      <div className="text-[11px] sm:text-xs">
                        Showing{' '}
                        <span className={`font-bold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                          {totalLineRows === 0 ? 0 : (linePage - 1) * lineLimit + 1}
                        </span>{' '}
                        to{' '}
                        <span className={`font-bold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                          {Math.min(linePage * lineLimit, totalLineRows)}
                        </span>{' '}
                        of{' '}
                        <span className={`font-bold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                          {totalLineRows.toLocaleString()}
                        </span>{' '}
                        records
                      </div>

                      <div className="flex items-center gap-1.5 ml-auto sm:ml-0">
                        <span className="text-[10px] sm:text-[11px] text-slate-400">Rows:</span>
                        <select
                          value={lineLimit}
                          onChange={(e) => {
                            setLineLimit(Number(e.target.value));
                            setLinePage(1);
                          }}
                          className={`px-2 py-1 rounded-xl text-xs font-mono border outline-none transition cursor-pointer ${
                            isDark
                              ? 'bg-slate-950 border-slate-800 text-slate-200 focus:border-cyan-500/50'
                              : 'bg-slate-50 border-slate-200 text-slate-800 focus:border-indigo-500'
                          }`}
                        >
                          {[10, 15, 25, 50, 100].map((sz) => (
                            <option
                              key={sz}
                              value={sz}
                              className={isDark ? 'bg-slate-900 text-slate-200' : 'bg-white text-slate-800'}
                            >
                              {sz}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Page Navigators */}
                    <div className="flex items-center justify-center sm:justify-end gap-1 sm:gap-1.5 flex-wrap w-full md:w-auto">
                      <button
                        onClick={() => setLinePage(1)}
                        disabled={linePage <= 1}
                        title="First Page"
                        className={`p-1.5 sm:p-2 rounded-xl border transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                          isDark
                            ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <ChevronsLeft className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => setLinePage(linePage - 1)}
                        disabled={linePage <= 1}
                        title="Previous Page"
                        className={`p-1.5 sm:p-2 rounded-xl border transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                          isDark
                            ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>

                      {getLinePageNumbers().map((p, idx) =>
                        p === '...' ? (
                          <span
                            key={`ellipsis-${idx}`}
                            className="px-1.5 py-1 text-slate-500 font-mono select-none text-xs"
                          >
                            ...
                          </span>
                        ) : (
                          <button
                            key={`page-${p}`}
                            onClick={() => setLinePage(p)}
                            className={`min-w-[28px] sm:min-w-[32px] h-7 sm:h-8 px-1.5 sm:px-2 rounded-xl font-bold font-mono text-[11px] sm:text-xs transition cursor-pointer border ${
                              p === linePage
                                ? isDark
                                  ? 'bg-cyan-500 text-slate-950 border-cyan-400 shadow-sm'
                                  : 'bg-indigo-600 text-white border-indigo-500 shadow-sm'
                                : isDark
                                ? 'bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-700'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {p}
                          </button>
                        )
                      )}

                      <button
                        onClick={() => setLinePage(linePage + 1)}
                        disabled={linePage >= totalLinePages}
                        title="Next Page"
                        className={`p-1.5 sm:p-2 rounded-xl border transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                          isDark
                            ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => setLinePage(totalLinePages)}
                        disabled={linePage >= totalLinePages}
                        title="Last Page"
                        className={`p-1.5 sm:p-2 rounded-xl border transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                          isDark
                            ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <ChevronsRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
                  </>
                )}
              </div>
            )}

            {/* Tab Content: Approval Tab */}
            {activeTab === 'approval' && !isNew && (
              <ApprovalTab
                targetId={targetId}
                isDark={isDark}
                onTotalApprovalsChange={(count) => setApprovalCount(count)}
              />
            )}

            {/* Tab Content: Attachments Tab */}
            {activeTab === 'attachments' && (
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
                      Upload specifications, quotes, or contracts (max 10MB)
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
                      <span>No attachments found for this requisition.</span>
                    </div>
                  ) : (
                    attachments.map((att, idx) => {
                      const fileName = att.file_name || att.filename || 'Attachment';
                      const fileSize = att.file_size || att.filesize || 0;
                      const isPdf = att.is_pdf || fileName.toLowerCase().endsWith('.pdf');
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
                          {/* File Icon & Info */}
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
                              {att.description && (
                                <p className="text-[10px] text-slate-500 italic truncate mt-0.5">
                                  {att.description}
                                </p>
                              )}
                            </div>
                          </div>

                          {/* Actions: Preview, Download, Delete */}
                          <div className="flex items-center gap-1 flex-shrink-0">
                            {/* Preview button with Eye icon */}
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

                            {/* Download button */}
                            <a
                              href={requisitionApi.getAttachmentDownloadUrl(targetId, fileName, true)}
                              download={fileName}
                              className={`p-2 rounded-lg border transition cursor-pointer ${
                                isDark
                                  ? 'border-slate-800 hover:bg-slate-800 text-slate-300 hover:text-white'
                                  : 'border-slate-200 hover:bg-slate-100 text-slate-600 hover:text-slate-900'
                              }`}
                              title="Download Attachment"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </a>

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

            {/* Tab Content: Chat Tab */}
            {activeTab === 'chat' && (
              <ChatTab
                requisitionId={Number(targetId)}
                displayDocNo={displayDocNo}
                isReadOnly={isReadOnly}
                session={session}
                isDark={isDark}
                onTokenExpired={() => setShowReauthModal(true)}
                onChatCountChange={(count) => setChatCount(count)}
              />
            )}

            {/* Tab Content: Order Tab */}
            {activeTab === 'order' && !isNew && (
              <OrderTab
                targetId={targetId}
                isDark={isDark}
                onTotalOrdersChange={(count) => setOrderCount(count)}
              />
            )}

            {/* Tab Content: Change Log Tab */}
            {activeTab === 'changelog' && !isNew && (
              <ChangeLogTab
                targetId={targetId}
                isDark={isDark}
                onTotalLogsChange={(count) => setChangeLogCount(count)}
              />
            )}
              </>
            )}
          </div>
        </motion.div>
      )}

      {/* Re-authenticate Modal when iDempiere token expires */}
      <ReauthModal
        isOpen={showReauthModal}
        onClose={() => setShowReauthModal(false)}
        onSuccess={handleReauthSuccess}
      />

      {/* Upload Requisition Lines Large Modal */}
      <UploadLinesModal
        isOpen={showUploadLinesModal}
        onClose={() => setShowUploadLinesModal(false)}
        requisitionId={Number(targetId)}
        session={session}
        isDark={isDark}
        onStartImport={handleExecuteExcelImport}
        onSuccess={async (shouldClose) => {
          setLoadingLines(true);
          try {
            const [detailRes, linesRes] = await Promise.all([
              requisitionApi.getRequisitionDetail(targetId),
              requisitionApi.getRequisitionLines(targetId),
            ]);
            if (detailRes && detailRes.data) {
              applyRecordData(detailRes.data.header, linesRes?.data || [], false);
            }
          } catch (err) {
            console.error('Failed to refresh requisition lines after import:', err);
          } finally {
            setLoadingLines(false);
          }
          if (shouldClose) {
            setShowUploadLinesModal(false);
          }
        }}
      />

      {/* Confirm Delete Requisition Line Modal (SweetAlert-style) */}
      <ConfirmDeleteModal
        isOpen={Boolean(linePendingDelete)}
        onClose={() => !deletingLineId && setLinePendingDelete(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Requisition Line?"
        message="Are you sure you want to delete this line item? This action will remove it from the requisition document."
        itemName={
          linePendingDelete
            ? `Line #${linePendingDelete.line}: [${linePendingDelete.product_code || '-'}] ${linePendingDelete.product_name} (${Number(linePendingDelete.qty).toLocaleString()} ${linePendingDelete.uom_name || ''})`
            : ''
        }
        loading={Boolean(deletingLineId)}
      />

      {/* Confirm Delete Attachment Modal (SweetAlert-style) */}
      <ConfirmDeleteModal
        isOpen={Boolean(attachmentPendingDelete)}
        onClose={() => !deletingAttachment && setAttachmentPendingDelete(null)}
        onConfirm={handleConfirmDeleteAttachment}
        title="Delete Attachment?"
        message="Are you sure you want to delete this attachment? This file will be permanently removed from the requisition."
        itemName={attachmentPendingDelete?.file_name || ''}
        loading={deletingAttachment}
      />

      {/* Attachment Preview Modal */}
      {previewAttachment && (() => {
        const isPdf =
          previewAttachment.is_pdf ||
          (previewAttachment.file_name || previewAttachment.filename || '').toLowerCase().endsWith('.pdf');
        const isImage =
          previewAttachment.is_image ||
          ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.svg'].some((ext) =>
            (previewAttachment.file_name || previewAttachment.filename || '').toLowerCase().endsWith(ext)
          );
        const fileName = previewAttachment.file_name || previewAttachment.filename;
        const fileSize = previewAttachment.file_size || previewAttachment.filesize;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
            <div
              className={`w-full ${
                isPdf ? 'max-w-6xl h-[92vh]' : 'max-w-4xl max-h-[90vh]'
              } rounded-2xl border shadow-2xl flex flex-col overflow-hidden font-mono transition-all ${
                isDark ? 'bg-slate-900 border-slate-700' : 'bg-white border-slate-200'
              }`}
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
                      {formatFileSize(fileSize)} • {formatAttachmentDate(previewAttachment.created_at)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => setPreviewAttachment(null)}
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
                {isImage ? (
                  <img
                    src={requisitionApi.getAttachmentDownloadUrl(
                      targetId,
                      fileName,
                      false
                    )}
                    alt={fileName}
                    className="max-h-[70vh] max-w-full object-contain rounded-lg shadow-md"
                  />
                ) : isPdf ? (
                  loadingPdf ? (
                    <div className="flex-1 w-full h-full flex flex-col items-center justify-center space-y-3 text-slate-400 font-mono">
                      <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
                      <span className="text-xs font-semibold">Loading PDF preview...</span>
                    </div>
                  ) : (
                    <div className="w-full h-full flex-1 min-h-0">
                      <PdfJsViewer
                        url={
                          pdfBlobUrl ||
                          requisitionApi.getAttachmentDownloadUrl(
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
                  <div className="py-16 text-center space-y-4">
                    <File className="w-16 h-16 mx-auto text-slate-400 opacity-50" />
                    <p className="text-xs text-slate-400">
                      Preview is not supported for this file type directly in the browser.
                    </p>
                    <a
                      href={requisitionApi.getAttachmentDownloadUrl(
                        targetId,
                        fileName,
                        true
                      )}
                      download={fileName}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-cyan-500 text-slate-900 hover:bg-cyan-400 transition"
                    >
                      <Download className="w-4 h-4" />
                      Download {fileName}
                    </a>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Confirm Delete Document Modal */}
      <ConfirmDeleteModal
        isOpen={showDeleteDocModal}
        onClose={() => !deletingDoc && setShowDeleteDocModal(false)}
        onConfirm={handleDeleteDocument}
        title="Delete Requisition Document?"
        message={`Are you sure you want to delete purchase requisition ${displayDocNo}? This action cannot be undone and will permanently remove the document and its lines from iDempiere.`}
        itemName={`Requisition Document ${displayDocNo}`}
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

            {/* Content Body */}
            <div className="p-4">
              {actionPendingConfirm ? (
                /* Confirmation View */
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
                        Confirm Action: {idempiereConfig.createPr.workflow.actionLabels[actionPendingConfirm] || actionPendingConfirm}
                      </h4>
                      <p className="text-xs text-slate-400 mt-1">
                        {idempiereConfig.createPr.workflow.confirmationMessages[actionPendingConfirm] ||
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
                /* Action Options List */
                <div className="space-y-2.5">
                  {['DR', 'IP', 'IN'].includes(currentDocStatus) ? (
                    <>
                      {/* Complete Action */}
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
                              Complete and validate requisition
                            </p>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 opacity-50 group-hover:opacity-100 transition" />
                      </button>

                      {/* Void Action */}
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
                              Void and cancel this document permanently
                            </p>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 opacity-50 group-hover:opacity-100 transition" />
                      </button>
                    </>
                  ) : currentDocStatus === 'CO' ? (
                    <>
                      {/* Re-Activate Action */}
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
                            <p className="text-xs font-bold">Re-Active</p>
                            <p className="text-[10px] text-slate-400">
                              Re-open document back to Draft status
                            </p>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 opacity-50 group-hover:opacity-100 transition" />
                      </button>

                      {/* Close Action */}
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
                              Finalize and close document permanently
                            </p>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 opacity-50 group-hover:opacity-100 transition" />
                      </button>
                    </>
                  ) : (
                    <div className="py-6 text-center text-slate-400 text-xs flex flex-col items-center gap-2">
                      <AlertCircle className="w-6 h-6 text-slate-500 opacity-60" />
                      <span>No actions available for document status "{displayStatus}".</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Print Voucher PDF Preview Modal */}
      <PrintPreviewModal
        isOpen={showPrintModal}
        onClose={() => setShowPrintModal(false)}
        requisition={{
          ...docHeader,
          id: targetId || docHeader?.m_requisition_id || docHeader?.id,
          m_requisition_id: targetId || docHeader?.m_requisition_id || docHeader?.id,
          documentno: displayDocNo,
          datedoc: dateDoc,
          daterequired: dateRequired,
          description: description,
          status_label: displayStatus,
          cost_center_value: selectedCc?.label ? selectedCc.label.split(' ')[0] : (docHeader?.cost_center_value || 'PROD'),
          cost_center_name: selectedCc?.label || docHeader?.cost_center_name || docHeader?.cost_center_value,
          warehouse_name: selectedWh?.label || docHeader?.warehouse_name || docHeader?.warehouse || '-',
          client_name: clientDisplayName,
          logo_base64: docHeader?.logo_base64 || options?.logo_base64,
        }}
        lines={docLines}
        options={{
          documentno: displayDocNo,
          datedoc: dateDoc,
          daterequired: dateRequired,
          description: description,
          costCenterValue: selectedCc?.label ? selectedCc.label.split(' ')[0] : (docHeader?.cost_center_value || 'PROD'),
          warehouseName: selectedWh?.label || docHeader?.warehouse_name,
          logoBase64: docHeader?.logo_base64 || options?.logo_base64,
        }}
        isDark={isDark}
      />
    </ModuleLayout>
  );
}
