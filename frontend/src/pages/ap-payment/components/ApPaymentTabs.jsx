import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { apPaymentApi } from '../../../api/apPayment';
import { idempiereConfig } from '../../../config/idempiere';
import ConfirmDeleteModal from '../../../components/common/ConfirmDeleteModal';
import PdfJsViewer from '../../../components/common/PdfJsViewer';
import OrderChatTab from '../../order/create-po/components/OrderChatTab';
import { ApInvoiceAuditLogsTab } from '../../ap-invoice/components/ApInvoiceTabs';
import {
  BookOpen,
  Paperclip,
  MessageSquare,
  History,
  Upload,
  Download,
  Trash2,
  Send,
  Image as ImageIcon,
  X,
  Loader2,
  FileText,
  File,
  Eye,
  Clock,
  User,
  RefreshCw,
  Search,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from 'lucide-react';

const fmtBytes = (bytes) => {
  const b = Number(bytes || 0);
  if (!b) return 'File';
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(2)} MB`;
};

const formatNum = (val, precision = 2) =>
  Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  });

export function PaymentJournalsTab({
  paymentId,
  isDark,
  fetchJournals = apPaymentApi.getJournals,
  onRepost = apPaymentApi.repostPayment,
}) {
  const [journals, setJournals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reposting, setReposting] = useState(false);
  const [repostMsg, setRepostMsg] = useState(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);

  const loadJournals = () => {
    if (!paymentId) return;
    setLoading(true);
    fetchJournals(paymentId)
      .then((res) => setJournals(res.data || []))
      .catch(() => setJournals([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadJournals();
  }, [paymentId]);

  const handleRepost = async () => {
    if (!paymentId) return;
    setReposting(true);
    setRepostMsg(null);
    try {
      await onRepost(paymentId);
      setRepostMsg({ type: 'success', text: 'Document re-posted successfully.' });
      loadJournals();
    } catch (err) {
      const apiErr =
        err?.response?.data?.error ||
        err?.response?.data?.message ||
        (typeof err?.response?.data === 'string' && err.response.data.trim() ? err.response.data : '') ||
        err?.message ||
        'Failed to re-post AP Payment';
      setRepostMsg({ type: 'error', text: apiErr });
    } finally {
      setReposting(false);
    }
  };

  const q = search.trim().toLowerCase();
  const filtered = q
    ? journals.filter(
        (j) =>
          (j.account_value || '').toLowerCase().includes(q) ||
          (j.account_name || '').toLowerCase().includes(q) ||
          (j.description || '').toLowerCase().includes(q)
      )
    : journals;

  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * perPage, safePage * perPage);

  return (
    <div className="p-6 sm:p-8 space-y-5 w-full">
      {/* Action Bar (matching Invoice Allocations) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 flex items-center justify-center flex-shrink-0">
            <BookOpen className="w-4 h-4" />
          </div>
          <h3 className={`text-sm sm:text-base font-bold tracking-tight font-mono ${isDark ? 'text-white' : 'text-slate-900'}`}>
            Accounting Journals ({journals.length})
          </h3>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
          {/* Search */}
          <div className="relative w-full sm:w-60">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search account, desc..."
              className={`w-full h-[38px] pl-9 pr-7 rounded-xl text-xs font-mono border outline-none transition ${
                isDark
                  ? 'bg-slate-950/70 border-slate-800 text-slate-200 placeholder:text-slate-500 focus:border-cyan-500/60'
                  : 'bg-slate-50 border-slate-200 text-slate-800 placeholder:text-slate-400 focus:border-indigo-500'
              }`}
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setPage(1);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer"
              >
                ×
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              type="button"
              disabled={loading}
              onClick={loadJournals}
              title="Refresh Journals"
              className={`h-[38px] px-3 rounded-xl border text-xs font-mono font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50 ${
                isDark
                  ? 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 text-cyan-500 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              disabled={reposting}
              onClick={handleRepost}
              className="h-[38px] px-4 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white text-xs font-mono font-bold shadow-md shadow-indigo-500/20 inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            >
              {reposting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
              <span>{reposting ? 'Re-Posting...' : 'Re-Post'}</span>
            </button>
          </div>
        </div>
      </div>

      {repostMsg && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs font-mono font-semibold ${
            repostMsg.type === 'error'
              ? 'bg-rose-500/10 border-rose-500/30 text-rose-500'
              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
          }`}
        >
          {repostMsg.text}
        </div>
      )}

      {/* Table Container (always rendered, matching Invoice Allocations) */}
      <div
        className={`rounded-xl border transition-all duration-300 overflow-hidden w-full min-w-0 max-w-full ${
          isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
        }`}
      >
        {/* Mobile Cards (< md) */}
        <div className="block md:hidden p-3 space-y-3">
          {loading ? (
            <div className="py-10 flex justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-cyan-500" />
            </div>
          ) : paginated.length === 0 ? (
            <div className="py-10 px-4 text-center text-xs font-mono text-slate-400">
              No accounting journals posted yet.
            </div>
          ) : (
            paginated.map((j) => (
              <div
                key={j.fact_acct_id}
                className={`p-3.5 rounded-2xl border space-y-2.5 ${
                  isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-slate-50/70 border-slate-200/90'
                }`}
              >
                <div className="pb-2 border-b border-slate-100 dark:border-slate-800">
                  <div className="text-xs font-mono font-bold text-blue-600 dark:text-cyan-400">
                    {j.account_value} — {j.account_name}
                  </div>
                  {j.description && <div className="text-[10px] font-mono text-slate-400 mt-0.5">{j.description}</div>}
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                  <div className={`p-2.5 rounded-xl border flex flex-col gap-0.5 ${isDark ? 'bg-slate-950/50 border-slate-800/80' : 'bg-white border-slate-200'}`}>
                    <span className="text-[10px] text-slate-400 uppercase font-semibold">Acct Dr</span>
                    <span className="font-bold tabular-nums">{formatNum(j.amt_acct_dr)}</span>
                  </div>
                  <div className={`p-2.5 rounded-xl border flex flex-col gap-0.5 ${isDark ? 'bg-slate-950/50 border-slate-800/80' : 'bg-white border-slate-200'}`}>
                    <span className="text-[10px] text-slate-400 uppercase font-semibold">Acct Cr</span>
                    <span className="font-bold tabular-nums">{formatNum(j.amt_acct_cr)}</span>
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
                <th className="py-3 px-4">Account</th>
                <th className="py-3 px-4">Description</th>
                <th className="py-3 px-4 text-right">Source Dr</th>
                <th className="py-3 px-4 text-right">Source Cr</th>
                <th className="py-3 px-4 text-right">Acct Dr</th>
                <th className="py-3 px-4 text-right">Acct Cr</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isDark ? 'divide-slate-800/80' : 'divide-slate-100'}`}>
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center">
                    <Loader2 className="w-6 h-6 animate-spin text-cyan-500 mx-auto" />
                  </td>
                </tr>
              ) : paginated.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center font-mono text-slate-400">
                    No accounting journals posted yet.
                  </td>
                </tr>
              ) : (
                paginated.map((j) => (
                  <tr
                    key={j.fact_acct_id}
                    className={`transition-colors ${isDark ? 'hover:bg-slate-800/60' : 'hover:bg-slate-50/80'}`}
                  >
                    <td className="py-3 px-4 font-mono">
                      <div className="font-bold text-blue-600 dark:text-cyan-400">{j.account_value}</div>
                      <div className="text-[10px] text-slate-400">{j.account_name}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300">
                      {j.description || '-'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatNum(j.amt_source_dr)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatNum(j.amt_source_cr)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                      {formatNum(j.amt_acct_dr)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                      {formatNum(j.amt_acct_cr)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        {filtered.length > 0 && (
          <div
            className={`flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t text-xs font-mono ${
              isDark ? 'border-slate-800 bg-slate-950/30 text-slate-400' : 'border-slate-100 bg-slate-50/50 text-slate-500'
            }`}
          >
            <div className="flex items-center gap-4">
              <span>
                Showing <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>{(safePage - 1) * perPage + 1}</strong> to{' '}
                <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>{Math.min(safePage * perPage, filtered.length)}</strong> of{' '}
                <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>{filtered.length}</strong> entries
              </span>
              <div className="flex items-center gap-1.5">
                <span>Rows:</span>
                <select
                  value={perPage}
                  onChange={(e) => {
                    setPerPage(Number(e.target.value));
                    setPage(1);
                  }}
                  className={`px-2 py-1 rounded-lg border text-xs font-mono outline-none ${
                    isDark ? 'bg-slate-950 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-700'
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
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className={`w-7 h-7 flex items-center justify-center rounded-lg border disabled:opacity-40 cursor-pointer ${
                  isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setPage(num)}
                  className={`min-w-[28px] h-7 px-2 rounded-lg text-xs font-mono font-semibold transition-all cursor-pointer ${
                    num === safePage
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
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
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
    </div>
  );
}

export function PaymentAttachmentsTab({ paymentId, isDark, isReadOnly, onCountChange }) {
  const [attachments, setAttachments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [maxAttachmentMB, setMaxAttachmentMB] = useState(10);

  useEffect(() => {
    apPaymentApi
      .getModuleConfig()
      .then((res) => {
        const mb = res?.data?.parameters?.max_attachment_size_mb;
        if (mb > 0) setMaxAttachmentMB(mb);
      })
      .catch(() => {});
  }, []);
  const [previewItem, setPreviewItem] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const fileInputRef = useRef(null);

  const loadAttachments = async () => {
    if (!paymentId) return;
    setLoading(true);
    try {
      const res = await apPaymentApi.getAttachments(paymentId);
      const list = res.data || [];
      setAttachments(list);
      if (onCountChange) onCountChange(list.length);
    } catch {
      setAttachments([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAttachments();
  }, [paymentId]);

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      await apPaymentApi.uploadAttachment(paymentId, file);
      await loadAttachments();
    } catch (err) {
      console.error('Upload failed:', err);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDownload = async (filename) => {
    try {
      const blob = await apPaymentApi.downloadAttachmentBlob(paymentId, filename);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    } catch (err) {
      console.error('Download failed:', err);
    }
  };

  const handlePreview = async (att) => {
    const fileName = att.name || 'Attachment';
    setPreviewLoading(true);
    setPreviewItem({ name: fileName, url: null });
    try {
      const blob = await apPaymentApi.downloadAttachmentBlob(paymentId, fileName);
      const url = window.URL.createObjectURL(blob);
      setPreviewItem({ name: fileName, url });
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

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apPaymentApi.deleteAttachment(paymentId, deleteTarget);
      await loadAttachments();
      setDeleteTarget(null);
    } catch (err) {
      console.error('Delete attachment failed:', err);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="p-6 sm:p-8 space-y-4">
      {/* Header Card (matching /ap-invoice) */}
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
            Upload payment vouchers, transfer proofs, or supporting documents (max {maxAttachmentMB}MB)
          </p>
        </div>

        {!isReadOnly && (
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
              onChange={handleUpload}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white text-xs font-mono font-bold shadow-md shadow-indigo-500/20 transition cursor-pointer disabled:opacity-50"
            >
              {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              <span>{uploading ? 'Uploading...' : 'Upload File'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Attachment Grid */}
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
            <span>No attachments found for this AP Payment.</span>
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
                      className={`text-xs font-bold truncate ${isDark ? 'text-slate-200' : 'text-slate-800'}`}
                      title={fileName}
                    >
                      {fileName}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-400 mt-0.5">
                      <span className="font-semibold">{fmtBytes(att.size)}</span>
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
                    onClick={() => handleDownload(fileName)}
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
                      onClick={() => setDeleteTarget(fileName)}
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
        isOpen={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Attachment?"
        message="Are you sure you want to delete this attachment? This action cannot be undone."
        itemName={deleteTarget || ''}
        loading={deleting}
      />

      {/* Full-Screen Preview Modal */}
      {previewItem &&
        createPortal(
          <div className="fixed inset-0 top-0 left-0 z-[100] w-screen h-screen bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div
              className={`w-full max-w-4xl h-[85vh] rounded-2xl border overflow-hidden flex flex-col shadow-2xl ${
                isDark ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
              }`}
            >
              <div
                className={`px-5 py-3.5 border-b flex items-center justify-between ${
                  isDark ? 'border-slate-800' : 'border-slate-200'
                }`}
              >
                <span className="text-xs font-mono font-bold truncate">{previewItem.name}</span>
                <button
                  type="button"
                  onClick={closePreview}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 min-h-0 bg-slate-950/30 flex items-center justify-center overflow-auto">
                {previewLoading ? (
                  <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
                ) : previewItem.name?.toLowerCase().endsWith('.pdf') ? (
                  <div className="w-full h-full">
                    <PdfJsViewer url={previewItem.url} fileName={previewItem.name} />
                  </div>
                ) : (
                  <img
                    src={previewItem.url}
                    alt={previewItem.name}
                    className="max-h-[75vh] max-w-full object-contain rounded-lg p-4"
                  />
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

export function PaymentChatTab({ paymentId, isDark, session, documentNo = '', onCountChange }) {
  const token = session?.token || '';
  const paymentChatApi = {
    getChat: (id) => apPaymentApi.getChat(id),
    sendChatMessage: (id, message, image) => apPaymentApi.sendChat(id, { message, image }),
    getChatAttachmentUrl: (entryId, filename) =>
      `${idempiereConfig.api.baseUrl}/ap-payments/chat/attachments/${entryId}/${encodeURIComponent(filename)}${
        token ? `?token=${encodeURIComponent(token)}` : ''
      }`,
  };

  return (
    <OrderChatTab
      orderId={paymentId}
      displayDocNo={documentNo}
      isReadOnly={false}
      session={session}
      isDark={isDark}
      onChatCountChange={onCountChange}
      chatApi={paymentChatApi}
    />
  );
}

export function PaymentAuditLogsTab({ paymentId, isDark }) {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadLogs = () => {
    if (!paymentId) return;
    setLoading(true);
    apPaymentApi
      .getAuditLogs(paymentId)
      .then((res) => {
        const mapped = (res.data || []).map((l) => ({
          ...l,
          id: l.ad_changelog_id,
          table_name: 'C_Payment',
        }));
        setLogs(mapped);
      })
      .catch(() => setLogs([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadLogs();
  }, [paymentId]);

  return (
    <ApInvoiceAuditLogsTab
      logs={logs}
      loading={loading}
      onRefresh={loadLogs}
      isDark={isDark}
    />
  );
}
