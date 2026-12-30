import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { arReceiptApi } from '../../../api/arReceipt';
import ConfirmDeleteModal from '../../../components/common/ConfirmDeleteModal';
import PdfJsViewer from '../../../components/common/PdfJsViewer';
import PageLoader from '../../../components/ui/PageLoader';
import {
  BookOpen,
  Paperclip,
  MessageSquare,
  History,
  RefreshCw,
  Upload,
  Download,
  Trash2,
  Send,
  Image as ImageIcon,
  FileText,
  File,
  Eye,
  Loader2,
  X,
  Search,
  Clock,
  User,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

const formatNum = (val, precision = 2) =>
  Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  });

export function JournalsTab({ receiptId, isDark, currencyCode = 'IDR', currencyPrecision = 2, isCompleted, onToast }) {
  const [journals, setJournals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reposting, setReposting] = useState(false);

  const loadJournals = useCallback(async () => {
    if (!receiptId) return;
    setLoading(true);
    try {
      const res = await arReceiptApi.getJournals(receiptId);
      setJournals(res.data || []);
    } catch {
      setJournals([]);
    } finally {
      setLoading(false);
    }
  }, [receiptId]);

  useEffect(() => {
    loadJournals();
  }, [loadJournals]);

  const handleRepost = async () => {
    setReposting(true);
    try {
      await arReceiptApi.repostReceipt(receiptId);
      onToast?.('AR Receipt re-posted successfully', 'success');
      await loadJournals();
    } catch (err) {
      onToast?.(err?.response?.data?.error || 'Failed to re-post AR Receipt', 'error');
    } finally {
      setReposting(false);
    }
  };

  const totalDr = journals.reduce((acc, j) => acc + Number(j.amt_acct_dr || 0), 0);
  const totalCr = journals.reduce((acc, j) => acc + Number(j.amt_acct_cr || 0), 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-cyan-500" />
          <h3 className="text-sm font-bold">Consolidated Accounting Journals</h3>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadJournals}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
              isDark ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          {isCompleted && (
            <button
              type="button"
              disabled={reposting}
              onClick={handleRepost}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
            >
              {reposting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              Re-post
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="py-12">
          <PageLoader message="Loading journals..." />
        </div>
      ) : journals.length === 0 ? (
        <div className={`py-12 text-center rounded-xl border border-dashed ${isDark ? 'border-slate-800 text-slate-500' : 'border-slate-200 text-slate-400'}`}>
          <BookOpen className="w-8 h-8 mx-auto mb-2 opacity-50" />
          <p className="text-sm font-medium">No journal entries posted yet</p>
        </div>
      ) : (
        <div className={`overflow-x-auto rounded-xl border ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
          <table className="w-full text-xs">
            <thead className={isDark ? 'bg-slate-900/70 text-slate-400' : 'bg-slate-50 text-slate-500'}>
              <tr>
                <th className="px-4 py-3 text-left font-semibold">Source</th>
                <th className="px-4 py-3 text-left font-semibold">Account</th>
                <th className="px-4 py-3 text-left font-semibold">Description</th>
                <th className="px-4 py-3 text-right font-semibold">Debit ({currencyCode})</th>
                <th className="px-4 py-3 text-right font-semibold">Credit ({currencyCode})</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isDark ? 'divide-slate-800' : 'divide-slate-100'}`}>
              {journals.map((j) => (
                <tr key={j.fact_acct_id} className={isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50/70'}>
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-cyan-500">{j.source_label || 'AR Receipt'}</div>
                    <div className="text-[11px] text-slate-400 font-mono">{j.doc_no}</div>
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="font-mono font-semibold">{j.account_value}</div>
                    <div className={isDark ? 'text-slate-400' : 'text-slate-500'}>{j.account_name}</div>
                  </td>
                  <td className="px-4 py-2.5 max-w-xs truncate">{j.description || '-'}</td>
                  <td className="px-4 py-2.5 text-right font-mono font-semibold text-emerald-500">
                    {formatNum(j.amt_acct_dr, currencyPrecision)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-semibold text-rose-500">
                    {formatNum(j.amt_acct_cr, currencyPrecision)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className={`font-bold ${isDark ? 'bg-slate-900/90 text-slate-200' : 'bg-slate-50 text-slate-800'}`}>
              <tr>
                <td colSpan={3} className="px-4 py-3 text-right">Total</td>
                <td className="px-4 py-3 text-right font-mono text-emerald-500">{formatNum(totalDr, currencyPrecision)}</td>
                <td className="px-4 py-3 text-right font-mono text-rose-500">{formatNum(totalCr, currencyPrecision)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}

export function AttachmentsTab({ receiptId, isDark, isReadOnly, maxAttachmentSizeMB = 10, onToast, onCountChange }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [previewAtt, setPreviewAtt] = useState(null);
  const [previewAttLoading, setPreviewAttLoading] = useState(false);
  const fileRef = useRef(null);
  const onCountChangeRef = useRef(onCountChange);
  onCountChangeRef.current = onCountChange;

  const loadAttachments = useCallback(async () => {
    if (!receiptId) return;
    setLoading(true);
    try {
      const res = await arReceiptApi.getAttachments(receiptId);
      const list = res.data || [];
      setItems(list);
      onCountChangeRef.current?.(list.length);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [receiptId]);

  useEffect(() => {
    loadAttachments();
  }, [loadAttachments]);

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const maxBytes = maxAttachmentSizeMB * 1024 * 1024;
    if (file.size > maxBytes) {
      onToast?.(`File size exceeds the ${maxAttachmentSizeMB}MB limit`, 'error');
      if (fileRef.current) fileRef.current.value = '';
      return;
    }
    setUploading(true);
    try {
      await arReceiptApi.uploadAttachment(receiptId, file);
      onToast?.('Attachment uploaded successfully', 'success');
      await loadAttachments();
    } catch (err) {
      onToast?.(err?.response?.data?.error || err?.response?.data?.message || 'Failed to upload attachment', 'error');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleDownload = async (name) => {
    try {
      const blob = await arReceiptApi.downloadAttachmentBlob(receiptId, name);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      onToast?.('Failed to download attachment', 'error');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await arReceiptApi.deleteAttachment(receiptId, deleteTarget);
      onToast?.('Attachment deleted', 'success');
      setDeleteTarget(null);
      await loadAttachments();
    } catch (err) {
      onToast?.(err?.response?.data?.error || 'Failed to delete attachment', 'error');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className={`flex flex-col sm:flex-row items-center justify-between gap-3 p-4 rounded-xl border ${isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-white border-slate-200 shadow-xs'}`}>
        <div>
          <h4 className={`text-xs font-mono font-bold uppercase tracking-wider ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
            Document Attachments ({items.length})
          </h4>
          <p className="text-[11px] font-mono text-slate-400 mt-0.5">
            Upload payment proofs, bank transfer slips, or supporting documents (max {maxAttachmentSizeMB}MB)
          </p>
        </div>
        {!isReadOnly && (
          <label className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white text-xs font-mono font-bold shadow-md cursor-pointer transition">
            {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
            <span>{uploading ? 'Uploading...' : 'Upload File'}</span>
            <input ref={fileRef} type="file" onChange={handleUpload} disabled={uploading} className="hidden" />
          </label>
        )}
      </div>

      {loading ? (
        <div className="py-12">
          <PageLoader message="Loading attachments..." />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {items.length === 0 ? (
            <div className={`col-span-full py-12 text-center font-mono text-xs border rounded-xl ${isDark ? 'border-slate-800 text-slate-500' : 'border-slate-200 text-slate-500'}`}>
              <Paperclip className="w-8 h-8 mx-auto mb-2 opacity-30" />
              <span>No attachments found for this AR Receipt.</span>
            </div>
          ) : (
            items.map((att, idx) => {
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
                            const blob = await arReceiptApi.downloadAttachmentBlob(receiptId, fileName);
                            const url = URL.createObjectURL(blob);
                            setPreviewAtt({ name: fileName, url });
                          } catch {
                            setPreviewAtt(null);
                            onToast?.('Failed to preview attachment', 'error');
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
                      onClick={() => handleDownload(fileName)}
                      className={`p-1.5 rounded-lg border cursor-pointer transition ${
                        isDark ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                      title="Download Attachment"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    {!isReadOnly && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(fileName)}
                        className={`p-1.5 rounded-lg border cursor-pointer transition ${
                          isDark ? 'border-rose-500/30 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20' : 'border-rose-200 bg-rose-50/80 text-rose-500 hover:bg-rose-100'
                        }`}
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
      )}

      <ConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Delete Attachment?"
        message={`Are you sure you want to permanently delete "${deleteTarget || ''}"?`}
        loading={deleting}
      />

      {/* Attachment Preview Modal (matching /ar-invoice) */}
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
    </div>
  );
}

export function ChatTab({ receiptId, isDark, onToast, onCountChange }) {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [imageFile, setImageFile] = useState(null);
  const [sending, setSending] = useState(false);
  const imgInputRef = useRef(null);
  const onCountChangeRef = useRef(onCountChange);
  onCountChangeRef.current = onCountChange;

  const loadChat = useCallback(async () => {
    if (!receiptId) return;
    setLoading(true);
    try {
      const res = await arReceiptApi.getChat(receiptId);
      const list = res.data || [];
      setEntries(list);
      onCountChangeRef.current?.(list.length);
    } catch {
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }, [receiptId]);

  useEffect(() => {
    loadChat();
  }, [loadChat]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!message.trim() && !imageFile) return;
    setSending(true);
    try {
      await arReceiptApi.sendChat(receiptId, { message: message.trim(), image: imageFile });
      setMessage('');
      setImageFile(null);
      if (imgInputRef.current) imgInputRef.current.value = '';
      await loadChat();
    } catch (err) {
      onToast?.(err?.response?.data?.error || 'Failed to send message', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-cyan-500" />
          <h3 className="text-sm font-bold">Discussion</h3>
        </div>
        <button
          type="button"
          onClick={loadChat}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
            isDark ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-200 text-slate-600 hover:bg-slate-100'
          }`}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className={`rounded-xl border p-4 space-y-3 max-h-96 overflow-y-auto ${isDark ? 'border-slate-800 bg-slate-950/40' : 'border-slate-200 bg-slate-50/50'}`}>
        {loading ? (
          <div className="py-8">
            <PageLoader message="Loading discussion..." />
          </div>
        ) : entries.length === 0 ? (
          <div className="py-8 text-center text-slate-400 text-sm">No messages yet. Start a discussion below.</div>
        ) : (
          entries.map((entry) => (
            <div
              key={entry.cm_chatentry_id}
              className={`p-3.5 rounded-xl border ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs font-bold text-cyan-500">{entry.user_name}</span>
                <span className="text-[11px] font-mono text-slate-400">{entry.created}</span>
              </div>
              {entry.characterdata && <p className="text-xs whitespace-pre-wrap leading-relaxed">{entry.characterdata}</p>}
            </div>
          ))
        )}
      </div>

      <form onSubmit={handleSend} className="space-y-2">
        {imageFile && (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-cyan-500/10 text-cyan-500 text-xs font-medium">
            <ImageIcon className="w-3.5 h-3.5" />
            <span>{imageFile.name}</span>
            <button type="button" onClick={() => setImageFile(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        <div className="flex items-center gap-2">
          <input
            ref={imgInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => setImageFile(e.target.files?.[0] || null)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => imgInputRef.current?.click()}
            className={`p-2.5 rounded-xl border cursor-pointer ${isDark ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-200 text-slate-600 hover:bg-slate-100'}`}
            title="Attach image"
          >
            <ImageIcon className="w-4 h-4" />
          </button>
          <input
            type="text"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Write a comment..."
            className={`flex-1 px-4 py-2.5 rounded-xl text-sm border outline-none ${
              isDark ? 'bg-slate-950 border-slate-700 text-white focus:border-cyan-500' : 'bg-white border-slate-200 text-slate-900 focus:border-cyan-500'
            }`}
          />
          <button
            type="submit"
            disabled={sending || (!message.trim() && !imageFile)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold text-white bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 cursor-pointer"
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            Send
          </button>
        </div>
      </form>
    </div>
  );
}

export function AuditLogsTab({ receiptId, isDark }) {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const limit = 10;

  const loadChangeLogs = useCallback(async () => {
    if (!receiptId) return;
    setLoading(true);
    try {
      const res = await arReceiptApi.getAuditLogs(receiptId);
      setLogs(res?.data || []);
    } catch {
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, [receiptId]);

  useEffect(() => {
    loadChangeLogs();
  }, [loadChangeLogs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (l) =>
        (l.column_name || '').toLowerCase().includes(q) ||
        (l.user_name || '').toLowerCase().includes(q) ||
        (l.old_value || '').toLowerCase().includes(q) ||
        (l.new_value || '').toLowerCase().includes(q)
    );
  }, [logs, searchQuery]);

  const totalRows = filteredLogs.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / limit));
  const paginatedLogs = useMemo(() => {
    const start = (page - 1) * limit;
    return filteredLogs.slice(start, start + limit);
  }, [filteredLogs, page]);

  const getPageNumbers = () => {
    const pages = [];
    if (totalPages <= 5) {
      for (let i = 1; i <= totalPages; i += 1) pages.push(i);
    } else {
      pages.push(1);
      if (page > 3) pages.push('...');
      for (let i = Math.max(2, page - 1); i <= Math.min(totalPages - 1, page + 1); i += 1) {
        pages.push(i);
      }
      if (page < totalPages - 2) pages.push('...');
      pages.push(totalPages);
    }
    return pages;
  };

  return (
    <div className="space-y-5 w-full font-mono">
      {/* Action / Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 flex items-center justify-center flex-shrink-0">
            <History className="w-4 h-4" />
          </div>
          <h3 className={`text-sm sm:text-base font-bold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
            Audit Change Logs ({logs.length})
          </h3>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search field, value, user..."
              className={`w-full h-[38px] pl-9 pr-7 rounded-xl text-xs border outline-none transition ${
                isDark
                  ? 'bg-slate-950/70 border-slate-800 text-slate-200 placeholder:text-slate-500 focus:border-cyan-500/60'
                  : 'bg-slate-50 border-slate-200 text-slate-800 placeholder:text-slate-400 focus:border-indigo-500'
              }`}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setPage(1);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 text-xs font-bold cursor-pointer"
              >
                ×
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={loadChangeLogs}
            disabled={loading}
            className={`h-[38px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50 ${
              isDark
                ? 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800 hover:text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Content Container */}
      {loading ? (
        <div className="py-12">
          <PageLoader message="Loading audit trail..." />
        </div>
      ) : filteredLogs.length === 0 ? (
        <div
          className={`py-12 text-center text-xs border rounded-xl ${
            isDark
              ? 'border-slate-800 text-slate-500 bg-slate-900/30'
              : 'border-slate-200 text-slate-500 bg-white'
          }`}
        >
          <History className="w-8 h-8 mx-auto mb-2 opacity-30" />
          {logs.length === 0
            ? 'No audit change logs recorded yet.'
            : 'No audit records match your search.'}
        </div>
      ) : (
        <div
          className={`rounded-xl border transition-all duration-300 overflow-hidden w-full min-w-0 max-w-full ${
            isDark
              ? 'bg-slate-900/80 border-slate-800'
              : 'bg-white border-slate-200 shadow-sm'
          }`}
        >
          {/* Mobile Card View (< md) — matching ReceiptChangeLogTab */}
          <div className="block md:hidden divide-y divide-slate-100 dark:divide-slate-800/40">
            {paginatedLogs.map((l, idx) => (
              <div
                key={l.ad_changelog_id || idx}
                className={`p-4 transition-colors space-y-3 ${
                  isDark ? 'bg-slate-900/30 hover:bg-slate-900/70' : 'bg-white hover:bg-slate-50/80'
                }`}
              >
                {/* Card Header: Scope Badge + Column Name & Timestamp */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 flex-shrink-0">
                      <FileText className="w-3 h-3" />
                      <span>Header</span>
                    </span>
                    <div className="min-w-0 flex-1">
                      <span className={`text-xs sm:text-sm font-bold truncate block ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                        {l.column_name}
                      </span>
                      <span className="text-[10px] text-slate-400 block truncate">C_Payment</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 text-[10px] text-slate-400 whitespace-nowrap flex-shrink-0">
                    <Clock className="w-3 h-3 text-slate-400" />
                    <span>{l.created || '-'}</span>
                  </div>
                </div>

                {/* User Row */}
                <div className="flex items-center gap-1.5 text-[11px]">
                  <User className="w-3.5 h-3.5 text-cyan-400 flex-shrink-0" />
                  <span className="text-slate-400">User:</span>
                  <span className={`font-semibold truncate ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                    {l.user_name || 'System'}
                  </span>
                </div>

                {/* Old Value vs New Value Boxes */}
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div
                    className={`p-2.5 rounded-xl border flex flex-col gap-0.5 ${
                      isDark ? 'bg-rose-950/20 border-rose-900/40' : 'bg-rose-50/70 border-rose-200'
                    }`}
                  >
                    <span className="text-[10px] text-rose-500/80 dark:text-rose-400/80 uppercase tracking-wider font-semibold">
                      Old Value
                    </span>
                    <span className="font-bold text-xs text-rose-500 dark:text-rose-400 break-all">
                      {l.old_value ? (
                        l.old_value
                      ) : (
                        <span className="italic text-slate-400 font-normal">null</span>
                      )}
                    </span>
                  </div>

                  <div
                    className={`p-2.5 rounded-xl border flex flex-col gap-0.5 ${
                      isDark ? 'bg-emerald-950/20 border-emerald-900/40' : 'bg-emerald-50/70 border-emerald-200'
                    }`}
                  >
                    <span className="text-[10px] text-emerald-500/80 dark:text-emerald-400/80 uppercase tracking-wider font-semibold">
                      New Value
                    </span>
                    <span className="font-bold text-xs text-emerald-600 dark:text-emerald-400 break-all">
                      {l.new_value ? (
                        l.new_value
                      ) : (
                        <span className="italic text-slate-400 font-normal">null</span>
                      )}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table (>= md) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[720px]">
              <thead>
                <tr
                  className={`border-b text-[10px] uppercase tracking-wider font-semibold ${
                    isDark
                      ? 'border-slate-800 text-slate-400 bg-slate-950/40'
                      : 'border-slate-200 text-slate-500 bg-slate-50/70'
                  }`}
                >
                  <th className="px-4 py-3.5 w-44">Timestamp</th>
                  <th className="px-4 py-3.5 w-36">User</th>
                  <th className="px-4 py-3.5 w-24">Scope</th>
                  <th className="px-4 py-3.5 w-48">Field / Column</th>
                  <th className="px-4 py-3.5">Old Value</th>
                  <th className="px-2 py-3.5 w-8 text-center" />
                  <th className="px-4 py-3.5">New Value</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isDark ? 'divide-slate-800/60' : 'divide-slate-100'}`}>
                {paginatedLogs.map((l, idx) => (
                  <tr
                    key={l.ad_changelog_id || idx}
                    className={`transition-colors ${
                      isDark ? 'hover:bg-slate-800/60' : 'hover:bg-[rgb(238_242_255_/_0.7)]'
                    }`}
                  >
                    <td className="px-4 py-2.5 text-slate-400 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                        <span>{l.created || '-'}</span>
                      </div>
                    </td>
                    <td className={`px-4 py-2.5 font-semibold whitespace-nowrap ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                      <div className="inline-flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                        <span className="truncate max-w-[130px]">{l.user_name || 'System'}</span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 flex-shrink-0">
                        <FileText className="w-3 h-3" />
                        <span>Header</span>
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className={`font-semibold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                        {l.column_name}
                      </div>
                      <div className="text-[10px] text-slate-400">C_Payment</div>
                    </td>
                    <td className="px-4 py-2.5 max-w-[220px] break-all">
                      {l.old_value ? (
                        <span className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-500 dark:text-rose-400 border border-rose-500/20 text-[11px]">
                          {l.old_value}
                        </span>
                      ) : (
                        <span className="text-slate-400 italic">null</span>
                      )}
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 mx-auto" />
                    </td>
                    <td className="px-4 py-2.5 max-w-[220px] break-all">
                      {l.new_value ? (
                        <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-[11px] font-semibold">
                          {l.new_value}
                        </span>
                      ) : (
                        <span className="text-slate-400 italic">null</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div
            className={`px-4 py-3 border-t flex flex-col sm:flex-row items-center justify-between gap-3 text-xs ${
              isDark ? 'border-slate-800 bg-slate-950/40 text-slate-400' : 'border-slate-200 bg-white text-slate-600'
            }`}
          >
            <div>
              Showing <strong className={isDark ? 'text-white' : 'text-slate-900'}>{totalRows === 0 ? 0 : (page - 1) * limit + 1}</strong> to{' '}
              <strong className={isDark ? 'text-white' : 'text-slate-900'}>{Math.min(page * limit, totalRows)}</strong> of{' '}
              <strong className={isDark ? 'text-white' : 'text-slate-900'}>{totalRows}</strong> changes
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className={`p-1.5 rounded-lg border text-xs transition cursor-pointer disabled:opacity-30 ${
                  isDark ? 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              {getPageNumbers().map((p, idx) =>
                p === '...' ? (
                  <span key={`adots-${idx}`} className="px-2 py-1 text-slate-500">...</span>
                ) : (
                  <button
                    key={`apage-${p}`}
                    type="button"
                    onClick={() => setPage(p)}
                    className={`min-w-[28px] h-7 px-2 rounded-lg text-xs font-semibold cursor-pointer ${
                      p === page
                        ? 'bg-blue-600 text-white shadow-sm'
                        : isDark
                        ? 'text-slate-300 hover:bg-slate-800'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {p}
                  </button>
                )
              )}

              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className={`p-1.5 rounded-lg border text-xs transition cursor-pointer disabled:opacity-30 ${
                  isDark ? 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
