import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { apInvoiceApi } from '../../../api/apInvoice';
import { encryptDocumentId } from '../../../utils/crypto';
import ConfirmDeleteModal from '../../../components/common/ConfirmDeleteModal';
import PdfJsViewer from '../../../components/common/PdfJsViewer';
import {
  ShoppingBag,
  PackageCheck,
  ExternalLink,
  Paperclip,
  Upload,
  Download,
  Trash2,
  FileText,
  File,
  Eye,
  Image as ImageIcon,
  ImagePlus,
  MessageSquare,
  Send,
  History,
  Loader2,
  User,
  Clock,
  ChevronDown,
  ChevronUp,
  Search,
  RefreshCw,
  X,
  CheckCheck,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
} from 'lucide-react';

const fmtMoney = (val, cur = 'IDR') =>
  `${cur} ${Number(val || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const fmtBytes = (bytes) => {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

export function ApInvoiceOrdersTab({ orders = [], loading, isDark }) {
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState({});

  if (loading) {
    return (
      <div className="py-12 text-center text-xs font-mono text-slate-400 flex items-center justify-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
        <span>Loading linked Purchase Orders...</span>
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="py-14 text-center space-y-2">
        <ShoppingBag className="w-8 h-8 mx-auto text-slate-400 opacity-50" />
        <p className="text-xs font-mono text-slate-400">No linked Purchase Orders found for this AP Invoice.</p>
      </div>
    );
  }

  return (
    <div className="p-5 sm:p-6 space-y-4">
      {orders.map((po) => {
        const isOpen = expanded[po.order_id] ?? true;
        return (
          <div
            key={po.order_id}
            className={`rounded-2xl border overflow-hidden ${
              isDark ? 'bg-slate-950/50 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
            }`}
          >
            <div className={`p-4 flex flex-wrap items-center justify-between gap-3 ${isDark ? 'bg-slate-900/70' : 'bg-slate-50/70'}`}>
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-indigo-500/10 text-indigo-500 dark:text-cyan-400 flex items-center justify-center flex-shrink-0">
                  <ShoppingBag className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => navigate(`/purchase-orders?documentID=${encryptDocumentId(po.order_id)}`)}
                      className="font-mono text-sm font-bold text-blue-600 dark:text-cyan-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>{po.document_no}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
                      {po.doc_status}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">{po.date_ordered}</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {po.vendor_name} • {po.warehouse_name} • {po.matched_lines} matched line(s)
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="text-right">
                  <div className="text-[10px] font-mono uppercase text-slate-400">Grand Total</div>
                  <div className="text-xs font-mono font-bold">{fmtMoney(po.grand_total, po.currency_code)}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setExpanded((prev) => ({ ...prev, [po.order_id]: !isOpen }))}
                  className={`p-1.5 rounded-lg border cursor-pointer ${isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-200 hover:bg-white'}`}
                >
                  {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {isOpen && po.lines?.length > 0 && (
              <div className="border-t border-slate-200/70 dark:border-slate-800">
                {/* Mobile Card View (< md) */}
                <div className="block md:hidden p-3 space-y-3">
                  {po.lines.map((ln) => (
                    <div
                      key={`mob-po-ln-${ln.order_line_id}`}
                      className={`p-3.5 rounded-2xl border space-y-2.5 ${
                        isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-slate-50/70 border-slate-200/90'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="text-[10px] font-mono font-bold text-cyan-500">Line #{ln.line_no}</span>
                        <div className={`text-xs font-bold truncate mt-0.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                          {ln.product_name}
                        </div>
                        {ln.product_code && <div className="text-[10px] font-mono text-slate-400">{ln.product_code}</div>}
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                        <div className={`p-2.5 rounded-xl border flex flex-col gap-0.5 ${isDark ? 'bg-slate-950/50 border-slate-800/80' : 'bg-white border-slate-200'}`}>
                          <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">Ordered / Inv</span>
                          <span className={`font-bold text-xs ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                            {ln.qty_ordered} / {ln.qty_invoiced} {ln.uom_name}
                          </span>
                        </div>
                        <div className={`p-2.5 rounded-xl border flex flex-col gap-0.5 ${isDark ? 'bg-slate-950/50 border-slate-800/80' : 'bg-white border-slate-200'}`}>
                          <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">In This AP</span>
                          <span className="font-bold text-xs text-cyan-500">
                            {ln.invoiced_in_this_ap > 0 ? `${ln.invoiced_in_this_ap} ${ln.uom_name}` : '-'}
                          </span>
                        </div>
                        <div className={`p-2.5 rounded-xl border flex flex-col gap-0.5 ${isDark ? 'bg-slate-950/50 border-slate-800/80' : 'bg-white border-slate-200'}`}>
                          <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">Unit Price</span>
                          <span className={`font-bold text-xs ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                            {Number(ln.price_actual || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                        <div className={`p-2.5 rounded-xl border flex flex-col gap-0.5 ${isDark ? 'bg-slate-950/50 border-slate-800/80' : 'bg-white border-slate-200'}`}>
                          <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">Line Net</span>
                          <span className="font-bold text-xs text-emerald-500">
                            {Number(ln.line_net_amt || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table (>= md) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className={`border-b text-[10px] font-mono uppercase ${isDark ? 'bg-slate-950/60 border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-500'}`}>
                        <th className="py-2.5 px-4">#</th>
                        <th className="py-2.5 px-4">Product</th>
                        <th className="py-2.5 px-4 text-right">Qty Ordered</th>
                        <th className="py-2.5 px-4 text-right">Qty Invoiced</th>
                        <th className="py-2.5 px-4 text-right">In This AP</th>
                        <th className="py-2.5 px-4 text-right">Unit Price</th>
                        <th className="py-2.5 px-4 text-right">Line Net</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y ${isDark ? 'divide-slate-800/70' : 'divide-slate-100'}`}>
                      {po.lines.map((ln) => (
                        <tr key={ln.order_line_id}>
                          <td className="py-2.5 px-4 font-mono text-slate-400">{ln.line_no}</td>
                          <td className="py-2.5 px-4">
                            <div className="font-semibold">{ln.product_name}</div>
                            {ln.product_code && <div className="text-[10px] font-mono text-slate-400">{ln.product_code}</div>}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono">{ln.qty_ordered} {ln.uom_name}</td>
                          <td className="py-2.5 px-4 text-right font-mono">{ln.qty_invoiced} {ln.uom_name}</td>
                          <td className="py-2.5 px-4 text-right font-mono font-bold text-cyan-500">
                            {ln.invoiced_in_this_ap > 0 ? `${ln.invoiced_in_this_ap} ${ln.uom_name}` : '-'}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono">
                            {Number(ln.price_actual || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-semibold">
                            {Number(ln.line_net_amt || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function ApInvoiceReceiptsTab({ receipts = [], loading, isDark }) {
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState({});

  const fmtQty = (val, prec = 0) =>
    Number(val || 0).toLocaleString('en-US', {
      minimumFractionDigits: Math.max(0, Number(prec || 0)),
      maximumFractionDigits: Math.max(0, Number(prec || 0)),
    });

  if (loading) {
    return (
      <div className="py-12 text-center text-xs font-mono text-slate-400 flex items-center justify-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
        <span>Loading linked Material Receipts...</span>
      </div>
    );
  }

  if (receipts.length === 0) {
    return (
      <div className="py-14 text-center space-y-2">
        <PackageCheck className="w-8 h-8 mx-auto text-slate-400 opacity-50" />
        <p className="text-xs font-mono text-slate-400">No linked Material Receipts found for this AP Invoice.</p>
      </div>
    );
  }

  return (
    <div className="p-5 sm:p-6 space-y-4">
      {receipts.map((gr) => {
        const isOpen = expanded[gr.inout_id] ?? true;
        return (
          <div
            key={gr.inout_id}
            className={`rounded-2xl border overflow-hidden ${
              isDark ? 'bg-slate-950/50 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
            }`}
          >
            <div className={`p-4 flex flex-wrap items-center justify-between gap-3 ${isDark ? 'bg-slate-900/70' : 'bg-slate-50/70'}`}>
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-cyan-500/10 text-cyan-500 flex items-center justify-center flex-shrink-0">
                  <PackageCheck className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => navigate(`/material-receipts?documentID=${encryptDocumentId(gr.inout_id)}`)}
                      className="font-mono text-sm font-bold text-blue-600 dark:text-cyan-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>{gr.document_no}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
                      {gr.doc_status}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">{gr.movement_date}</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {gr.vendor_name} • WH: {gr.warehouse_name} • {gr.matched_lines} matched line(s)
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setExpanded((prev) => ({ ...prev, [gr.inout_id]: !isOpen }))}
                className={`p-1.5 rounded-lg border cursor-pointer ${isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-200 hover:bg-white'}`}
              >
                {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
            </div>

            {isOpen && gr.lines?.length > 0 && (
              <div className="border-t border-slate-200/70 dark:border-slate-800">
                {/* Mobile Card View (< md) */}
                <div className="block md:hidden p-3 space-y-3">
                  {gr.lines.map((ln) => (
                    <div
                      key={`mob-gr-ln-${ln.inout_line_id}`}
                      className={`p-3.5 rounded-2xl border space-y-2.5 ${
                        isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-slate-50/70 border-slate-200/90'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="text-[10px] font-mono font-bold text-cyan-500">Line #{ln.line_no}</span>
                        <div className={`text-xs font-bold truncate mt-0.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                          {ln.product_name}
                        </div>
                        {ln.product_code && <div className="text-[10px] font-mono text-slate-400">{ln.product_code}</div>}
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                        <div className={`p-2.5 rounded-xl border flex flex-col gap-0.5 ${isDark ? 'bg-slate-950/50 border-slate-800/80' : 'bg-white border-slate-200'}`}>
                          <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">Movement Qty</span>
                          <span className={`font-bold text-xs ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                            {fmtQty(ln.movement_qty, ln.uom_precision)} {ln.uom_name}
                          </span>
                        </div>
                        <div className={`p-2.5 rounded-xl border flex flex-col gap-0.5 ${isDark ? 'bg-slate-950/50 border-slate-800/80' : 'bg-white border-slate-200'}`}>
                          <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">Invoiced in AP</span>
                          <span className="font-bold text-xs text-cyan-500">
                            {ln.invoiced_in_this_ap > 0 ? `${fmtQty(ln.invoiced_in_this_ap, ln.uom_precision)} ${ln.uom_name}` : '-'}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table (>= md) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className={`border-b text-[10px] font-mono uppercase ${isDark ? 'bg-slate-950/60 border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-500'}`}>
                        <th className="py-2.5 px-4">#</th>
                        <th className="py-2.5 px-4">Product</th>
                        <th className="py-2.5 px-4 text-right">Movement Qty</th>
                        <th className="py-2.5 px-4 text-right">Invoiced in This AP</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y ${isDark ? 'divide-slate-800/70' : 'divide-slate-100'}`}>
                      {gr.lines.map((ln) => (
                        <tr key={ln.inout_line_id}>
                          <td className="py-2.5 px-4 font-mono text-slate-400">{ln.line_no}</td>
                          <td className="py-2.5 px-4">
                            <div className="font-semibold">{ln.product_name}</div>
                            {ln.product_code && <div className="text-[10px] font-mono text-slate-400">{ln.product_code}</div>}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono">
                            {fmtQty(ln.movement_qty, ln.uom_precision)} {ln.uom_name}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-bold text-cyan-500">
                            {ln.invoiced_in_this_ap > 0 ? `${fmtQty(ln.invoiced_in_this_ap, ln.uom_precision)} ${ln.uom_name}` : '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function ApInvoiceAttachmentsTab({
  attachments = [],
  loading,
  uploading,
  isReadOnly = false,
  onUpload,
  onDownload,
  onFetchBlob,
  onDelete,
  isDark,
}) {
  const fileRef = useRef(null);
  const [attPendingDelete, setAttPendingDelete] = useState(null);
  const [deletingAtt, setDeletingAtt] = useState(false);
  const [maxAttachmentMB, setMaxAttachmentMB] = useState(10);

  useEffect(() => {
    apInvoiceApi
      .getModuleConfig()
      .then((res) => {
        const mb = res?.data?.parameters?.max_attachment_size_mb;
        if (mb > 0) setMaxAttachmentMB(mb);
      })
      .catch(() => {});
  }, []);
  const [previewItem, setPreviewItem] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      onUpload(file);
      e.target.value = '';
    }
  };

  const handlePreview = async (att) => {
    if (!onFetchBlob) {
      onDownload(att.file_name);
      return;
    }
    setPreviewLoading(true);
    setPreviewItem({ ...att, url: null });
    try {
      const blob = await onFetchBlob(att.file_name);
      const url = window.URL.createObjectURL(blob);
      setPreviewItem({ ...att, url });
    } catch {
      setPreviewItem(null);
    } finally {
      setPreviewLoading(false);
    }
  };

  const closePreview = () => {
    if (previewItem?.url) window.URL.revokeObjectURL(previewItem.url);
    setPreviewItem(null);
  };

  const confirmDeleteAtt = async () => {
    if (!attPendingDelete) return;
    setDeletingAtt(true);
    try {
      await onDelete(attPendingDelete.file_name);
      setAttPendingDelete(null);
    } finally {
      setDeletingAtt(false);
    }
  };

  return (
    <div className="p-6 sm:p-8 space-y-4">
      <div
        className={`flex flex-col sm:flex-row items-center justify-between gap-3 p-4 rounded-xl border ${
          isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
        }`}
      >
        <div>
          <h4 className={`text-xs font-mono font-bold uppercase tracking-wider ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
            Document Attachments ({attachments.length})
          </h4>
          <p className={`text-[11px] font-mono mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Upload vendor invoices, tax invoices (Faktur Pajak), or supporting scans (max {maxAttachmentMB}MB)
          </p>
        </div>

        {!isReadOnly && (
          <div>
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white text-xs font-mono font-bold shadow-md shadow-indigo-500/20 transition cursor-pointer disabled:opacity-50"
            >
              {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              <span>{uploading ? 'Uploading...' : 'Upload File'}</span>
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {loading ? (
          <div className="col-span-full py-12 text-center text-slate-400 font-mono text-xs">
            <Loader2 className="w-6 h-6 animate-spin mx-auto text-cyan-400 mb-2" />
            <span>Loading attachments...</span>
          </div>
        ) : attachments.length === 0 ? (
          <div
            className={`col-span-full py-12 text-center font-mono text-xs border rounded-xl ${
              isDark ? 'border-slate-800 text-slate-500 bg-slate-900/30' : 'border-slate-200 text-slate-500 bg-white'
            }`}
          >
            <Paperclip className="w-8 h-8 mx-auto mb-2 opacity-30" />
            <span>No attachments found for this AP Invoice.</span>
          </div>
        ) : (
          attachments.map((att, idx) => {
            const fileName = att.file_name || 'Attachment';
            const isPdf = att.is_pdf || fileName.toLowerCase().endsWith('.pdf');
            const isImg =
              att.is_image ||
              ['.jpg', '.jpeg', '.png', '.webp', '.gif'].some((ext) => fileName.toLowerCase().endsWith(ext));

            return (
              <div
                key={`${att.attachment_id}-${fileName}-${idx}`}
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
                    {isPdf ? <FileText className="w-5 h-5" /> : isImg ? <ImageIcon className="w-5 h-5" /> : <File className="w-5 h-5" />}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className={`text-xs font-bold truncate ${isDark ? 'text-slate-200' : 'text-slate-800'}`} title={fileName}>
                      {fileName}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-400 mt-0.5">
                      <span className="font-semibold">{fmtBytes(att.file_size)}</span>
                      {att.created_at && (
                        <>
                          <span>•</span>
                          <span>{att.created_at}</span>
                        </>
                      )}
                      {isPdf && (
                        <span className="px-1.5 py-0.2 rounded bg-rose-500/15 text-rose-400 font-bold text-[9px]">PDF</span>
                      )}
                      {isImg && (
                        <span className="px-1.5 py-0.2 rounded bg-cyan-500/15 text-cyan-400 font-bold text-[9px]">IMAGE</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-shrink-0">
                  {(isPdf || isImg) && (
                    <button
                      type="button"
                      onClick={() => handlePreview(att)}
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
                    onClick={() => onDownload(fileName)}
                    title="Download"
                    className={`p-1.5 rounded-lg border transition cursor-pointer ${
                      isDark
                        ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 shadow-xs'
                    }`}
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={() => setAttPendingDelete(att)}
                      title="Delete Attachment"
                      className="p-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 transition cursor-pointer"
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

      {/* Confirm Delete Attachment Modal */}
      <ConfirmDeleteModal
        isOpen={Boolean(attPendingDelete)}
        onClose={() => !deletingAtt && setAttPendingDelete(null)}
        onConfirm={confirmDeleteAtt}
        title="Delete Attachment?"
        message="Are you sure you want to delete this attachment? This action cannot be undone."
        itemName={attPendingDelete?.file_name || ''}
        loading={deletingAtt}
      />

      {/* Full-Screen Preview Modal */}
      {previewItem &&
        createPortal(
          <div
            className="fixed inset-0 z-[115] w-screen h-screen bg-black/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
            onClick={closePreview}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-6xl h-[90vh] rounded-2xl border overflow-hidden flex flex-col shadow-2xl font-mono ${isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'}`}
            >
              <div className={`px-5 py-3.5 border-b flex items-center justify-between ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                <span className="text-xs font-bold truncate">{previewItem.file_name}</span>
                <button
                  type="button"
                  onClick={closePreview}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 min-h-0 bg-slate-950/30 flex items-center justify-center overflow-auto">
                {previewLoading ? (
                  <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
                ) : previewItem.is_pdf || previewItem.file_name?.toLowerCase().endsWith('.pdf') ? (
                  <div className="w-full h-full">
                    <PdfJsViewer url={previewItem.url} fileName={previewItem.file_name} />
                  </div>
                ) : (
                  <img src={previewItem.url} alt={previewItem.file_name} className="max-h-[75vh] max-w-full object-contain rounded-lg p-4" />
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

const AVATAR_GRADIENTS = [
  'from-indigo-500 to-cyan-500',
  'from-cyan-500 to-teal-500',
  'from-violet-500 to-indigo-500',
  'from-emerald-500 to-cyan-500',
  'from-amber-500 to-orange-500',
  'from-rose-500 to-pink-500',
];

const QUICK_STARTERS = [
  'Please verify vendor invoice amount and tax',
  'Faktur Pajak / supporting document uploaded',
  'Ready for accounting verification & completion',
];

const getInitials = (name) => {
  if (!name) return '?';
  const cleaned = String(name).replace(/[^a-zA-Z0-9\s._-]/g, '').trim();
  const parts = cleaned.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return cleaned.slice(0, 2).toUpperCase() || '?';
};

const getAvatarGradient = (seed) => {
  const str = String(seed || '0');
  let hash = 0;
  for (let i = 0; i < str.length; i++) hash = (hash * 31 + str.charCodeAt(i)) | 0;
  return AVATAR_GRADIENTS[Math.abs(hash) % AVATAR_GRADIENTS.length];
};

const formatChatDateSep = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return String(dateStr).slice(0, 10);
  const today = new Date();
  const yest = new Date();
  yest.setDate(today.getDate() - 1);
  const key = (dt) => `${dt.getFullYear()}-${dt.getMonth()}-${dt.getDate()}`;
  if (key(d) === key(today)) return 'Today';
  if (key(d) === key(yest)) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

const formatChatTime = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
};

export function ApInvoiceDiscussionTab({
  messages = [],
  loading,
  sending,
  onSend,
  onRefresh,
  currentUserId,
  documentNo = '',
  isDark,
}) {
  const [text, setText] = useState('');
  const [file, setFile] = useState(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState(null);
  const [search, setSearch] = useState('');
  const fileRef = useRef(null);
  const endRef = useRef(null);

  const selectAttachmentFile = (nextFile) => {
    if (filePreviewUrl) URL.revokeObjectURL(filePreviewUrl);
    setFile(nextFile || null);
    if (nextFile && nextFile.type?.startsWith('image/')) {
      setFilePreviewUrl(URL.createObjectURL(nextFile));
    } else {
      setFilePreviewUrl(null);
    }
  };

  const clearAttachmentFile = () => {
    if (filePreviewUrl) URL.revokeObjectURL(filePreviewUrl);
    setFile(null);
    setFilePreviewUrl(null);
  };

  const filtered = search.trim()
    ? messages.filter(
        (m) =>
          (m.message || '').toLowerCase().includes(search.toLowerCase()) ||
          (m.user_name || '').toLowerCase().includes(search.toLowerCase())
      )
    : messages;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!text.trim() && !file) return;
    await onSend(text.trim(), file);
    setText('');
    clearAttachmentFile();
    setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 150);
  };

  let lastDateLabel = '';

  return (
    <div className="p-4 sm:p-6">
      <div
        className={`rounded-2xl border overflow-hidden flex flex-col ${
          isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
        }`}
      >
        {/* Chat Top Header Bar (matching OrderChatTab) */}
        <div
          className={`px-4 sm:px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-3 ${
            isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-slate-50/80 border-slate-200'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-500 text-white flex items-center justify-center shadow-sm flex-shrink-0">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className={`text-sm font-bold truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  Document Discussion {documentNo ? `• ${documentNo}` : ''}
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-cyan-500/15 text-cyan-500 border border-cyan-500/30">
                  {messages.length}
                </span>
              </div>
              <p className="text-[11px] font-mono text-slate-400">
                Real-time team notes synced with iDempiere Chat
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative w-44 sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search messages..."
                className={`w-full h-[34px] pl-8 pr-7 rounded-xl border text-xs font-mono outline-none ${
                  isDark
                    ? 'bg-slate-950 border-slate-800 text-white focus:border-cyan-500'
                    : 'bg-white border-slate-200 text-slate-900 focus:border-indigo-500'
                }`}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={loading}
                title="Refresh Discussion"
                className={`p-2 rounded-xl border transition cursor-pointer ${
                  isDark
                    ? 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <RefreshCw className={`w-3.5 h-3.5 text-cyan-400 ${loading ? 'animate-spin' : ''}`} />
              </button>
            )}
          </div>
        </div>

        {/* Messages Scroll Area */}
        <div
          className={`p-4 sm:p-5 h-[420px] overflow-y-auto space-y-4 ${
            isDark ? 'bg-slate-950/40' : 'bg-slate-50/50'
          }`}
        >
          {loading ? (
            <div className="h-full flex flex-col items-center justify-center text-xs font-mono text-slate-400 gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-cyan-400" />
              <span>Loading discussion...</span>
            </div>
          ) : filtered.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center space-y-3 px-4">
              <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-500 flex items-center justify-center">
                <Sparkles className="w-6 h-6" />
              </div>
              <div>
                <p className={`text-sm font-bold ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
                  {search ? 'No matching messages' : 'Start the conversation'}
                </p>
                <p className="text-xs font-mono text-slate-400 mt-0.5">
                  {search
                    ? 'Try a different keyword.'
                    : 'Share invoice verification notes, tax details, or supporting attachments.'}
                </p>
              </div>
              {!search && (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1 max-w-lg">
                  {QUICK_STARTERS.map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      onClick={() => setText(starter)}
                      className={`px-3 py-1.5 rounded-full border text-[11px] font-mono transition cursor-pointer ${
                        isDark
                          ? 'bg-slate-900 border-slate-800 text-slate-300 hover:border-cyan-500/50 hover:text-cyan-400'
                          : 'bg-white border-slate-200 text-slate-600 hover:border-indigo-400 hover:text-indigo-600 shadow-xs'
                      }`}
                    >
                      {starter}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            filtered.map((m) => {
              const isMe = currentUserId && Number(m.created_by) === Number(currentUserId);
              const dateLabel = formatChatDateSep(m.created);
              const showDateSep = dateLabel && dateLabel !== lastDateLabel;
              if (showDateSep) lastDateLabel = dateLabel;

              return (
                <React.Fragment key={m.id}>
                  {showDateSep && (
                    <div className="flex items-center justify-center my-2">
                      <span
                        className={`px-3 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                          isDark
                            ? 'bg-slate-900 border-slate-800 text-slate-400'
                            : 'bg-white border-slate-200 text-slate-500 shadow-xs'
                        }`}
                      >
                        {dateLabel}
                      </span>
                    </div>
                  )}

                  <div className={`flex items-end gap-2.5 ${isMe ? 'flex-row-reverse' : 'flex-row'}`}>
                    {/* Avatar */}
                    <div
                      className={`w-8 h-8 rounded-full bg-gradient-to-br ${getAvatarGradient(
                        m.created_by || m.user_name
                      )} text-white text-[11px] font-mono font-bold flex items-center justify-center flex-shrink-0 shadow-sm`}
                      title={m.user_name}
                    >
                      {getInitials(m.user_name)}
                    </div>

                    {/* Bubble */}
                    <div className={`max-w-[80%] sm:max-w-[70%] space-y-1 ${isMe ? 'items-end' : 'items-start'} flex flex-col`}>
                      <div className={`flex items-center gap-2 text-[10px] font-mono px-1 ${isMe ? 'flex-row-reverse' : ''}`}>
                        <span className="font-bold text-slate-500 dark:text-slate-400">
                          {isMe ? 'You' : m.user_name || 'User'}
                        </span>
                        <span className="text-slate-400">{formatChatTime(m.created)}</span>
                      </div>

                      <div
                        className={`px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed shadow-xs ${
                          isMe
                            ? 'bg-gradient-to-r from-indigo-500 to-cyan-500 text-white rounded-br-sm'
                            : isDark
                              ? 'bg-slate-900 border border-slate-800 text-slate-200 rounded-bl-sm'
                              : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm'
                        }`}
                      >
                        {m.message && <p className="whitespace-pre-wrap break-words">{m.message}</p>}
                        {m.attachments?.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mt-2">
                            {m.attachments.map((a, idx) => (
                              <a
                                key={idx}
                                href={a.url}
                                target="_blank"
                                rel="noreferrer"
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-mono hover:underline ${
                                  isMe
                                    ? 'bg-white/20 text-white'
                                    : 'bg-cyan-500/10 text-cyan-500 border border-cyan-500/20'
                                }`}
                              >
                                <Paperclip className="w-3 h-3" />
                                <span className="max-w-[180px] truncate">{a.name}</span>
                              </a>
                            ))}
                          </div>
                        )}
                        {isMe && (
                          <div className="flex justify-end mt-1 opacity-80">
                            <CheckCheck className="w-3 h-3" />
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </React.Fragment>
              );
            })
          )}
          <div ref={endRef} />
        </div>

        {/* Auto-Expanding Textarea Composer Footer (matching OrderChatTab screenshot 1:1) */}
        <form
          onSubmit={handleSubmit}
          className={`p-3 sm:p-4 border-t ${
            isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <div
            className={`rounded-2xl border transition-all ${
              isDark
                ? 'bg-slate-950/80 border-slate-800 focus-within:border-cyan-400 focus-within:ring-2 focus-within:ring-cyan-400/20'
                : 'bg-white border-slate-200 focus-within:border-cyan-400 focus-within:ring-2 focus-within:ring-cyan-400/20'
            }`}
          >
            {file && (
              <div
                className={`px-4 py-3 border-b flex items-center justify-between gap-3 ${
                  isDark ? 'border-slate-800/80' : 'border-slate-100'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  {filePreviewUrl ? (
                    <img
                      src={filePreviewUrl}
                      alt={file.name}
                      className={`w-12 h-12 rounded-xl object-cover border flex-shrink-0 ${
                        isDark ? 'border-slate-700' : 'border-slate-200'
                      }`}
                    />
                  ) : (
                    <div
                      className={`w-12 h-12 rounded-xl border flex items-center justify-center flex-shrink-0 ${
                        isDark
                          ? 'bg-slate-900 border-slate-700 text-cyan-400'
                          : 'bg-slate-50 border-slate-200 text-indigo-500'
                      }`}
                    >
                      <FileText className="w-5 h-5" />
                    </div>
                  )}
                  <div className="min-w-0 space-y-1">
                    <div className={`text-xs font-semibold truncate max-w-[260px] sm:max-w-md ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>
                      {file.name}
                    </div>
                    <span
                      className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-mono ${
                        isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {fmtBytes(file.size)}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={clearAttachmentFile}
                  title="Remove attachment"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer flex-shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <textarea
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                e.target.style.height = 'auto';
                e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`;
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit(e);
                }
              }}
              onPaste={(e) => {
                const items = e.clipboardData?.items;
                if (!items) return;
                for (let i = 0; i < items.length; i++) {
                  if (items[i].type.startsWith('image/')) {
                    const pastedFile = items[i].getAsFile();
                    if (pastedFile) {
                      selectAttachmentFile(pastedFile);
                      e.preventDefault();
                      break;
                    }
                  }
                }
              }}
              rows={2}
              disabled={sending}
              placeholder="Write a message, or drag & paste an image..."
              className={`w-full bg-transparent border-none px-4 pt-3.5 pb-2 text-[13px] leading-relaxed focus:outline-none focus:ring-0 resize-none overflow-y-auto ${
                isDark ? 'text-slate-100 placeholder-slate-400' : 'text-slate-900 placeholder-slate-400'
              }`}
            />

            <div
              className={`px-3.5 py-2.5 border-t flex items-center justify-between gap-2 ${
                isDark ? 'border-slate-800/80' : 'border-slate-100'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <input ref={fileRef} type="file" onChange={(e) => selectAttachmentFile(e.target.files?.[0] || null)} className="hidden" />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                    isDark
                      ? 'text-slate-300 hover:bg-slate-800 hover:text-cyan-400'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-indigo-600'
                  }`}
                >
                  <ImagePlus className="w-4 h-4" />
                  <span>Attach</span>
                </button>
                <span className="text-[11px] text-slate-400 hidden sm:inline">or paste image</span>
              </div>

              <div className="flex items-center gap-3">
                <span className="text-[11px] text-slate-400 hidden sm:inline">
                  Enter to send · Shift+Enter new line
                </span>
                <button
                  type="submit"
                  disabled={sending || (!text.trim() && !file)}
                  className="h-[34px] px-4 rounded-full bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white text-xs font-semibold shadow-sm inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-45 flex-shrink-0"
                >
                  <span>Send</span>
                  {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ApInvoiceAuditLogsTab({ logs = [], loading, onRefresh, isDark }) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const filtered = search.trim()
    ? logs.filter((log) => {
        const q = search.toLowerCase().trim();
        return (
          (log.column_name || '').toLowerCase().includes(q) ||
          (log.user_name || '').toLowerCase().includes(q) ||
          (log.old_value || '').toLowerCase().includes(q) ||
          (log.new_value || '').toLowerCase().includes(q) ||
          (log.table_name || '').toLowerCase().includes(q)
        );
      })
    : logs;

  const totalRows = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / limit));
  const startItem = totalRows === 0 ? 0 : (page - 1) * limit + 1;
  const endItem = Math.min(page * limit, totalRows);
  const paginated = filtered.slice((page - 1) * limit, page * limit);

  return (
    <div className="p-6 sm:p-8 space-y-4">
      {/* Header Toolbar (matching OrderChangeLogTab) */}
      <div
        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border ${
          isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 flex items-center justify-center flex-shrink-0">
            <History className="w-4 h-4" />
          </div>
          <div>
            <h4 className={`text-xs font-mono font-bold uppercase tracking-wider ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
              Audit Trail / Change Logs ({logs.length})
            </h4>
            <p className={`text-[11px] font-mono mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Field-level modification history recorded by iDempiere
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-60">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search column, user, value..."
              className={`w-full h-[36px] pl-8 pr-7 rounded-xl border text-xs font-mono outline-none ${
                isDark
                  ? 'bg-slate-950 border-slate-800 text-white focus:border-cyan-500'
                  : 'bg-slate-50 border-slate-200 text-slate-900 focus:bg-white focus:border-indigo-500'
              }`}
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setPage(1);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              title="Refresh Audit Logs"
              className={`p-2 rounded-xl border transition cursor-pointer ${
                isDark
                  ? 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              <RefreshCw className={`w-4 h-4 text-cyan-400 ${loading ? 'animate-spin' : ''}`} />
            </button>
          )}
        </div>
      </div>

      {/* Main Card */}
      <div
        className={`rounded-xl border overflow-hidden ${
          isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
        }`}
      >
        {loading ? (
          <div className="py-12 text-center text-xs font-mono text-slate-400 flex items-center justify-center gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
            <span>Loading audit logs...</span>
          </div>
        ) : paginated.length === 0 ? (
          <div className="py-14 text-center space-y-2">
            <History className="w-8 h-8 mx-auto text-slate-400 opacity-40" />
            <p className="text-xs font-mono text-slate-400">
              {search ? 'No audit logs match your search.' : 'No audit change logs recorded for this document.'}
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Card View (< md) */}
            <div className="block md:hidden p-3 space-y-3">
              {paginated.map((log, idx) => {
                const isHeader = log.table_name === 'C_Invoice';
                return (
                  <div
                    key={`mob-log-${log.ad_changelog_id || idx}`}
                    className={`p-3.5 rounded-2xl border space-y-2.5 font-mono ${
                      isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-slate-50/70 border-slate-200/90'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                          isHeader
                            ? 'bg-cyan-500/15 text-cyan-500 border-cyan-500/30'
                            : 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30'
                        }`}
                      >
                        {isHeader ? 'Header' : 'Line'} • {log.column_name}
                      </span>
                      <span className="text-[10px] text-slate-400">{log.created}</span>
                    </div>

                    <div className="text-[11px] flex items-center gap-1.5 text-slate-500 dark:text-slate-300">
                      <User className="w-3 h-3 text-cyan-400" />
                      <span className="font-semibold">{log.user_name}</span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className={`p-2 rounded-xl border ${isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-white border-slate-200'}`}>
                        <span className="text-[9px] uppercase text-slate-400 block">Old Value</span>
                        <span className="text-rose-500 font-semibold break-all">{log.old_value || '—'}</span>
                      </div>
                      <div className={`p-2 rounded-xl border ${isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-white border-slate-200'}`}>
                        <span className="text-[9px] uppercase text-slate-400 block">New Value</span>
                        <span className="text-emerald-500 font-semibold break-all">{log.new_value || '—'}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className={`border-b text-[10px] font-mono uppercase tracking-wider ${isDark ? 'bg-slate-950/60 border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-500'}`}>
                    <th className="py-3 px-4">Timestamp</th>
                    <th className="py-3 px-4">User</th>
                    <th className="py-3 px-4">Scope</th>
                    <th className="py-3 px-4">Column</th>
                    <th className="py-3 px-4">Change (Old → New)</th>
                  </tr>
                </thead>
                <tbody className={`divide-y font-mono ${isDark ? 'divide-slate-800/80' : 'divide-slate-100'}`}>
                  {paginated.map((log, idx) => {
                    const isHeader = log.table_name === 'C_Invoice';
                    return (
                      <tr key={log.ad_changelog_id || idx} className={isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50'}>
                        <td className="py-2.5 px-4 whitespace-nowrap text-slate-400">{log.created}</td>
                        <td className="py-2.5 px-4 font-semibold whitespace-nowrap">{log.user_name}</td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                              isHeader
                                ? 'bg-cyan-500/15 text-cyan-500 border-cyan-500/30'
                                : 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30'
                            }`}
                          >
                            {isHeader ? 'Header' : 'Line'}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-indigo-500 dark:text-cyan-400 font-semibold whitespace-nowrap">
                          {log.column_name}
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-500 border border-rose-500/20 max-w-[200px] truncate" title={log.old_value}>
                              {log.old_value || 'NULL'}
                            </span>
                            <ArrowRight className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                            <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 max-w-[200px] truncate" title={log.new_value}>
                              {log.new_value || 'NULL'}
                            </span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="px-5 py-3 border-t border-slate-200/70 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-mono">
              <div className="flex items-center gap-3">
                <span className="text-slate-500 dark:text-slate-400">
                  Showing <strong className={isDark ? 'text-white' : 'text-slate-800'}>{startItem}</strong> –{' '}
                  <strong className={isDark ? 'text-white' : 'text-slate-800'}>{endItem}</strong> of{' '}
                  <strong className={isDark ? 'text-white' : 'text-slate-800'}>{totalRows}</strong>
                </span>
                <select
                  value={limit}
                  onChange={(e) => {
                    setLimit(Number(e.target.value));
                    setPage(1);
                  }}
                  className={`px-2 py-1 rounded-lg border text-xs font-mono outline-none cursor-pointer ${
                    isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-700'
                  }`}
                >
                  {[10, 25, 50, 100].map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className={`p-1.5 rounded-lg border cursor-pointer disabled:opacity-30 ${isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-200 hover:bg-slate-100'}`}
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="px-2 text-xs">
                  Page {page} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className={`p-1.5 rounded-lg border cursor-pointer disabled:opacity-30 ${isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-200 hover:bg-slate-100'}`}
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
