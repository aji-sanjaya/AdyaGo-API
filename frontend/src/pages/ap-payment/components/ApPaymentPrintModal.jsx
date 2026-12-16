import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { apPaymentApi } from '../../../api/apPayment';
import { generateApPaymentPdf } from '../../../utils/apPaymentPdfGenerator';
import PdfJsViewer from '../../../components/common/PdfJsViewer';
import { X, Download, Printer, Loader2 } from 'lucide-react';

export default function ApPaymentPrintModal({ paymentId, onClose }) {
  const [pdfUrl, setPdfUrl] = useState('');
  const [docNo, setDocNo] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let url = '';
    setLoading(true);
    setError('');
    apPaymentApi
      .getPrintData(paymentId)
      .then((data) => {
        setDocNo(data.documentno || String(paymentId));
        const pdfDoc = generateApPaymentPdf(data);
        const blob = pdfDoc.output('blob');
        url = URL.createObjectURL(blob);
        setPdfUrl(url);
      })
      .catch((err) => {
        setError(err?.response?.data?.error || 'Failed to generate AP Payment PDF');
      })
      .finally(() => setLoading(false));

    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [paymentId]);

  const handleDownload = () => {
    if (!pdfUrl) return;
    const a = document.createElement('a');
    a.href = pdfUrl;
    a.download = `AP-Payment-${docNo}.pdf`;
    a.click();
  };

  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-6 bg-slate-950/70 backdrop-blur-sm">
      <div className="w-full max-w-5xl h-[90vh] rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-slate-900">
          <div className="flex items-center gap-2.5 text-white">
            <Printer className="w-4 h-4 text-cyan-400" />
            <span className="font-bold text-sm">AP Payment Print Preview — {docNo}</span>
          </div>
          <div className="flex items-center gap-2">
            {pdfUrl && (
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white bg-cyan-600 hover:bg-cyan-700"
              >
                <Download className="w-3.5 h-3.5" />
                Download PDF
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-slate-950 overflow-hidden flex items-center justify-center">
          {loading ? (
            <div className="flex flex-col items-center gap-2 text-slate-400">
              <Loader2 className="w-7 h-7 animate-spin text-cyan-500" />
              <span className="text-sm">Generating PDF preview...</span>
            </div>
          ) : error ? (
            <div className="text-rose-400 text-sm font-semibold">{error}</div>
          ) : (
            <div className="w-full h-full">
              <PdfJsViewer pdfUrl={pdfUrl} />
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
