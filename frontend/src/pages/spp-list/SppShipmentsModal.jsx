import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTheme } from '../../context/ThemeContext';
import { sppListApi } from '../../api/sppList';
import { X, Truck, Loader2 } from 'lucide-react';

export default function SppShipmentsModal({ sppno, onClose }) {
  const { isDark } = useTheme();
  const [shipments, setShipments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    sppListApi
      .getShipments(sppno)
      .then((res) => setShipments(res?.shipments || []))
      .catch((err) => setError(err?.response?.data?.error || 'Failed to load shipments.'))
      .finally(() => setLoading(false));
  }, [sppno]);

  return createPortal(
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-3xl max-h-[82vh] rounded-3xl border shadow-2xl flex flex-col overflow-hidden ${
          isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
        }`}
      >
        <div
          className={`px-6 py-4 border-b flex items-center justify-between ${
            isDark ? 'border-slate-800 bg-slate-950/40' : 'border-slate-100 bg-slate-50/70'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white flex items-center justify-center shadow-sm">
              <Truck className="w-4 h-4" />
            </div>
            <div>
              <h2 className={`text-sm font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                Shipments in SPP: {sppno}
              </h2>
              <p className="text-[11px] font-mono text-slate-400">
                {shipments.length} linked customer shipment document(s)
              </p>
            </div>
          </div>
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

        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="py-12 flex flex-col items-center gap-2 text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-cyan-500" />
              <span className="text-xs font-mono">Loading shipments...</span>
            </div>
          ) : error ? (
            <div className="py-8 text-center text-xs font-mono text-rose-500">{error}</div>
          ) : shipments.length === 0 ? (
            <div className="py-8 text-center text-xs font-mono text-slate-400">No shipments found.</div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-slate-800">
              <table className="w-full text-xs">
                <thead className={isDark ? 'bg-slate-950/70 text-slate-400' : 'bg-slate-50 text-slate-500'}>
                  <tr className="border-b border-slate-200/70 dark:border-slate-800 text-[10px] font-mono uppercase">
                    <th className="text-left px-4 py-2.5">Document No</th>
                    <th className="text-center px-3 py-2.5">Date</th>
                    <th className="text-left px-3 py-2.5">Customer</th>
                    <th className="text-left px-3 py-2.5">Warehouse</th>
                    <th className="text-center px-3 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isDark ? 'divide-slate-800/70' : 'divide-slate-100'}`}>
                  {shipments.map((s) => (
                    <tr key={s.m_inout_id}>
                      <td className="px-4 py-2.5 font-mono font-bold text-blue-600 dark:text-cyan-400 whitespace-nowrap">
                        {s.documentno}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-center whitespace-nowrap">{s.movementdate}</td>
                      <td className={`px-3 py-2.5 ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>{s.customer_name}</td>
                      <td className="px-3 py-2.5 text-slate-500 dark:text-slate-400">{s.warehouse_name}</td>
                      <td className="px-3 py-2.5 text-center">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                          {s.docstatus}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
