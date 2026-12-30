import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import Select from 'react-select';
import { getCustomSelectStyles } from '../../../components/ui/selectStyles';
import {
  Plus,
  Copy,
  Trash2,
  Star,
  Save,
  Loader2,
  CheckCircle2,
  Type,
  QrCode,
  Table2,
  Minus,
  PenTool,
  Eye,
  LayoutGrid,
  RotateCcw,
  Settings,
  ArrowLeft,
  GripVertical,
  Image as ImageIcon,
  Calculator,
  Check,
  FileText,
} from 'lucide-react';
import { arInvoiceApi } from '../../../api/arInvoice';
import { useAuth } from '../../../context/AuthContext';
import {
  generateArInvoicePdf,
  SAMPLE_AR_INVOICE_DATA,
  DEFAULT_AR_CANVAS_ELEMENTS,
  PAPER_DIMENSIONS_MM,
  AR_BINDING_FIELDS,
  ALL_AR_TABLE_COLUMNS,
  FONT_COLOR_PRESETS,
  resolveArBindings,
  enrichArInvoiceData,
} from '../../../utils/arInvoicePdfGenerator';

const PX_PER_MM = 3.1;

function cloneDefaultElements() {
  return JSON.parse(JSON.stringify(DEFAULT_AR_CANVAS_ELEMENTS));
}

function fontStyleToCss(weight) {
  switch (weight) {
    case 'bold':
      return { fontWeight: '700', fontStyle: 'normal' };
    case 'italic':
      return { fontWeight: '400', fontStyle: 'italic' };
    case 'bolditalic':
      return { fontWeight: '700', fontStyle: 'italic' };
    default:
      return { fontWeight: '400', fontStyle: 'normal' };
  }
}

function fontFamilyToCss(fam) {
  if (fam === 'times') return 'Georgia, "Times New Roman", serif';
  if (fam === 'courier') return '"Courier New", Courier, monospace';
  return 'Helvetica, Arial, sans-serif';
}

