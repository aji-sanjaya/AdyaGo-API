import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTheme } from '../../context/ThemeContext';
import { customerRecapShipmentApi } from '../../api/customerRecapShipment';
import { generateCustomerRecapShipmentPdf } from '../../utils/customerRecapShipmentPdfGenerator';
import PdfJsViewer from '../../components/common/PdfJsViewer';
import { X, Printer, Loader2 } from 'lucide-react';

export default function CustomerRecapShipmentPrintModal({ params, startDate, endDate, warehouseName, onClose }) {
  const { isDark } = useTheme();
  const [pdfUrl, setPdfUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let url = '';
    setLoading(true);
    setError('');
    customerRecapShipmentApi
      .getReport({ ...params, export: 'true' })
      .then((res) => {
        const allRows = res?.data || [];
        const pdfDoc = generateCustomerRecapShipmentPdf(allRows, startDate, endDate, warehouseName);
        const blob = pdfDoc.output('blob');
        url = URL.createObjectURL(blob);
        setPdfUrl(url);
      })
      .catch((err) => {
        setError(err?.response?.data?.error || 'Failed to generate Customer Recap Shipment PDF preview.');
      })
      .finally(() => setLoading(false));

    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [params, startDate, endDate, warehouseName]);

  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-6 bg-slate-950/60 backdrop-blur-sm">
      <div
        className={`w-full max-w-6xl h-[90vh] rounded-3xl border shadow-2xl flex flex-col overflow-hidden ${
          isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
        }`}
      >
        <div
          className={`flex items-center justify-between px-5 py-3.5 border-b ${
            isDark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-slate-50/80'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white flex items-center justify-center shadow-sm">
              <Printer className="w-4 h-4" />
            </div>
            <div>
              <span className={`font-extrabold text-sm block ${isDark ? 'text-white' : 'text-slate-900'}`}>
                Customer Recap Shipment — Print Preview
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                {warehouseName ? `${warehouseName} · ` : ''}Movement Date: {startDate} to {endDate}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-2 rounded-xl transition cursor-pointer ${
              isDark ? 'text-slate-400 hover:text-white hover:bg-slate-800' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/70'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className={`flex-1 overflow-hidden flex items-center justify-center ${isDark ? 'bg-slate-950' : 'bg-slate-100'}`}>
          {loading ? (
            <div className="flex flex-col items-center gap-2 text-slate-400">
              <Loader2 className="w-7 h-7 animate-spin text-cyan-500" />
              <span className="text-sm font-mono">Generating PDF preview...</span>
            </div>
          ) : error ? (
            <div className="text-rose-500 text-sm font-semibold px-4 text-center">{error}</div>
          ) : (
            <div className="w-full h-full">
              <PdfJsViewer
                url={pdfUrl}
                fileName={`Customer_Shipment_Details_${startDate}_${endDate}.pdf`}
              />
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
