import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import Select from 'react-select';
import { X, SlidersHorizontal, RotateCcw, AlertTriangle } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { getCustomSelectStyles } from '../../components/ui/selectStyles';
import CustomDatePicker from '../../components/ui/CustomDatePicker';

const MAX_WORKING_DAYS = 30;

export function countWorkingDays(startStr, endStr) {
  if (!startStr || !endStr) return 0;
  const start = new Date(`${startStr}T00:00:00`);
  const end = new Date(`${endStr}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) return 0;
  let count = 0;
  const cursor = new Date(start);
  while (cursor <= end) {
    const day = cursor.getDay();
    if (day !== 0 && day !== 6) count++;
    cursor.setDate(cursor.getDate() + 1);
  }
  return count;
}

export default function DeliveryOutstandingFilterModal({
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

  const customerOptions = useMemo(
    () => [
      { value: '', label: 'All Customers' },
      ...(options?.customers || []).map((c) => ({
        value: String(c.id),
        label: c.label,
      })),
    ],
    [options]
  );

  const maxDays = options?.max_working_days || MAX_WORKING_DAYS;
  const workingDays = useMemo(
    () => countWorkingDays(local.start_date, local.end_date),
    [local.start_date, local.end_date]
  );

  const dateInvalid = useMemo(() => {
    if (!local.start_date || !local.end_date) return 'Start Date and End Date are required.';
    if (local.start_date > local.end_date) return 'Start Date cannot be greater than End Date.';
    if (workingDays > maxDays) {
      return `Maximum date range is ${maxDays} working days (excluding Saturday & Sunday). Currently selected: ${workingDays} working days.`;
    }
    return '';
  }, [local.start_date, local.end_date, workingDays, maxDays]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (dateInvalid) return;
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
            className={`relative w-full max-w-xl rounded-3xl border shadow-2xl overflow-hidden ${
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
                    Filter Delivery Outstanding
                  </h2>
                  <p className="text-[11px] font-mono text-slate-400">
                    Filter by promised date range (max {maxDays} working days), customer, PO &amp; DO reference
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
              {/* Date Range */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>Start Date (Promised)</label>
                  <CustomDatePicker
                    value={local.start_date || ''}
                    onChange={(val) => setLocal((p) => ({ ...p, start_date: val }))}
                    placeholder="Select start date"
                    isDark={isDark}
                  />
                </div>
                <div>
                  <label className={labelClass}>End Date (Promised)</label>
                  <CustomDatePicker
                    value={local.end_date || ''}
                    onChange={(val) => setLocal((p) => ({ ...p, end_date: val }))}
                    placeholder="Select end date"
                    isDark={isDark}
                  />
                </div>
              </div>

              {/* Working Days Indicator */}
              <div
                className={`px-3.5 py-2.5 rounded-xl border text-xs font-mono flex items-center justify-between ${
                  dateInvalid
                    ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400'
                    : isDark
                      ? 'bg-slate-950/70 border-slate-800 text-slate-300'
                      : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                <span className="flex items-center gap-2">
                  {dateInvalid && <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
                  <span>{dateInvalid || 'Working days in selected range (Mon–Fri)'}</span>
                </span>
                {!dateInvalid && (
                  <span className="font-bold text-cyan-600 dark:text-cyan-400">
                    {workingDays} / {maxDays} days
                  </span>
                )}
              </div>

              {/* Customer */}
              <div>
                <label className={labelClass}>Customer</label>
                <Select
                  styles={customSelectStyles}
                  menuPortalTarget={document.body}
                  menuPosition="fixed"
                  options={customerOptions}
                  value={customerOptions.find((o) => o.value === String(local.c_bpartner_id || '')) || customerOptions[0]}
                  onChange={(opt) => setLocal((p) => ({ ...p, c_bpartner_id: opt?.value || '' }))}
                  isClearable
                  placeholder="All Customers"
                />
              </div>

              {/* PO & DO Reference */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>PO Reference</label>
                  <input
                    type="text"
                    value={local.poreference || ''}
                    onChange={(e) => setLocal((p) => ({ ...p, poreference: e.target.value }))}
                    placeholder="e.g. PO-2026-001"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>DO Reference</label>
                  <input
                    type="text"
                    value={local.doreference || ''}
                    onChange={(e) => setLocal((p) => ({ ...p, doreference: e.target.value }))}
                    placeholder="e.g. DO-2026-001"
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
                    disabled={Boolean(dateInvalid)}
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
