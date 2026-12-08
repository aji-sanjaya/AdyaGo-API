import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import Select from 'react-select';
import {
  ArrowLeft,
  Check,
  X,
  Package,
  FileText,
  AlertCircle,
  Loader2,
  Trash2,
  ShoppingCart,
  Lock,
} from 'lucide-react';
import { receiptApi } from '../../../../api/receipt';
import { orderApi } from '../../../../api/order';
import { getCustomSelectStyles } from '../../../../components/ui/selectStyles';
import ConfirmDeleteModal from '../../../../components/common/ConfirmDeleteModal';

// Format number with thousand separators and exact decimals (matching OrderLineForm)
const formatNumberWithPrecision = (val, precision = 0) => {
  if (val === null || val === undefined || val === '') return '';
  const num = Number(val);
  if (isNaN(num)) return '';
  return num.toLocaleString('en-US', {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  });
};

// Format input live as user types, preserving decimals up to maxDecimals
const formatInputLive = (val, maxDecimals = 0) => {
  if (!val) return '';
  const clean = String(val).replace(/[^0-9.]/g, '');
  const parts = clean.split('.');
  const intPart = parts[0] ? Number(parts[0]).toLocaleString('en-US') : '0';

  if (parts.length > 1) {
    if (maxDecimals === 0) {
      return intPart;
    }
    const decPart = parts[1].slice(0, maxDecimals);
    return `${intPart}.${decPart}`;
  }
  return intPart;
};

// Parse formatted string back to float
const parseFormattedNumber = (val) => {
  if (!val) return 0;
  const clean = String(val).replace(/,/g, '');
  const num = parseFloat(clean);
  return isNaN(num) ? 0 : num;
};

