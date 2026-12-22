import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import Select from 'react-select';
import { getCustomSelectStyles } from '../../../components/ui/selectStyles';
import {
  Printer,
  Plus,
  Copy,
  Trash2,
  Star,
  Save,
  Loader2,
  Download,
  CheckCircle2,
  Sparkles,
  X,
  Type,
  QrCode,
  Table2,
  Minus,
  PenTool,
  FileText,
  Eye,
  LayoutGrid,
  RotateCcw,
  Settings,
  ArrowLeft,
  GripVertical,
  Image as ImageIcon,
} from 'lucide-react';
import { customerShipmentApi } from '../../../api/customerShipment';
import {
  generateCustomerShipmentPdf,
  SAMPLE_SHIPMENT_DATA,
  DEFAULT_CANVAS_ELEMENTS,
  DEFAULT_TENANT_LOGO_URL,
  PAPER_DIMENSIONS_MM,
  SHIPMENT_BINDING_FIELDS,
  ALL_TABLE_COLUMNS,
  resolveBindings,
} from '../../../utils/customerShipmentPdfGenerator';

const PX_PER_MM = 3.1; // Crisp zoom scale for A4 (210mm -> 651px)

const FONT_COLOR_PRESETS = [
  { label: 'Black', value: '#000000' },
  { label: 'Navy Blue', value: '#1e3a8a' },
  { label: 'Blue', value: '#2563eb' },
  { label: 'Green', value: '#16a34a' },
  { label: 'Red', value: '#dc2626' },
];

function cloneDefaultElements() {
  return JSON.parse(JSON.stringify(DEFAULT_CANVAS_ELEMENTS));
}

