import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../../context/ThemeContext';
import { approvalPrApi } from '../../api/approvalPr';
import { encryptDocumentId } from '../../utils/crypto';
import {
  X,
  ClipboardCheck,
  CheckCircle2,
  XCircle,
  Loader2,
  ExternalLink,
  AlertTriangle,
} from 'lucide-react';

const fmt = (val, dec = 2) =>
  Number(val || 0).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });

export default function ApprovalPrDetailModal({ reqId, onClose, onProcessed }) {
  const navigate = useNavigate();
  const { isDark } = useTheme();
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [comment, setComment] = useState('');
  const [processing, setProcessing] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    approvalPrApi
      .getDetail(reqId)
      .then(setDetail)
      .catch((err) => setError(err?.response?.data?.error || 'Failed to load requisition details.'))
      .finally(() => setLoading(false));
  }, [reqId]);

  const handleAction = async (action) => {
    setProcessing(action);
    setError('');
    try {
      await approvalPrApi.process(reqId, { action, comment });
      if (onProcessed) onProcessed();
      onClose();
    } catch (err) {
      setError(err?.response?.data?.error || `Failed to ${action.toLowerCase()} requisition.`);
    } finally {
      setProcessing('');
    }
  };

  const openInCreatePr = () => {
    const enc = encryptDocumentId(String(reqId));
    onClose();
    navigate(`/create-pr?documentID=${encodeURIComponent(enc)}`);
  };

  const hdr = detail?.header;

  return createPortal(
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-4xl max-h-[88vh] rounded-3xl border shadow-2xl flex flex-col overflow-hidden ${
          isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
        }`}
      >
        {/* Header */}
        <div
          className={`px-6 py-4 border-b flex items-center justify-between gap-3 ${
            isDark ? 'border-slate-800 bg-slate-950/40' : 'border-slate-100 bg-slate-50/70'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white flex items-center justify-center shrink-0">
              <ClipboardCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className={`text-sm font-extrabold truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                PR Approval — {hdr?.documentno || `#${reqId}`}
              </h2>
              <p className="text-[11px] font-mono text-slate-400">
                {hdr?.cost_center_name || '-'} · {hdr?.requester_name || '-'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openInCreatePr}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-mono font-semibold transition cursor-pointer ${
                isDark
                  ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open Full PR</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className={`p-2 rounded-xl transition cursor-pointer ${
                isDark ? 'text-slate-400 hover:bg-slate-800' : 'text-slate-500 hover:bg-slate-100'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {error && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-4 py-2.5 text-xs font-mono text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="py-16 flex flex-col items-center gap-2 text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-cyan-500" />
              <span className="text-xs font-mono">Loading requisition details...</span>
            </div>
          ) : hdr ? (
            <>
              {/* Header Meta */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
                {[
                  { label: 'Doc Date', value: hdr.datedoc || '-' },
                  { label: 'Date Required', value: hdr.daterequired || '-' },
                  { label: 'Warehouse', value: hdr.warehouse_name || '-' },
                  { label: 'Total Lines', value: fmt(hdr.totallines, 2) },
                ].map((m) => (
                  <div
                    key={m.label}
                    className={`p-3 rounded-xl border ${isDark ? 'bg-slate-950/50 border-slate-800' : 'bg-slate-50 border-slate-200/80'}`}
                  >
                    <p className="text-[10px] text-slate-400 uppercase">{m.label}</p>
                    <p className={`font-bold mt-0.5 truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>{m.value}</p>
                  </div>
                ))}
              </div>

              {hdr.description && (
                <div className={`p-3.5 rounded-xl border text-xs ${isDark ? 'bg-slate-950/40 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200/80 text-slate-700'}`}>
                  <span className="text-[10px] font-mono uppercase text-slate-400 block mb-1">Description</span>
                  {hdr.description}
                </div>
              )}

              {/* Lines Table */}
              <div className={`overflow-x-auto rounded-2xl border ${isDark ? 'border-slate-800' : 'border-slate-200/80'}`}>
                <table className="w-full text-xs">
                  <thead className={isDark ? 'bg-slate-950/70 text-slate-400' : 'bg-slate-50 text-slate-500'}>
                    <tr className="border-b border-slate-200/70 dark:border-slate-800 text-[10px] font-mono uppercase">
                      <th className="text-center px-3 py-2.5">Line</th>
                      <th className="text-left px-3 py-2.5">Product / Description</th>
                      <th className="text-left px-3 py-2.5">Supplier</th>
                      <th className="text-right px-3 py-2.5">Qty</th>
                      <th className="text-right px-3 py-2.5">Price</th>
                      <th className="text-right px-4 py-2.5">Line Net</th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${isDark ? 'divide-slate-800/70' : 'divide-slate-100'}`}>
                    {(detail.lines || []).map((l) => (
                      <tr key={l.m_requisitionline_id}>
                        <td className="px-3 py-2.5 font-mono text-center text-slate-400">{l.line}</td>
                        <td className="px-3 py-2.5">
                          <div className={`font-semibold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                            {l.product_value ? `${l.product_value} - ${l.product_name}` : l.description || '-'}
                          </div>
                          {l.product_value && l.description && (
                            <div className="text-[11px] text-slate-400">{l.description}</div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-slate-500 dark:text-slate-400">{l.supplier_name || '-'}</td>
                        <td className="px-3 py-2.5 font-mono text-right whitespace-nowrap">
                          {fmt(l.qty, 2)} {l.uom_name}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-right whitespace-nowrap">{fmt(l.priceactual, 2)}</td>
                        <td className="px-4 py-2.5 font-mono text-right font-bold whitespace-nowrap">{fmt(l.linenetamt, 2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Approval Action Panel (only if pending user's role approval) */}
              {hdr.is_my_approval && (
                <div className={`p-4 rounded-2xl border space-y-3 ${isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-blue-50/40 border-blue-200/70'}`}>
                  <label className="block text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Approval Comment (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Add a note for approval or rejection..."
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-xs font-mono outline-none ${
                      isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                    }`}
                  />
                  <div className="flex items-center justify-end gap-2.5">
                    <button
                      type="button"
                      disabled={Boolean(processing)}
                      onClick={() => handleAction('REJECT')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-mono font-bold text-white bg-rose-600 hover:bg-rose-700 shadow-sm transition cursor-pointer disabled:opacity-50"
                    >
                      {processing === 'REJECT' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <XCircle className="w-3.5 h-3.5" />}
                      <span>Reject</span>
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(processing)}
                      onClick={() => handleAction('APPROVE')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-mono font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm transition cursor-pointer disabled:opacity-50"
                    >
                      {processing === 'APPROVE' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                      <span>Approve</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>,
    document.body
  );
}
