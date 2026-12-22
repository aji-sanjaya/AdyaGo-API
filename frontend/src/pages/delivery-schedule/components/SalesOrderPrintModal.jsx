import React, { useEffect, useState } from 'react';
import { X, Printer, Loader2 } from 'lucide-react';
import { deliveryScheduleApi } from '../../../api/deliverySchedule';

const formatCurrency = (amount, code = 'IDR', precision = 2) => {
  const num = Number(amount || 0);
  const formatted = num.toLocaleString('en-US', {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  });
  return code === 'IDR' ? `Rp ${formatted}` : `${code} ${formatted}`;
};

export default function SalesOrderPrintModal({ orderId, onClose }) {
  const [loading, setLoading] = useState(true);
  const [order, setOrder] = useState(null);
  const [lines, setLines] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      deliveryScheduleApi.getDetail(orderId),
      deliveryScheduleApi.getLines(orderId, { page: 1, per_page: 200 }),
    ])
      .then(([detailRes, linesRes]) => {
        if (!active) return;
        setOrder(detailRes?.data || null);
        setLines(linesRes?.data?.data || []);
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.response?.data?.message || 'Failed to load print preview');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [orderId]);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 print:hidden">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Delivery Schedule Print Preview
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              disabled={loading || !order}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 bg-slate-100 dark:bg-slate-950">
          {loading ? (
            <div className="flex items-center justify-center py-20 text-slate-500 gap-2">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Preparing document...</span>
            </div>
          ) : error ? (
            <div className="p-4 rounded-xl bg-rose-50 text-rose-700 text-sm">{error}</div>
          ) : order ? (
            <div className="bg-white text-slate-900 p-8 rounded-xl shadow-sm max-w-[210mm] mx-auto space-y-6">
              {/* Header */}
              <div className="flex justify-between items-start border-b-2 border-slate-900 pb-4">
                <div>
                  <div className="text-lg font-bold">{order.client_name || 'AdyaGo ERP'}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{order.org_name}</div>
                </div>
                <div className="text-right">
                  <div className="text-xl font-extrabold tracking-tight uppercase">Delivery Schedule</div>
                  <div className="text-sm font-mono font-semibold text-indigo-700 mt-0.5">
                    {order.documentno}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">Status: {order.status_label}</div>
                </div>
              </div>

              {/* Meta */}
              <div className="grid grid-cols-2 gap-4 text-xs border border-slate-200 rounded-lg p-4">
                <div className="space-y-1.5">
                  <div>
                    <span className="text-slate-500">Customer:</span>{' '}
                    <strong>{order.customer_name}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Location:</span> {order.location_name || '-'}
                  </div>
                  <div>
                    <span className="text-slate-500">Document Type:</span> {order.doctype_name || '-'}
                  </div>
                  <div>
                    <span className="text-slate-500">PO Reference:</span> {order.poreference || '-'}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div>
                    <span className="text-slate-500">Date Ordered:</span> {order.dateordered || '-'}
                  </div>
                  <div>
                    <span className="text-slate-500">Date Promised:</span> {order.datepromised || '-'}
                  </div>
                  <div>
                    <span className="text-slate-500">Warehouse:</span> {order.warehouse_name || '-'}
                  </div>
                  <div>
                    <span className="text-slate-500">Period:</span> {order.period_name || '-'}
                  </div>
                </div>
                {order.description && (
                  <div className="col-span-2 pt-2 border-t border-slate-100">
                    <span className="text-slate-500">Description:</span> {order.description}
                  </div>
                )}
              </div>

              {/* Lines */}
              <table className="w-full text-xs border-collapse border border-slate-300">
                <thead>
                  <tr className="bg-slate-100 text-slate-700">
                    <th className="border border-slate-300 px-2 py-2 text-center w-12">Line</th>
                    <th className="border border-slate-300 px-2 py-2 text-left">Product</th>
                    <th className="border border-slate-300 px-2 py-2 text-right w-20">Qty</th>
                    <th className="border border-slate-300 px-2 py-2 text-center w-16">UOM</th>
                    <th className="border border-slate-300 px-2 py-2 text-right w-28">Unit Price</th>
                    <th className="border border-slate-300 px-2 py-2 text-right w-32">Line Net</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="border border-slate-300 px-3 py-6 text-center text-slate-400">
                        No order lines.
                      </td>
                    </tr>
                  ) : (
                    lines.map((line) => (
                      <tr key={line.c_orderline_id}>
                        <td className="border border-slate-300 px-2 py-1.5 text-center font-mono">
                          {line.line}
                        </td>
                        <td className="border border-slate-300 px-2 py-1.5">
                          <div className="font-semibold">
                            {line.product_code ? `${line.product_code} - ` : ''}
                            {line.product_name}
                          </div>
                          {line.description && (
                            <div className="text-[11px] text-slate-500">{line.description}</div>
                          )}
                        </td>
                        <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">
                          {Number(line.qty || 0).toLocaleString('en-US')}
                        </td>
                        <td className="border border-slate-300 px-2 py-1.5 text-center">
                          {line.uom_name || '-'}
                        </td>
                        <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">
                          {formatCurrency(line.priceactual, order.currency_code, order.price_list_precision)}
                        </td>
                        <td className="border border-slate-300 px-2 py-1.5 text-right font-mono font-semibold">
                          {formatCurrency(line.linenetamt, order.currency_code, order.price_list_precision)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>

              {/* Totals */}
              <div className="flex justify-end">
                <div className="w-64 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Total Lines:</span>
                    <span className="font-mono font-medium">
                      {formatCurrency(order.totallines, order.currency_code, order.price_list_precision)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm font-bold border-t border-slate-300 pt-1.5">
                    <span>Grand Total:</span>
                    <span className="font-mono">
                      {formatCurrency(order.grandtotal, order.currency_code, order.price_list_precision)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Signatures */}
              <div className="grid grid-cols-3 gap-6 pt-8 text-center text-xs">
                <div className="border-t border-slate-400 pt-2">
                  <div className="font-semibold">Prepared By</div>
                  <div className="text-slate-600 mt-1">{order.created_by_name || '-'}</div>
                </div>
                <div className="border-t border-slate-400 pt-2">
                  <div className="font-semibold">Checked By</div>
                  <div className="text-slate-400 mt-1">PENDING</div>
                </div>
                <div className="border-t border-slate-400 pt-2">
                  <div className="font-semibold">Approved By</div>
                  <div className="text-slate-400 mt-1">PENDING</div>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