export default function ArPrintOutStudioTab({ isDark }) {
  const { session } = useAuth();
  const clientId = session?.clientId || session?.client_id || 0;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [templates, setTemplates] = useState([]);
  const [selectedTplId, setSelectedTplId] = useState('');
  const [toast, setToast] = useState(null);

  const [studioScreen, setStudioScreen] = useState('list'); // 'list' | 'editor'
  const [viewMode, setViewMode] = useState('design'); // 'design' | 'preview'
  const [selectedElId, setSelectedElId] = useState('el-table');

  // Preview PDF
  const [previewUrl, setPreviewUrl] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);

  // Real AR Invoice selector
  const [docList, setDocList] = useState([]);
  const [previewDocId, setPreviewDocId] = useState('sample');
  const [tenantLogoBase64, setTenantLogoBase64] = useState('');
  const [previewDocData, setPreviewDocData] = useState(SAMPLE_AR_INVOICE_DATA);
  const [docLoading, setDocLoading] = useState(false);

  // Drag / Resize state
  const dragStateRef = useRef(null);

  // Table column drag-and-drop & merge state
  const [dragColId, setDragColId] = useState(null);
  const [dragOverColId, setDragOverColId] = useState(null);
  const [copiedToken, setCopiedToken] = useState('');
  const [mergeLabel, setMergeLabel] = useState('Product Key / Nama');
  const [mergeField1, setMergeField1] = useState('product_code');
  const [mergeField2, setMergeField2] = useState('product_name');

  const activeTemplate = templates.find((t) => t.id === selectedTplId) || templates[0] || null;
  const elements =
    Array.isArray(activeTemplate?.canvas_elements) && activeTemplate.canvas_elements.length > 0
      ? activeTemplate.canvas_elements
      : DEFAULT_AR_CANVAS_ELEMENTS;
  const selectedEl = elements.find((e) => e.id === selectedElId) || null;

  const basePaper = PAPER_DIMENSIONS_MM[activeTemplate?.paper_size || 'A4'] || PAPER_DIMENSIONS_MM.A4;
  const rawW =
    activeTemplate?.paper_size === 'Custom' && Number(activeTemplate?.custom_width_mm || 0) > 0
      ? Number(activeTemplate.custom_width_mm)
      : basePaper.w;
  const rawH =
    activeTemplate?.paper_size === 'Custom' && Number(activeTemplate?.custom_height_mm || 0) > 0
      ? Number(activeTemplate.custom_height_mm)
      : basePaper.h;
  const paperW = activeTemplate?.orientation === 'landscape' ? rawH : rawW;
  const paperH = activeTemplate?.orientation === 'landscape' ? rawW : rawH;
  const customSelectStyles = useMemo(() => getCustomSelectStyles(isDark), [isDark]);

  const previewDocOptions = useMemo(
    () => [
      { value: 'sample', label: 'Sample Data (Demo)' },
      ...docList.slice(0, 15).map((d) => ({
        value: String(d.c_invoice_id),
        label: `${d.document_no || `#${d.c_invoice_id}`} — ${d.customer_name || ''}`.trim(),
      })),
    ],
    [docList]
  );

  const loadConfigs = useCallback(async () => {
    setLoading(true);
    try {
      const [cfgRes, listRes] = await Promise.all([
        arInvoiceApi.getPrintTemplates({ client_id: clientId }),
        arInvoiceApi.getInvoices({ page: 1, limit: 15 }).catch(() => null),
      ]);
      if (cfgRes?.success && cfgRes.data) {
        const list = (cfgRes.data.templates || []).map((t) => ({
          ...t,
          canvas_elements:
            Array.isArray(t.canvas_elements) && t.canvas_elements.length > 0
              ? t.canvas_elements
              : cloneDefaultElements(),
        }));
        setTemplates(list);
        if (cfgRes.data.logo_base64) {
          setTenantLogoBase64(cfgRes.data.logo_base64);
          setPreviewDocData((prev) => ({
            ...prev,
            invoice: {
              ...prev.invoice,
              logo_base64: prev.invoice?.logo_base64 || cfgRes.data.logo_base64,
            },
          }));
        }
        if (list.length > 0) {
          const def = list.find((t) => t.is_default) || list[0];
          setSelectedTplId(def.id);
          setSelectedElId(def.canvas_elements?.[0]?.id || 'el-table');
        }
      }
      if (listRes?.success && listRes.data?.data) {
        setDocList(listRes.data.data);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => {
    loadConfigs();
  }, [loadConfigs]);

  // Load real AR Invoice when previewDocId changes
  useEffect(() => {
    if (previewDocId === 'sample') {
      setPreviewDocData({
        ...SAMPLE_AR_INVOICE_DATA,
        invoice: {
          ...SAMPLE_AR_INVOICE_DATA.invoice,
          logo_base64: tenantLogoBase64 || '',
        },
      });
      return;
    }
    let cancelled = false;
    setDocLoading(true);
    Promise.all([
      arInvoiceApi.getDetail(previewDocId),
      arInvoiceApi.getLines(previewDocId),
    ])
      .then(([detRes, linesRes]) => {
        if (cancelled) return;
        if (detRes?.success && detRes.data) {
          setPreviewDocData({
            invoice: {
              ...detRes.data,
              logo_base64: detRes.data.logo_base64 || tenantLogoBase64 || '',
            },
            lines: Array.isArray(linesRes?.data) ? linesRes.data : linesRes?.data?.data || [],
          });
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setDocLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [previewDocId, tenantLogoBase64]);

  // Generate live PDF when in preview mode
  useEffect(() => {
    if (viewMode !== 'preview' || !activeTemplate) return;
    let active = true;
    setPreviewLoading(true);
    (async () => {
      try {
        const doc = await generateArInvoicePdf(
          previewDocData.invoice,
          previewDocData.lines,
          { ...activeTemplate, canvas_elements: elements }
        );
        if (!active) return;
        const url = URL.createObjectURL(doc.output('blob'));
        setPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
      } catch {
        // ignore
      } finally {
        if (active) setPreviewLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [viewMode, activeTemplate, elements, previewDocData]);

  const updateActiveTemplate = useCallback(
    (patch) => {
      if (!activeTemplate) return;
      setTemplates((prev) =>
        prev.map((t) => {
          if (t.id !== activeTemplate.id) {
            return patch.is_default ? { ...t, is_default: false } : t;
          }
          return { ...t, ...patch };
        })
      );
    },
    [activeTemplate]
  );

  const updateElement = useCallback(
    (elId, patch) => {
      if (!activeTemplate) return;
      setTemplates((prev) =>
        prev.map((t) => {
          if (t.id !== activeTemplate.id) return t;
          const cur =
            Array.isArray(t.canvas_elements) && t.canvas_elements.length > 0
              ? t.canvas_elements
              : cloneDefaultElements();
          return {
            ...t,
            canvas_elements: cur.map((el) => (el.id === elId ? { ...el, ...patch } : el)),
          };
        })
      );
    },
    [activeTemplate]
  );

  // Free drag & resize mouse handlers
  useEffect(() => {
    const onMouseMove = (e) => {
      const ds = dragStateRef.current;
      if (!ds) return;
      const dxMm = Math.round((e.clientX - ds.startX) / PX_PER_MM);
      const dyMm = Math.round((e.clientY - ds.startY) / PX_PER_MM);
      if (ds.mode === 'move') {
        const nx = Math.max(0, Math.min(paperW - ds.origW, ds.origX + dxMm));
        const ny = Math.max(0, Math.min(paperH - ds.origH, ds.origY + dyMm));
        updateElement(ds.elId, { x: nx, y: ny });
      } else if (ds.mode === 'resize') {
        const nw = Math.max(10, Math.min(paperW - ds.origX, ds.origW + dxMm));
        const nh = Math.max(4, Math.min(paperH - ds.origY, ds.origH + dyMm));
        updateElement(ds.elId, { w: nw, h: nh });
      }
    };
    const onMouseUp = () => {
      dragStateRef.current = null;
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [paperW, paperH, updateElement]);

  const startDrag = (e, el, mode) => {
    e.stopPropagation();
    e.preventDefault();
    setSelectedElId(el.id);
    dragStateRef.current = {
      mode,
      elId: el.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: Number(el.x || 0),
      origY: Number(el.y || 0),
      origW: Number(el.w || 40),
      origH: Number(el.h || 10),
    };
  };

  const addWidget = (type) => {
    const id = `el-${Date.now()}`;
    let newEl = null;
    if (type === 'textbox') {
      newEl = {
        id,
        type: 'textbox',
        band: 'header',
        name: `TextBox${elements.length + 1}`,
        x: 15,
        y: 30,
        w: 75,
        h: 10,
        value: 'New TextBox',
        fontFamily: 'helvetica',
        fontSize: 9,
        fontWeight: 'normal',
        align: 'left',
        color: '#000000',
        bgColor: '',
        border: true,
        borderColor: '#cbd5e1',
        borderWidth: 0.3,
      };
    } else if (type === 'logo') {
      newEl = {
        id,
        type: 'logo',
        band: 'header',
        name: `CompanyLogo${elements.length + 1}`,
        x: 164,
        y: 10,
        w: 34,
        h: 12,
      };
    } else if (type === 'qrcode') {
      newEl = {
        id,
        type: 'qrcode',
        band: 'header',
        name: `QRCode${elements.length + 1}`,
        x: 168,
        y: 12,
        w: 22,
        h: 22,
        value: 'INV:{{document_no}}|AMT:{{grand_total}}',
      };
    } else if (type === 'line') {
      newEl = {
        id,
        type: 'line',
        band: 'header',
        name: `DividerLine${elements.length + 1}`,
        x: 12,
        y: 60,
        w: 186,
        h: 3,
        color: '#000000',
        borderWidth: 0.4,
      };
    } else if (type === 'table') {
      newEl = {
        id,
        type: 'table',
        band: 'body',
        name: `InvoiceLinesTable${elements.length + 1}`,
        x: 12,
        y: 63,
        w: 186,
        h: 100,
        headerBg: '#ffffff',
        headerColor: '#000000',
        headerFontFamily: 'helvetica',
        headerFontSize: 8.5,
        headerFontWeight: 'bold',
        headerBorderTop: true,
        headerBorderBottom: true,
        headerBorderColor: '#000000',
        headerBorderWidth: 0.4,
        bodyFontFamily: 'helvetica',
        bodyFontSize: 8.5,
        bodyFontWeight: 'normal',
        bodyColor: '#000000',
        bodyBg: '#ffffff',
        bodyBorderBottom: false,
        bodyBorderColor: '#e2e8f0',
        bodyBorderWidth: 0.2,
        lastRowBorderBottom: true,
        lastRowBorderColor: '#000000',
        lastRowBorderWidth: 0.4,
        columns: ['no', 'product_code_name', 'qty', 'uom', 'price', 'amount'],
        columnWidths: { no: 6, product_code_name: 44, qty: 10, uom: 10, price: 14, amount: 16 },
        mergedColumns: {},
      };
    } else if (type === 'ar_totals') {
      newEl = {
        id,
        type: 'ar_totals',
        band: 'footer',
        name: `InvoiceTotals${elements.length + 1}`,
        x: 118,
        y: 169,
        w: 80,
        h: 25,
        fontFamily: 'helvetica',
        fontSize: 8.5,
        color: '#000000',
        showDppNilaiLain: true,
        showOtherTax: false,
        taxLabel: 'PPN 12%',
      };
    } else if (type === 'ar_signatory') {
      newEl = {
        id,
        type: 'ar_signatory',
        band: 'footer',
        name: `InvoiceSignatory${elements.length + 1}`,
        x: 136,
        y: 213,
        w: 62,
        h: 38,
        fontFamily: 'helvetica',
        fontSize: 8.5,
        color: '#000000',
        greeting: 'Your faithfully,',
        signatoryName: 'Nur Aini',
        signatoryTitle: 'FAT Dept.',
      };
    }
    if (!newEl) return;
    updateActiveTemplate({ canvas_elements: [...elements, newEl] });
    setSelectedElId(id);
  };

  const deleteElement = (elId) => {
    const next = elements.filter((e) => e.id !== elId);
    updateActiveTemplate({ canvas_elements: next });
    setSelectedElId(next[0]?.id || '');
  };

  const handleAddStyle = () => {
    const id = `ar-style-${Date.now()}`;
    const next = {
      id,
      name: `Custom AR Invoice ${templates.length + 1}`,
      is_default: false,
      paper_size: 'A4',
      orientation: 'portrait',
      accent_color: '#000000',
      document_title: 'AR INVOICE',
      canvas_elements: cloneDefaultElements(),
    };
    setTemplates((prev) => [...prev, next]);
    setSelectedTplId(id);
    setSelectedElId('el-table');
    setStudioScreen('editor');
  };

  const handleDuplicateStyle = (tpl) => {
    const id = `ar-style-${Date.now()}`;
    const clone = {
      ...JSON.parse(JSON.stringify(tpl)),
      id,
      name: `${tpl.name} (Copy)`,
      is_default: false,
    };
    setTemplates((prev) => [...prev, clone]);
  };

  const handleDeleteStyle = async (id) => {
    if (templates.length <= 1) return;
    const filtered = templates.filter((t) => t.id !== id);
    if (!filtered.some((t) => t.is_default)) {
      filtered[0] = { ...filtered[0], is_default: true };
    }
    setTemplates(filtered);
    if (selectedTplId === id) setSelectedTplId(filtered[0].id);
    setSaving(true);
    try {
      await arInvoiceApi.savePrintTemplates({ client_id: clientId, templates: filtered });
      setToast({ type: 'success', msg: 'Print style deleted.' });
      setTimeout(() => setToast(null), 3000);
    } catch {
      // ignore
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAll = async () => {
    setSaving(true);
    setToast(null);
    try {
      const res = await arInvoiceApi.savePrintTemplates({ client_id: clientId, templates });
      if (res?.success && res.data) {
        const list = (res.data.templates || templates).map((t) => ({
          ...t,
          canvas_elements:
            Array.isArray(t.canvas_elements) && t.canvas_elements.length > 0
              ? t.canvas_elements
              : cloneDefaultElements(),
        }));
        setTemplates(list);
        setToast({ type: 'success', msg: 'AR Invoice print styles saved successfully.' });
        setTimeout(() => setToast(null), 3500);
      }
    } catch (err) {
      setToast({ type: 'error', msg: err?.response?.data?.message || 'Failed to save print styles' });
    } finally {
      setSaving(false);
    }
  };

  const handleCopyToken = (token) => {
    navigator.clipboard?.writeText(token).catch(() => {});
    setCopiedToken(token);
    setTimeout(() => setCopiedToken(''), 1500);
    if (selectedEl?.type === 'textbox') {
      updateElement(selectedEl.id, { value: `${selectedEl.value || ''}${token}` });
    }
  };

  const enrichedPreview = useMemo(() => enrichArInvoiceData(previewDocData.invoice), [previewDocData.invoice]);

  if (loading) {
    return (
      <div className="py-16 flex items-center justify-center gap-2 text-xs font-mono text-slate-400">
        <Loader2 className="w-4 h-4 animate-spin text-cyan-500" />
        <span>Loading AR Invoice Print Out Studio...</span>
      </div>
    );
  }

  // ==================== GALLERY SCREEN ====================
  if (studioScreen === 'list') {
    return (
      <div className="p-5 sm:p-6 space-y-5 font-mono">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className={`text-sm font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
              AR Invoice Print Out Styles
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Click the gear icon to open the element-based visual layout designer, or create a new style.
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddStyle}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white text-xs font-bold shadow-sm cursor-pointer self-start sm:self-center"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Print Style</span>
          </button>
        </div>

        {toast && (
          <div
            className={`p-3 rounded-xl border text-xs ${
              toast.type === 'error'
                ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 text-rose-700 dark:text-rose-300'
                : 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            {toast.msg}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {templates.map((tpl) => (
            <div
              key={tpl.id}
              className={`rounded-2xl border p-4 flex flex-col justify-between gap-4 transition-all ${
                isDark
                  ? 'bg-slate-950/50 border-slate-800 hover:border-cyan-500/50'
                  : 'bg-white border-slate-200 hover:border-indigo-300 shadow-sm'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4 text-indigo-500" />
                    </div>
                    <div className="min-w-0">
                      <div className={`text-xs font-bold truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        {tpl.name}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {tpl.paper_size === 'Custom'
                          ? `Custom (${tpl.custom_width_mm || 210}×${tpl.custom_height_mm || 297} mm)`
                          : `${tpl.paper_size || 'A4'} • ${tpl.orientation || 'portrait'}`}
                      </div>
                    </div>
                  </div>
                  {tpl.is_default && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 shrink-0">
                      <CheckCircle2 className="w-2.5 h-2.5" />
                      Default
                    </span>
                  )}
                </div>

                <div className="text-[10px] text-slate-400 pt-1 border-t border-slate-200/60 dark:border-slate-800">
                  Elements: <span className={isDark ? 'text-slate-200' : 'text-slate-700'}>{(tpl.canvas_elements || DEFAULT_AR_CANVAS_ELEMENTS).length} widgets</span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-200/60 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => handleDuplicateStyle(tpl)}
                  title="Duplicate Style"
                  className={`p-1.5 rounded-lg border cursor-pointer transition ${
                    isDark ? 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white' : 'bg-slate-50 border-slate-200 text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTplId(tpl.id);
                    setSelectedElId(tpl.canvas_elements?.[0]?.id || 'el-table');
                    setViewMode('design');
                    setStudioScreen('editor');
                  }}
                  title="Edit Layout"
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition ${
                    isDark
                      ? 'bg-slate-900 border-slate-700 text-cyan-400 hover:bg-slate-800'
                      : 'bg-indigo-50/70 border-indigo-200 text-indigo-600 hover:bg-indigo-100'
                  }`}
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>Edit Layout</span>
                </button>
                {templates.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleDeleteStyle(tpl.id)}
                    title="Delete Style"
                    className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ==================== VISUAL ELEMENT DESIGNER SCREEN ====================
  return (
    <div className="p-4 sm:p-5 space-y-4 font-mono">
      {/* Top Studio Bar */}
      <div className={`rounded-2xl border p-3.5 flex flex-wrap items-center justify-between gap-3 ${isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50/80 border-slate-200'}`}>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setStudioScreen('list')}
            className={`p-2 rounded-xl border cursor-pointer ${isDark ? 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'}`}
            title="Back to Print Styles"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <input
            type="text"
            value={activeTemplate?.name || ''}
            onChange={(e) => updateActiveTemplate({ name: e.target.value })}
            className={`h-9 px-3 rounded-xl border text-xs font-bold outline-none w-52 ${isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'}`}
          />

          <select
            value={activeTemplate?.paper_size || 'A4'}
            onChange={(e) => {
              const nextSize = e.target.value;
              updateActiveTemplate({
                paper_size: nextSize,
                ...(nextSize === 'Custom'
                  ? {
                      custom_width_mm: activeTemplate?.custom_width_mm || 210,
                      custom_height_mm: activeTemplate?.custom_height_mm || 297,
                    }
                  : {}),
              });
            }}
            className={`h-9 px-2.5 rounded-xl border text-xs outline-none ${isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-800'}`}
          >
            <option value="A4">A4</option>
            <option value="A5">A5</option>
            <option value="Letter">Letter</option>
            <option value="Custom">Custom (mm)</option>
          </select>

          {activeTemplate?.paper_size === 'Custom' && (
            <div className="flex items-center gap-1.5 text-xs">
              <input
                type="number"
                value={activeTemplate?.custom_width_mm || 210}
                onChange={(e) => updateActiveTemplate({ custom_width_mm: Number(e.target.value) })}
                className={`h-9 w-16 px-2 rounded-xl border text-center outline-none ${isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200'}`}
                title="Width (mm)"
              />
              <span className="text-slate-400">×</span>
              <input
                type="number"
                value={activeTemplate?.custom_height_mm || 297}
                onChange={(e) => updateActiveTemplate({ custom_height_mm: Number(e.target.value) })}
                className={`h-9 w-16 px-2 rounded-xl border text-center outline-none ${isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200'}`}
                title="Height (mm)"
              />
              <span className="text-[10px] text-slate-400">mm</span>
            </div>
          )}

          <select
            value={activeTemplate?.orientation || 'portrait'}
            onChange={(e) => updateActiveTemplate({ orientation: e.target.value })}
            className={`h-9 px-2.5 rounded-xl border text-xs outline-none ${isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-800'}`}
          >
            <option value="portrait">Portrait</option>
            <option value="landscape">Landscape</option>
          </select>

          <button
            type="button"
            onClick={() => updateActiveTemplate({ is_default: true })}
            className={`h-9 px-3 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              activeTemplate?.is_default
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-500'
                : isDark
                ? 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                : 'bg-white border-slate-200 text-slate-600'
            }`}
          >
            <Star className={`w-3.5 h-3.5 ${activeTemplate?.is_default ? 'fill-emerald-500' : ''}`} />
            <span>{activeTemplate?.is_default ? 'Default' : 'Set Default'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="w-52">
            <Select
              styles={customSelectStyles}
              options={previewDocOptions}
              value={previewDocOptions.find((o) => o.value === previewDocId) || previewDocOptions[0]}
              onChange={(opt) => setPreviewDocId(opt?.value || 'sample')}
              isLoading={docLoading}
              menuPortalTarget={document.body}
              menuPosition="fixed"
            />
          </div>

          <div className={`inline-flex rounded-xl p-0.5 border ${isDark ? 'bg-slate-900 border-slate-700' : 'bg-white border-slate-200'}`}>
            <button
              type="button"
              onClick={() => setViewMode('design')}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                viewMode === 'design' ? 'bg-indigo-500 text-white' : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Design</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('preview')}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                viewMode === 'preview' ? 'bg-indigo-500 text-white' : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>PDF Preview</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              const def = cloneDefaultElements();
              updateActiveTemplate({ canvas_elements: def });
              setSelectedElId(def[0]?.id || '');
            }}
            title="Reset to Default AR Invoice Layout"
            className={`h-9 px-3 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              isDark ? 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>

          <button
            type="button"
            onClick={handleSaveAll}
            disabled={saving}
            className="h-9 px-4 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{saving ? 'Saving...' : 'Save'}</span>
          </button>
        </div>
      </div>

      {toast && (
        <div
          className={`p-3 rounded-xl border text-xs ${
            toast.type === 'error'
              ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 text-rose-700 dark:text-rose-300'
              : 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {/* 3-Column Visual Designer */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* LEFT PALETTE (2 cols) */}
        <div className={`xl:col-span-2 rounded-2xl border p-3.5 space-y-4 ${isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-orange-500 mb-2">
              Add Elements
            </div>
            <div className="space-y-1.5">
              {[
                { type: 'textbox', label: 'Text Box', Icon: Type },
                { type: 'logo', label: 'Company Logo', Icon: ImageIcon },
                { type: 'qrcode', label: 'QR Code', Icon: QrCode },
                { type: 'line', label: 'Divider Line', Icon: Minus },
                { type: 'table', label: 'Invoice Lines Table', Icon: Table2 },
                { type: 'ar_totals', label: 'Invoice Totals', Icon: Calculator },
                { type: 'ar_signatory', label: 'Invoice Signatory', Icon: PenTool },
              ].map(({ type, label, Icon }) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => addWidget(type)}
                  className={`w-full px-2.5 py-2 rounded-xl border text-left text-[11px] font-semibold flex items-center gap-2 cursor-pointer transition ${
                    isDark
                      ? 'bg-slate-900 border-slate-800 text-slate-200 hover:border-cyan-500/60'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-indigo-400 hover:bg-indigo-50/40'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
            <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-500 mb-1.5">
              Dynamic Fields
            </div>
            <p className="text-[9px] text-slate-400 mb-2">Click to copy (or append to TextBox)</p>
            <div className="max-h-[340px] overflow-y-auto space-y-1 pr-1">
              {AR_BINDING_FIELDS.map((f) => (
                <button
                  key={f.token}
                  type="button"
                  onClick={() => handleCopyToken(f.token)}
                  className={`w-full px-2 py-1 rounded-lg border text-left transition cursor-pointer ${
                    copiedToken === f.token
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-500'
                      : isDark
                      ? 'bg-slate-900/70 border-slate-800 hover:border-cyan-500/40 text-slate-300'
                      : 'bg-slate-50 border-slate-200 hover:border-indigo-300 text-slate-700'
                  }`}
                >
                  <div className="text-[10px] font-bold truncate">{f.token}</div>
                  <div className="text-[9px] text-slate-400 truncate">{f.label}</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* CENTER CANVAS / PDF PREVIEW (7 cols) */}
        <div
          className={`xl:col-span-7 rounded-2xl border p-4 overflow-auto ${
            isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-100/80 border-slate-200'
          }`}
          style={{ minHeight: 760 }}
        >
          {viewMode === 'preview' ? (
            <div className="w-full h-[760px] flex items-center justify-center">
              {previewLoading ? (
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin text-cyan-500" />
                  <span>Rendering PDF Preview...</span>
                </div>
              ) : previewUrl ? (
                <iframe
                  src={previewUrl}
                  title="AR Invoice PDF Preview"
                  className="w-full h-full rounded-xl border border-slate-300 bg-white"
                />
              ) : (
                <div className="text-xs text-slate-400">No preview available</div>
              )}
            </div>
          ) : (
            <div
              onClick={() => setSelectedElId('')}
              className="relative bg-white text-black shadow-xl mx-auto select-none"
              style={{
                width: paperW * PX_PER_MM,
                height: paperH * PX_PER_MM,
                backgroundImage:
                  'linear-gradient(to right, rgba(148,163,184,0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.14) 1px, transparent 1px)',
                backgroundSize: `${5 * PX_PER_MM}px ${5 * PX_PER_MM}px`,
              }}
            >
              {elements.map((el) => {
                const isSel = el.id === selectedElId;
                const left = Number(el.x || 0) * PX_PER_MM;
                const top = Number(el.y || 0) * PX_PER_MM;
                const width = Number(el.w || 40) * PX_PER_MM;
                const height = Number(el.h || 10) * PX_PER_MM;

                return (
                  <div
                    key={el.id}
                    onMouseDown={(e) => startDrag(e, el, 'move')}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedElId(el.id);
                    }}
                    style={{
                      left,
                      top,
                      width,
                      height,
                      cursor: 'move',
                    }}
                    className={`absolute box-border transition-shadow ${
                      isSel
                        ? 'ring-2 ring-orange-500 z-20'
                        : 'hover:ring-1 hover:ring-cyan-400/70 z-10'
                    }`}
                  >
                    {/* TEXTBOX */}
                    {el.type === 'textbox' && (() => {
                      const isKV = Boolean(el.keyValueMode) || el.id === 'el-meta-left' || el.id === 'el-meta-right';
                      if (isKV) {
                        const rawLines = String(el.value || '').split('\n').filter((l) => l.trim() !== '');
                        const labelW = Number(el.labelWidth || (el.id === 'el-meta-left' ? 17 : 25)) * PX_PER_MM;
                        const boldRows = Array.isArray(el.boldValueRows)
                          ? el.boldValueRows
                          : el.id === 'el-meta-left'
                          ? [0]
                          : el.id === 'el-meta-right'
                          ? [0, 1]
                          : [];
                        return (
                          <div
                            className="w-full h-full overflow-hidden leading-snug"
                            style={{
                              fontFamily: fontFamilyToCss(el.fontFamily),
                              fontSize: `${Number(el.fontSize || 8.5) * 1.15}px`,
                              color: el.color || '#000000',
                              backgroundColor: el.bgColor || 'transparent',
                              border: el.border ? `${Math.max(1, Number(el.borderWidth || 0.3) * 2.5)}px solid ${el.borderColor || '#000000'}` : 'none',
                              padding: el.border || el.bgColor ? '3px 6px' : '1px 2px',
                            }}
                          >
                            <table className="w-full border-collapse">
                              <tbody>
                                {rawLines.map((rawLine, idx) => {
                                  const colonIdx = rawLine.indexOf(':');
                                  if (colonIdx === -1) {
                                    return (
                                      <tr key={idx}>
                                        <td colSpan={3} className="align-top py-0.5">
                                          {resolveArBindings(rawLine, previewDocData.invoice)}
                                        </td>
                                      </tr>
                                    );
                                  }
                                  const lbl = rawLine.slice(0, colonIdx).trim();
                                  const valResolved = resolveArBindings(rawLine.slice(colonIdx + 1).trim(), previewDocData.invoice);
                                  return (
                                    <tr key={idx}>
                                      <td
                                        className="align-top py-0.5 pr-1"
                                        style={{ width: labelW, fontWeight: el.boldLabels !== false ? 700 : 400 }}
                                      >
                                        {lbl}
                                      </td>
                                      <td className="align-top py-0.5 w-2.5">:</td>
                                      <td
                                        className="align-top py-0.5 whitespace-pre-line"
                                        style={{ fontWeight: boldRows.includes(idx) ? 700 : 400 }}
                                      >
                                        {valResolved}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        );
                      }
                      return (
                        <div
                          className="w-full h-full overflow-hidden whitespace-pre-wrap leading-snug"
                          style={{
                            fontFamily: fontFamilyToCss(el.fontFamily),
                            fontSize: `${Number(el.fontSize || 9) * 1.15}px`,
                            ...fontStyleToCss(el.fontWeight),
                            textAlign: el.align || 'left',
                            color: el.color || '#000000',
                            backgroundColor: el.bgColor || 'transparent',
                            border: el.border ? `${Math.max(1, Number(el.borderWidth || 0.3) * 2.5)}px solid ${el.borderColor || '#000000'}` : 'none',
                            padding: el.border || el.bgColor ? '3px 6px' : '1px 2px',
                          }}
                        >
                          {resolveArBindings(el.value || '', previewDocData.invoice)}
                        </div>
                      );
                    })()}

                    {/* LOGO */}
                    {el.type === 'logo' && (
                      <div className="w-full h-full flex items-center justify-center">
                        {previewDocData.invoice?.logo_base64 || tenantLogoBase64 ? (
                          <img
                            src={previewDocData.invoice?.logo_base64 || tenantLogoBase64}
                            alt="Logo"
                            className="max-w-full max-h-full object-contain pointer-events-none"
                          />
                        ) : (
                          <div className="w-full h-full border border-dashed border-slate-300 flex items-center justify-center text-[10px] text-slate-400">
                            Tenant Logo
                          </div>
                        )}
                      </div>
                    )}

                    {/* QRCODE */}
                    {el.type === 'qrcode' && (
                      <div className="w-full h-full border border-dashed border-slate-400 flex items-center justify-center bg-white">
                        <QrCode className="w-3/4 h-3/4 text-slate-800" />
                      </div>
                    )}

                    {/* LINE */}
                    {el.type === 'line' && (
                      <div className="w-full h-full flex items-center">
                        <div
                          className="w-full"
                          style={{
                            borderTop: `${Math.max(1, Number(el.borderWidth || 0.4) * 3)}px solid ${el.color || '#000000'}`,
                          }}
                        />
                      </div>
                    )}

                    {/* TABLE */}
                    {el.type === 'table' && (() => {
                      const cols = Array.isArray(el.columns) && el.columns.length > 0 ? el.columns : ['no', 'product_code_name', 'qty', 'uom', 'price', 'amount'];
                      const mergedDefs = el.mergedColumns || {};
                      const colWidths = el.columnWidths || {};
                      const sampleRows = (previewDocData.lines || []).slice(0, 7);

                      return (
                        <div className="w-full h-full overflow-hidden">
                          <table className="w-full border-collapse">
                            <thead>
                              <tr
                                style={{
                                  backgroundColor: el.headerBg || '#ffffff',
                                  color: el.headerColor || '#000000',
                                  fontFamily: fontFamilyToCss(el.headerFontFamily),
                                  fontSize: `${Number(el.headerFontSize || 8.5) * 1.15}px`,
                                  ...fontStyleToCss(el.headerFontWeight || 'bold'),
                                  borderTop: el.headerBorderTop !== false ? `${Math.max(1, Number(el.headerBorderWidth || 0.4) * 3)}px solid ${el.headerBorderColor || '#000000'}` : 'none',
                                  borderBottom: el.headerBorderBottom !== false ? `${Math.max(1, Number(el.headerBorderWidth || 0.4) * 3)}px solid ${el.headerBorderColor || '#000000'}` : 'none',
                                }}
                              >
                                {cols.map((cid) => {
                                  const def = ALL_AR_TABLE_COLUMNS.find((c) => c.id === cid);
                                  const label = mergedDefs[cid]?.label || def?.label || cid;
                                  const pct = Number(colWidths[cid] || 0);
                                  return (
                                    <th
                                      key={cid}
                                      className="py-1 px-1.5"
                                      style={{
                                        textAlign: def?.align || 'left',
                                        width: pct > 0 ? `${pct}%` : undefined,
                                      }}
                                    >
                                      {label}
                                    </th>
                                  );
                                })}
                              </tr>
                            </thead>
                            <tbody
                              style={{
                                backgroundColor: el.bodyBg || '#ffffff',
                                color: el.bodyColor || '#000000',
                                fontFamily: fontFamilyToCss(el.bodyFontFamily),
                                fontSize: `${Number(el.bodyFontSize || 8.5) * 1.15}px`,
                                ...fontStyleToCss(el.bodyFontWeight || 'normal'),
                              }}
                            >
                              {sampleRows.map((ln, rIdx) => {
                                const isLast = rIdx === sampleRows.length - 1;
                                const borderBottom =
                                  isLast && el.lastRowBorderBottom !== false
                                    ? `${Math.max(1, Number(el.lastRowBorderWidth || 0.4) * 3)}px solid ${el.lastRowBorderColor || '#000000'}`
                                    : el.bodyBorderBottom
                                    ? `${Math.max(1, Number(el.bodyBorderWidth || 0.2) * 3)}px solid ${el.bodyBorderColor || '#e2e8f0'}`
                                    : 'none';
                                return (
                                  <tr key={rIdx} style={{ borderBottom }}>
                                    {cols.map((cid) => {
                                      const def = ALL_AR_TABLE_COLUMNS.find((c) => c.id === cid);
                                      let val = '-';
                                      if (mergedDefs[cid]) {
                                        const getF = (fid) =>
                                          fid === 'product_code'
                                            ? ln.product_code || ln.product_value || '-'
                                            : fid === 'product_name'
                                            ? ln.product_name || '-'
                                            : fid === 'description'
                                            ? ln.description || '-'
                                            : '-';
                                        val = `${getF(mergedDefs[cid].field1)}\n${getF(mergedDefs[cid].field2)}`;
                                      } else if (cid === 'no') val = String(rIdx + 1);
                                      else if (cid === 'line') val = String(ln.line ?? (rIdx + 1) * 10);
                                      else if (cid === 'product_code') val = ln.product_code || ln.product_value || '-';
                                      else if (cid === 'product_name') val = ln.product_name || '-';
                                      else if (cid === 'product_code_name') val = `${ln.product_code || ln.product_value || ''}\n${ln.product_name || ''}`;
                                      else if (cid === 'qty') val = Number(ln.qtyinvoiced ?? ln.qty_invoiced ?? 0).toLocaleString('en-US');
                                      else if (cid === 'uom') val = ln.uom_name || 'PCS';
                                      else if (cid === 'price') val = Number(ln.priceactual ?? ln.price_actual ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2 });
                                      else if (cid === 'tax') val = Number(ln.taxamt ?? ln.tax_amount ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2 });
                                      else if (cid === 'amount') val = Number(ln.linenetamt ?? ln.line_net_amt ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2 });
                                      else if (cid === 'description') val = ln.description || '-';

                                      return (
                                        <td
                                          key={cid}
                                          className="py-1 px-1.5 align-top whitespace-pre-line"
                                          style={{
                                            textAlign: def?.align || 'left',
                                            fontWeight: cid === 'product_code_name' ? 700 : undefined,
                                          }}
                                        >
                                          {val}
                                        </td>
                                      );
                                    })}
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      );
                    })()}

                    {/* AR TOTALS */}
                    {el.type === 'ar_totals' && (
                      <div
                        className="w-full h-full leading-snug"
                        style={{
                          fontFamily: fontFamilyToCss(el.fontFamily),
                          fontSize: `${Number(el.fontSize || 8.5) * 1.15}px`,
                          color: el.color || '#000000',
                        }}
                      >
                        <table className="w-full">
                          <tbody>
                            <tr>
                              <td className="text-right pr-3 py-0.5">Subtotal : {enrichedPreview.currency_code}</td>
                              <td className="text-right py-0.5">{enrichedPreview.subtotal}</td>
                            </tr>
                            {el.showDppNilaiLain !== false && (
                              <tr>
                                <td className="text-right pr-3 py-0.5">DPP Nilai Lain :</td>
                                <td className="text-right py-0.5">{enrichedPreview.dpp_nilai_lain}</td>
                              </tr>
                            )}
                            <tr>
                              <td className="text-right pr-3 py-0.5">{el.taxLabel || 'PPN 12%'} :</td>
                              <td className="text-right py-0.5">{enrichedPreview.tax_amount}</td>
                            </tr>
                            {el.showOtherTax && (
                              <tr>
                                <td className="text-right pr-3 py-0.5">Other Tax :</td>
                                <td className="text-right py-0.5">{enrichedPreview.other_tax}</td>
                              </tr>
                            )}
                            <tr style={{ borderTop: `1px solid ${el.color || '#000000'}` }} className="font-bold">
                              <td className="text-right pr-3 pt-1">Total : {enrichedPreview.currency_code}</td>
                              <td className="text-right pt-1">{enrichedPreview.grand_total}</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* AR SIGNATORY */}
                    {el.type === 'ar_signatory' && (
                      <div
                        className="w-full h-full flex flex-col justify-between text-center"
                        style={{
                          fontFamily: fontFamilyToCss(el.fontFamily),
                          fontSize: `${Number(el.fontSize || 8.5) * 1.15}px`,
                          color: el.color || '#000000',
                        }}
                      >
                        <div>{el.greeting || 'Your faithfully,'}</div>
                        <div>
                          <div
                            className="font-bold pb-0.5 mx-4"
                            style={{ borderBottom: `1px solid ${el.color || '#000000'}` }}
                          >
                            {el.signatoryName || 'Nur Aini'}
                          </div>
                          <div className="pt-0.5">{el.signatoryTitle || 'FAT Dept.'}</div>
                        </div>
                      </div>
                    )}

                    {/* Resize Handle */}
                    {isSel && (
                      <div
                        onMouseDown={(e) => startDrag(e, el, 'resize')}
                        className="absolute -right-1.5 -bottom-1.5 w-3.5 h-3.5 bg-orange-500 border-2 border-white rounded-sm cursor-se-resize z-30"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* RIGHT INSPECTOR PANEL (3 cols) */}
        <div className={`xl:col-span-3 rounded-2xl border overflow-hidden ${isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
          {selectedEl ? (
            <>
              <div className="px-4 py-2.5 bg-orange-500 text-white flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider">{selectedEl.type}</span>
                <button
                  type="button"
                  onClick={() => deleteElement(selectedEl.id)}
                  className="p-1 rounded hover:bg-orange-600 cursor-pointer"
                  title="Delete Element"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="p-4 space-y-4 text-xs max-h-[720px] overflow-y-auto">
                {/* COMMON */}
                <div className="space-y-2.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-orange-500">Common</div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">Name</label>
                    <input
                      type="text"
                      value={selectedEl.name || ''}
                      onChange={(e) => updateElement(selectedEl.id, { name: e.target.value })}
                      className={`w-full h-8 px-2.5 rounded-lg border outline-none ${isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">Band Group</label>
                    <select
                      value={selectedEl.band || 'header'}
                      onChange={(e) => updateElement(selectedEl.id, { band: e.target.value })}
                      className={`w-full h-8 px-2 rounded-lg border outline-none ${isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`}
                    >
                      <option value="header">Header</option>
                      <option value="body">Body (Flow / Table)</option>
                      <option value="footer">Footer</option>
                    </select>
                  </div>
                  {((selectedEl.band || 'header') === 'header' || selectedEl.band === 'footer') && (
                    <label className="flex items-center gap-2 cursor-pointer select-none pt-1">
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center transition ${
                          selectedEl.repeatOnEveryPage
                            ? 'bg-gradient-to-br from-cyan-500 to-indigo-500 border-cyan-500'
                            : isDark
                            ? 'bg-slate-900 border-slate-700'
                            : 'bg-white border-slate-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(selectedEl.repeatOnEveryPage)}
                          onChange={(e) => updateElement(selectedEl.id, { repeatOnEveryPage: e.target.checked })}
                          className="sr-only"
                        />
                        {selectedEl.repeatOnEveryPage && <Check className="w-3 h-3 text-white stroke-[3]" />}
                      </span>
                      <span className={isDark ? 'text-slate-200' : 'text-slate-700'}>
                        Repeat on every page
                      </span>
                    </label>
                  )}
                </div>

                {/* LAYOUT MM */}
                <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-orange-500">Layout (mm)</div>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { k: 'x', l: 'X' },
                      { k: 'y', l: 'Y' },
                      { k: 'w', l: 'Width' },
                      { k: 'h', l: 'Height' },
                    ].map(({ k, l }) => (
                      <div key={k}>
                        <label className="block text-[10px] text-slate-400 mb-0.5">{l}</label>
                        <input
                          type="number"
                          value={selectedEl[k] ?? 0}
                          onChange={(e) => updateElement(selectedEl.id, { [k]: Number(e.target.value) })}
                          className={`w-full h-8 px-2 rounded-lg border outline-none ${isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`}
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* TEXTBOX INSPECTOR */}
                {selectedEl.type === 'textbox' && (
                  <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-orange-500">Text &amp; Font</div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">Content (supports {'{{field}}'})</label>
                      <textarea
                        rows={4}
                        value={selectedEl.value || ''}
                        onChange={(e) => updateElement(selectedEl.id, { value: e.target.value })}
                        className={`w-full p-2 rounded-lg border outline-none resize-y ${isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-0.5">Font Family</label>
                        <select
                          value={selectedEl.fontFamily || 'helvetica'}
                          onChange={(e) => updateElement(selectedEl.id, { fontFamily: e.target.value })}
                          className={`w-full h-8 px-2 rounded-lg border outline-none ${isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`}
                        >
                          <option value="helvetica">Helvetica</option>
                          <option value="times">Times</option>
                          <option value="courier">Courier</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-0.5">Size (pt)</label>
                        <input
                          type="number"
                          step="0.5"
                          value={selectedEl.fontSize ?? 9}
                          onChange={(e) => updateElement(selectedEl.id, { fontSize: Number(e.target.value) })}
                          className={`w-full h-8 px-2 rounded-lg border outline-none ${isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-0.5">Font Style</label>
                        <select
                          value={selectedEl.fontWeight || 'normal'}
                          onChange={(e) => updateElement(selectedEl.id, { fontWeight: e.target.value })}
                          className={`w-full h-8 px-2 rounded-lg border outline-none ${isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`}
                        >
                          <option value="normal">Normal</option>
                          <option value="bold">Bold</option>
                          <option value="italic">Italic</option>
                          <option value="bolditalic">Bold Italic</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-0.5">Align</label>
                        <select
                          value={selectedEl.align || 'left'}
                          onChange={(e) => updateElement(selectedEl.id, { align: e.target.value })}
                          className={`w-full h-8 px-2 rounded-lg border outline-none ${isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`}
                        >
                          <option value="left">Left</option>
                          <option value="center">Center</option>
                          <option value="right">Right</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">Font Color</label>
                      <div className="flex items-center gap-2">
                        {FONT_COLOR_PRESETS.map((c) => (
                          <button
                            key={c.value}
                            type="button"
                            onClick={() => updateElement(selectedEl.id, { color: c.value })}
                            title={c.label}
                            style={{ backgroundColor: c.value }}
                            className={`w-6 h-6 rounded-full cursor-pointer transition ${
                              selectedEl.color === c.value ? 'ring-2 ring-offset-2 ring-orange-500' : 'opacity-80 hover:opacity-100'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                    <label className="flex items-center gap-2 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={Boolean(selectedEl.border)}
                        onChange={(e) => updateElement(selectedEl.id, { border: e.target.checked })}
                        className="accent-orange-500"
                      />
                      <span>Show Box Border</span>
                    </label>
                  </div>
                )}

                {/* TABLE INSPECTOR */}
                {selectedEl.type === 'table' && (
                  <div className="space-y-4 pt-3 border-t border-slate-200 dark:border-slate-800">
                    {/* Header Font */}
                    <div className="space-y-2">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-orange-500">Table Header Font &amp; Border</div>
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={selectedEl.headerFontFamily || 'helvetica'}
                          onChange={(e) => updateElement(selectedEl.id, { headerFontFamily: e.target.value })}
                          className={`h-8 px-2 rounded-lg border outline-none ${isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`}
                        >
                          <option value="helvetica">Helvetica</option>
                          <option value="times">Times</option>
                          <option value="courier">Courier</option>
                        </select>
                        <input
                          type="number"
                          step="0.5"
                          value={selectedEl.headerFontSize ?? 8.5}
                          onChange={(e) => updateElement(selectedEl.id, { headerFontSize: Number(e.target.value) })}
                          className={`h-8 px-2 rounded-lg border outline-none ${isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`}
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        {FONT_COLOR_PRESETS.map((c) => (
                          <button
                            key={c.value}
                            type="button"
                            onClick={() => updateElement(selectedEl.id, { headerColor: c.value })}
                            title={c.label}
                            style={{ backgroundColor: c.value }}
                            className={`w-5 h-5 rounded-full cursor-pointer ${
                              selectedEl.headerColor === c.value ? 'ring-2 ring-offset-1 ring-orange-500' : 'opacity-80'
                            }`}
                          />
                        ))}
                      </div>
                      <div className="flex flex-wrap gap-3 pt-1">
                        <label className="flex items-center gap-1.5 cursor-pointer text-[11px]">
                          <input
                            type="checkbox"
                            checked={selectedEl.headerBorderTop !== false}
                            onChange={(e) => updateElement(selectedEl.id, { headerBorderTop: e.target.checked })}
                            className="accent-orange-500"
                          />
                          <span>Top Border</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer text-[11px]">
                          <input
                            type="checkbox"
                            checked={selectedEl.headerBorderBottom !== false}
                            onChange={(e) => updateElement(selectedEl.id, { headerBorderBottom: e.target.checked })}
                            className="accent-orange-500"
                          />
                          <span>Bottom Border</span>
                        </label>
                      </div>
                    </div>

                    {/* Body Font */}
                    <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-500">Table Body Font &amp; Borders</div>
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={selectedEl.bodyFontFamily || 'helvetica'}
                          onChange={(e) => updateElement(selectedEl.id, { bodyFontFamily: e.target.value })}
                          className={`h-8 px-2 rounded-lg border outline-none ${isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`}
                        >
                          <option value="helvetica">Helvetica</option>
                          <option value="times">Times</option>
                          <option value="courier">Courier</option>
                        </select>
                        <input
                          type="number"
                          step="0.5"
                          value={selectedEl.bodyFontSize ?? 8.5}
                          onChange={(e) => updateElement(selectedEl.id, { bodyFontSize: Number(e.target.value) })}
                          className={`h-8 px-2 rounded-lg border outline-none ${isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`}
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        {FONT_COLOR_PRESETS.map((c) => (
                          <button
                            key={c.value}
                            type="button"
                            onClick={() => updateElement(selectedEl.id, { bodyColor: c.value })}
                            title={c.label}
                            style={{ backgroundColor: c.value }}
                            className={`w-5 h-5 rounded-full cursor-pointer ${
                              selectedEl.bodyColor === c.value ? 'ring-2 ring-offset-1 ring-orange-500' : 'opacity-80'
                            }`}
                          />
                        ))}
                      </div>
                      <div className="flex flex-wrap gap-3 pt-1">
                        <label className="flex items-center gap-1.5 cursor-pointer text-[11px]">
                          <input
                            type="checkbox"
                            checked={Boolean(selectedEl.bodyBorderBottom)}
                            onChange={(e) => updateElement(selectedEl.id, { bodyBorderBottom: e.target.checked })}
                            className="accent-cyan-500"
                          />
                          <span>Row Border</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer text-[11px]">
                          <input
                            type="checkbox"
                            checked={selectedEl.lastRowBorderBottom !== false}
                            onChange={(e) => updateElement(selectedEl.id, { lastRowBorderBottom: e.target.checked })}
                            className="accent-cyan-500"
                          />
                          <span>Last Row Border</span>
                        </label>
                      </div>
                    </div>

                    {/* Columns Drag & Drop + % Width */}
                    <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-orange-500">
                        Columns (Drag to Reorder &amp; Width %)
                      </div>
                      <div className="space-y-1">
                        {(selectedEl.columns || []).map((cid) => {
                          const def = ALL_AR_TABLE_COLUMNS.find((c) => c.id === cid);
                          const label = selectedEl.mergedColumns?.[cid]?.label || def?.label || cid;
                          return (
                            <div
                              key={cid}
                              draggable
                              onDragStart={() => setDragColId(cid)}
                              onDragOver={(e) => {
                                e.preventDefault();
                                setDragOverColId(cid);
                              }}
                              onDrop={() => {
                                if (!dragColId || dragColId === cid) return;
                                const cur = [...(selectedEl.columns || [])];
                                const fromIdx = cur.indexOf(dragColId);
                                const toIdx = cur.indexOf(cid);
                                if (fromIdx < 0 || toIdx < 0) return;
                                cur.splice(fromIdx, 1);
                                cur.splice(toIdx, 0, dragColId);
                                updateElement(selectedEl.id, { columns: cur });
                                setDragColId(null);
                                setDragOverColId(null);
                              }}
                              className={`flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg border text-[10px] cursor-grab ${
                                dragOverColId === cid
                                  ? 'border-orange-500 bg-orange-500/10'
                                  : isDark
                                  ? 'bg-slate-900 border-slate-800'
                                  : 'bg-slate-50 border-slate-200'
                              }`}
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <GripVertical className="w-3 h-3 text-slate-400 shrink-0" />
                                <span className="truncate font-semibold">{label}</span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <input
                                  type="number"
                                  min="4"
                                  max="80"
                                  value={selectedEl.columnWidths?.[cid] ?? ''}
                                  onChange={(e) =>
                                    updateElement(selectedEl.id, {
                                      columnWidths: {
                                        ...(selectedEl.columnWidths || {}),
                                        [cid]: Number(e.target.value),
                                      },
                                    })
                                  }
                                  placeholder="%"
                                  className={`w-11 h-6 px-1 rounded border text-right text-[10px] outline-none ${
                                    isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-white border-slate-200'
                                  }`}
                                />
                                <span className="text-[9px] text-slate-400">%</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateElement(selectedEl.id, {
                                      columns: (selectedEl.columns || []).filter((c) => c !== cid),
                                    })
                                  }
                                  className="text-rose-500 hover:text-rose-600 p-0.5 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Add Column pills */}
                      <div className="flex flex-wrap gap-1 pt-1">
                        {ALL_AR_TABLE_COLUMNS.filter((c) => !(selectedEl.columns || []).includes(c.id)).map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() =>
                              updateElement(selectedEl.id, {
                                columns: [...(selectedEl.columns || []), c.id],
                              })
                            }
                            className={`px-2 py-0.5 rounded border text-[9px] cursor-pointer ${
                              isDark ? 'bg-slate-900 border-slate-700 text-cyan-400' : 'bg-slate-50 border-slate-200 text-indigo-600'
                            }`}
                          >
                            + {c.label}
                          </button>
                        ))}
                      </div>

                      {/* Merge 2-line column builder */}
                      <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                        <div className="text-[10px] font-bold text-slate-400">Merge 2 Fields (2-Line Column)</div>
                        <input
                          type="text"
                          value={mergeLabel}
                          onChange={(e) => setMergeLabel(e.target.value)}
                          placeholder="Column Header"
                          className={`w-full h-7 px-2 rounded border text-[10px] outline-none ${isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`}
                        />
                        <div className="grid grid-cols-2 gap-1.5">
                          <select
                            value={mergeField1}
                            onChange={(e) => setMergeField1(e.target.value)}
                            className={`h-7 px-1 rounded border text-[10px] outline-none ${isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`}
                          >
                            {ALL_AR_TABLE_COLUMNS.map((c) => (
                              <option key={c.id} value={c.id}>{c.label}</option>
                            ))}
                          </select>
                          <select
                            value={mergeField2}
                            onChange={(e) => setMergeField2(e.target.value)}
                            className={`h-7 px-1 rounded border text-[10px] outline-none ${isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`}
                          >
                            {ALL_AR_TABLE_COLUMNS.map((c) => (
                              <option key={c.id} value={c.id}>{c.label}</option>
                            ))}
                          </select>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const mid = `merged_${Date.now()}`;
                            updateElement(selectedEl.id, {
                              columns: [...(selectedEl.columns || []), mid],
                              mergedColumns: {
                                ...(selectedEl.mergedColumns || {}),
                                [mid]: { label: mergeLabel || 'Merged', field1: mergeField1, field2: mergeField2 },
                              },
                            });
                          }}
                          className="w-full py-1 rounded-lg bg-indigo-500/15 text-indigo-500 border border-indigo-500/30 text-[10px] font-bold cursor-pointer hover:bg-indigo-500/25"
                        >
                          + Add Merged Column
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* AR TOTALS INSPECTOR */}
                {selectedEl.type === 'ar_totals' && (
                  <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-orange-500">Invoice Totals</div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-0.5">Tax Label</label>
                      <input
                        type="text"
                        value={selectedEl.taxLabel || 'PPN 12%'}
                        onChange={(e) => updateElement(selectedEl.id, { taxLabel: e.target.value })}
                        className={`w-full h-8 px-2.5 rounded-lg border outline-none ${isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`}
                      />
                    </div>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedEl.showDppNilaiLain !== false}
                        onChange={(e) => updateElement(selectedEl.id, { showDppNilaiLain: e.target.checked })}
                        className="accent-orange-500"
                      />
                      <span>Show DPP Nilai Lain (11/12)</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(selectedEl.showOtherTax)}
                        onChange={(e) => updateElement(selectedEl.id, { showOtherTax: e.target.checked })}
                        className="accent-orange-500"
                      />
                      <span>Show Other Tax (Withholding)</span>
                    </label>
                  </div>
                )}

                {/* AR SIGNATORY INSPECTOR */}
                {selectedEl.type === 'ar_signatory' && (
                  <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-orange-500">Signatory Details</div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-0.5">Greeting</label>
                      <input
                        type="text"
                        value={selectedEl.greeting || 'Your faithfully,'}
                        onChange={(e) => updateElement(selectedEl.id, { greeting: e.target.value })}
                        className={`w-full h-8 px-2.5 rounded-lg border outline-none ${isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-0.5">Signatory Name</label>
                      <input
                        type="text"
                        value={selectedEl.signatoryName || ''}
                        onChange={(e) => updateElement(selectedEl.id, { signatoryName: e.target.value })}
                        className={`w-full h-8 px-2.5 rounded-lg border outline-none ${isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-0.5">Signatory Title</label>
                      <input
                        type="text"
                        value={selectedEl.signatoryTitle || ''}
                        onChange={(e) => updateElement(selectedEl.id, { signatoryTitle: e.target.value })}
                        className={`w-full h-8 px-2.5 rounded-lg border outline-none ${isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`}
                      />
                    </div>
                  </div>
                )}

                {/* QRCODE INSPECTOR */}
                {selectedEl.type === 'qrcode' && (
                  <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-orange-500">QR Data</div>
                    <input
                      type="text"
                      value={selectedEl.value || ''}
                      onChange={(e) => updateElement(selectedEl.id, { value: e.target.value })}
                      className={`w-full h-8 px-2.5 rounded-lg border outline-none ${isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`}
                    />
                  </div>
                )}

                {/* LINE INSPECTOR */}
                {selectedEl.type === 'line' && (
                  <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-orange-500">Line Style</div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-0.5">Thickness (mm)</label>
                      <input
                        type="number"
                        step="0.1"
                        value={selectedEl.borderWidth ?? 0.4}
                        onChange={(e) => updateElement(selectedEl.id, { borderWidth: Number(e.target.value) })}
                        className={`w-full h-8 px-2.5 rounded-lg border outline-none ${isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`}
                      />
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      {FONT_COLOR_PRESETS.map((c) => (
                        <button
                          key={c.value}
                          type="button"
                          onClick={() => updateElement(selectedEl.id, { color: c.value })}
                          title={c.label}
                          style={{ backgroundColor: c.value }}
                          className={`w-5 h-5 rounded-full cursor-pointer ${
                            selectedEl.color === c.value ? 'ring-2 ring-offset-1 ring-orange-500' : 'opacity-80'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="p-6 text-center text-xs text-slate-400">
              Click any element on the canvas to edit its properties.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
