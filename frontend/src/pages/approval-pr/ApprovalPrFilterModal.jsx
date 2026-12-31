import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import Select from 'react-select';
import { X, SlidersHorizontal, RotateCcw } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { getCustomSelectStyles } from '../../components/ui/selectStyles';

const STATUS_OPTIONS = [
  { value: 'my_approval', label: 'Pending My Approval' },
  { value: 'pending', label: 'All Pending' },
  { value: 'approved', label: 'Approved (Completed / Closed)' },
  { value: 'rejected', label: 'Rejected / Voided' },
  { value: 'all', label: 'All Documents (Any Status)' },
];

export default function ApprovalPrFilterModal({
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

  const supplierOptions = useMemo(
    () => [
      { value: '', label: 'All Suppliers' },
      ...(options?.suppliers || []).map((s) => ({ value: String(s.id), label: s.text })),
    ],
    [options]
  );

  const costCenterOptions = useMemo(
    () => [
      { value: '', label: 'All Cost Centers' },
      ...(options?.cost_centers || []).map((cc) => ({ value: String(cc.id), label: cc.text })),
    ],
    [options]
  );

  const labelClass = `block text-[11px] font-mono font-bold uppercase tracking-wider mb-1.5 ${
    isDark ? 'text-slate-400' : 'text-slate-500'
  }`;

  const handleSubmit = (e) => {
    e.preventDefault();
    onApply(local);
    onClose();
  };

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
                    Filter PR Approvals
                  </h2>
                  <p className="text-[11px] font-mono text-slate-400">
                    Filter requisitions by status, supplier, or cost center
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
              <div>
                <label className={labelClass}>Approval Status</label>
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
                <label className={labelClass}>Cost Center</label>
                <Select
                  styles={customSelectStyles}
                  menuPortalTarget={document.body}
                  menuPosition="fixed"
                  options={costCenterOptions}
                  value={costCenterOptions.find((o) => o.value === String(local.c_costcenter_id || '')) || costCenterOptions[0]}
                  onChange={(opt) => setLocal((p) => ({ ...p, c_costcenter_id: opt?.value || '' }))}
                  isClearable
                  placeholder="All Cost Centers"
                />
              </div>

              <div>
                <label className={labelClass}>Supplier</label>
                <Select
                  styles={customSelectStyles}
                  menuPortalTarget={document.body}
                  menuPosition="fixed"
                  options={supplierOptions}
                  value={supplierOptions.find((o) => o.value === String(local.c_bpartner_id || '')) || supplierOptions[0]}
                  onChange={(opt) => setLocal((p) => ({ ...p, c_bpartner_id: opt?.value || '' }))}
                  isClearable
                  placeholder="All Suppliers"
                />
              </div>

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
                    className="px-5 py-2 rounded-xl text-xs font-mono font-bold text-white bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-700 hover:to-cyan-600 shadow-md shadow-blue-500/20 transition cursor-pointer"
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
