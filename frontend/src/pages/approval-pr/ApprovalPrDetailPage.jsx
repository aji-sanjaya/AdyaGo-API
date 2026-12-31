import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { useTheme } from '../../context/ThemeContext';
import { decryptDocumentId } from '../../utils/crypto';
import { approvalPrApi } from '../../api/approvalPr';
import { requisitionApi } from '../../api/requisition';
import { generateRequisitionPdf } from '../../utils/requisitionPdfGenerator';
import ModuleLayout from '../../layouts/ModuleLayout';
import PageLoader from '../../components/ui/PageLoader';
import PdfJsViewer from '../../components/common/PdfJsViewer';
import ChatTab from '../requisition/create-pr/components/ChatTab';
import {
  ArrowLeft,
  FileText,
  Paperclip,
  MessageSquare,
  CheckCircle2,
  XCircle,
  Loader2,
  Download,
  Eye,
  AlertTriangle,
  X,
  RefreshCw,
} from 'lucide-react';

export default function ApprovalPrDetailPage({ documentIdParam }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { isDark } = useTheme();

  const reqId = (() => {
    try {
      const dec = decryptDocumentId(documentIdParam);
      const n = Number(dec);
      if (n > 0) return n;
    } catch {
      // fallback
    }
    const raw = Number(documentIdParam);
    return raw > 0 ? raw : 0;
  })();

  const validTabs = ['pdf', 'attachments', 'discussion'];
  const tabFromUrl = searchParams.get('tab');
  const activeTab = validTabs.includes(tabFromUrl) ? tabFromUrl : 'pdf';

  const handleTabChange = (tabId) => {
    setSearchParams({ documentID: documentIdParam, tab: tabId }, { replace: true });
  };

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [approvalInfo, setApprovalInfo] = useState(null);
  const [pdfUrl, setPdfUrl] = useState('');
  const [pdfLoading, setPdfLoading] = useState(false);

  const [attachments, setAttachments] = useState([]);
  const [attLoading, setAttLoading] = useState(false);
  const [previewAtt, setPreviewAtt] = useState(null);

  const [actionModal, setActionModal] = useState(''); // 'APPROVE' | 'REJECT' | ''
  const [comment, setComment] = useState('');
  const [processing, setProcessing] = useState(false);
  const [actionNotice, setActionNotice] = useState('');

  const loadAll = useCallback(async () => {
    if (!reqId) {
      setError('Invalid requisition ID.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setPdfLoading(true);
    setError('');
    try {
      const [appDetail, reqRes, linesRes, authRes, masterOptsRes] = await Promise.all([
        approvalPrApi.getDetail(reqId),
        requisitionApi.getRequisitionDetail(reqId).catch(() => null),
        requisitionApi.getRequisitionLines(reqId).catch(() => null),
        requisitionApi.getAuthorizers(reqId).catch(() => null),
        requisitionApi.getMasterOptions().catch(() => null),
      ]);

      setApprovalInfo(appDetail);

      const docHeader = reqRes?.data || reqRes || appDetail?.header || {};
      const linesData = linesRes?.data || linesRes || appDetail?.lines || [];
      const authData = authRes?.data || authRes || [];
      const masterOpts = masterOptsRes?.data || masterOptsRes || {};

      const reqForPdf = {
        ...docHeader,
        id: docHeader?.m_requisition_id || docHeader?.id || reqId,
        m_requisition_id: docHeader?.m_requisition_id || docHeader?.id || reqId,
        documentno: docHeader?.documentno || appDetail?.header?.documentno || '',
        datedoc: docHeader?.datedoc || appDetail?.header?.datedoc || '',
        daterequired: docHeader?.daterequired || appDetail?.header?.daterequired || '',
        description: docHeader?.description ?? appDetail?.header?.description ?? '',
        cost_center_name: docHeader?.cost_center_name || appDetail?.header?.cost_center_name || docHeader?.cost_center_value || '',
        cost_center_value: docHeader?.cost_center_value || (appDetail?.header?.cost_center_name || '').split(' ')[0] || 'PROD',
        warehouse_name: docHeader?.warehouse_name || appDetail?.header?.warehouse_name || '-',
        client_name: docHeader?.client_name || masterOpts?.client_name || '',
        logo_base64: docHeader?.logo_base64 || masterOpts?.logo_base64 || null,
      };

      const { blob, blobUrl } = await generateRequisitionPdf(reqForPdf, linesData, {
        documentno: reqForPdf.documentno,
        datedoc: reqForPdf.datedoc,
        daterequired: reqForPdf.daterequired,
        description: reqForPdf.description,
        costCenterValue: reqForPdf.cost_center_value,
        warehouseName: reqForPdf.warehouse_name,
        authorizers: Array.isArray(authData) ? authData : [],
      });
      const url = blobUrl || (blob ? URL.createObjectURL(blob) : '');
      setPdfUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
    } catch (err) {
      setError(err?.response?.data?.error || 'Failed to load Purchase Requisition.');
    } finally {
      setLoading(false);
      setPdfLoading(false);
    }
  }, [reqId]);

  useEffect(() => {
    loadAll();
    return () => {
      setPdfUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return '';
      });
    };
  }, [loadAll]);

  const loadAttachments = useCallback(async () => {
    if (!reqId) return;
    setAttLoading(true);
    try {
      const res = await requisitionApi.getAttachments(reqId);
      const list = res?.attachments || res?.data || (Array.isArray(res) ? res : []);
      setAttachments(list);
    } catch {
      setAttachments([]);
    } finally {
      setAttLoading(false);
    }
  }, [reqId]);

  useEffect(() => {
    if (activeTab === 'attachments') {
      loadAttachments();
    }
  }, [activeTab, loadAttachments]);

  const handleDownloadAttachment = (filename) => {
    const url = requisitionApi.getAttachmentDownloadUrl(reqId, filename, true);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
  };

  const handlePreviewAttachment = (filename) => {
    const url = requisitionApi.getAttachmentDownloadUrl(reqId, filename, false);
    const lower = filename.toLowerCase();
    const isPdf = lower.endsWith('.pdf');
    const isImg = /\.(png|jpe?g|gif|webp|bmp|svg)$/.test(lower);
    setPreviewAtt({ filename, url, isPdf, isImg });
  };

  const handleConfirmAction = async () => {
    if (!actionModal) return;
    const act = actionModal;
    setProcessing(true);
    setError('');
    try {
      await approvalPrApi.process(reqId, { action: act, comment });
      setActionModal('');
      setComment('');
      setApprovalInfo((prev) =>
        prev
          ? { ...prev, header: { ...prev.header, is_my_approval: false } }
          : prev
      );
      setActionNotice(
        act === 'APPROVE'
          ? 'Purchase Requisition approved successfully.'
          : 'Purchase Requisition rejected successfully.'
      );
      await loadAll();
    } catch (err) {
      setError(err?.response?.data?.error || `Failed to ${act.toLowerCase()} requisition.`);
    } finally {
      setProcessing(false);
    }
  };

  const hdr = approvalInfo?.header;

  return (
    <ModuleLayout title={hdr?.documentno ? `PR Approval — ${hdr.documentno}` : 'PR Approval Detail'}>
      <div className="max-w-[1600px] mx-auto space-y-5">
        {/* Top Header Card */}
        <div
          className={`rounded-3xl border px-5 sm:px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
            isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
          }`}
        >
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={() => navigate('/approval-pr')}
              className={`mt-0.5 p-2 rounded-xl border transition cursor-pointer ${
                isDark
                  ? 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
              title="Back to PR Approval List"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="flex items-center gap-2 text-[10px] font-mono font-bold tracking-widest uppercase text-cyan-500">
                <span>PURCHASE REQUISITION APPROVAL</span>
              </div>
              <h1 className={`text-xl sm:text-2xl font-extrabold tracking-tight mt-0.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {hdr?.documentno || `PR #${reqId}`}
              </h1>
              <p className={`text-xs mt-0.5 font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {hdr?.cost_center_name || '-'} · {hdr?.requester_name || '-'} · {hdr?.datedoc || '-'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hdr?.is_my_approval && !['CO', 'CL', 'VO', 'RE'].includes(hdr?.docstatus) && (
              <>
                <button
                  type="button"
                  onClick={() => setActionModal('REJECT')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-mono font-bold text-white bg-rose-600 hover:bg-rose-700 shadow-sm transition cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Reject</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActionModal('APPROVE')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-mono font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm transition cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Approve</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={loadAll}
              disabled={loading}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-mono font-semibold transition cursor-pointer ${
                isDark
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 text-cyan-500 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {actionNotice && (
          <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-3 flex items-center justify-between gap-3 text-xs font-mono text-emerald-700 dark:text-emerald-300">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{actionNotice}</span>
            </div>
            <button type="button" onClick={() => setActionNotice('')} className="cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 flex items-center justify-between gap-3 text-xs font-mono text-rose-700 dark:text-rose-300">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button type="button" onClick={() => setError('')} className="cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Unified Tabbed Card */}
        <div
          className={`rounded-3xl border overflow-hidden ${
            isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
          }`}
        >
          <div className={`px-5 pt-4 border-b flex items-center gap-1 overflow-x-auto ${isDark ? 'border-slate-800' : 'border-slate-200/80'}`}>
            {[
              { id: 'pdf', label: 'Preview PDF', Icon: FileText },
              { id: 'attachments', label: 'Attachments', Icon: Paperclip },
              { id: 'discussion', label: 'Discussion', Icon: MessageSquare },
            ].map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleTabChange(id)}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-mono font-bold border-b-2 transition cursor-pointer whitespace-nowrap ${
                    active
                      ? 'border-cyan-500 text-cyan-500'
                      : isDark
                        ? 'border-transparent text-slate-400 hover:text-slate-200'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="hidden sm:inline">{label}</span>
                </button>
              );
            })}
          </div>

          <div className="p-5 sm:p-6">
            {loading ? (
              <div className="py-16">
                <PageLoader message="Loading Purchase Requisition..." />
              </div>
            ) : activeTab === 'pdf' ? (
              <div className={`h-[76vh] rounded-2xl border overflow-hidden ${isDark ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-slate-100'}`}>
                {pdfLoading || !pdfUrl ? (
                  <div className="h-full flex flex-col items-center justify-center gap-2 text-slate-400">
                    <Loader2 className="w-6 h-6 animate-spin text-cyan-500" />
                    <span className="text-xs font-mono">Generating PR PDF Preview...</span>
                  </div>
                ) : (
                  <PdfJsViewer url={pdfUrl} fileName={`${hdr?.documentno || 'PR'}.pdf`} />
                )}
              </div>
            ) : activeTab === 'attachments' ? (
              attLoading ? (
                <div className="py-16 flex flex-col items-center gap-2 text-slate-400">
                  <Loader2 className="w-6 h-6 animate-spin text-cyan-500" />
                  <span className="text-xs font-mono">Loading attachments...</span>
                </div>
              ) : attachments.length === 0 ? (
                <div className="py-16 text-center space-y-2">
                  <Paperclip className="w-9 h-9 text-slate-300 dark:text-slate-700 mx-auto" />
                  <p className={`text-sm font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                    No attachments uploaded
                  </p>
                  <p className="text-xs font-mono text-slate-400">
                    This requisition has no supporting files attached.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {attachments.map((att, idx) => {
                    const name = att.file_name || att.filename || att.name || `Attachment-${idx + 1}`;
                    return (
                      <div
                        key={`${name}-${idx}`}
                        className={`p-4 rounded-2xl border flex items-center justify-between gap-3 ${
                          isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200/80'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center shrink-0">
                            <Paperclip className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className={`text-xs font-mono font-bold truncate ${isDark ? 'text-slate-200' : 'text-slate-800'}`} title={name}>
                              {name}
                            </p>
                            {att.contentType && (
                              <p className="text-[10px] font-mono text-slate-400 truncate">{att.contentType}</p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handlePreviewAttachment(name)}
                            title="Preview"
                            className={`p-1.5 rounded-lg transition cursor-pointer ${
                              isDark ? 'text-cyan-400 hover:bg-slate-800' : 'text-blue-600 hover:bg-blue-50'
                            }`}
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadAttachment(name)}
                            title="Download"
                            className={`p-1.5 rounded-lg transition cursor-pointer ${
                              isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-200/70'
                            }`}
                          >
                            <Download className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            ) : (
              <ChatTab
                requisitionId={reqId}
                documentNo={hdr?.documentno || String(reqId)}
                isDark={isDark}
              />
            )}
          </div>
        </div>
      </div>

      {/* Approve / Reject Confirmation Modal */}
      {actionModal &&
        createPortal(
          <div
            className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
            onClick={() => !processing && setActionModal('')}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-md rounded-3xl border shadow-2xl overflow-hidden ${
                isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
              }`}
            >
              <div className={`px-6 py-4 border-b flex items-center justify-between ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
                <h3 className={`text-sm font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  {actionModal === 'APPROVE' ? 'Approve Purchase Requisition' : 'Reject Purchase Requisition'}
                </h3>
                <button
                  type="button"
                  onClick={() => !processing && setActionModal('')}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-6 space-y-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Document: <strong className={isDark ? 'text-white' : 'text-slate-900'}>{hdr?.documentno}</strong>
                </p>
                <div>
                  <label className="block text-[11px] font-mono font-bold uppercase text-slate-400 mb-1.5">
                    Comment (Optional)
                  </label>
                  <textarea
                    rows={3}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Add approval or rejection notes..."
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-xs font-mono outline-none ${
                      isDark ? 'bg-slate-950 border-slate-800 text-slate-200' : 'bg-slate-50 border-slate-200 text-slate-800'
                    }`}
                  />
                </div>
                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => setActionModal('')}
                    className={`px-4 py-2 rounded-xl text-xs font-mono font-semibold cursor-pointer ${
                      isDark ? 'text-slate-400 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={processing}
                    onClick={handleConfirmAction}
                    className={`inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-mono font-bold text-white shadow-sm cursor-pointer disabled:opacity-50 ${
                      actionModal === 'APPROVE' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                    }`}
                  >
                    {processing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{actionModal === 'APPROVE' ? 'Confirm Approve' : 'Confirm Reject'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Attachment Preview Modal (aligned with ArReceiptTabs) */}
      {previewAtt &&
        createPortal(
          <div
            className="fixed inset-0 z-[115] flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-sm"
            onClick={() => setPreviewAtt(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-6xl h-[90vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden font-mono ${
                isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
              }`}
            >
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
                <span className="text-xs font-bold truncate">{previewAtt.filename}</span>
                <button
                  type="button"
                  onClick={() => setPreviewAtt(null)}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 min-h-0 flex items-center justify-center bg-slate-950/30">
                {previewAtt.isPdf ? (
                  <div className="w-full h-full">
                    <PdfJsViewer url={previewAtt.url} fileName={previewAtt.filename} />
                  </div>
                ) : previewAtt.isImg ? (
                  <img
                    src={previewAtt.url}
                    alt={previewAtt.filename}
                    className="max-h-[75vh] max-w-full object-contain rounded-lg"
                  />
                ) : (
                  <div className="text-center space-y-3 p-6">
                    <p className="text-xs font-mono text-slate-400">Preview not available for this file type.</p>
                    <button
                      type="button"
                      onClick={() => handleDownloadAttachment(previewAtt.filename)}
                      className="px-4 py-2 rounded-xl text-xs font-mono font-bold text-white bg-blue-600 hover:bg-blue-700 cursor-pointer"
                    >
                      Download File
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </ModuleLayout>
  );
}
