import React, { useEffect, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import Select from 'react-select';
import { getCustomSelectStyles } from '../../components/ui/selectStyles';
import CustomDatePicker from '../../components/ui/CustomDatePicker';
import {
  X,
  SlidersHorizontal,
  RotateCcw,
  Check,
  Briefcase,
  Coins,
  Calendar,
  Clock,
} from 'lucide-react';

const BUCKET_OPTIONS = [
  { value: 'all', label: 'All Aging Buckets' },
  { value: 'current', label: 'Not Due (Current)' },
  { value: '1_30', label: '1 - 30 Days Overdue' },
  { value: '31_60', label: '31 - 60 Days Overdue' },
  { value: '61_90', label: '61 - 90 Days Overdue' },
  { value: 'over_90', label: '> 90 Days Overdue' },
];

export default function AgingArReportFilterModal({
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

  const customSelectStyles = useMemo(() => {
    const base = getCustomSelectStyles(isDark);
    return {
      ...base,
      menuPortal: (provided) => ({ ...provided, zIndex: 999999 }),
    };
  }, [isDark]);

  if (!isOpen) return null;

  const customerOptions = [
    { value: '', label: 'All Customers' },
    ...(options?.customers || []).map((c) => ({ value: String(c.id), label: c.text })),
  ];
  const currencyOptions = [
    { value: '', label: 'All Currencies' },
    ...(options?.currencies || []).map((c) => ({ value: String(c.id), label: c.text })),
  ];

  return createPortal(
    <div
      className="fixed inset-0 top-0 left-0 z-[110] w-screen h-screen flex items-center justify-center p-3 sm:p-5 md:p-6 bg-black/70 backdrop-blur-sm"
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
              <h3 className="text-base font-bold">Filter Aging AR Invoice Report</h3>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Adjust the As-Of Date, customer, currency, or aging bucket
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
                  <Calendar className="w-3.5 h-3.5 text-amber-500" />
                  <span>As Of Date</span>
                </label>
                <CustomDatePicker
                  value={localFilters.as_of_date || ''}
                  onChange={(val) => setLocalFilters((p) => ({ ...p, as_of_date: val }))}
                  isDark={isDark}
                  placeholder="As of date"
                />
              </div>

              <div>
                <label className="text-[11px] font-mono uppercase font-semibold text-slate-500 dark:text-slate-400 mb-1.5 flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5 text-cyan-500" />
                  <span>Customer</span>
                </label>
                <Select
                  styles={customSelectStyles}
                  menuPortalTarget={document.body}
                  menuPosition="fixed"
                  isClearable
                  options={customerOptions}
                  value={customerOptions.find((o) => o.value === String(localFilters.customer_id || '')) || customerOptions[0]}
                  onChange={(opt) => setLocalFilters((p) => ({ ...p, customer_id: opt?.value || '' }))}
                />
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-[11px] font-mono uppercase font-semibold text-slate-500 dark:text-slate-400 mb-1.5 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-rose-500" />
                  <span>Aging Bucket</span>
                </label>
                <Select
                  styles={customSelectStyles}
                  menuPortalTarget={document.body}
                  menuPosition="fixed"
                  options={BUCKET_OPTIONS}
                  value={BUCKET_OPTIONS.find((o) => o.value === (localFilters.bucket || 'all')) || BUCKET_OPTIONS[0]}
                  onChange={(opt) => setLocalFilters((p) => ({ ...p, bucket: opt?.value || 'all' }))}
                />
              </div>

              <div>
                <label className="text-[11px] font-mono uppercase font-semibold text-slate-500 dark:text-slate-400 mb-1.5 flex items-center gap-1.5">
                  <Coins className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Currency</span>
                </label>
                <Select
                  styles={customSelectStyles}
                  menuPortalTarget={document.body}
                  menuPosition="fixed"
                  isClearable
                  options={currencyOptions}
                  value={currencyOptions.find((o) => o.value === String(localFilters.currency_id || '')) || currencyOptions[0]}
                  onChange={(opt) => setLocalFilters((p) => ({ ...p, currency_id: opt?.value || '' }))}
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
