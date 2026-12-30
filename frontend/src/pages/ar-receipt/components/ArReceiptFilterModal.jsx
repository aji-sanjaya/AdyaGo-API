import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import Select from 'react-select';
import { getCustomSelectStyles } from '../../../components/ui/selectStyles';
import CustomDatePicker from '../../../components/ui/CustomDatePicker';
import { X, SlidersHorizontal, RotateCcw } from 'lucide-react';

const STATUS_OPTIONS = [
  { value: 'all', label: 'All Statuses' },
  { value: 'DR', label: 'Draft' },
  { value: 'IP', label: 'In Progress' },
  { value: 'CO', label: 'Completed' },
  { value: 'CL', label: 'Closed' },
  { value: 'VO', label: 'Voided' },
  { value: 'RE', label: 'Reversed' },
];

export default function ArReceiptFilterModal({
  isOpen,
  onClose,
  filters,
  onApply,
  onReset,
  options,
  isDark,
}) {
  const [local, setLocal] = useState(filters);

  const customSelectStyles = useMemo(() => {
    const base = getCustomSelectStyles(isDark);
    return {
      ...base,
      menuPortal: (provided) => ({ ...provided, zIndex: 999999 }),
    };
  }, [isDark]);

  useEffect(() => {
    if (isOpen) setLocal(filters);
  }, [isOpen, filters]);

  if (!isOpen) return null;

  const customerOptions = [
    { value: '', label: 'All Customers' },
    ...(options?.customers || []).map((c) => ({ value: String(c.id), label: c.text })),
  ];

  const orgOptions = [
    { value: '', label: 'All Organizations' },
    ...(options?.organizations || []).map((o) => ({ value: String(o.id), label: o.text })),
  ];

  const bankOptions = [
    { value: '', label: 'All Bank Accounts' },
    ...(options?.company_bank_accounts || []).map((b) => ({ value: String(b.id), label: b.text })),
  ];

  return createPortal(
    <div
      className="fixed inset-0 z-[100] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden font-mono ${
          isDark ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div
          className={`px-5 py-3.5 border-b flex items-center justify-between ${
            isDark ? 'border-slate-800' : 'border-slate-100'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/10 text-cyan-400 flex items-center justify-center">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs font-bold">Filter AR Receipts</h3>
              <p className="text-[10px] text-slate-400">Refine results by status, customer, bank account, or date range</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-200 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Status</label>
            <Select
              styles={customSelectStyles}
              menuPortalTarget={document.body}
              menuPosition="fixed"
              options={STATUS_OPTIONS}
              value={STATUS_OPTIONS.find((o) => o.value === (local.status || 'all')) || STATUS_OPTIONS[0]}
              onChange={(opt) => setLocal((p) => ({ ...p, status: opt?.value || 'all' }))}
              isSearchable={false}
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Customer</label>
            <Select
              styles={customSelectStyles}
              menuPortalTarget={document.body}
              menuPosition="fixed"
              options={customerOptions}
              value={customerOptions.find((o) => o.value === String(local.customer_id || '')) || customerOptions[0]}
              onChange={(opt) => setLocal((p) => ({ ...p, customer_id: opt?.value || '' }))}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Organization</label>
              <Select
                styles={customSelectStyles}
                menuPortalTarget={document.body}
                menuPosition="fixed"
                options={orgOptions}
                value={orgOptions.find((o) => o.value === String(local.org_id || '')) || orgOptions[0]}
                onChange={(opt) => setLocal((p) => ({ ...p, org_id: opt?.value || '' }))}
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Bank Account</label>
              <Select
                styles={customSelectStyles}
                menuPortalTarget={document.body}
                menuPosition="fixed"
                options={bankOptions}
                value={bankOptions.find((o) => o.value === String(local.bank_account_id || '')) || bankOptions[0]}
                onChange={(opt) => setLocal((p) => ({ ...p, bank_account_id: opt?.value || '' }))}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Date From</label>
              <CustomDatePicker
                value={local.date_start || ''}
                onChange={(val) => setLocal((p) => ({ ...p, date_start: val }))}
                isDark={isDark}
                placeholder="Start date"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Date To</label>
              <CustomDatePicker
                value={local.date_end || ''}
                onChange={(val) => setLocal((p) => ({ ...p, date_end: val }))}
                isDark={isDark}
                placeholder="End date"
              />
            </div>
          </div>
        </div>

        <div
          className={`px-5 py-3.5 border-t flex items-center justify-between gap-2 ${
            isDark ? 'border-slate-800 bg-slate-950/50' : 'border-slate-100 bg-slate-50/70'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              onReset();
              onClose();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onApply(local);
                onClose();
              }}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 text-white text-xs font-bold cursor-pointer"
            >
              Apply Filters
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
