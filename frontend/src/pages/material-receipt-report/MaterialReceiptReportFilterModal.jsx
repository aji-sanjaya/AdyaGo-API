import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Select from 'react-select';
import { getCustomSelectStyles } from '../../components/ui/selectStyles';
import CustomDatePicker from '../../components/ui/CustomDatePicker';
import {
  X,
  SlidersHorizontal,
  RotateCcw,
  Check,
  Warehouse,
  Briefcase,
  User,
  Tag,
  Calendar,
} from 'lucide-react';

const RECEIPT_STATUS_OPTIONS = [
  { value: 'all', label: 'All Receipt Statuses' },
  { value: 'DR', label: 'Draft (DR)' },
  { value: 'IP', label: 'In Progress (IP)' },
  { value: 'CO', label: 'Completed (CO)' },
  { value: 'CL', label: 'Closed (CL)' },
  { value: 'VO', label: 'Voided (VO)' },
];

export default function MaterialReceiptReportFilterModal({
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
    if (isOpen) setLocalFilters(filters);
  }, [isOpen, filters]);

  if (!isOpen) return null;

  const customSelectStyles = getCustomSelectStyles(isDark);

  const vendorOptions = [
    { value: '', label: 'All Vendors' },
    ...(options?.vendors || []).map((v) => ({ value: String(v.id), label: v.text })),
  ];
  const whOptions = [
    { value: '', label: 'All Warehouses' },
    ...(options?.warehouses || []).map((w) => ({ value: String(w.id), label: w.text })),
  ];
  const creatorOptions = [
    { value: '', label: 'All Creators' },
    ...(options?.creators || []).map((u) => ({ value: String(u.id), label: u.text })),
  ];

  return createPortal(
    <div
      className="fixed inset-0 top-0 left-0 z-[100] w-screen h-screen flex items-center justify-center p-3 sm:p-5 md:p-6 bg-black/70 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-3xl max-h-[92vh] rounded-2xl sm:rounded-3xl border shadow-2xl flex flex-col overflow-hidden ${
          isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-800'
        }`}
      >
        <div className={`flex items-center justify-between px-6 py-4 border-b ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${isDark ? 'bg-cyan-500/15 text-cyan-400' : 'bg-cyan-50 text-cyan-600'}`}>
              <SlidersHorizontal className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold">Filter Material Receipt Report</h3>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Filter material receipts by status, vendor, warehouse, creator, or movement date range
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-2 rounded-xl transition-colors cursor-pointer ${isDark ? 'hover:bg-slate-800 text-slate-400' : 'hover:bg-slate-100 text-slate-500'}`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto flex-1">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
            <div className="space-y-4">
              <div>
                <label className="text-[11px] font-mono uppercase font-semibold text-slate-500 dark:text-slate-400 mb-1.5 flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-blue-500" />
                  <span>Receipt Document Status</span>
                </label>
                <Select
                  styles={customSelectStyles}
                  menuPortalTarget={document.body}
                  menuPosition="fixed"
                  options={RECEIPT_STATUS_OPTIONS}
                  value={RECEIPT_STATUS_OPTIONS.find((o) => o.value === (localFilters.receipt_status || 'all')) || RECEIPT_STATUS_OPTIONS[0]}
                  onChange={(opt) => setLocalFilters((p) => ({ ...p, receipt_status: opt?.value || 'all' }))}
                />
              </div>

              <div>
                <label className="text-[11px] font-mono uppercase font-semibold text-slate-500 dark:text-slate-400 mb-1.5 flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5 text-cyan-500" />
                  <span>Vendor / Supplier</span>
                </label>
                <Select
                  styles={customSelectStyles}
                  menuPortalTarget={document.body}
                  menuPosition="fixed"
                  isClearable
                  options={vendorOptions}
                  value={vendorOptions.find((o) => o.value === String(localFilters.vendor_id || '')) || vendorOptions[0]}
                  onChange={(opt) => setLocalFilters((p) => ({ ...p, vendor_id: opt?.value || '' }))}
                />
              </div>

              <div>
                <label className="text-[11px] font-mono uppercase font-semibold text-slate-500 dark:text-slate-400 mb-1.5 flex items-center gap-1.5">
                  <Warehouse className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Warehouse</span>
                </label>
                <Select
                  styles={customSelectStyles}
                  menuPortalTarget={document.body}
                  menuPosition="fixed"
                  isClearable
                  options={whOptions}
                  value={whOptions.find((o) => o.value === String(localFilters.warehouse_id || '')) || whOptions[0]}
                  onChange={(opt) => setLocalFilters((p) => ({ ...p, warehouse_id: opt?.value || '' }))}
                />
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-[11px] font-mono uppercase font-semibold text-slate-500 dark:text-slate-400 mb-1.5 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-violet-500" />
                  <span>Creator</span>
                </label>
                <Select
                  styles={customSelectStyles}
                  menuPortalTarget={document.body}
                  menuPosition="fixed"
                  isClearable
                  options={creatorOptions}
                  value={creatorOptions.find((o) => o.value === String(localFilters.creator_id || '')) || creatorOptions[0]}
                  onChange={(opt) => setLocalFilters((p) => ({ ...p, creator_id: opt?.value || '' }))}
                />
              </div>

              <div>
                <label className="text-[11px] font-mono uppercase font-semibold text-slate-500 dark:text-slate-400 mb-1.5 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-amber-500" />
                  <span>Movement Date From</span>
                </label>
                <CustomDatePicker
                  value={localFilters.date_start || ''}
                  onChange={(val) => setLocalFilters((p) => ({ ...p, date_start: val }))}
                  isDark={isDark}
                  placeholder="Start date"
                />
              </div>

              <div>
                <label className="text-[11px] font-mono uppercase font-semibold text-slate-500 dark:text-slate-400 mb-1.5 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-amber-500" />
                  <span>Movement Date To</span>
                </label>
                <CustomDatePicker
                  value={localFilters.date_end || ''}
                  onChange={(val) => setLocalFilters((p) => ({ ...p, date_end: val }))}
                  isDark={isDark}
                  placeholder="End date"
                />
              </div>
            </div>
          </div>
        </div>

        <div className={`flex items-center justify-between px-6 py-4 border-t ${isDark ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-slate-50/70'}`}>
          <button
            type="button"
            onClick={() => {
              onReset();
              onClose();
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
              isDark ? 'text-slate-300 hover:bg-slate-800 border border-slate-700' : 'text-slate-600 hover:bg-slate-200/70 border border-slate-200 bg-white'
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
