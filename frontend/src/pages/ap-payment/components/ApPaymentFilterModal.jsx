import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Select from 'react-select';
import { getCustomSelectStyles } from '../../../components/ui/selectStyles';
import CustomDatePicker from '../../../components/ui/CustomDatePicker';
import {
  X,
  SlidersHorizontal,
  RotateCcw,
  Check,
  Briefcase,
  Building2,
  Landmark,
  Tag,
  Calendar,
} from 'lucide-react';

const STATUS_OPTIONS = [
  { value: 'all', label: 'All Statuses' },
  { value: 'DR,CO', label: 'Draft & Completed (Default)' },
  { value: 'DR', label: 'Draft (DR)' },
  { value: 'IP', label: 'In Progress (IP)' },
  { value: 'CO', label: 'Completed (CO)' },
  { value: 'CL', label: 'Closed (CL)' },
  { value: 'VO', label: 'Voided (VO)' },
  { value: 'RE', label: 'Reversed (RE)' },
];

export default function ApPaymentFilterModal({
  isOpen,
  onClose,
  filters,
  onApply,
  onReset,
  options,
  isDark,
}) {
  const [localFilters, setLocalFilters] = useState(filters);

  useEffect(() => {
    if (isOpen) {
      setLocalFilters(filters);
    }
  }, [isOpen, filters]);

  if (!isOpen) return null;

  const customSelectStyles = getCustomSelectStyles(isDark);

  const vendorOptions = [
    { value: '', label: 'All Vendors' },
    ...(options?.vendors || []).map((v) => ({ value: String(v.id), label: v.text })),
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
    <div className="fixed inset-0 z-[100] w-screen h-screen flex items-center justify-center p-3 sm:p-5 md:p-6 bg-black/70 backdrop-blur-sm">
      <div
        className={`w-full max-w-3xl max-h-[92vh] rounded-2xl sm:rounded-3xl border shadow-2xl flex flex-col overflow-hidden transition-all ${
          isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-800'
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between px-6 py-4 border-b ${
            isDark ? 'border-slate-800' : 'border-slate-100'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                isDark ? 'bg-cyan-500/15 text-cyan-400' : 'bg-cyan-50 text-cyan-600'
              }`}
            >
              <SlidersHorizontal className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold">Filter AP Payments</h3>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Narrow down payment records by status, vendor, organization, bank account, or date
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-2 rounded-xl transition-colors cursor-pointer ${
              isDark ? 'hover:bg-slate-800 text-slate-400' : 'hover:bg-slate-100 text-slate-500'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 2-Column Body (Left & Right) */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
            {/* LEFT COLUMN: Vendor, Organization, Bank Account */}
            <div className="space-y-4">
              <div>
                <label className="text-[11px] font-mono uppercase font-semibold text-slate-500 dark:text-slate-400 mb-1.5 flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5 text-blue-500" />
                  <span>Vendor / Business Partner</span>
                </label>
                <Select
                  styles={customSelectStyles}
                  menuPortalTarget={document.body}
                  isClearable
                  options={vendorOptions}
                  value={vendorOptions.find((o) => o.value === String(localFilters.vendor_id || '')) || vendorOptions[0]}
                  onChange={(opt) => setLocalFilters((prev) => ({ ...prev, vendor_id: opt?.value || '' }))}
                />
              </div>

              <div>
                <label className="text-[11px] font-mono uppercase font-semibold text-slate-500 dark:text-slate-400 mb-1.5 flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Organization</span>
                </label>
                <Select
                  styles={customSelectStyles}
                  menuPortalTarget={document.body}
                  isClearable
                  options={orgOptions}
                  value={orgOptions.find((o) => o.value === String(localFilters.org_id || '')) || orgOptions[0]}
                  onChange={(opt) => setLocalFilters((prev) => ({ ...prev, org_id: opt?.value || '' }))}
                />
              </div>

              <div>
                <label className="text-[11px] font-mono uppercase font-semibold text-slate-500 dark:text-slate-400 mb-1.5 flex items-center gap-1.5">
                  <Landmark className="w-3.5 h-3.5 text-cyan-500" />
                  <span>Bank Account</span>
                </label>
                <Select
                  styles={customSelectStyles}
                  menuPortalTarget={document.body}
                  isClearable
                  options={bankOptions}
                  value={bankOptions.find((o) => o.value === String(localFilters.bank_account_id || '')) || bankOptions[0]}
                  onChange={(opt) => setLocalFilters((prev) => ({ ...prev, bank_account_id: opt?.value || '' }))}
                />
              </div>
            </div>

            {/* RIGHT COLUMN: Document Status, Date From, Date To */}
            <div className="space-y-4">
              <div>
                <label className="text-[11px] font-mono uppercase font-semibold text-slate-500 dark:text-slate-400 mb-1.5 flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Document Status</span>
                </label>
                <Select
                  styles={customSelectStyles}
                  menuPortalTarget={document.body}
                  options={STATUS_OPTIONS}
                  value={STATUS_OPTIONS.find((o) => o.value === (localFilters.status || 'all')) || STATUS_OPTIONS[0]}
                  onChange={(opt) => setLocalFilters((prev) => ({ ...prev, status: opt?.value || 'all' }))}
                />
              </div>

              <div>
                <label className="text-[11px] font-mono uppercase font-semibold text-slate-500 dark:text-slate-400 mb-1.5 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-amber-500" />
                  <span>Payment Date From</span>
                </label>
                <CustomDatePicker
                  value={localFilters.date_start || ''}
                  onChange={(val) => setLocalFilters((prev) => ({ ...prev, date_start: val }))}
                  isDark={isDark}
                  placeholder="Start date"
                />
              </div>

              <div>
                <label className="text-[11px] font-mono uppercase font-semibold text-slate-500 dark:text-slate-400 mb-1.5 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-amber-500" />
                  <span>Payment Date To</span>
                </label>
                <CustomDatePicker
                  value={localFilters.date_end || ''}
                  onChange={(val) => setLocalFilters((prev) => ({ ...prev, date_end: val }))}
                  isDark={isDark}
                  placeholder="End date"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div
          className={`flex items-center justify-between px-6 py-4 border-t ${
            isDark ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-slate-50/70'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              onReset();
              onClose();
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
              isDark
                ? 'text-slate-300 hover:bg-slate-800 border border-slate-700'
                : 'text-slate-600 hover:bg-slate-200/70 border border-slate-200 bg-white'
            }`}
          >
            <RotateCcw className="w-4 h-4" />
            Reset
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-200/60'
              }`}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onApply(localFilters);
                onClose();
              }}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 shadow-sm transition-all cursor-pointer"
            >
              <Check className="w-4 h-4" />
              Apply Filters
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