export default function ReceiptLineForm({
  isEdit = false,
  lineData = null,
  receiptId,
  clientId,
  orderId = 0,
  locators = [],
  isDark = true,
  onCancel,
  onSuccess,
}) {
  const [productId, setProductId] = useState('');
  const [productQuery, setProductQuery] = useState('');
  const [productResults, setProductResults] = useState([]);
  const [searchingProducts, setSearchingProducts] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);

  const [locatorId, setLocatorId] = useState('');
  const [uomId, setUomId] = useState(0);
  const [uomName, setUomName] = useState('');
  const [uomPrecision, setUomPrecision] = useState(0);
  const [orderLineId, setOrderLineId] = useState(null);
  const [poDocNo, setPoDocNo] = useState('');
  const [maxRemainingQty, setMaxRemainingQty] = useState(null);
  const [qty, setQty] = useState(1);
  const [qtyDisplay, setQtyDisplay] = useState('1');
  const [description, setDescription] = useState('');

  const [poLineModalOpen, setPoLineModalOpen] = useState(false);
  const [openPoLines, setOpenPoLines] = useState([]);
  const [loadingPoLines, setLoadingPoLines] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [error, setError] = useState(null);

  const customSelectStyles = useMemo(() => getCustomSelectStyles(isDark), [isDark]);

  useEffect(() => {
    if (lineData) {
      const pId = lineData.m_product_id ? Number(lineData.m_product_id) : 0;
      const lineUomPrec = Number(lineData.uom_precision ?? 0);
      const q = Number(lineData.qtyentered ?? lineData.movementqty ?? 1);

      setProductId(pId ? String(pId) : '');
      setLocatorId(lineData.m_locator_id ? String(lineData.m_locator_id) : '');
      setUomId(lineData.c_uom_id || 0);
      setUomName(lineData.uom_name || '');
      setUomPrecision(lineUomPrec);
      setOrderLineId(lineData.c_orderline_id || null);
      setPoDocNo(lineData.po_documentno || '');
      setQty(q);
      setQtyDisplay(formatNumberWithPrecision(q, lineUomPrec));
      setDescription(lineData.description || '');
      if (pId) {
        const label = lineData.product_code
          ? `${lineData.product_code} — ${lineData.product_name}`
          : lineData.product_name;
        setSelectedProduct({ value: pId, label });
      }
    } else {
      setUomPrecision(0);
      setQty(1);
      setQtyDisplay('1');
      if (locators.length > 0 && !locatorId) {
        setLocatorId(String(locators[0].value || locators[0].id || ''));
      }
    }
  }, [lineData, locators]);

  useEffect(() => {
    if (isEdit || !productQuery.trim()) return;
    setSearchingProducts(true);
    const t = setTimeout(async () => {
      try {
        const res = await orderApi.getProducts({
          search: productQuery.trim(),
          client_id: clientId || undefined,
        });
        const list = res?.data || [];
        setProductResults(
          list.map((p) => ({
            value: Number(p.id),
            label: p.value ? `${p.value} — ${p.name}` : p.name,
            uom_id: p.c_uom_id || 0,
            uom_name: p.uom_symbol || p.uom_name || '',
            uom_precision: Number(p.uom_precision ?? 0),
          }))
        );
      } catch {
        // ignore search error
      } finally {
        setSearchingProducts(false);
      }
    }, 280);
    return () => clearTimeout(t);
  }, [productQuery, clientId, isEdit]);

  const handleOpenPoLines = async () => {
    if (!orderId) return;
    setPoLineModalOpen(true);
    setLoadingPoLines(true);
    try {
      const res = await receiptApi.getOpenPOLines(orderId);
      setOpenPoLines(res?.data || []);
    } catch {
      setOpenPoLines([]);
    } finally {
      setLoadingPoLines(false);
    }
  };

  const handlePickPoLine = (pl) => {
    const linePrec = Number(pl.uom_precision ?? 0);
    const nextQty = Number(pl.qty_remaining > 0 ? pl.qty_remaining : pl.qtyordered || 1);

    setOrderLineId(pl.c_orderline_id);
    setPoDocNo(pl.po_documentno || `PO Line #${pl.line}`);
    setMaxRemainingQty(pl.qty_remaining);
    setProductId(String(pl.m_product_id));
    setSelectedProduct({
      value: Number(pl.m_product_id),
      label: pl.product_code ? `${pl.product_code} — ${pl.product_name}` : pl.product_name,
    });
    setUomId(pl.c_uom_id || 0);
    setUomName(pl.uom_name || '');
    setUomPrecision(linePrec);
    setQty(nextQty);
    setQtyDisplay(formatNumberWithPrecision(nextQty, linePrec));
    if (pl.description) setDescription(pl.description);
    setPoLineModalOpen(false);
  };

  const handleQtyBlur = () => {
    if (qty >= 0 && qtyDisplay !== '') {
      setQtyDisplay(formatNumberWithPrecision(qty, uomPrecision));
    }
  };

  const locatorOptions = useMemo(
    () =>
      locators.map((l) => ({
        value: String(l.value ?? l.id),
        label: l.label || l.text,
      })),
    [locators]
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    const numQty = Number(qty) || parseFormattedNumber(qtyDisplay);
    if (!productId || Number(productId) <= 0) {
      setError('Please select a Product Item.');
      return;
    }
    if (!numQty || numQty <= 0) {
      setError('Quantity received must be greater than zero.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        m_product_id: Number(productId),
        c_uom_id: Number(uomId) || 0,
        m_locator_id: Number(locatorId) || 0,
        c_orderline_id: orderLineId ? Number(orderLineId) : null,
        qtyentered: numQty,
        description: description.trim(),
      };
      if (isEdit && lineData?.id) {
        await receiptApi.updateReceiptLine(receiptId, lineData.id, payload);
        onSuccess?.('updated');
      } else {
        await receiptApi.createReceiptLine(receiptId, payload);
        onSuccess?.('created');
      }
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.response?.data?.error ||
          'Failed to save receipt line.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!lineData?.id) return;
    setDeleting(true);
    try {
      await receiptApi.deleteReceiptLine(receiptId, lineData.id);
      setShowDeleteModal(false);
      onSuccess?.('deleted');
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.response?.data?.error ||
          'Failed to delete receipt line.'
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className={`rounded-2xl border p-5 sm:p-6 space-y-5 ${
        isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
      }`}
    >
      {/* Top Form Header (matching OrderLineForm.jsx) */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            className={`p-2 rounded-xl border transition cursor-pointer ${
              isDark
                ? 'border-slate-800 bg-slate-950/60 text-slate-300 hover:bg-slate-800'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
            title="Back to Receipt Lines"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h3 className={`text-sm font-mono font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
              {isEdit ? `Edit Receipt Line #${lineData?.line || ''}` : 'Add Material Receipt Line'}
            </h3>
            <p className="text-[11px] font-mono text-slate-400">
              Specify product, target warehouse locator, and quantity received
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!isEdit && Number(orderId) > 0 && (
            <button
              type="button"
              onClick={handleOpenPoLines}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-mono font-bold transition cursor-pointer ${
                isDark
                  ? 'border-cyan-500/30 bg-cyan-500/10 text-cyan-400 hover:bg-cyan-500/20'
                  : 'border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
              }`}
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              <span>{poDocNo ? `PO: ${poDocNo}` : 'Pick from PO Line'}</span>
            </button>
          )}
          {isEdit && lineData?.id && (
            <button
              type="button"
              onClick={() => setShowDeleteModal(true)}
              className="p-2 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 cursor-pointer"
              title="Delete Line"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs font-mono flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Product Item (Locked in Edit Mode, matching OrderLineForm.jsx) */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-mono font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <span>Product Item</span>
                <span className="text-rose-500">*</span>
                {isEdit && (
                  <span className="text-[10px] font-normal normal-case text-slate-500 tracking-normal flex items-center gap-1">
                    <Lock className="w-2.5 h-2.5" />
                    (Locked in edit mode)
                  </span>
                )}
              </label>
              {uomName && (
                <span className="text-[10px] font-mono text-cyan-400">
                  UOM: <strong>{uomName}</strong>
                </span>
              )}
            </div>

            {isEdit ? (
              <div className="relative">
                <input
                  type="text"
                  readOnly
                  value={selectedProduct ? selectedProduct.label || '' : ''}
                  placeholder="Product item is locked in edit mode"
                  className={`w-full h-[38px] px-3.5 pr-10 text-xs font-mono border rounded-xl transition-colors cursor-not-allowed select-none ${
                    isDark
                      ? 'bg-slate-950/60 border-slate-800 text-slate-200 placeholder:text-slate-600'
                      : 'bg-slate-50 border-slate-200 text-slate-800 placeholder:text-slate-400'
                  }`}
                />
                <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center text-slate-500 pointer-events-none">
                  <Lock className="w-3.5 h-3.5" />
                </div>
              </div>
            ) : (
              <Select
                value={selectedProduct}
                options={productResults}
                onInputChange={(val, action) => {
                  if (action.action === 'input-change') setProductQuery(val);
                }}
                onChange={(opt) => {
                  setSelectedProduct(opt);
                  setProductId(opt ? String(opt.value) : '');
                  if (opt) {
                    const prec = Number(opt.uom_precision ?? 0);
                    setUomPrecision(prec);
                    if (opt.uom_id) setUomId(opt.uom_id);
                    if (opt.uom_name) setUomName(opt.uom_name);
                    setQtyDisplay(formatNumberWithPrecision(qty || 1, prec));
                  } else {
                    setUomPrecision(0);
                    setUomId(0);
                    setUomName('');
                  }
                }}
                isLoading={searchingProducts}
                isSearchable
                styles={customSelectStyles}
                placeholder="Type code or name to search product..."
                menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                menuPosition="fixed"
              />
            )}

            {orderLineId && (
              <p className="mt-1 text-[11px] font-mono text-cyan-400 flex items-center gap-1">
                <FileText className="w-3 h-3" />
                Linked to PO Line #{orderLineId}
                {maxRemainingQty !== null
                  ? ` (Open Qty: ${formatNumberWithPrecision(maxRemainingQty, uomPrecision)})`
                  : ''}
              </p>
            )}
          </div>

          {/* Locator Select */}
          <div>
            <label className="block text-xs font-mono font-bold uppercase tracking-wider text-slate-400 mb-1.5">
              Warehouse Locator <span className="text-rose-500">*</span>
            </label>
            <Select
              value={locatorOptions.find((l) => l.value === String(locatorId)) || locatorOptions[0] || null}
              options={locatorOptions}
              onChange={(opt) => setLocatorId(opt?.value || '')}
              isSearchable
              styles={customSelectStyles}
              placeholder="Select Warehouse Locator..."
              menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
              menuPosition="fixed"
            />
          </div>

          {/* Quantity Received (with Thousand Separator & UOM Precision, matching OrderLineForm.jsx) */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-mono font-bold uppercase tracking-wider text-slate-400">
                Quantity Received <span className="text-rose-500">*</span>
              </label>
              <span className="text-[10px] font-mono text-slate-400">
                ({uomPrecision} dec)
              </span>
            </div>
            <div className="relative">
              <input
                type="text"
                inputMode="decimal"
                required
                value={qtyDisplay}
                onChange={(e) => {
                  const formatted = formatInputLive(e.target.value, uomPrecision);
                  setQtyDisplay(formatted);
                  setQty(parseFormattedNumber(formatted));
                }}
                onBlur={handleQtyBlur}
                placeholder="0"
                className={`w-full h-[38px] pl-3.5 ${
                  uomName ? 'pr-14' : 'pr-3.5'
                } text-xs font-mono font-bold text-right rounded-xl border outline-none transition ${
                  isDark
                    ? 'bg-slate-950/70 border-slate-800 text-slate-200 focus:border-cyan-500'
                    : 'bg-white border-slate-200 text-slate-800 focus:border-indigo-500'
                }`}
              />
              {uomName && (
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-mono font-bold text-cyan-400 uppercase pointer-events-none">
                  {uomName}
                </span>
              )}
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-mono font-bold uppercase tracking-wider text-slate-400 mb-1.5">
              Line Description
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional lot / inspection note..."
              className={`w-full h-[38px] px-3.5 rounded-xl border text-xs font-mono outline-none ${
                isDark
                  ? 'bg-slate-950/70 border-slate-800 text-slate-200 focus:border-cyan-500'
                  : 'bg-white border-slate-200 text-slate-800 focus:border-indigo-500'
              }`}
            />
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className={`px-4 py-2 rounded-xl border text-xs font-mono font-semibold cursor-pointer ${
              isDark
                ? 'border-slate-800 text-slate-300 hover:bg-slate-800'
                : 'border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-mono font-bold bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white shadow-md shadow-indigo-500/20 cursor-pointer disabled:opacity-50"
          >
            {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
            <span>{isEdit ? 'Update Line' : 'Save Line'}</span>
          </button>
        </div>
      </form>

      {/* Open PO Lines Picker Modal */}
      {poLineModalOpen &&
        createPortal(
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm font-mono">
            <div
              className={`w-full max-w-3xl max-h-[85vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden ${
                isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
              }`}
            >
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Package className="w-4 h-4 text-cyan-400" />
                  <h4 className="text-xs font-bold">Select Line from Linked Purchase Order</h4>
                </div>
                <button type="button" onClick={() => setPoLineModalOpen(false)} className="p-1 text-slate-400 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="overflow-y-auto p-4 flex-1">
                {loadingPoLines ? (
                  <div className="py-10 text-center text-slate-400 text-xs">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-cyan-400" />
                    Loading Purchase Order lines...
                  </div>
                ) : openPoLines.length === 0 ? (
                  <p className="py-10 text-center text-xs text-slate-400">No open lines found on this Purchase Order.</p>
                ) : (
                  <table className="w-full text-xs">
                    <thead className="text-[10px] uppercase text-slate-400 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="text-left py-2 px-3">Line</th>
                        <th className="text-left py-2 px-3">Product</th>
                        <th className="text-right py-2 px-3">Ordered</th>
                        <th className="text-right py-2 px-3">Delivered</th>
                        <th className="text-right py-2 px-3">Remaining</th>
                        <th className="text-right py-2 px-3">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {openPoLines.map((pl) => {
                        const prec = Number(pl.uom_precision ?? 0);
                        return (
                          <tr key={pl.c_orderline_id}>
                            <td className="py-2.5 px-3">#{pl.line}</td>
                            <td className="py-2.5 px-3">
                              <div className="font-bold">{pl.product_name}</div>
                              <div className="text-[10px] text-slate-400">{pl.product_code}</div>
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              {formatNumberWithPrecision(pl.qtyordered, prec)} {pl.uom_name}
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              {formatNumberWithPrecision(pl.qtydelivered, prec)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-bold text-emerald-500">
                              {formatNumberWithPrecision(pl.qty_remaining, prec)}
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <button
                                type="button"
                                onClick={() => handlePickPoLine(pl)}
                                className="px-3 py-1 rounded-lg text-[11px] font-bold bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 hover:bg-cyan-500/25 cursor-pointer"
                              >
                                Select
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      <ConfirmDeleteModal
        isOpen={showDeleteModal}
        onClose={() => !deleting && setShowDeleteModal(false)}
        onConfirm={handleConfirmDelete}
        title="Delete Receipt Line?"
        message={`Remove line #${lineData?.line} (${lineData?.product_name || 'Item'}) from this receipt?`}
        loading={deleting}
      />
    </div>
  );
}
