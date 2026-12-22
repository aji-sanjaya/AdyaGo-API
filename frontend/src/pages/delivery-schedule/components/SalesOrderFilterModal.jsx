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
  FileText,
  CalendarDays,
  Tag,
  Calendar,
  AlignLeft,
} from 'lucide-react';

const STATUS_OPTIONS = [
  { value: 'all', label: 'All Statuses' },
  { value: 'DR', label: 'Drafted (DR)' },
  { value: 'IP', label: 'In Progress (IP)' },
  { value: 'CO', label: 'Completed (CO)' },
  { value: 'CL', label: 'Closed (CL)' },
  { value: 'IN', label: 'Invalid (IN)' },
  { value: 'VO', label: 'Voided (VO)' },
];

export default function SalesOrderFilterModal({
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

  const customerOptions = [
    { value: '', label: 'All Customers' },
    ...(options?.customers || []).map((c) => ({ value: String(c.id), label: c.text })),
  ];

  const docTypeOptions = [
    { value: '', label: 'All Document Types' },
    ...(options?.doc_types || []).map((dt) => ({ value: String(dt.id), label: dt.text })),
  ];

  const periodOptions = [
    { value: '', label: 'All Periods' },
    ...(options?.periods || []).map((p) => ({ value: String(p.id), label: p.text })),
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
              <h3 className="text-base font-bold">Filter Delivery Schedules</h3>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Narrow down delivery schedule records by customer, document type, period, status, or date promised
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

        {/* 2-Column Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
            {/* LEFT COLUMN: Customer, Document Type, Period */}
            <div className="space-y-4">
              <div>
                <label className="text-[11px] font-mono uppercase font-semibold text-slate-500 dark:text-slate-400 mb-1.5 flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5 text-blue-500" />
                  <span>Customer / Business Partner</span>
                </label>
                <Select
                  styles={customSelectStyles}
                  menuPortalTarget={document.body}
                  isClearable
                  options={customerOptions}
                  value={
                    customerOptions.find((o) => o.value === String(localFilters.c_bpartner_id || '')) ||
                    customerOptions[0]
                  }
                  onChange={(opt) =>
                    setLocalFilters((prev) => ({ ...prev, c_bpartner_id: opt?.value || '' }))
                  }
                />
              </div>

              <div>
                <label className="text-[11px] font-mono uppercase font-semibold text-slate-500 dark:text-slate-400 mb-1.5 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Document Type</span>
                </label>
                <Select
                  styles={customSelectStyles}
                  menuPortalTarget={document.body}
                  isClearable
                  options={docTypeOptions}
                  value={
                    docTypeOptions.find((o) => o.value === String(localFilters.c_doctypetarget_id || '')) ||
                    docTypeOptions[0]
                  }
                  onChange={(opt) =>
                    setLocalFilters((prev) => ({ ...prev, c_doctypetarget_id: opt?.value || '' }))
                  }
                />
              </div>

              <div>
                <label className="text-[11px] font-mono uppercase font-semibold text-slate-500 dark:text-slate-400 mb-1.5 flex items-center gap-1.5">
                  <CalendarDays className="w-3.5 h-3.5 text-cyan-500" />
                  <span>Period</span>
                </label>
                <Select
                  styles={customSelectStyles}
                  menuPortalTarget={document.body}
                  isClearable
                  options={periodOptions}
                  value={
                    periodOptions.find((o) => o.value === String(localFilters.c_period_id || '')) ||
                    periodOptions[0]
                  }
                  onChange={(opt) =>
                    setLocalFilters((prev) => ({ ...prev, c_period_id: opt?.value || '' }))
                  }
                />
              </div>
            </div>

            {/* RIGHT COLUMN: Document Status, Date Promised From/To, Description */}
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
                  value={
                    STATUS_OPTIONS.find((o) => o.value === (localFilters.status || 'all')) ||
                    STATUS_OPTIONS[0]
                  }
                  onChange={(opt) =>
                    setLocalFilters((prev) => ({ ...prev, status: opt?.value || 'all' }))
                  }
                />
              </div>

              <div>
                <label className="text-[11px] font-mono uppercase font-semibold text-slate-500 dark:text-slate-400 mb-1.5 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-amber-500" />
                  <span>Date Promised From</span>
                </label>
                <CustomDatePicker
                  value={localFilters.date_required_start || ''}
                  onChange={(val) =>
                    setLocalFilters((prev) => ({ ...prev, date_required_start: val }))
                  }
                  isDark={isDark}
                  placeholder="Start date"
                />
              </div>

              <div>
                <label className="text-[11px] font-mono uppercase font-semibold text-slate-500 dark:text-slate-400 mb-1.5 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-amber-500" />
                  <span>Date Promised To</span>
                </label>
                <CustomDatePicker
                  value={localFilters.date_required_end || ''}
                  onChange={(val) =>
                    setLocalFilters((prev) => ({ ...prev, date_required_end: val }))
                  }
                  isDark={isDark}
                  placeholder="End date"
                />
              </div>
            </div>

            {/* Full-width Description filter */}
            <div className="md:col-span-2">
              <label className="text-[11px] font-mono uppercase font-semibold text-slate-500 dark:text-slate-400 mb-1.5 flex items-center gap-1.5">
                <AlignLeft className="w-3.5 h-3.5 text-slate-400" />
                <span>Description</span>
              </label>
              <input
                type="text"
                value={localFilters.description || ''}
                onChange={(e) =>
                  setLocalFilters((prev) => ({ ...prev, description: e.target.value }))
                }
                placeholder="Filter by description keywords..."
                className={`w-full px-3.5 py-2.5 rounded-xl border text-xs font-mono outline-none transition-colors ${
                  isDark
                    ? 'bg-slate-950 border-slate-800 text-white placeholder:text-slate-500 focus:border-cyan-500'
                    : 'bg-slate-50/70 border-slate-200 text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-blue-400'
                }`}
              />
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
