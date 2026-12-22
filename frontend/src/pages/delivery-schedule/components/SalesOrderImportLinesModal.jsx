import React, { useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import * as XLSX from 'xlsx';
import { deliveryScheduleApi } from '../../../api/deliverySchedule';
import {
  X,
  Upload,
  FileSpreadsheet,
  Download,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Trash2,
} from 'lucide-react';

const parseNumber = (val) => {
  if (val === null || val === undefined || val === '') return NaN;
  if (typeof val === 'number') return val;
  const cleaned = String(val).replace(/,/g, '').trim();
  if (cleaned === '') return NaN;
  return Number(cleaned);
};

export default function SalesOrderImportLinesModal({
  isOpen,
  onClose,
  orderId,
  isDark,
  onComplete,
}) {
  const fileInputRef = useRef(null);
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState([]);
  const [parseError, setParseError] = useState('');
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0, imported: 0, failed: 0 });

  if (!isOpen) return null;

  const handleReset = () => {
    setFileName('');
    setRows([]);
    setParseError('');
    setProgress({ current: 0, total: 0, imported: 0, failed: 0 });
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDownloadTemplate = () => {
    const wb = XLSX.utils.book_new();

    const templateData = [
      ['Product Code', 'Quantity', 'Price', 'Description'],
      ['PROD-001', 10, 10000, 'Sample product description'],
      ['PROD-002', 5, 25000, 'Another sample product (leave Price empty/0 to use Price List)'],
    ];
    const wsTemplate = XLSX.utils.aoa_to_sheet(templateData);
    wsTemplate['!cols'] = [{ wch: 22 }, { wch: 14 }, { wch: 16 }, { wch: 48 }];
    XLSX.utils.book_append_sheet(wb, wsTemplate, 'Template');

    const instructionsData = [
      ['Delivery Schedule Line Import Template - Instructions'],
      [''],
      ['Column', 'Required', 'Description'],
      ['Product Code', 'Yes', 'Exact product SKU / value in iDempiere (must be active).'],
      ['Quantity', 'Yes', 'Numeric value greater than 0.'],
      ['Price', 'Optional', 'Numeric unit price. Leave blank or 0 to automatically use the Delivery Schedule Price List.'],
      ['Description', 'Optional', 'Optional notes or remarks for the order line.'],
      [''],
      ['Notes:'],
      ['- Do not rename or remove the header row in the Template sheet.'],
      ['- Replace or delete the 2 sample rows before uploading your actual data.'],
      ['- If any rows fail during import, an error Excel file will download automatically.'],
    ];
    const wsInstructions = XLSX.utils.aoa_to_sheet(instructionsData);
    wsInstructions['!cols'] = [{ wch: 18 }, { wch: 12 }, { wch: 70 }];
    XLSX.utils.book_append_sheet(wb, wsInstructions, 'Instructions');

    const today = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `delivery-schedule-line-template-${today}.xlsx`);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParseError('');
    setFileName(file.name);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = new Uint8Array(evt.target.result);
        const wb = XLSX.read(data, { type: 'array' });
        const firstSheet = wb.Sheets[wb.SheetNames[0]];
        const rawRows = XLSX.utils.sheet_to_json(firstSheet, { header: 1, defval: '' });

        if (!rawRows || rawRows.length < 2) {
          setParseError('Excel file is empty or only contains the header row.');
          setRows([]);
          return;
        }

        const parsed = [];
        for (let i = 1; i < rawRows.length; i++) {
          const r = rawRows[i];
          const isEmpty = !r || r.every((cell) => String(cell ?? '').trim() === '');
          if (isEmpty) continue;

          const rowNumber = i + 1; // 1-based Excel row
          const productCode = String(r[0] ?? '').trim();
          const rawQty = r[1];
          const rawPrice = r[2];
          const description = String(r[3] ?? '').trim();

          const qtyNum = parseNumber(rawQty);
          const hasPrice = String(rawPrice ?? '').trim() !== '';
          const priceNum = hasPrice ? parseNumber(rawPrice) : 0;

          const errors = [];
          if (!productCode) errors.push('Product Code is required');
          if (Number.isNaN(qtyNum) || qtyNum <= 0) errors.push('Quantity must be a number > 0');
          if (hasPrice && (Number.isNaN(priceNum) || priceNum < 0)) {
            errors.push('Price must be a valid number >= 0');
          }

          parsed.push({
            rowNumber,
            productCode,
            rawQty: String(rawQty ?? ''),
            qty: Number.isNaN(qtyNum) ? 0 : qtyNum,
            rawPrice: String(rawPrice ?? ''),
            price: Number.isNaN(priceNum) ? 0 : priceNum,
            description,
            valid: errors.length === 0,
            error: errors.join('; '),
          });
        }

        if (parsed.length === 0) {
          setParseError('No data rows found in the uploaded Excel file.');
          setRows([]);
          return;
        }

        setRows(parsed);
      } catch (err) {
        setParseError(`Failed to parse Excel file: ${err.message}`);
        setRows([]);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const downloadErrorExcel = (failedList) => {
    if (!failedList || failedList.length === 0) return;
    const wb = XLSX.utils.book_new();
    const aoa = [
      ['Row Number', 'Product Code', 'Quantity', 'Price', 'Description', 'Error Message'],
      ...failedList.map((item) => [
        item.rowNumber,
        item.productCode,
        item.rawQty,
        item.rawPrice,
        item.description,
        item.error,
      ]),
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [
      { wch: 12 },
      { wch: 22 },
      { wch: 14 },
      { wch: 16 },
      { wch: 35 },
      { wch: 50 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, 'Import Errors');
    const stamp = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);
    XLSX.writeFile(wb, `delivery-schedule-import-errors-${stamp}.xlsx`);
  };

  const handleSubmitImport = async () => {
    if (rows.length === 0 || importing) return;
    setImporting(true);
    setProgress({ current: 0, total: rows.length, imported: 0, failed: 0 });

    let importedCount = 0;
    const failedRows = [];

    for (let idx = 0; idx < rows.length; idx++) {
      const row = rows[idx];
      if (!row.valid) {
        failedRows.push(row);
      } else {
        try {
          await deliveryScheduleApi.importLineRow(orderId, {
            product_code: row.productCode,
            qty: row.qty,
            price: row.price,
            description: row.description,
          });
          importedCount++;
        } catch (err) {
          const msg =
            err?.response?.data?.message ||
            err?.response?.data?.error ||
            err?.message ||
            'Failed to import row';
          failedRows.push({ ...row, valid: false, error: msg });
        }
      }

      setProgress({
        current: idx + 1,
        total: rows.length,
        imported: importedCount,
        failed: failedRows.length,
      });
    }

    if (failedRows.length > 0) {
      downloadErrorExcel(failedRows);
    }

    setImporting(false);
    handleReset();
    onComplete?.({
      total: rows.length,
      imported: importedCount,
      failed: failedRows.length,
    });
    onClose?.();
  };

  const validCount = rows.filter((r) => r.valid).length;
  const invalidCount = rows.length - validCount;
  const percent =
    progress.total > 0 ? Math.round((progress.current / progress.total) * 100) : 0;

  return createPortal(
    <div className="fixed inset-0 z-[100] w-screen h-screen flex items-center justify-center p-3 sm:p-5 bg-black/70 backdrop-blur-sm">
      <div
        className={`w-full max-w-4xl max-h-[92vh] rounded-2xl sm:rounded-3xl border shadow-2xl flex flex-col overflow-hidden ${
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
                isDark ? 'bg-emerald-500/15 text-emerald-400' : 'bg-emerald-50 text-emerald-600'
              }`}
            >
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold">Import Delivery Schedule Lines</h3>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Download the Excel template, upload your file to preview &amp; validate, then import
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={importing}
            onClick={() => {
              handleReset();
              onClose();
            }}
            className={`p-2 rounded-xl transition-colors cursor-pointer disabled:opacity-40 ${
              isDark ? 'hover:bg-slate-800 text-slate-400' : 'hover:bg-slate-100 text-slate-500'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5 text-xs font-mono">
          {/* Step 1: Template Download & Upload */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div
              className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 ${
                isDark ? 'bg-slate-950/50 border-slate-800' : 'bg-slate-50/70 border-slate-200'
              }`}
            >
              <div>
                <div className="text-[11px] uppercase font-bold text-cyan-500">Step 1 — Template</div>
                <p className={`mt-1 text-xs ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                  Download the Excel template with 2 sample rows and column instructions.
                </p>
              </div>
              <button
                type="button"
                disabled={importing}
                onClick={handleDownloadTemplate}
                className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border font-bold transition cursor-pointer disabled:opacity-50 ${
                  isDark
                    ? 'bg-slate-900 border-slate-700 text-emerald-400 hover:bg-slate-800'
                    : 'bg-white border-slate-200 text-emerald-600 hover:bg-emerald-50 shadow-xs'
                }`}
              >
                <Download className="w-4 h-4" />
                <span>Download Excel Template (.xlsx)</span>
              </button>
            </div>

            <div
              className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 ${
                isDark ? 'bg-slate-950/50 border-slate-800' : 'bg-slate-50/70 border-slate-200'
              }`}
            >
              <div>
                <div className="text-[11px] uppercase font-bold text-indigo-500">Step 2 — Upload File</div>
                <p className={`mt-1 text-xs ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                  Select your filled <code>.xlsx</code> or <code>.xls</code> file to preview and validate rows.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label
                  className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border font-bold transition cursor-pointer ${
                    importing ? 'opacity-50 pointer-events-none' : ''
                  } ${
                    isDark
                      ? 'bg-slate-900 border-slate-700 text-cyan-400 hover:bg-slate-800'
                      : 'bg-white border-slate-200 text-indigo-600 hover:bg-indigo-50 shadow-xs'
                  }`}
                >
                  <Upload className="w-4 h-4" />
                  <span className="truncate max-w-[200px]">
                    {fileName || 'Choose Excel File...'}
                  </span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls"
                    disabled={importing}
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
                {fileName && !importing && (
                  <button
                    type="button"
                    onClick={handleReset}
                    title="Clear file"
                    className="p-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {parseError && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{parseError}</span>
            </div>
          )}

          {/* Progress Bar during Import */}
          {importing && (
            <div
              className={`p-4 rounded-2xl border space-y-2.5 ${
                isDark ? 'bg-slate-950/70 border-cyan-500/30' : 'bg-blue-50/50 border-blue-200'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-cyan-600 dark:text-cyan-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>
                    Importing row {progress.current} of {progress.total}...
                  </span>
                </div>
                <span className="font-bold">{percent}%</span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-500 transition-all duration-200"
                  style={{ width: `${percent}%` }}
                />
              </div>
              <div className="flex items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                  Imported: {progress.imported}
                </span>
                <span className="text-rose-500 font-semibold">Failed: {progress.failed}</span>
              </div>
            </div>
          )}

          {/* Preview & Validation Table */}
          {rows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Preview &amp; Validation ({rows.length} rows)
                </div>
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 font-bold">
                    Valid: {validCount}
                  </span>
                  {invalidCount > 0 && (
                    <span className="px-2.5 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 font-bold">
                      Invalid: {invalidCount}
                    </span>
                  )}
                </div>
              </div>

              <div
                className={`rounded-xl border overflow-hidden ${
                  isDark ? 'border-slate-800 bg-slate-950/40' : 'border-slate-200 bg-white'
                }`}
              >
                <div className="max-h-64 overflow-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead
                      className={`sticky top-0 border-b text-[10px] uppercase tracking-wider ${
                        isDark
                          ? 'bg-slate-950 border-slate-800 text-slate-400'
                          : 'bg-slate-50 border-slate-200 text-slate-500'
                      }`}
                    >
                      <tr>
                        <th className="py-2.5 px-3 w-14">Row</th>
                        <th className="py-2.5 px-3">Product Code</th>
                        <th className="py-2.5 px-3 text-right">Qty</th>
                        <th className="py-2.5 px-3 text-right">Price</th>
                        <th className="py-2.5 px-3">Description</th>
                        <th className="py-2.5 px-3">Validation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {rows.map((r) => (
                        <tr
                          key={r.rowNumber}
                          className={
                            !r.valid
                              ? isDark
                                ? 'bg-rose-950/20'
                                : 'bg-rose-50/40'
                              : ''
                          }
                        >
                          <td className="py-2 px-3 text-slate-400">{r.rowNumber}</td>
                          <td className="py-2 px-3 font-bold text-blue-600 dark:text-cyan-400">
                            {r.productCode || '-'}
                          </td>
                          <td className="py-2 px-3 text-right">{r.rawQty || '-'}</td>
                          <td className="py-2 px-3 text-right">
                            {r.rawPrice || <span className="text-slate-400">Auto</span>}
                          </td>
                          <td className="py-2 px-3 truncate max-w-[180px] text-slate-500 dark:text-slate-400">
                            {r.description || '-'}
                          </td>
                          <td className="py-2 px-3">
                            {r.valid ? (
                              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Ready
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-rose-500 font-semibold">
                                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                {r.error}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className={`flex items-center justify-between px-6 py-4 border-t ${
            isDark ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-slate-50/70'
          }`}
        >
          <div className="text-[11px] font-mono text-slate-400">
            {invalidCount > 0
              ? 'Invalid or failed rows will be exported to an error Excel file automatically.'
              : 'Ready to import lines into this Delivery Schedule.'}
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={importing}
              onClick={() => {
                handleReset();
                onClose();
              }}
              className={`px-4 py-2 rounded-xl text-xs font-mono font-bold transition-colors cursor-pointer disabled:opacity-40 ${
                isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-200/60'
              }`}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={importing || rows.length === 0}
              onClick={handleSubmitImport}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-mono font-bold text-white bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 shadow-sm transition-all cursor-pointer disabled:opacity-50"
            >
              {importing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              <span>{importing ? `Importing (${percent}%)...` : `Import ${rows.length} Row(s)`}</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
