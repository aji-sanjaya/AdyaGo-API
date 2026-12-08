import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import Select from 'react-select';
import {
  X,
  Filter,
  RotateCcw,
  Check,
  Briefcase,
  Calendar,
  Tag,
  ListFilter,
} from 'lucide-react';
import { getCustomSelectStyles } from '../../../../components/ui/selectStyles';
import CustomDatePicker from '../../../../components/ui/CustomDatePicker';

export default function ReceiptFilterModal({
  isOpen,
  onClose,
  isDark,
  vendors = [],
  initialFilters,
  onApply,
  onReset,
}) {
  const [status, setStatus] = useState(initialFilters?.status || '');
  const [vendorId, setVendorId] = useState(initialFilters?.vendorId || '');
  const [dateStart, setDateStart] = useState(initialFilters?.dateStart || '');
  const [dateEnd, setDateEnd] = useState(initialFilters?.dateEnd || '');
  const [limit, setLimit] = useState(initialFilters?.limit || 10);

  useEffect(() => {
    if (isOpen) {
      setStatus(initialFilters?.status || '');
      setVendorId(initialFilters?.vendorId || '');
      setDateStart(initialFilters?.dateStart || '');
      setDateEnd(initialFilters?.dateEnd || '');
      setLimit(initialFilters?.limit || 10);
    }
  }, [isOpen, initialFilters]);

  if (!isOpen) return null;

  const customSelectStyles = getCustomSelectStyles(isDark);

  const vendorOptions = [
    { value: '', label: 'All Vendors' },
    ...vendors.map((v) => ({
      value: String(v.id),
      label: v.text || v.name,
    })),
  ];

  const statusOptions = [
    { value: '', label: 'All Statuses' },
    { value: 'DR', label: 'Draft (DR)' },
    { value: 'IP', label: 'In Progress (IP)' },
    { value: 'CO', label: 'Completed (CO)' },
    { value: 'VO', label: 'Voided (VO)' },
    { value: 'RE', label: 'Reversed (RE)' },
  ];

  const limitOptions = [
    { value: 10, label: '10 rows' },
    { value: 25, label: '25 rows' },
    { value: 50, label: '50 rows' },
    { value: 100, label: '100 rows' },
  ];

  const selectedVendor =
    vendorOptions.find((opt) => String(opt.value) === String(vendorId)) || vendorOptions[0];
  const selectedStatus =
    statusOptions.find((opt) => opt.value === status) || statusOptions[0];
  const selectedLimit =
    limitOptions.find((opt) => Number(opt.value) === Number(limit)) || limitOptions[0];

  const handleApply = (e) => {
    e.preventDefault();
    onApply({ status, vendorId, dateStart, dateEnd, limit: Number(limit) || 10 });
    onClose();
  };

  const handleReset = () => {
    setStatus('');
    setVendorId('');
    setDateStart('');
    setDateEnd('');
    setLimit(10);
    onReset();
    onClose();
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] w-screen h-screen flex items-center justify-center p-3 sm:p-5 md:p-6 bg-black/75 backdrop-blur-sm">
      <div
        className={`w-full max-w-3xl max-h-[92vh] rounded-2xl sm:rounded-3xl border shadow-2xl flex flex-col overflow-hidden transition-all duration-300 ${
          isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-800'
        }`}
      >
        {/* Header */}
        <div
          className={`p-4 sm:p-6 border-b flex items-center justify-between flex-shrink-0 ${
            isDark ? 'border-slate-800' : 'border-slate-100'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-500 flex items-center justify-center flex-shrink-0">
              <Filter className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm sm:text-base tracking-tight">Filter Material Receipts</h3>
              <p className={`text-[11px] sm:text-xs mt-0.5 font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Refine receipts by vendor, movement dates, status, and page size
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-1.5 sm:p-2 rounded-xl border transition cursor-pointer ${
              isDark
                ? 'border-slate-800 hover:bg-slate-800 text-slate-400 hover:text-white'
                : 'border-slate-200 hover:bg-slate-100 text-slate-500'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body - 2 Columns Grid with react-select & CustomDatePicker */}
        <form onSubmit={handleApply} className="p-4 sm:p-6 space-y-5 overflow-y-auto flex-1">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
            {/* LEFT COLUMN: Vendor & Status */}
            <div className="space-y-4">
              <div>
                <label className="block text-[11px] font-mono uppercase font-semibold text-slate-400 mb-1.5 flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5 text-blue-400" />
                  <span>Vendor / Business Partner</span>
                </label>
                <Select
                  options={vendorOptions}
                  value={selectedVendor}
                  onChange={(opt) => setVendorId(opt?.value || '')}
                  styles={customSelectStyles}
                  isSearchable
                  placeholder="Select Vendor..."
                  menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase font-semibold text-slate-400 mb-1.5 flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Document Status</span>
                </label>
                <Select
                  options={statusOptions}
                  value={selectedStatus}
                  onChange={(opt) => setStatus(opt?.value || '')}
                  styles={customSelectStyles}
                  isSearchable
                  placeholder="Select Status..."
                  menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                />
              </div>
            </div>

            {/* RIGHT COLUMN: Movement Date Range & Rows */}
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-mono uppercase font-semibold text-slate-400 mb-1.5 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Movement Date From</span>
                  </label>
                  <CustomDatePicker
                    value={dateStart}
                    onChange={(val) => setDateStart(val)}
                    isDark={isDark}
                    placeholder="Start Date"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-mono uppercase font-semibold text-slate-400 mb-1.5 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Movement Date To</span>
                  </label>
                  <CustomDatePicker
                    value={dateEnd}
                    onChange={(val) => setDateEnd(val)}
                    isDark={isDark}
                    placeholder="End Date"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase font-semibold text-slate-400 mb-1.5 flex items-center gap-1.5">
                  <ListFilter className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Rows Per Page</span>
                </label>
                <Select
                  options={limitOptions}
                  value={selectedLimit}
                  onChange={(opt) => setLimit(Number(opt?.value || 10))}
                  styles={customSelectStyles}
                  isSearchable={false}
                  menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                />
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div
            className={`pt-4 border-t flex flex-wrap items-center justify-between gap-3 ${
              isDark ? 'border-slate-800' : 'border-slate-100'
            }`}
          >
            <button
              type="button"
              onClick={handleReset}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border text-xs font-mono font-semibold transition cursor-pointer ${
                isDark
                  ? 'border-slate-800 bg-slate-800/70 text-slate-300 hover:bg-slate-800'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className={`px-4 py-2 rounded-xl border text-xs font-mono font-semibold transition cursor-pointer ${
                  isDark
                    ? 'border-slate-800 text-slate-400 hover:bg-slate-800 hover:text-white'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-mono font-bold bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white shadow-md shadow-indigo-500/20 transition cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Apply Filters</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
