import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import Select from 'react-select';
import { X, SlidersHorizontal, RotateCcw, AlertTriangle } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { getCustomSelectStyles } from '../../components/ui/selectStyles';
import CustomDatePicker from '../../components/ui/CustomDatePicker';

function getLatestEndDateStr(startStr) {
  if (!startStr) return '';
  const [y, m, d] = startStr.split('-').map(Number);
  if (!y || !m || !d) return '';
  let nextMonth = m + 1;
  let nextYear = y;
  if (nextMonth > 12) {
    nextMonth = 1;
    nextYear += 1;
  }
  const lastDayOfNext = new Date(nextYear, nextMonth, 0).getDate();
  const clampedDay = Math.min(d, lastDayOfNext);
  const dt = new Date(nextYear, nextMonth - 1, clampedDay);
  dt.setDate(dt.getDate() - 1);
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export default function CustomerRecapShipmentFilterModal({
  isOpen,
  onClose,
  filters,
  onApply,
  onReset,
  options,
}) {
  const { isDark } = useTheme();
  const [local, setLocal] = useState(filters);

  useEffect(() => {
    if (isOpen) setLocal(filters);
  }, [isOpen, filters]);

  const customSelectStyles = useMemo(() => {
    const base = getCustomSelectStyles(isDark);
    return {
      ...base,
      menuPortal: (provided) => ({ ...provided, zIndex: 999999 }),
    };
  }, [isDark]);

  const warehouseOptions = useMemo(
    () => (options?.warehouses || []).map((w) => ({ value: String(w.id), label: w.label })),
    [options]
  );

  const customerOptions = useMemo(
    () => (options?.customers || []).map((c) => ({ value: String(c.id), label: c.label })),
    [options]
  );

  const statusOptions = useMemo(
    () => [
      { value: 'all', label: 'All Statuses' },
      ...(options?.doc_statuses || []).map((s) => ({ value: s.id, label: s.label })),
    ],
    [options]
  );

  const validationError = useMemo(() => {
    if (!local.m_warehouse_id) return 'Warehouse is required (select 1 warehouse).';
    if (!local.start_date || !local.end_date) return 'Start Date and End Date are required.';
    if (local.end_date < local.start_date) return 'End Date cannot be earlier than Start Date.';
    const maxEnd = getLatestEndDateStr(local.start_date);
    if (maxEnd && local.end_date > maxEnd) {
      return `Maximum date range is 1 month (latest allowed End Date: ${maxEnd}).`;
    }
    return '';
  }, [local.m_warehouse_id, local.start_date, local.end_date]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (validationError) return;
    onApply(local);
    onClose();
  };

  const inputClass = `w-full px-3.5 py-2.5 rounded-xl border text-xs font-mono outline-none transition ${
    isDark
      ? 'bg-slate-950 border-slate-800 text-slate-200 focus:border-cyan-500/70'
      : 'bg-slate-50 border-slate-200 text-slate-800 focus:border-blue-500'
  }`;

  const labelClass = `block text-[11px] font-mono font-bold uppercase tracking-wider mb-1.5 ${
    isDark ? 'text-slate-400' : 'text-slate-500'
  }`;

  const selectedCustomerValues = useMemo(() => {
    const ids = new Set((local.c_bpartner_ids || []).map(String));
    return customerOptions.filter((opt) => ids.has(opt.value));
  }, [local.c_bpartner_ids, customerOptions]);

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.18 }}
            className={`relative w-full max-w-2xl rounded-3xl border shadow-2xl overflow-hidden ${
              isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
            }`}
          >
            {/* Header */}
            <div
              className={`px-6 py-4 border-b flex items-center justify-between ${
                isDark ? 'border-slate-800 bg-slate-950/40' : 'border-slate-100 bg-slate-50/70'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white flex items-center justify-center shadow-sm">
                  <SlidersHorizontal className="w-4 h-4" />
                </div>
                <div>
                  <h2 className={`text-sm font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    Filter Customer Recap Shipment
                  </h2>
                  <p className="text-[11px] font-mono text-slate-400">
                    Select 1 warehouse, movement date range (max 1 month), customers &amp; document criteria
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

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {/* Warehouse & Document Status */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>
                    Warehouse <span className="text-rose-500">*</span>
                  </label>
                  <Select
                    styles={customSelectStyles}
                    menuPortalTarget={document.body}
                    menuPosition="fixed"
                    options={warehouseOptions}
                    value={warehouseOptions.find((o) => o.value === String(local.m_warehouse_id || '')) || null}
                    onChange={(opt) => setLocal((p) => ({ ...p, m_warehouse_id: opt?.value || '' }))}
                    placeholder="Select warehouse..."
                  />
                </div>
                <div>
                  <label className={labelClass}>Document Status</label>
                  <Select
                    styles={customSelectStyles}
                    menuPortalTarget={document.body}
                    menuPosition="fixed"
                    options={statusOptions}
                    value={statusOptions.find((o) => o.value === (local.docstatus || 'CO')) || statusOptions[0]}
                    onChange={(opt) => setLocal((p) => ({ ...p, docstatus: opt?.value || 'all' }))}
                    isSearchable={false}
                  />
                </div>
              </div>

              {/* Date Range */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>
                    Start Date (Movement) <span className="text-rose-500">*</span>
                  </label>
                  <CustomDatePicker
                    value={local.start_date || ''}
                    onChange={(val) => setLocal((p) => ({ ...p, start_date: val }))}
                    placeholder="Select start date"
                    isDark={isDark}
                  />
                </div>
                <div>
                  <label className={labelClass}>
                    End Date (Movement) <span className="text-rose-500">*</span>
                  </label>
                  <CustomDatePicker
                    value={local.end_date || ''}
                    onChange={(val) => setLocal((p) => ({ ...p, end_date: val }))}
                    placeholder="Select end date"
                    isDark={isDark}
                  />
                </div>
              </div>

              {validationError && (
                <div className="px-3.5 py-2.5 rounded-xl border bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs font-mono flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{validationError}</span>
                </div>
              )}

              {/* Customers Multi-select */}
              <div>
                <label className={labelClass}>Customers (Optional, Multi-Select)</label>
                <Select
                  isMulti
                  styles={customSelectStyles}
                  menuPortalTarget={document.body}
                  menuPosition="fixed"
                  options={customerOptions}
                  value={selectedCustomerValues}
                  onChange={(opts) =>
                    setLocal((p) => ({
                      ...p,
                      c_bpartner_ids: (opts || []).map((o) => o.value),
                    }))
                  }
                  placeholder="All Customers..."
                />
              </div>

              {/* SO Number, DO Reference, Locator Key */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className={labelClass}>SO Number</label>
                  <input
                    type="text"
                    value={local.so_number || ''}
                    onChange={(e) => setLocal((p) => ({ ...p, so_number: e.target.value }))}
                    placeholder="e.g. SO-2026..."
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>DO Reference</label>
                  <input
                    type="text"
                    value={local.doreference || ''}
                    onChange={(e) => setLocal((p) => ({ ...p, doreference: e.target.value }))}
                    placeholder="e.g. DO-2026..."
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Locator Key</label>
                  <input
                    type="text"
                    value={local.locator_value || ''}
                    onChange={(e) => setLocal((p) => ({ ...p, locator_value: e.target.value }))}
                    placeholder="e.g. FG-01"
                    className={inputClass}
                  />
                </div>
              </div>

              {/* Footer Actions */}
              <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    onReset();
                    onClose();
                  }}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-mono font-semibold border transition cursor-pointer ${
                    isDark
                      ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className={`px-4 py-2 rounded-xl text-xs font-mono font-semibold transition cursor-pointer ${
                      isDark ? 'text-slate-400 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={Boolean(validationError)}
                    className="px-5 py-2 rounded-xl text-xs font-mono font-bold text-white bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-700 hover:to-cyan-600 shadow-md shadow-blue-500/20 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Apply Filters
                  </button>
                </div>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