export default function PrintOutStudioTab({ isDark }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [templates, setTemplates] = useState([]);
  const [selectedTplId, setSelectedTplId] = useState('');
  const [filePath, setFilePath] = useState('');
  const [toast, setToast] = useState(null);

  // Studio screen: 'list' (card gallery) | 'editor' (visual designer)
  const [studioScreen, setStudioScreen] = useState('list');

  // Studio view mode: 'design' | 'preview'
  const [viewMode, setViewMode] = useState('design');
  const [selectedElId, setSelectedElId] = useState('el-title');
  const [newSigCol, setNewSigCol] = useState('');

  // Preview PDF state
  const [previewUrl, setPreviewUrl] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);

  // Real Document No selector
  const [docList, setDocList] = useState([]);
  const [previewDocId, setPreviewDocId] = useState('sample');
  const [tenantLogoBase64, setTenantLogoBase64] = useState('');
  const [previewDocData, setPreviewDocData] = useState(SAMPLE_SHIPMENT_DATA);
  const [docLoading, setDocLoading] = useState(false);

  // Drag / Resize refs
  const dragStateRef = useRef(null);

  // Table column drag-and-drop state
  const [dragColId, setDragColId] = useState(null);
  const [dragOverColId, setDragOverColId] = useState(null);
  const [copiedToken, setCopiedToken] = useState('');
  const [mergeLabel, setMergeLabel] = useState('Product ID / Name');
  const [mergeField1, setMergeField1] = useState('product_code');
  const [mergeField2, setMergeField2] = useState('product_name');

  const activeTemplate = templates.find((t) => t.id === selectedTplId) || templates[0] || null;
  const elements =
    Array.isArray(activeTemplate?.canvas_elements) && activeTemplate.canvas_elements.length > 0
      ? activeTemplate.canvas_elements
      : DEFAULT_CANVAS_ELEMENTS;
  const selectedEl = elements.find((e) => e.id === selectedElId) || null;

  const basePaper = PAPER_DIMENSIONS_MM[activeTemplate?.paper_size || 'A4'] || PAPER_DIMENSIONS_MM.A4;
  const rawW = Number(activeTemplate?.custom_width_mm || 0) > 0 ? Number(activeTemplate.custom_width_mm) : basePaper.w;
  const rawH = Number(activeTemplate?.custom_height_mm || 0) > 0 ? Number(activeTemplate.custom_height_mm) : basePaper.h;
  const paperW = activeTemplate?.orientation === 'landscape' ? rawH : rawW;
  const paperH = activeTemplate?.orientation === 'landscape' ? rawW : rawH;
  const customSelectStyles = useMemo(() => getCustomSelectStyles(isDark), [isDark]);

  const previewDocOptions = useMemo(
    () => [
      { value: 'sample', label: 'Sample Data (Demo)' },
      ...docList.slice(0, 10).map((d) => ({
        value: String(d.m_inout_id),
        label: d.documentno || `#${d.m_inout_id}`,
      })),
    ],
    [docList]
  );

  const loadConfigs = useCallback(async () => {
    setLoading(true);
    try {
      const [cfgRes, listRes] = await Promise.all([
        customerShipmentApi.getPrintConfigs(),
        customerShipmentApi.getShipments({ page: 1, limit: 10 }).catch(() => null),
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
        setFilePath(cfgRes.data.file_path || '');
        if (cfgRes.data.logo_base64) {
          setTenantLogoBase64(cfgRes.data.logo_base64);
          setPreviewDocData((prev) => ({
            ...prev,
            shipment: {
              ...prev.shipment,
              logo_base64: prev.shipment?.logo_base64 || cfgRes.data.logo_base64,
            },
          }));
        }
        if (list.length > 0) {
          const def = list.find((t) => t.is_default) || list[0];
          setSelectedTplId(def.id);
          setSelectedElId(def.canvas_elements?.[0]?.id || '');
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
  }, []);

  useEffect(() => {
    loadConfigs();
  }, [loadConfigs]);

  // Load real document when previewDocId changes
  useEffect(() => {
    if (previewDocId === 'sample') {
      setPreviewDocData({
        ...SAMPLE_SHIPMENT_DATA,
        shipment: {
          ...SAMPLE_SHIPMENT_DATA.shipment,
          logo_base64: tenantLogoBase64 || SAMPLE_SHIPMENT_DATA.shipment?.logo_base64 || '',
        },
      });
      return;
    }
    let cancelled = false;
    setDocLoading(true);
    Promise.all([
      customerShipmentApi.getDetail(previewDocId),
      customerShipmentApi.getLines(previewDocId, { page: 1, per_page: 200 }),
    ])
      .then(([detRes, linesRes]) => {
        if (cancelled) return;
        if (detRes?.success && detRes.data) {
          setPreviewDocData({
            shipment: detRes.data,
            lines: linesRes?.data?.data || [],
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
  }, [previewDocId]);

  // Generate PDF when in preview mode
  useEffect(() => {
    if (viewMode !== 'preview' || !activeTemplate) return;
    let active = true;
    setPreviewLoading(true);
    (async () => {
      try {
        const doc = await generateCustomerShipmentPdf(
          previewDocData.shipment,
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
        prev.map((t) => (t.id === activeTemplate.id ? { ...t, ...patch } : t))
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
          const cur = Array.isArray(t.canvas_elements) && t.canvas_elements.length > 0 ? t.canvas_elements : cloneDefaultElements();
          return {
            ...t,
            canvas_elements: cur.map((el) => (el.id === elId ? { ...el, ...patch } : el)),
          };
        })
      );
    },
    [activeTemplate]
  );

  // Mouse move / up for free drag & resize on grid canvas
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
        const nh = Math.max(5, Math.min(paperH - ds.origY, ds.origH + dyMm));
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
        x: 20,
        y: 30,
        w: 70,
        h: 10,
        value: 'New TextBox',
        fontFamily: 'helvetica',
        fontSize: 10,
        fontWeight: 'normal',
        align: 'left',
        color: '#0f172a',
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
        h: 13,
      };
    } else if (type === 'surat_jalan_header') {
      newEl = {
        id,
        type: 'surat_jalan_header',
        band: 'header',
        name: `ShipmentHeader${elements.length + 1}`,
        x: 12,
        y: 34,
        w: 186,
        h: 64,
        value: 'Surat Jalan',
        fontFamily: 'helvetica',
        fontSize: 8.5,
        color: '#000000',
        borderColor: '#000000',
        borderWidth: 0.35,
      };
    } else if (type === 'qrcode') {
      newEl = {
        id,
        type: 'qrcode',
        band: 'header',
        name: `QRCode${elements.length + 1}`,
        x: 165,
        y: 12,
        w: 24,
        h: 24,
        value: 'DOC:{{documentno}}|SO:{{so_documentno}}',
      };
    } else if (type === 'line') {
      newEl = {
        id,
        type: 'line',
        band: 'header',
        name: `Line${elements.length + 1}`,
        x: 12,
        y: 44,
        w: 186,
        h: 3,
        color: '#94a3b8',
        borderWidth: 0.5,
      };
    } else if (type === 'table') {
      newEl = {
        id,
        type: 'table',
        band: 'body',
        name: `ItemsTable${elements.length + 1}`,
        x: 12,
        y: 90,
        w: 186,
        h: 90,
        headerBg: '#1e3a8a',
        headerColor: '#ffffff',
        fontSize: 8.2,
        columns: ['line', 'product_code', 'product_name', 'locator', 'qty', 'uom'],
      };
    } else if (type === 'shipment_footer') {
      newEl = {
        id,
        type: 'shipment_footer',
        band: 'footer',
        name: `ShipmentFooter${elements.length + 1}`,
        x: 12,
        y: 252,
        w: 186,
        h: 34,
        fontFamily: 'helvetica',
        fontSize: 8.5,
        color: '#000000',
        borderColor: '#000000',
        borderWidth: 0.35,
      };
    } else if (type === 'signature') {
      newEl = {
        id,
        type: 'signature',
        band: 'footer',
        name: `Signature${elements.length + 1}`,
        x: 12,
        y: 245,
        w: 186,
        h: 30,
        columns: ['Prepared By', 'Driver', 'Received By'],
        borderColor: '#cbd5e1',
        fontSize: 8,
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
    const id = `style-${Date.now()}`;
    const newTpl = {
      id,
      name: `Custom Layout ${templates.length + 1}`,
      is_default: templates.length === 0,
      paper_size: 'A4',
      orientation: 'portrait',
      accent_color: '#1e3a8a',
      canvas_elements: cloneDefaultElements(),
    };
    setTemplates((prev) => [...prev, newTpl]);
    setSelectedTplId(id);
    setSelectedElId(newTpl.canvas_elements[0]?.id || '');
    setViewMode('design');
    setStudioScreen('editor');
  };

  const handleEditStyle = (tpl) => {
    setSelectedTplId(tpl.id);
    setSelectedElId(tpl.canvas_elements?.[0]?.id || '');
    setViewMode('design');
    setStudioScreen('editor');
  };

  const handleDeleteStyleById = async (tpl) => {
    if (!tpl || templates.length <= 1) return;
    const remaining = templates.filter((t) => t.id !== tpl.id);
    if (tpl.is_default && remaining.length > 0) {
      remaining[0] = { ...remaining[0], is_default: true };
    }
    setTemplates(remaining);
    if (selectedTplId === tpl.id) {
      setSelectedTplId(remaining[0]?.id || '');
    }
    setSaving(true);
    setToast(null);
    try {
      const res = await customerShipmentApi.savePrintConfigs(remaining);
      if (res?.success && res.data?.templates) {
        setTemplates(res.data.templates);
        setToast({ type: 'success', text: `Style "${tpl.name}" deleted.` });
      }
    } catch (err) {
      setToast({
        type: 'error',
        text: err?.response?.data?.message || 'Failed to delete printout style.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicateStyle = () => {
    if (!activeTemplate) return;
    const id = `style-${Date.now()}`;
    const copy = {
      ...activeTemplate,
      id,
      name: `${activeTemplate.name} (Copy)`,
      is_default: false,
      canvas_elements: JSON.parse(JSON.stringify(elements)),
    };
    setTemplates((prev) => [...prev, copy]);
    setSelectedTplId(id);
  };

  const handleSetDefault = () => {
    if (!activeTemplate) return;
    setTemplates((prev) => prev.map((t) => ({ ...t, is_default: t.id === activeTemplate.id })));
  };

  const handleDeleteStyle = () => {
    if (!activeTemplate || templates.length <= 1) return;
    const remaining = templates.filter((t) => t.id !== activeTemplate.id);
    if (activeTemplate.is_default && remaining.length > 0) {
      remaining[0] = { ...remaining[0], is_default: true };
    }
    setTemplates(remaining);
    setSelectedTplId(remaining[0]?.id || '');
  };

  const handleSaveAll = async () => {
    setSaving(true);
    setToast(null);
    try {
      const res = await customerShipmentApi.savePrintConfigs(templates);
      if (res?.success && res.data?.templates) {
        setTemplates(res.data.templates);
        setToast({ type: 'success', text: 'Visual layout saved successfully to JSON config.' });
      }
    } catch (err) {
      setToast({
        type: 'error',
        text: err?.response?.data?.message || 'Failed to save printout styles.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!activeTemplate) return;
    const doc = await generateCustomerShipmentPdf(
      previewDocData.shipment,
      previewDocData.lines,
      { ...activeTemplate, canvas_elements: elements }
    );
    const fname =
      previewDocId === 'sample'
        ? `${activeTemplate.id}-sample.pdf`
        : `${previewDocData.shipment?.documentno || 'shipment'}-${activeTemplate.id}.pdf`;
    doc.save(fname);
  };

  const inputCls = `w-full h-[32px] px-2.5 text-[11px] font-mono border rounded-lg outline-none transition ${
    isDark
      ? 'bg-slate-950 border-slate-700 text-white focus:border-cyan-500'
      : 'bg-white border-slate-200 text-slate-800 focus:border-indigo-500'
  }`;

  if (loading) {
    return (
      <div className="py-14 flex flex-col items-center justify-center text-xs font-mono text-slate-400">
        <Loader2 className="w-6 h-6 animate-spin text-cyan-400 mb-2" />
        <span>Loading Visual Report Designer...</span>
      </div>
    );
  }

  if (studioScreen === 'list') {
    return (
      <div className="space-y-4">
        {/* Card Gallery Header */}
        <div
          className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50/80 border-slate-200'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-500/20 to-amber-500/20 border border-orange-500/30 flex items-center justify-center text-orange-400">
              <Printer className="w-4 h-4" />
            </div>
            <div>
              <h3 className={`text-sm font-bold font-mono ${isDark ? 'text-white' : 'text-slate-900'}`}>
                Print Out Styles
              </h3>
              <p className="text-[11px] font-mono text-slate-400">
                Select a style to edit its visual layout • Saved to {filePath || 'config/customer_shipment_print_configs.json'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleAddStyle}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-mono font-bold bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white shadow-md shadow-indigo-500/20 cursor-pointer transition self-start sm:self-center"
          >
            <Plus className="w-4 h-4" />
            <span>New Style</span>
          </button>
        </div>

        {toast && (
          <div
            className={`flex items-center gap-2 px-4 py-2 rounded-xl border text-xs font-mono ${
              toast.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-400'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toast.text}</span>
          </div>
        )}

        {/* Style Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {templates.map((tpl) => {
            const elCount = Array.isArray(tpl.canvas_elements) ? tpl.canvas_elements.length : 0;
            const customW = Number(tpl.custom_width_mm || 0);
            const customH = Number(tpl.custom_height_mm || 0);
            const paperLabel =
              customW > 0 || customH > 0
                ? `${tpl.paper_size || 'Custom'} (${customW || (PAPER_DIMENSIONS_MM[tpl.paper_size || 'A4']?.w || 210)}×${customH || (PAPER_DIMENSIONS_MM[tpl.paper_size || 'A4']?.h || 297)}mm)`
                : tpl.paper_size || 'A4';
            const orientLabel = (tpl.orientation || 'portrait') === 'landscape' ? 'Landscape' : 'Portrait';
            const accent = tpl.accent_color || '#1e3a8a';

            return (
              <div
                key={tpl.id}
                className={`group rounded-2xl border p-4 flex flex-col justify-between gap-4 transition-all ${
                  isDark
                    ? 'bg-slate-900/90 border-slate-800 hover:border-slate-700'
                    : 'bg-white border-slate-200/90 hover:border-indigo-300 shadow-sm'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border"
                        style={{
                          backgroundColor: `${accent}18`,
                          borderColor: `${accent}44`,
                          color: accent,
                        }}
                      >
                        <FileText className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h4
                          className={`text-sm font-bold font-mono truncate ${
                            isDark ? 'text-white' : 'text-slate-900'
                          }`}
                        >
                          {tpl.name}
                        </h4>
                        <p className="text-[10px] font-mono text-slate-400 truncate">
                          ID: {tpl.id}
                        </p>
                      </div>
                    </div>

                    {tpl.is_default && (
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30 shrink-0">
                        DEFAULT
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                    <span
                      className={`px-2 py-0.5 rounded-md border ${
                        isDark
                          ? 'bg-slate-950 border-slate-800 text-slate-300'
                          : 'bg-slate-50 border-slate-200 text-slate-600'
                      }`}
                    >
                      {paperLabel}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md border ${
                        isDark
                          ? 'bg-slate-950 border-slate-800 text-slate-300'
                          : 'bg-slate-50 border-slate-200 text-slate-600'
                      }`}
                    >
                      {orientLabel}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md border ${
                        isDark
                          ? 'bg-slate-950 border-slate-800 text-cyan-400'
                          : 'bg-cyan-50 border-cyan-200 text-cyan-700'
                      }`}
                    >
                      {elCount} Elements
                    </span>
                  </div>
                </div>

                {/* Card Footer Actions: Gear (Edit Layout) & Trash (Delete) */}
                <div
                  className={`pt-3 border-t flex items-center justify-between gap-2 ${
                    isDark ? 'border-slate-800' : 'border-slate-100'
                  }`}
                >
                  <span className="text-[10px] font-mono text-slate-400 flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full inline-block border border-white/20"
                      style={{ backgroundColor: accent }}
                    />
                    <span>{accent}</span>
                  </span>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleEditStyle(tpl)}
                      title="Edit Layout"
                      aria-label={`Edit Layout ${tpl.name}`}
                      className={`p-2 rounded-xl border transition cursor-pointer ${
                        isDark
                          ? 'bg-slate-950 border-slate-700 text-cyan-400 hover:bg-cyan-500/15 hover:border-cyan-500/40'
                          : 'bg-slate-50 border-slate-200 text-indigo-600 hover:bg-indigo-50 hover:border-indigo-300'
                      }`}
                    >
                      <Settings className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteStyleById(tpl)}
                      disabled={templates.length <= 1 || saving}
                      title={templates.length <= 1 ? 'At least one style is required' : 'Delete Style'}
                      aria-label={`Delete Style ${tpl.name}`}
                      className={`p-2 rounded-xl border transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                        isDark
                          ? 'bg-slate-950 border-slate-700 text-rose-400 hover:bg-rose-500/15 hover:border-rose-500/40'
                          : 'bg-slate-50 border-slate-200 text-rose-600 hover:bg-rose-50 hover:border-rose-300'
                      }`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Studio Top Bar */}
      <div
        className={`p-3.5 rounded-2xl border flex flex-col xl:flex-row xl:items-center justify-between gap-3 ${
          isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50/80 border-slate-200'
        }`}
      >
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setStudioScreen('list')}
            title="Back to Print Out Styles"
            aria-label="Back to Print Out Styles"
            className={`w-9 h-9 rounded-xl border flex items-center justify-center transition cursor-pointer shrink-0 ${
              isDark
                ? 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-500/20 to-amber-500/20 border border-orange-500/30 flex items-center justify-center text-orange-400">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h3 className={`text-sm font-bold font-mono ${isDark ? 'text-white' : 'text-slate-900'}`}>
              Visual Report Designer Studio
            </h3>
            <p className="text-[11px] font-mono text-slate-400">
              Free drag &amp; resize canvas • Saved to {filePath || 'config/customer_shipment_print_configs.json'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Document No Preview Selector */}
          <div className="w-48">
            <Select
              styles={customSelectStyles}
              menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
              menuPosition="fixed"
              options={previewDocOptions}
              value={previewDocOptions.find((o) => o.value === previewDocId) || previewDocOptions[0]}
              onChange={(opt) => setPreviewDocId(opt?.value || 'sample')}
              placeholder="Select Document No..."
            />
          </div>

          {/* Design / Preview Mode Switcher */}
          <div className={`inline-flex p-0.5 rounded-xl border ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-slate-200/70 border-slate-200'}`}>
            <button
              type="button"
              onClick={() => setViewMode('design')}
              title="Design Canvas"
              aria-label="Design Canvas"
              className={`w-[32px] h-[30px] rounded-lg inline-flex items-center justify-center cursor-pointer transition ${
                viewMode === 'design' ? 'bg-orange-500 text-white shadow-sm' : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('preview')}
              title="Live PDF Preview"
              aria-label="Live PDF Preview"
              className={`w-[32px] h-[30px] rounded-lg inline-flex items-center justify-center cursor-pointer transition ${
                viewMode === 'preview' ? 'bg-gradient-to-r from-indigo-500 to-cyan-500 text-white shadow-sm' : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
              }`}
            >
              <Eye className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleAddStyle}
            title="New Style"
            aria-label="New Style"
            className={`w-[34px] h-[34px] rounded-xl border inline-flex items-center justify-center cursor-pointer transition ${
              isDark ? 'bg-slate-900 border-slate-700 text-cyan-400 hover:bg-slate-800' : 'bg-white border-slate-200 text-cyan-600 hover:bg-slate-50'
            }`}
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleDuplicateStyle}
            title="Duplicate Style"
            aria-label="Duplicate Style"
            className={`w-[34px] h-[34px] rounded-xl border inline-flex items-center justify-center cursor-pointer transition ${
              isDark ? 'bg-slate-900 border-slate-700 text-indigo-400 hover:bg-slate-800' : 'bg-white border-slate-200 text-indigo-600 hover:bg-slate-50'
            }`}
          >
            <Copy className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            title="Download PDF"
            aria-label="Download PDF"
            className="w-[34px] h-[34px] rounded-xl border border-cyan-500/30 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-500 inline-flex items-center justify-center cursor-pointer transition"
          >
            <Download className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleSaveAll}
            disabled={saving}
            title="Save All Styles (JSON)"
            aria-label="Save All Styles (JSON)"
            className="w-[34px] h-[34px] rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-600 hover:to-cyan-600 text-white inline-flex items-center justify-center shadow-md shadow-indigo-500/20 cursor-pointer disabled:opacity-50 transition"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {toast && (
        <div
          className={`flex items-center gap-2 px-4 py-2 rounded-xl border text-xs font-mono ${
            toast.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-400'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast.text}</span>
        </div>
      )}

      {/* Style Pills + Paper Settings */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {templates.map((tpl) => {
            const active = tpl.id === activeTemplate?.id;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  setSelectedTplId(tpl.id);
                  setSelectedElId(tpl.canvas_elements?.[0]?.id || '');
                }}
                className={`px-3 py-1.5 rounded-xl border text-xs font-mono font-bold inline-flex items-center gap-2 transition cursor-pointer ${
                  active
                    ? 'bg-orange-500/15 border-orange-500/50 text-orange-400 ring-1 ring-orange-500/30'
                    : isDark
                    ? 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                    : 'bg-white border-slate-200 text-slate-600'
                }`}
              >
                <span>{tpl.name}</span>
                {tpl.is_default && (
                  <span className="px-1.5 py-0.5 rounded text-[9px] bg-amber-500/15 text-amber-400 border border-amber-500/30">
                    DEFAULT
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {activeTemplate && (
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <input
              type="text"
              value={activeTemplate.name}
              onChange={(e) => updateActiveTemplate({ name: e.target.value })}
              className={`h-[30px] px-2.5 rounded-lg border text-[11px] w-44 outline-none ${
                isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-800'
              }`}
              placeholder="Style Name"
            />
            <select
              value={activeTemplate.paper_size || 'A4'}
              onChange={(e) => {
                const nextSize = e.target.value;
                if (nextSize === 'Custom') {
                  updateActiveTemplate({
                    paper_size: 'Custom',
                    custom_width_mm: Number(activeTemplate.custom_width_mm || 0) || basePaper.w,
                    custom_height_mm: Number(activeTemplate.custom_height_mm || 0) || basePaper.h,
                  });
                } else {
                  updateActiveTemplate({
                    paper_size: nextSize,
                    custom_width_mm: 0,
                    custom_height_mm: 0,
                  });
                }
              }}
              className={`h-[30px] px-2 rounded-lg border text-[11px] outline-none ${
                isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-800'
              }`}
            >
              <option value="A4">A4</option>
              <option value="A5">A5</option>
              <option value="Letter">Letter</option>
              <option value="Custom">Custom</option>
            </select>
            <div className="inline-flex items-center gap-1 text-[10px] text-slate-400">
              <span>W</span>
              <input
                type="number"
                min="40"
                max="600"
                step="1"
                value={Number(activeTemplate.custom_width_mm || 0) > 0 ? activeTemplate.custom_width_mm : basePaper.w}
                onChange={(e) =>
                  updateActiveTemplate({
                    custom_width_mm: Math.max(40, Number(e.target.value) || 0),
                  })
                }
                title="Custom Paper Width (mm)"
                className={`h-[30px] w-16 px-2 rounded-lg border text-[11px] text-right outline-none ${
                  isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-800'
                }`}
              />
              <span>× H</span>
              <input
                type="number"
                min="40"
                max="600"
                step="1"
                value={Number(activeTemplate.custom_height_mm || 0) > 0 ? activeTemplate.custom_height_mm : basePaper.h}
                onChange={(e) =>
                  updateActiveTemplate({
                    custom_height_mm: Math.max(40, Number(e.target.value) || 0),
                  })
                }
                title="Custom Paper Height (mm)"
                className={`h-[30px] w-16 px-2 rounded-lg border text-[11px] text-right outline-none ${
                  isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-800'
                }`}
              />
              <span>mm</span>
            </div>
            <select
              value={activeTemplate.orientation || 'portrait'}
              onChange={(e) => updateActiveTemplate({ orientation: e.target.value })}
              className={`h-[30px] px-2 rounded-lg border text-[11px] outline-none ${
                isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-800'
              }`}
            >
              <option value="portrait">Portrait</option>
              <option value="landscape">Landscape</option>
            </select>
            <label
              className={`h-[30px] px-2.5 rounded-lg border inline-flex items-center gap-1.5 text-[11px] font-mono cursor-pointer ${
                activeTemplate.repeat_header !== false
                  ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-400'
                  : isDark
                  ? 'border-slate-700 bg-slate-950 text-slate-400'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
              title="Repeat all Header-grouped elements on every page"
            >
              <input
                type="checkbox"
                checked={activeTemplate.repeat_header !== false}
                onChange={(e) => updateActiveTemplate({ repeat_header: e.target.checked })}
                className="w-3.5 h-3.5 accent-cyan-500 cursor-pointer"
              />
              <span>Loop Header</span>
            </label>
            <label
              className={`h-[30px] px-2.5 rounded-lg border inline-flex items-center gap-1.5 text-[11px] font-mono cursor-pointer ${
                Boolean(activeTemplate.repeat_footer)
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                  : isDark
                  ? 'border-slate-700 bg-slate-950 text-slate-400'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
              title="Repeat all Footer-grouped elements on every page"
            >
              <input
                type="checkbox"
                checked={Boolean(activeTemplate.repeat_footer)}
                onChange={(e) => updateActiveTemplate({ repeat_footer: e.target.checked })}
                className="w-3.5 h-3.5 accent-emerald-500 cursor-pointer"
              />
              <span>Loop Footer</span>
            </label>
            {!activeTemplate.is_default && (
              <button
                type="button"
                onClick={handleSetDefault}
                className="px-2.5 h-[30px] rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-400 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Star className="w-3 h-3" />
                <span>Set Default</span>
              </button>
            )}
            {templates.length > 1 && (
              <button
                type="button"
                onClick={handleDeleteStyle}
                className="p-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-500 cursor-pointer"
                title="Delete Style"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* MAIN WORKSPACE: DESIGN CANVAS vs LIVE PDF PREVIEW */}
      {viewMode === 'preview' ? (
        <div
          className={`rounded-2xl border overflow-hidden h-[760px] relative ${
            isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-100 border-slate-200'
          }`}
        >
          {(previewLoading || docLoading) && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-950/50">
              <Loader2 className="w-7 h-7 animate-spin text-cyan-400" />
            </div>
          )}
          {previewUrl ? (
            <iframe title="Live PDF Preview" src={previewUrl} className="w-full h-full border-0" />
          ) : (
            <div className="h-full flex items-center justify-center text-xs font-mono text-slate-400">
              Generating PDF preview...
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* LEFT: TOOLBOX PALETTE */}
          <div
            className={`xl:col-span-2 rounded-2xl border p-3 space-y-2 ${
              isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-white border-slate-200'
            }`}
          >
            <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400 px-1">
              Add Elements
            </div>
            {[
              { type: 'textbox', label: 'TextBox', icon: Type },
              { type: 'surat_jalan_header', label: 'Shipment Header', icon: FileText },
              { type: 'logo', label: 'Company Logo', icon: ImageIcon },
              { type: 'qrcode', label: 'QR Code', icon: QrCode },
              { type: 'table', label: 'Lines Table', icon: Table2 },
              { type: 'shipment_footer', label: 'Shipment Footer', icon: PenTool },
              { type: 'signature', label: 'Signature', icon: PenTool },
              { type: 'line', label: 'Divider Line', icon: Minus },
            ].map((w) => {
              const Icon = w.icon;
              return (
                <button
                  key={w.type}
                  type="button"
                  onClick={() => addWidget(w.type)}
                  className={`w-full px-3 py-2 rounded-xl border text-left text-xs font-mono font-semibold flex items-center gap-2 transition cursor-pointer ${
                    isDark
                      ? 'bg-slate-900 border-slate-800 text-slate-200 hover:border-orange-500/50 hover:text-orange-400'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-orange-400 hover:text-orange-600'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 text-orange-400 flex-shrink-0" />
                  <span>{w.label}</span>
                </button>
              );
            })}

            <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  const fresh = cloneDefaultElements();
                  updateActiveTemplate({ canvas_elements: fresh });
                  setSelectedElId(fresh[0].id);
                }}
                className="w-full px-2.5 py-1.5 rounded-lg text-[10px] font-mono text-slate-400 hover:text-cyan-400 inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Default</span>
              </button>
            </div>

            {/* Available Default Fields Reference */}
            <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-cyan-400">
                  Available Fields
                </span>
                <span className="text-[9px] font-mono text-slate-400">
                  {SHIPMENT_BINDING_FIELDS.length}
                </span>
              </div>
              <p className="text-[9px] font-mono text-slate-400 px-1 leading-relaxed">
                Click to insert into selected TextBox/QR or copy token.
              </p>
              <div className="max-h-[340px] overflow-y-auto space-y-1 pr-0.5">
                {SHIPMENT_BINDING_FIELDS.map((f) => {
                  const isCopied = copiedToken === f.token;
                  return (
                    <button
                      key={f.token}
                      type="button"
                      onClick={() => {
                        if (selectedEl && (selectedEl.type === 'textbox' || selectedEl.type === 'qrcode')) {
                          const cur = selectedEl.value || '';
                          updateElement(selectedEl.id, {
                            value: cur ? `${cur} ${f.token}` : f.token,
                          });
                        }
                        if (navigator?.clipboard?.writeText) {
                          navigator.clipboard.writeText(f.token).catch(() => {});
                        }
                        setCopiedToken(f.token);
                        setTimeout(() => {
                          setCopiedToken((prev) => (prev === f.token ? '' : prev));
                        }, 1200);
                      }}
                      title={`${f.label} — Click to insert or copy ${f.token}`}
                      className={`w-full px-2 py-1.5 rounded-lg border text-left transition cursor-pointer ${
                        isCopied
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                          : isDark
                          ? 'bg-slate-900/80 border-slate-800 hover:border-cyan-500/40 text-slate-300'
                          : 'bg-slate-50 border-slate-200 hover:border-indigo-300 text-slate-700'
                      }`}
                    >
                      <div className="text-[10px] font-mono font-bold text-cyan-500 dark:text-cyan-400 truncate">
                        {isCopied ? 'Copied / Inserted!' : f.token}
                      </div>
                      <div className="text-[9px] font-mono text-slate-400 truncate">
                        {f.label}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* CENTER: INTERACTIVE GRID CANVAS */}
          <div
            className={`xl:col-span-7 rounded-2xl border overflow-auto p-5 flex justify-center min-h-[760px] ${
              isDark ? 'bg-slate-950/90 border-slate-800' : 'bg-stone-100 border-slate-200'
            }`}
            onClick={() => setSelectedElId('')}
          >
            <div
              className="relative bg-white shadow-2xl border border-slate-300 select-none flex-shrink-0"
              style={{
                width: paperW * PX_PER_MM,
                height: paperH * PX_PER_MM,
                backgroundImage:
                  'linear-gradient(to right, rgba(203,213,225,0.4) 1px, transparent 1px), linear-gradient(to bottom, rgba(203,213,225,0.4) 1px, transparent 1px)',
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
                      position: 'absolute',
                      left,
                      top,
                      width,
                      height,
                      backgroundColor: el.bgColor || 'transparent',
                      border: isSel
                        ? '1.5px solid #f97316'
                        : el.border
                        ? `1px solid ${el.borderColor || '#cbd5e1'}`
                        : '1px dashed rgba(148,163,184,0.35)',
                      cursor: 'move',
                      boxSizing: 'border-box',
                      overflow: 'hidden',
                    }}
                  >
                    {el.type === 'textbox' && (
                      <div
                        style={{
                          width: '100%',
                          height: '100%',
                          padding: '2px 4px',
                          color: el.color || '#0f172a',
                          fontSize: `${Number(el.fontSize || 9) * 1.1}px`,
                          fontWeight: el.fontWeight === 'bold' || el.fontWeight === 'bolditalic' ? 700 : 400,
                          fontStyle: el.fontWeight === 'italic' || el.fontWeight === 'bolditalic' ? 'italic' : 'normal',
                          fontFamily: el.fontFamily === 'courier' ? 'monospace' : el.fontFamily === 'times' ? 'serif' : 'sans-serif',
                          textAlign: el.align || 'left',
                          whiteSpace: 'pre-wrap',
                          lineHeight: 1.25,
                        }}
                      >
                        {resolveBindings(el.value || '', previewDocData.shipment)}
                      </div>
                    )}

                    {el.type === 'line' && (
                      <div className="w-full h-full flex items-center">
                        <div style={{ width: '100%', height: Math.max(1, Number(el.borderWidth || 0.5) * 2), backgroundColor: el.color || '#94a3b8' }} />
                      </div>
                    )}

                    {el.type === 'logo' && (
                      <div className="w-full h-full flex items-center justify-end bg-transparent">
                        <img
                          src={previewDocData.shipment?.logo_base64 || DEFAULT_TENANT_LOGO_URL}
                          alt="Company Logo"
                          className="w-full h-full object-contain object-right pointer-events-none select-none"
                        />
                      </div>
                    )}

                    {el.type === 'surat_jalan_header' && (() => {
                      const s = previewDocData.shipment || {};
                      const bColor = el.borderColor || '#000000';
                      const fontFam = el.fontFamily === 'courier' ? 'monospace' : el.fontFamily === 'times' ? 'serif' : 'sans-serif';
                      const mdy = s.movementdate
                        ? (() => {
                            const d = new Date(s.movementdate);
                            if (Number.isNaN(d.getTime())) return s.movementdate;
                            return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}/${d.getFullYear()}`;
                          })()
                        : '-';
                      return (
                        <div
                          className="w-full h-full bg-white flex flex-col overflow-hidden"
                          style={{
                            border: `1px solid ${bColor}`,
                            color: el.color || '#000000',
                            fontFamily: fontFam,
                            fontSize: `${Number(el.fontSize || 8.5) * 1.05}px`,
                          }}
                        >
                          {/* Row 1 */}
                          <div className="flex" style={{ height: '24%', borderBottom: `1px solid ${bColor}` }}>
                            <div
                              className="flex items-center justify-center font-bold"
                              style={{ width: '58%', borderRight: `1px solid ${bColor}`, fontSize: `${Number(el.fontSize || 8.5) * 1.6}px` }}
                            >
                              {el.value || 'Surat Jalan'}
                            </div>
                            <div className="flex flex-col justify-between px-1.5 py-0.5" style={{ width: '21%', borderRight: `1px solid ${bColor}` }}>
                              <span className="text-[8px] text-slate-500">Reg No.</span>
                              <span className="font-bold text-center truncate">{s.documentno || '-'}</span>
                            </div>
                            <div className="flex flex-col justify-between px-1.5 py-0.5" style={{ width: '21%' }}>
                              <span className="text-[8px] text-slate-500">Date (M/D/Y)</span>
                              <span className="font-bold text-center truncate">{mdy}</span>
                            </div>
                          </div>
                          {/* Row 2 */}
                          <div className="flex flex-1 min-h-0">
                            {/* Left: Ship To */}
                            <div className="flex flex-col justify-between p-1.5" style={{ width: '58%', borderRight: `1px solid ${bColor}` }}>
                              <div className="space-y-0.5 leading-tight">
                                <div className="text-[8px] text-slate-500">Ship To</div>
                                <div className="font-bold truncate">{s.customer_name || '-'}</div>
                                <div className="whitespace-pre-wrap line-clamp-3">{s.location_name || '-'}</div>
                              </div>
                              <div className="text-right leading-tight">
                                <div>Status : {s.status_label || '-'}</div>
                                <div>Admin : {s.created_by_name || s.createdby || '-'}</div>
                              </div>
                            </div>
                            {/* Right: 3 stacked rows */}
                            <div className="flex flex-col" style={{ width: '42%' }}>
                              <div className="px-1.5 py-1 leading-tight" style={{ height: '48%', borderBottom: `1px solid ${bColor}` }}>
                                <div className="truncate">Sales Order : {s.so_documentno || '-'}</div>
                                <div className="truncate">PO Cust : {s.poreference || '-'}</div>
                                <div className="truncate">DO No : {s.doreference || '-'}</div>
                              </div>
                              <div
                                className="flex items-center justify-center italic text-center px-1"
                                style={{ height: '18%', borderBottom: `1px solid ${bColor}` }}
                              >
                                Transportation Data Filled by Security
                              </div>
                              <div className="flex flex-1">
                                <div className="px-1.5 py-1 leading-tight" style={{ width: '50%', borderRight: `1px solid ${bColor}` }}>
                                  <div>Time Out :</div>
                                  <div>Car Police No :</div>
                                  <div className="font-bold truncate">{s.unit_name || '-'}</div>
                                </div>
                                <div className="px-1.5 py-1 flex flex-col justify-between" style={{ width: '50%' }}>
                                  <div className="text-right italic text-[8px]">Checked by</div>
                                  <div>Name:</div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                    {el.type === 'qrcode' && (
                      <div className="w-full h-full flex flex-col items-center justify-center bg-slate-50 text-slate-600">
                        <QrCode className="w-2/3 h-2/3" />
                      </div>
                    )}

                    {el.type === 'table' && (() => {
                      const hdrFontFam = (el.headerFontFamily || el.fontFamily) === 'courier' ? 'monospace' : (el.headerFontFamily || el.fontFamily) === 'times' ? 'serif' : 'sans-serif';
                      const hdrStyle = el.headerFontWeight || 'bold';
                      const bodyFontFam = (el.bodyFontFamily || el.fontFamily) === 'courier' ? 'monospace' : (el.bodyFontFamily || el.fontFamily) === 'times' ? 'serif' : 'sans-serif';
                      const bodyStyle = el.bodyFontWeight || el.fontWeight || 'normal';
                      const hdrBorderPx = Math.max(1, Math.round(Number(el.headerBorderWidth ?? 0.5) * 2.5));
                      const hdrBorderCss = `${hdrBorderPx}px solid ${el.headerBorderColor || '#000000'}`;
                      const hasCustomBodyBorder =
                        el.bodyBorderTop !== undefined ||
                        el.bodyBorderBottom !== undefined ||
                        el.bodyBorderLeft !== undefined ||
                        el.bodyBorderRight !== undefined;
                      const bodyBorderPx = Math.max(1, Math.round(Number(el.bodyBorderWidth ?? 0.2) * 2.5));
                      const bodyBorderCss = `${bodyBorderPx}px solid ${el.bodyBorderColor || '#e2e8f0'}`;
                      const lastRowBorderPx = Math.max(1, Math.round(Number(el.lastRowBorderWidth ?? 0.5) * 2.5));
                      const lastRowBorderCss = `${lastRowBorderPx}px solid ${el.lastRowBorderColor || '#000000'}`;
                      const previewRows = (previewDocData.lines || []).slice(0, 4);
                      const mergedList = Array.isArray(el.merged_columns) ? el.merged_columns : [];
                      const mergedMap = Object.fromEntries(mergedList.map((m) => [m.id, m]));
                      const getCanvasCellVal = (ln, colId) => {
                        if (mergedMap[colId]) {
                          const m = mergedMap[colId];
                          return `${getCanvasCellVal(ln, m.field1)}\n${getCanvasCellVal(ln, m.field2)}`;
                        }
                        if (colId === 'product_code_name') return `${ln.product_code || '-'}\n${ln.product_name || '-'}`;
                        if (colId === 'line') return ln.line;
                        if (colId === 'product_code') return ln.product_code;
                        if (colId === 'product_name') return ln.product_name;
                        if (colId === 'locator') return ln.locator_name;
                        if (colId === 'qty') return ln.qty;
                        if (colId === 'uom') return ln.uom_name;
                        return ln.description;
                      };
                      const getCanvasColLabel = (colId) =>
                        mergedMap[colId]?.label || ALL_TABLE_COLUMNS.find((x) => x.id === colId)?.label || colId;
                      const customWidths = el.column_widths && typeof el.column_widths === 'object' ? el.column_widths : {};
                      const gridColsCss =
                        (el.columns || []).length > 0
                          ? (el.columns || [])
                              .map((colId) => {
                                const cw = Number(customWidths[colId]);
                                return cw > 0 ? `${cw}%` : 'minmax(0, 1fr)';
                              })
                              .join(' ')
                          : 'minmax(0, 1fr)';
                      return (
                        <div className="w-full h-full bg-white/90 overflow-hidden">
                          <div
                            className="grid px-1 py-1"
                            style={{
                              backgroundColor: el.headerBg || '#1e3a8a',
                              color: el.headerColor || '#ffffff',
                              fontFamily: hdrFontFam,
                              fontSize: `${Number(el.headerFontSize ?? el.fontSize ?? 8.2) * 1.1}px`,
                              fontWeight: hdrStyle === 'bold' || hdrStyle === 'bolditalic' ? 700 : 400,
                              fontStyle: hdrStyle === 'italic' || hdrStyle === 'bolditalic' ? 'italic' : 'normal',
                              borderTop: el.headerBorderTop ? hdrBorderCss : 'none',
                              borderBottom: el.headerBorderBottom ? hdrBorderCss : 'none',
                              borderLeft: el.headerBorderLeft ? hdrBorderCss : 'none',
                              borderRight: el.headerBorderRight ? hdrBorderCss : 'none',
                              gridTemplateColumns: gridColsCss,
                            }}
                          >
                            {(el.columns || []).map((c) => (
                              <span
                                key={c}
                                className={`truncate px-0.5 ${
                                  c === 'qty' ? 'text-right' : c === 'line' || c === 'uom' ? 'text-center' : 'text-left'
                                }`}
                              >
                                {getCanvasColLabel(c)}
                              </span>
                            ))}
                          </div>
                          {previewRows.map((ln, idx) => {
                            const isLastRow = idx === previewRows.length - 1;
                            const rowBottomBorder =
                              isLastRow && el.lastRowBorderBottom
                                ? lastRowBorderCss
                                : hasCustomBodyBorder
                                ? el.bodyBorderBottom
                                  ? bodyBorderCss
                                  : 'none'
                                : '1px solid #e2e8f0';
                            return (
                              <div
                                key={idx}
                                className="grid px-1 py-0.5"
                                style={{
                                  backgroundColor: el.bodyBg || (idx % 2 === 1 ? '#f8fafc' : '#ffffff'),
                                  color: el.bodyColor || el.color || '#000000',
                                  fontFamily: bodyFontFam,
                                  fontSize: `${Number(el.bodyFontSize ?? el.fontSize ?? 8) * 1.1}px`,
                                  fontWeight: bodyStyle === 'bold' || bodyStyle === 'bolditalic' ? 700 : 400,
                                  fontStyle: bodyStyle === 'italic' || bodyStyle === 'bolditalic' ? 'italic' : 'normal',
                                  borderTop: hasCustomBodyBorder ? (el.bodyBorderTop ? bodyBorderCss : 'none') : 'none',
                                  borderBottom: rowBottomBorder,
                                  borderLeft: hasCustomBodyBorder ? (el.bodyBorderLeft ? bodyBorderCss : 'none') : 'none',
                                  borderRight: hasCustomBodyBorder ? (el.bodyBorderRight ? bodyBorderCss : 'none') : 'none',
                                  gridTemplateColumns: gridColsCss,
                                }}
                              >
                                {(el.columns || []).map((c) => {
                                  const isMulti = Boolean(mergedMap[c]) || c === 'product_code_name';
                                  return (
                                    <span
                                      key={c}
                                      className={`px-0.5 ${isMulti ? 'whitespace-pre-line leading-tight' : 'truncate'} ${
                                        c === 'qty' ? 'text-right font-bold' : c === 'line' || c === 'uom' ? 'text-center' : 'text-left'
                                      }`}
                                    >
                                      {getCanvasCellVal(ln, c)}
                                    </span>
                                  );
                                })}
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}

                    {el.type === 'shipment_footer' && (() => {
                      const s = previewDocData.shipment || {};
                      const bColor = el.borderColor || '#000000';
                      const fontFam = el.fontFamily === 'courier' ? 'monospace' : el.fontFamily === 'times' ? 'serif' : 'sans-serif';
                      const supplierBoxes = [
                        { top: 'Transfered by,', bottom: s.created_by_name || s.createdby || '-' },
                        { top: 'Approved by,', bottom: 'Dept/Div. Head' },
                        { top: 'Delivered by,', bottom: 'Delivery' },
                      ];
                      return (
                        <div
                          className="w-full h-full bg-white flex gap-2 overflow-hidden"
                          style={{
                            color: el.color || '#000000',
                            fontFamily: fontFam,
                            fontSize: `${Number(el.fontSize || 8.5) * 1.05}px`,
                          }}
                        >
                          {/* Left: Supplier Area */}
                          <div className="flex flex-col" style={{ width: '52%' }}>
                            <div className="italic mb-0.5 truncate">Transfered Legalization (Supplier Area)</div>
                            <div className="grid grid-cols-3 gap-1.5 flex-1 min-h-0">
                              {supplierBoxes.map((b, i) => (
                                <div
                                  key={i}
                                  className="flex flex-col justify-between p-1"
                                  style={{ border: `1px solid ${bColor}` }}
                                >
                                  <div className="italic text-[9px] truncate">{b.top}</div>
                                  <div className="text-center truncate">{b.bottom}</div>
                                </div>
                              ))}
                            </div>
                          </div>

                          {/* Right: Buyer Area */}
                          <div className="flex flex-col flex-1 min-w-0">
                            <div className="italic truncate">Transfered Legalization (Buyer Area)</div>
                            <div className="flex italic text-[9px] my-0.5">
                              <span style={{ width: '48%' }}>Time in :</span>
                              <span>Time out :</span>
                            </div>
                            <div
                              className="flex-1 flex flex-col justify-between p-1 min-h-0"
                              style={{ border: `1px solid ${bColor}` }}
                            >
                              <div className="flex items-center justify-between italic text-[9px] gap-1">
                                <span>Received by,</span>
                                <span className="truncate">Signature &amp; Comp. Stamp</span>
                              </div>
                              <div className="leading-tight text-[9px]">
                                <div>Name :</div>
                                <div>Occupation :</div>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                    {el.type === 'signature' && (
                      <div
                        className="w-full h-full grid border border-slate-300 bg-white/90"
                        style={{
                          color: el.color || '#000000',
                          fontFamily: el.fontFamily === 'courier' ? 'monospace' : el.fontFamily === 'times' ? 'serif' : 'sans-serif',
                          fontSize: `${Number(el.fontSize ?? 8) * 1.1}px`,
                          fontWeight: el.fontWeight === 'bold' || el.fontWeight === 'bolditalic' ? 700 : 400,
                          fontStyle: el.fontWeight === 'italic' || el.fontWeight === 'bolditalic' ? 'italic' : 'normal',
                          gridTemplateColumns: `repeat(${(el.columns || ['Prepared By']).length}, minmax(0, 1fr))`,
                        }}
                      >
                        {(el.columns || ['Prepared By']).map((s, i) => (
                          <div key={i} className="border-r last:border-r-0 border-slate-300 flex flex-col justify-between">
                            <div className="bg-slate-100 text-slate-700 font-bold text-center py-0.5 border-b border-slate-300 truncate px-1">
                              {s}
                            </div>
                            <div className="text-[7px] text-slate-400 text-center pb-1">( Name &amp; Date )</div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Band Badge */}
                    {(el.band === 'header' || el.band === 'footer') && (
                      <span
                        className={`pointer-events-none absolute top-0 right-0 px-1 py-0.2 text-[7px] font-mono font-bold uppercase ${
                          el.band === 'header'
                            ? 'bg-cyan-500/85 text-white'
                            : 'bg-emerald-500/85 text-white'
                        }`}
                      >
                        {el.band === 'header' ? 'HDR' : 'FTR'}
                      </span>
                    )}

                    {/* Resize Handle (ActiveReportsJS orange corner dot) */}
                    {isSel && (
                      <div
                        onMouseDown={(e) => startDrag(e, el, 'resize')}
                        title="Drag to resize"
                        className="absolute right-0 bottom-0 w-3 h-3 bg-orange-500 border border-white rounded-tl cursor-nwse-resize"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* RIGHT: PROPERTIES INSPECTOR (ActiveReportsJS Style) */}
          <div
            className={`xl:col-span-3 rounded-2xl border overflow-hidden ${
              isDark ? 'bg-slate-950/80 border-slate-800' : 'bg-white border-slate-200'
            }`}
          >
            {selectedEl ? (
              <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
                {/* Orange Header Bar */}
                <div className="px-4 py-2.5 bg-gradient-to-r from-orange-500 to-amber-500 text-white flex items-center justify-between">
                  <span className="text-xs font-mono font-bold uppercase tracking-wider">
                    {selectedEl.type}
                  </span>
                  <button
                    type="button"
                    onClick={() => deleteElement(selectedEl.id)}
                    title="Delete Element"
                    className="p-1 rounded hover:bg-black/20 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* COMMON */}
                <div className="p-3.5 space-y-2.5">
                  <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-orange-400">
                    COMMON
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono text-slate-400 mb-1">Name</label>
                    <input
                      type="text"
                      value={selectedEl.name || ''}
                      onChange={(e) => updateElement(selectedEl.id, { name: e.target.value })}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono text-slate-400 mb-1">Band Group</label>
                    <select
                      value={selectedEl.band || 'body'}
                      onChange={(e) => updateElement(selectedEl.id, { band: e.target.value })}
                      className={inputCls}
                    >
                      <option value="header">Header Group (Loops if Loop Header ON)</option>
                      <option value="body">Body (Flow / Table)</option>
                      <option value="footer">Footer Group (Loops if Loop Footer ON)</option>
                    </select>
                  </div>
                  {(selectedEl.type === 'textbox' || selectedEl.type === 'qrcode') && (
                    <>
                      <div>
                        <label className="block text-[10px] font-mono text-slate-400 mb-1">Value / Binding</label>
                        <textarea
                          rows={3}
                          value={selectedEl.value || ''}
                          onChange={(e) => updateElement(selectedEl.id, { value: e.target.value })}
                          className={`w-full p-2 text-[11px] font-mono border rounded-lg outline-none ${
                            isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-800'
                          }`}
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-mono text-slate-400 mb-1">Insert Data Field</label>
                        <select
                          defaultValue=""
                          onChange={(e) => {
                            if (!e.target.value) return;
                            updateElement(selectedEl.id, {
                              value: `${selectedEl.value || ''}${e.target.value}`,
                            });
                            e.target.value = '';
                          }}
                          className={inputCls}
                        >
                          <option value="">+ Insert m_inout field...</option>
                          {SHIPMENT_BINDING_FIELDS.map((f) => (
                            <option key={f.token} value={f.token}>
                              {f.label} ({f.token})
                            </option>
                          ))}
                        </select>
                      </div>
                    </>
                  )}
                </div>

                {/* LAYOUT (mm) */}
                <div className="p-3.5 space-y-2">
                  <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-orange-400">
                    LAYOUT (mm)
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      ['x', 'X'],
                      ['y', 'Y'],
                      ['w', 'Width'],
                      ['h', 'Height'],
                    ].map(([k, lbl]) => (
                      <div key={k}>
                        <label className="block text-[10px] font-mono text-slate-400 mb-0.5">{lbl}</label>
                        <input
                          type="number"
                          value={selectedEl[k] ?? 0}
                          onChange={(e) => updateElement(selectedEl.id, { [k]: Number(e.target.value) })}
                          className={inputCls}
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* FONT & STYLE */}
                {selectedEl.type === 'table' ? (
                  <div className="p-3.5 space-y-3">
                    <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-orange-400">
                      TABLE HEADER FONT
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-mono text-slate-400 mb-0.5">Font Family</label>
                        <select
                          value={selectedEl.headerFontFamily || selectedEl.fontFamily || 'helvetica'}
                          onChange={(e) => updateElement(selectedEl.id, { headerFontFamily: e.target.value })}
                          className={inputCls}
                        >
                          <option value="helvetica">Helvetica</option>
                          <option value="courier">Courier</option>
                          <option value="times">Times</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-mono text-slate-400 mb-0.5">Size (pt)</label>
                        <input
                          type="number"
                          step="0.5"
                          min="5"
                          max="36"
                          value={selectedEl.headerFontSize ?? selectedEl.fontSize ?? 8.2}
                          onChange={(e) => updateElement(selectedEl.id, { headerFontSize: Number(e.target.value) })}
                          className={inputCls}
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="block text-[10px] font-mono text-slate-400 mb-0.5">Font Style</label>
                        <select
                          value={selectedEl.headerFontWeight || 'bold'}
                          onChange={(e) => updateElement(selectedEl.id, { headerFontWeight: e.target.value })}
                          className={inputCls}
                        >
                          <option value="normal">Normal</option>
                          <option value="bold">Bold</option>
                          <option value="italic">Italic</option>
                          <option value="bolditalic">Bold Italic</option>
                        </select>
                      </div>
                      <div className="col-span-2">
                        <label className="block text-[10px] font-mono text-slate-400 mb-1">Font Color</label>
                        <div className="flex items-center gap-1.5">
                          {FONT_COLOR_PRESETS.map((c) => {
                            const active = (selectedEl.headerColor || '').toLowerCase() === c.value;
                            return (
                              <button
                                key={c.value}
                                type="button"
                                onClick={() => updateElement(selectedEl.id, { headerColor: c.value })}
                                title={c.label}
                                aria-label={`Header Font Color ${c.label}`}
                                className={`w-6 h-6 rounded-full border-2 transition cursor-pointer ${
                                  active ? 'border-orange-400 scale-110 ring-2 ring-orange-400/30' : 'border-slate-300 dark:border-slate-600'
                                }`}
                                style={{ backgroundColor: c.value }}
                              />
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-2">
                      <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-cyan-400">
                        TABLE BODY FONT
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] font-mono text-slate-400 mb-0.5">Font Family</label>
                          <select
                            value={selectedEl.bodyFontFamily || selectedEl.fontFamily || 'helvetica'}
                            onChange={(e) => updateElement(selectedEl.id, { bodyFontFamily: e.target.value })}
                            className={inputCls}
                          >
                            <option value="helvetica">Helvetica</option>
                            <option value="courier">Courier</option>
                            <option value="times">Times</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] font-mono text-slate-400 mb-0.5">Size (pt)</label>
                          <input
                            type="number"
                            step="0.5"
                            min="5"
                            max="36"
                            value={selectedEl.bodyFontSize ?? selectedEl.fontSize ?? 8}
                            onChange={(e) => updateElement(selectedEl.id, { bodyFontSize: Number(e.target.value) })}
                            className={inputCls}
                          />
                        </div>
                        <div className="col-span-2">
                          <label className="block text-[10px] font-mono text-slate-400 mb-0.5">Font Style</label>
                          <select
                            value={selectedEl.bodyFontWeight || selectedEl.fontWeight || 'normal'}
                            onChange={(e) => updateElement(selectedEl.id, { bodyFontWeight: e.target.value })}
                            className={inputCls}
                          >
                            <option value="normal">Normal</option>
                            <option value="bold">Bold</option>
                            <option value="italic">Italic</option>
                            <option value="bolditalic">Bold Italic</option>
                          </select>
                        </div>
                        <div className="col-span-2">
                          <label className="block text-[10px] font-mono text-slate-400 mb-1">Font Color</label>
                          <div className="flex items-center gap-1.5">
                            {FONT_COLOR_PRESETS.map((c) => {
                              const active = (selectedEl.bodyColor || selectedEl.color || '#000000').toLowerCase() === c.value;
                              return (
                                <button
                                  key={c.value}
                                  type="button"
                                  onClick={() => updateElement(selectedEl.id, { bodyColor: c.value })}
                                  title={c.label}
                                  aria-label={`Body Font Color ${c.label}`}
                                  className={`w-6 h-6 rounded-full border-2 transition cursor-pointer ${
                                    active ? 'border-cyan-400 scale-110 ring-2 ring-cyan-400/30' : 'border-slate-300 dark:border-slate-600'
                                  }`}
                                  style={{ backgroundColor: c.value }}
                                />
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-3.5 space-y-2">
                    <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-orange-400">
                      FONT &amp; STYLE
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-mono text-slate-400 mb-0.5">Font Family</label>
                        <select
                          value={selectedEl.fontFamily || 'helvetica'}
                          onChange={(e) => updateElement(selectedEl.id, { fontFamily: e.target.value })}
                          className={inputCls}
                        >
                          <option value="helvetica">Helvetica</option>
                          <option value="courier">Courier</option>
                          <option value="times">Times</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-mono text-slate-400 mb-0.5">Size (pt)</label>
                        <input
                          type="number"
                          step="0.5"
                          min="5"
                          max="36"
                          value={selectedEl.fontSize ?? (selectedEl.type === 'signature' ? 8 : 9)}
                          onChange={(e) => updateElement(selectedEl.id, { fontSize: Number(e.target.value) })}
                          className={inputCls}
                        />
                      </div>
                      <div className={selectedEl.type === 'textbox' ? '' : 'col-span-2'}>
                        <label className="block text-[10px] font-mono text-slate-400 mb-0.5">Font Style</label>
                        <select
                          value={selectedEl.fontWeight || 'normal'}
                          onChange={(e) => updateElement(selectedEl.id, { fontWeight: e.target.value })}
                          className={inputCls}
                        >
                          <option value="normal">Normal</option>
                          <option value="bold">Bold</option>
                          <option value="italic">Italic</option>
                          <option value="bolditalic">Bold Italic</option>
                        </select>
                      </div>
                      {selectedEl.type === 'textbox' && (
                        <div>
                          <label className="block text-[10px] font-mono text-slate-400 mb-0.5">Align</label>
                          <select
                            value={selectedEl.align || 'left'}
                            onChange={(e) => updateElement(selectedEl.id, { align: e.target.value })}
                            className={inputCls}
                          >
                            <option value="left">Left</option>
                            <option value="center">Center</option>
                            <option value="right">Right</option>
                          </select>
                        </div>
                      )}
                      <div className="col-span-2">
                        <label className="block text-[10px] font-mono text-slate-400 mb-1">Font Color</label>
                        <div className="flex items-center gap-1.5">
                          {FONT_COLOR_PRESETS.map((c) => {
                            const active = (selectedEl.color || '#000000').toLowerCase() === c.value;
                            return (
                              <button
                                key={c.value}
                                type="button"
                                onClick={() => updateElement(selectedEl.id, { color: c.value })}
                                title={c.label}
                                aria-label={`Font Color ${c.label}`}
                                className={`w-6 h-6 rounded-full border-2 transition cursor-pointer ${
                                  active ? 'border-orange-400 scale-110 ring-2 ring-orange-400/30' : 'border-slate-300 dark:border-slate-600'
                                }`}
                                style={{ backgroundColor: c.value }}
                              />
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* TEXT & APPEARANCE (TextBox) */}
                {selectedEl.type === 'textbox' && (
                  <>
                    <div className="p-3.5 space-y-2">
                      <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-orange-400">
                        COLORS
                      </div>
                      <div className="flex items-center gap-3 pt-1">
                        <label className="flex items-center gap-1.5 text-[10px] font-mono text-slate-400">
                          <span>Color</span>
                          <input
                            type="color"
                            value={selectedEl.color || '#0f172a'}
                            onChange={(e) => updateElement(selectedEl.id, { color: e.target.value })}
                            className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                          />
                        </label>
                        <label className="flex items-center gap-1.5 text-[10px] font-mono text-slate-400">
                          <span>Fill</span>
                          <input
                            type="color"
                            value={selectedEl.bgColor || '#ffffff'}
                            onChange={(e) => updateElement(selectedEl.id, { bgColor: e.target.value })}
                            className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                          />
                        </label>
                        {selectedEl.bgColor && (
                          <button
                            type="button"
                            onClick={() => updateElement(selectedEl.id, { bgColor: '' })}
                            className="text-[10px] font-mono text-rose-400 underline cursor-pointer"
                          >
                            Clear Fill
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="p-3.5 space-y-2">
                      <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-orange-400">
                        BORDERS
                      </div>
                      <div className="flex items-center gap-3">
                        <label className="flex items-center gap-1.5 text-[11px] font-mono cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(selectedEl.border)}
                            onChange={(e) => updateElement(selectedEl.id, { border: e.target.checked })}
                            className="w-4 h-4 accent-orange-500"
                          />
                          <span>Border</span>
                        </label>
                        <input
                          type="color"
                          value={selectedEl.borderColor || '#cbd5e1'}
                          onChange={(e) => updateElement(selectedEl.id, { borderColor: e.target.value })}
                          className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                        />
                      </div>
                    </div>
                  </>
                )}

                {/* TABLE COLUMNS */}
                {selectedEl.type === 'table' && (() => {
                  const activeCols = selectedEl.columns || [];
                  const inactiveCols = ALL_TABLE_COLUMNS.filter((c) => !activeCols.includes(c.id));

                  const handleColDrop = (targetColId) => {
                    if (!dragColId || dragColId === targetColId) {
                      setDragColId(null);
                      setDragOverColId(null);
                      return;
                    }
                    const next = [...activeCols];
                    const fromIdx = next.indexOf(dragColId);
                    const toIdx = next.indexOf(targetColId);
                    if (fromIdx !== -1 && toIdx !== -1) {
                      const [moved] = next.splice(fromIdx, 1);
                      next.splice(toIdx, 0, moved);
                      updateElement(selectedEl.id, { columns: next });
                    }
                    setDragColId(null);
                    setDragOverColId(null);
                  };

                  return (
                    <div className="p-3.5 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-orange-400">
                          TABLE COLUMNS
                        </div>
                        <span className="text-[9px] font-mono text-slate-400">
                          Drag to reorder
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-[10px] font-mono text-slate-400">
                        <span>Header Color</span>
                        <input
                          type="color"
                          value={selectedEl.headerBg || '#1e3a8a'}
                          onChange={(e) => updateElement(selectedEl.id, { headerBg: e.target.value })}
                          className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                        />
                      </div>

                      {/* Header Border Settings */}
                      <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-2">
                        <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-orange-400">
                          HEADER BORDER
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] font-mono text-slate-400 mb-0.5">Color</label>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="color"
                                value={selectedEl.headerBorderColor || '#000000'}
                                onChange={(e) => updateElement(selectedEl.id, { headerBorderColor: e.target.value })}
                                className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent"
                              />
                              <span className="text-[10px] font-mono text-slate-400">
                                {selectedEl.headerBorderColor || '#000000'}
                              </span>
                            </div>
                          </div>
                          <div>
                            <label className="block text-[10px] font-mono text-slate-400 mb-0.5">Thickness (mm)</label>
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              max="3"
                              value={selectedEl.headerBorderWidth ?? 0.5}
                              onChange={(e) => updateElement(selectedEl.id, { headerBorderWidth: Number(e.target.value) })}
                              className={inputCls}
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-[10px] font-mono text-slate-400 mb-1">Position</label>
                          <div className="grid grid-cols-4 gap-1">
                            {[
                              ['headerBorderTop', 'Top'],
                              ['headerBorderBottom', 'Bottom'],
                              ['headerBorderLeft', 'Left'],
                              ['headerBorderRight', 'Right'],
                            ].map(([prop, lbl]) => {
                              const active = Boolean(selectedEl[prop]);
                              return (
                                <button
                                  key={prop}
                                  type="button"
                                  onClick={() => updateElement(selectedEl.id, { [prop]: !active })}
                                  className={`py-1 rounded-lg border text-[10px] font-mono font-semibold transition cursor-pointer ${
                                    active
                                      ? 'bg-orange-500/15 border-orange-500/50 text-orange-400'
                                      : isDark
                                      ? 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                                      : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300'
                                  }`}
                                >
                                  {lbl}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {/* Body Background & Border Settings */}
                      <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-2">
                        <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-cyan-400">
                          BODY STYLE &amp; BORDER
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-slate-400">
                          <span>Body BG Color</span>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="color"
                              value={selectedEl.bodyBg || '#ffffff'}
                              onChange={(e) => updateElement(selectedEl.id, { bodyBg: e.target.value })}
                              className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                            />
                            <span className="text-[10px]">{selectedEl.bodyBg || '#ffffff'}</span>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] font-mono text-slate-400 mb-0.5">Border Color</label>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="color"
                                value={selectedEl.bodyBorderColor || '#e2e8f0'}
                                onChange={(e) => updateElement(selectedEl.id, { bodyBorderColor: e.target.value })}
                                className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent"
                              />
                              <span className="text-[10px] font-mono text-slate-400">
                                {selectedEl.bodyBorderColor || '#e2e8f0'}
                              </span>
                            </div>
                          </div>
                          <div>
                            <label className="block text-[10px] font-mono text-slate-400 mb-0.5">Thickness (mm)</label>
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              max="3"
                              value={selectedEl.bodyBorderWidth ?? 0.2}
                              onChange={(e) => updateElement(selectedEl.id, { bodyBorderWidth: Number(e.target.value) })}
                              className={inputCls}
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-[10px] font-mono text-slate-400 mb-1">Border Position</label>
                          <div className="grid grid-cols-4 gap-1">
                            {[
                              ['bodyBorderTop', 'Top'],
                              ['bodyBorderBottom', 'Bottom'],
                              ['bodyBorderLeft', 'Left'],
                              ['bodyBorderRight', 'Right'],
                            ].map(([prop, lbl]) => {
                              const active = Boolean(selectedEl[prop]);
                              return (
                                <button
                                  key={prop}
                                  type="button"
                                  onClick={() => updateElement(selectedEl.id, { [prop]: !active })}
                                  className={`py-1 rounded-lg border text-[10px] font-mono font-semibold transition cursor-pointer ${
                                    active
                                      ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-400'
                                      : isDark
                                      ? 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                                      : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300'
                                  }`}
                                >
                                  {lbl}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {/* Last Row Bottom Border Settings */}
                      <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-400">
                            LAST ROW BOTTOM BORDER
                          </div>
                          <label className="inline-flex items-center gap-1.5 text-[10px] font-mono text-slate-400 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(selectedEl.lastRowBorderBottom)}
                              onChange={(e) =>
                                updateElement(selectedEl.id, { lastRowBorderBottom: e.target.checked })
                              }
                              className="w-3.5 h-3.5 accent-amber-500"
                            />
                            <span>Enable</span>
                          </label>
                        </div>
                        {selectedEl.lastRowBorderBottom && (
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[10px] font-mono text-slate-400 mb-0.5">Color</label>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="color"
                                  value={selectedEl.lastRowBorderColor || '#000000'}
                                  onChange={(e) =>
                                    updateElement(selectedEl.id, { lastRowBorderColor: e.target.value })
                                  }
                                  className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent"
                                />
                                <span className="text-[10px] font-mono text-slate-400">
                                  {selectedEl.lastRowBorderColor || '#000000'}
                                </span>
                              </div>
                            </div>
                            <div>
                              <label className="block text-[10px] font-mono text-slate-400 mb-0.5">Thickness (mm)</label>
                              <input
                                type="number"
                                step="0.1"
                                min="0"
                                max="3"
                                value={selectedEl.lastRowBorderWidth ?? 0.5}
                                onChange={(e) =>
                                  updateElement(selectedEl.id, { lastRowBorderWidth: Number(e.target.value) })
                                }
                                className={inputCls}
                              />
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Visible Columns (Draggable) */}
                      <div className="space-y-1.5">
                        <div className="text-[9px] font-mono uppercase tracking-wider text-slate-400">
                          Visible Columns ({activeCols.length})
                        </div>
                        {activeCols.map((colId, idx) => {
                          const mergedMeta = (selectedEl.merged_columns || []).find((m) => m.id === colId);
                          const colMeta = mergedMeta || ALL_TABLE_COLUMNS.find((c) => c.id === colId);
                          const isDragging = dragColId === colId;
                          const isDragOver = dragOverColId === colId && dragColId !== colId;
                          return (
                            <div
                              key={colId}
                              draggable
                              onDragStart={(e) => {
                                setDragColId(colId);
                                e.dataTransfer.effectAllowed = 'move';
                              }}
                              onDragOver={(e) => {
                                e.preventDefault();
                                e.dataTransfer.dropEffect = 'move';
                                if (dragOverColId !== colId) setDragOverColId(colId);
                              }}
                              onDragLeave={() => {
                                if (dragOverColId === colId) setDragOverColId(null);
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                handleColDrop(colId);
                              }}
                              onDragEnd={() => {
                                setDragColId(null);
                                setDragOverColId(null);
                              }}
                              className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border text-[11px] font-mono transition select-none cursor-grab active:cursor-grabbing ${
                                isDragging
                                  ? 'opacity-40 border-orange-500/50 bg-orange-500/10'
                                  : isDragOver
                                  ? 'border-cyan-400 bg-cyan-500/15 ring-1 ring-cyan-400/40'
                                  : isDark
                                  ? 'bg-slate-950/80 border-slate-800 text-slate-200 hover:border-slate-700'
                                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
                              }`}
                            >
                              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                <GripVertical className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span className="text-[9px] text-slate-400 w-3">{idx + 1}.</span>
                                <span className="truncate">{colMeta?.label || colId}</span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <input
                                  type="number"
                                  min="0"
                                  max="100"
                                  step="1"
                                  placeholder="auto"
                                  title="Column width (%), leave blank for auto"
                                  value={selectedEl.column_widths?.[colId] ?? ''}
                                  onMouseDown={(e) => e.stopPropagation()}
                                  onClick={(e) => e.stopPropagation()}
                                  onChange={(e) => {
                                    const raw = e.target.value;
                                    const nextWidths = { ...(selectedEl.column_widths || {}) };
                                    if (raw === '' || Number(raw) <= 0) {
                                      delete nextWidths[colId];
                                    } else {
                                      nextWidths[colId] = Math.min(100, Number(raw));
                                    }
                                    updateElement(selectedEl.id, { column_widths: nextWidths });
                                  }}
                                  className={`w-12 h-6 px-1 text-[10px] font-mono text-right rounded border outline-none ${
                                    isDark
                                      ? 'bg-slate-900 border-slate-700 text-slate-200 placeholder:text-slate-600'
                                      : 'bg-white border-slate-200 text-slate-700 placeholder:text-slate-400'
                                  }`}
                                />
                                <span className="text-[9px] text-slate-400">%</span>
                                {activeCols.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateElement(selectedEl.id, {
                                        columns: activeCols.filter((x) => x !== colId),
                                      })
                                    }
                                    title="Hide column"
                                    className="p-0.5 rounded text-slate-400 hover:text-rose-400 cursor-pointer shrink-0"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Hidden / Available Columns */}
                      {inactiveCols.length > 0 && (
                        <div className="space-y-1.5 pt-1">
                          <div className="text-[9px] font-mono uppercase tracking-wider text-slate-400">
                            Available Columns (Click to Add)
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {inactiveCols.map((c) => (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() =>
                                  updateElement(selectedEl.id, {
                                    columns: [...activeCols, c.id],
                                  })
                                }
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-mono transition cursor-pointer ${
                                  isDark
                                    ? 'bg-slate-900 border-slate-800 text-slate-400 hover:text-cyan-400 hover:border-cyan-500/40'
                                    : 'bg-white border-slate-200 text-slate-500 hover:text-indigo-600 hover:border-indigo-300'
                                }`}
                              >
                                <Plus className="w-3 h-3" />
                                <span>{c.label}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Custom Merge 2 Fields into 1 Column */}
                      <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-2">
                        <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-indigo-400">
                          MERGE 2 FIELDS (2-LINE COLUMN)
                        </div>
                        <input
                          type="text"
                          value={mergeLabel}
                          onChange={(e) => setMergeLabel(e.target.value)}
                          placeholder="Column Header Label..."
                          className={inputCls}
                        />
                        <div className="grid grid-cols-2 gap-1.5">
                          <div>
                            <label className="block text-[9px] font-mono text-slate-400 mb-0.5">Line 1</label>
                            <select
                              value={mergeField1}
                              onChange={(e) => setMergeField1(e.target.value)}
                              className={inputCls}
                            >
                              {ALL_TABLE_COLUMNS.filter((c) => c.id !== 'product_code_name').map((c) => (
                                <option key={c.id} value={c.id}>{c.label}</option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[9px] font-mono text-slate-400 mb-0.5">Line 2</label>
                            <select
                              value={mergeField2}
                              onChange={(e) => setMergeField2(e.target.value)}
                              className={inputCls}
                            >
                              {ALL_TABLE_COLUMNS.filter((c) => c.id !== 'product_code_name').map((c) => (
                                <option key={c.id} value={c.id}>{c.label}</option>
                              ))}
                            </select>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const id = `merge-${Date.now()}`;
                            const lbl = mergeLabel.trim() || `${mergeField1} / ${mergeField2}`;
                            const nextMerged = [
                              ...(selectedEl.merged_columns || []),
                              { id, label: lbl, field1: mergeField1, field2: mergeField2 },
                            ];
                            updateElement(selectedEl.id, {
                              merged_columns: nextMerged,
                              columns: [...activeCols, id],
                            });
                          }}
                          className="w-full py-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 text-[10px] font-mono font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Add Merged Column</span>
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {/* SIGNATURE COLUMNS */}
                {selectedEl.type === 'signature' && (
                  <div className="p-3.5 space-y-2.5">
                    <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-orange-400">
                      SIGNATURE COLUMNS
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(selectedEl.columns || []).map((col, idx) => (
                        <span
                          key={`${col}-${idx}`}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-mono bg-orange-500/15 text-orange-400 border border-orange-500/30"
                        >
                          <span>{col}</span>
                          {(selectedEl.columns || []).length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                updateElement(selectedEl.id, {
                                  columns: selectedEl.columns.filter((_, i) => i !== idx),
                                })
                              }
                              className="hover:text-rose-400 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </span>
                      ))}
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newSigCol}
                        onChange={(e) => setNewSigCol(e.target.value)}
                        placeholder="Add column..."
                        className={`${inputCls} flex-1`}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newSigCol.trim()) return;
                          updateElement(selectedEl.id, {
                            columns: [...(selectedEl.columns || []), newSigCol.trim()],
                          });
                          setNewSigCol('');
                        }}
                        className="px-2.5 h-[32px] rounded-lg bg-orange-500 text-white text-[11px] font-mono font-bold cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-8 text-center text-xs font-mono text-slate-400">
                Click any element on the canvas to inspect and edit its properties.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
