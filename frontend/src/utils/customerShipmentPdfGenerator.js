import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import logoUrl from '../assets/logo_adw.png';
import { idempiereConfig } from '../config/idempiere.js';

export const DEFAULT_TENANT_LOGO_URL = logoUrl;

// Load logo PNG via canvas so RGBA transparency is flattened -> jsPDF can render it
let cachedLogoBase64 = null;
const loadLogoBase64 = (src) =>
  new Promise((resolve) => {
    if (!src) return resolve(null);
    if (src === logoUrl && cachedLogoBase64) return resolve(cachedLogoBase64);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);
        const dataUrl = canvas.toDataURL('image/png');
        if (src === logoUrl) cachedLogoBase64 = dataUrl;
        resolve(dataUrl);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.crossOrigin = 'anonymous';
    img.src = src;
  });

export function enrichShipmentTenantDefaults(shipment = {}) {
  const client_name =
    shipment?.client_name ||
    idempiereConfig?.tenant?.name ||
    'PT. Adyawinsa Plastics Industry';
  const org_address1 =
    shipment?.org_address1 || 'Jl. Angsana Raya Blok L6 No. 1, Delta Silicon I';
  const org_address2 =
    shipment?.org_address2 || 'Lippo Cikarang, Cikarang Selatan';
  const org_city_postal =
    shipment?.org_city_postal || 'Kabupaten Bekasi, 17530';
  const org_address =
    shipment?.org_address ||
    [org_address1, org_address2, org_city_postal].filter(Boolean).join('\n');

  let movementdate_mdy = '-';
  if (shipment?.movementdate) {
    const d = new Date(shipment.movementdate);
    if (!Number.isNaN(d.getTime())) {
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      movementdate_mdy = `${mm}/${dd}/${d.getFullYear()}`;
    } else {
      movementdate_mdy = String(shipment.movementdate);
    }
  }

  return {
    ...shipment,
    client_name,
    org_address1,
    org_address2,
    org_city_postal,
    org_address,
    movementdate_mdy,
    created_by_name: shipment?.created_by_name || shipment?.createdby || '-',
  };
}

function hexToRgb(hex) {
  const clean = String(hex || '#1e3a8a').replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [30, 58, 138];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export const PAPER_DIMENSIONS_MM = {
  A4: { w: 210, h: 297 },
  A5: { w: 148, h: 210 },
  Letter: { w: 216, h: 279 },
};

export const SHIPMENT_BINDING_FIELDS = [
  { token: '{{client_name}}', label: 'Tenant / Company Name' },
  { token: '{{org_address}}', label: 'Company Full Address' },
  { token: '{{org_address1}}', label: 'Company Address Line 1' },
  { token: '{{org_address2}}', label: 'Company Address Line 2' },
  { token: '{{org_city_postal}}', label: 'Company City & Postal' },
  { token: '{{documentno}}', label: 'Shipment Document No' },
  { token: '{{movementdate}}', label: 'Movement Date' },
  { token: '{{movementdate_mdy}}', label: 'Movement Date (M/D/Y)' },
  { token: '{{created_by_name}}', label: 'Admin / Created By' },
  { token: '{{movementdaterev}}', label: 'Movement Date Rev' },
  { token: '{{plantime}}', label: 'Plan Time' },
  { token: '{{status_label}}', label: 'Document Status' },
  { token: '{{customer_name}}', label: 'Customer Name' },
  { token: '{{customer_code}}', label: 'Customer Code' },
  { token: '{{location_name}}', label: 'Customer Location' },
  { token: '{{so_documentno}}', label: 'Source Order No' },
  { token: '{{warehouse_name}}', label: 'Warehouse' },
  { token: '{{poreference}}', label: 'PO Reference' },
  { token: '{{doreference}}', label: 'DO Reference' },
  { token: '{{shipper_name}}', label: 'Shipper' },
  { token: '{{unit_name}}', label: 'Unit / Vehicle' },
  { token: '{{salesrep_name}}', label: 'Driver Name' },
  { token: '{{description}}', label: 'Description / Note' },
];

export function resolveBindings(text, shipment = {}) {
  const enriched = enrichShipmentTenantDefaults(shipment);
  return String(text ?? '').replace(/\{\{(\w+)\}\}/g, (_, key) => {
    const val = enriched?.[key];
    return val !== undefined && val !== null && String(val).trim() !== '' ? String(val) : '-';
  });
}

export const DEFAULT_SECTION_ORDER = [
  'header',
  'title_banner',
  'meta_info',
  'items_table',
  'footer_note',
  'signatures',
];

export const ALL_TABLE_COLUMNS = [
  { id: 'line', label: '#' },
  { id: 'product_code', label: 'Product Code' },
  { id: 'product_name', label: 'Product Name' },
  { id: 'product_code_name', label: 'Product ID / Name' },
  { id: 'locator', label: 'Locator' },
  { id: 'qty', label: 'Qty' },
  { id: 'uom', label: 'UOM' },
  { id: 'description', label: 'Description' },
];

export const DEFAULT_CANVAS_ELEMENTS = [
  {
    id: 'el-company',
    type: 'textbox',
    band: 'header',
    name: 'CompanyHeader',
    x: 12,
    y: 10,
    w: 130,
    h: 7,
    value: '{{client_name}}',
    fontFamily: 'helvetica',
    fontSize: 13,
    fontWeight: 'bold',
    align: 'left',
    color: '#000000',
    bgColor: '',
    border: false,
    borderColor: '#cbd5e1',
    borderWidth: 0.3,
  },
  {
    id: 'el-address',
    type: 'textbox',
    band: 'header',
    name: 'CompanyAddress',
    x: 12,
    y: 17,
    w: 130,
    h: 14,
    value: '{{org_address}}',
    fontFamily: 'helvetica',
    fontSize: 8.5,
    fontWeight: 'normal',
    align: 'left',
    color: '#0f172a',
    bgColor: '',
    border: false,
    borderColor: '#cbd5e1',
    borderWidth: 0.3,
  },
  {
    id: 'el-logo',
    type: 'logo',
    band: 'header',
    name: 'CompanyLogo',
    x: 164,
    y: 10,
    w: 34,
    h: 13,
    border: false,
    borderColor: '#cbd5e1',
    borderWidth: 0.3,
  },
  {
    id: 'el-title',
    type: 'textbox',
    band: 'header',
    name: 'DocumentTitle',
    x: 12,
    y: 34,
    w: 186,
    h: 10,
    value: 'CUSTOMER SHIPMENT / DELIVERY NOTE',
    fontFamily: 'helvetica',
    fontSize: 11,
    fontWeight: 'bold',
    align: 'center',
    color: '#ffffff',
    bgColor: '#1e3a8a',
    border: false,
    borderColor: '#1e3a8a',
    borderWidth: 0.3,
  },
  {
    id: 'el-meta-left',
    type: 'textbox',
    band: 'header',
    name: 'MetaLeft',
    x: 12,
    y: 48,
    w: 91,
    h: 28,
    value: 'Shipment No : {{documentno}}\nMovement Date : {{movementdate}}\nCustomer : {{customer_name}}\nLocation : {{location_name}}',
    fontFamily: 'helvetica',
    fontSize: 8.5,
    fontWeight: 'normal',
    align: 'left',
    color: '#0f172a',
    bgColor: '#f8fafc',
    border: true,
    borderColor: '#cbd5e1',
    borderWidth: 0.3,
  },
  {
    id: 'el-meta-right',
    type: 'textbox',
    band: 'header',
    name: 'MetaRight',
    x: 107,
    y: 48,
    w: 91,
    h: 28,
    value: 'Source Order : {{so_documentno}}\nWarehouse : {{warehouse_name}}\nPO / DO Ref : {{poreference}} / {{doreference}}\nUnit / Driver : {{unit_name}} / {{salesrep_name}}',
    fontFamily: 'helvetica',
    fontSize: 8.5,
    fontWeight: 'normal',
    align: 'left',
    color: '#0f172a',
    bgColor: '#f8fafc',
    border: true,
    borderColor: '#cbd5e1',
    borderWidth: 0.3,
  },
  {
    id: 'el-table',
    type: 'table',
    band: 'body',
    name: 'ShipmentLinesTable',
    x: 12,
    y: 82,
    w: 186,
    h: 120,
    headerBg: '#1e3a8a',
    headerColor: '#ffffff',
    fontSize: 8.2,
    columns: ['line', 'product_code', 'product_name', 'locator', 'qty', 'uom'],
  },
  {
    id: 'el-note',
    type: 'textbox',
    band: 'footer',
    name: 'FooterNote',
    x: 12,
    y: 236,
    w: 186,
    h: 8,
    value: 'Note: {{description}}',
    fontFamily: 'helvetica',
    fontSize: 8,
    fontWeight: 'normal',
    align: 'left',
    color: '#475569',
    bgColor: '',
    border: false,
    borderColor: '#cbd5e1',
    borderWidth: 0.3,
  },
  {
    id: 'el-sig',
    type: 'signature',
    band: 'footer',
    name: 'SignatureBlock',
    x: 12,
    y: 248,
    w: 186,
    h: 32,
    columns: ['Prepared By', 'Checked By', 'Driver / Security', 'Received By'],
    borderColor: '#cbd5e1',
    fontSize: 8,
  },
];

export const SAMPLE_SHIPMENT_DATA = {
  shipment: {
    documentno: 'SHP-2026-000142',
    docstatus: 'CO',
    status_label: 'Completed',
    movementdate: '2026-12-17',
    movementdaterev: '2026-12-18',
    plantime: '14:30',
    customer_name: 'PT. ASTRA DAIHATSU MOTOR',
    customer_code: 'CUST-ADM-01',
    location_name: 'Karawang Assembly Plant - Gate 3',
    so_documentno: 'DO-2026-008821',
    warehouse_name: 'Delivery Preparation',
    poreference: 'PO-ADM-99201',
    doreference: 'DO-REF-5512',
    shipper_name: 'Internal Fleet Logistics',
    unit_name: 'B 9241 KXU (Wingbox)',
    salesrep_name: 'Budi Santoso',
    description: 'Urgent morning delivery batch #1 for assembly line.',
    createdby_name: 'Warehouse Admin',
  },
  lines: [
    {
      line: 10,
      product_code: 'PART-ST-1001',
      product_name: 'Bracket Mounting Front RH',
      locator_name: 'FG-A1-01',
      qty: 250,
      uom_name: 'PCS',
      uom_precision: 0,
      description: 'Packed in 5 standard polyboxes',
    },
    {
      line: 20,
      product_code: 'PART-ST-1002',
      product_name: 'Bracket Mounting Front LH',
      locator_name: 'FG-A1-02',
      qty: 250,
      uom_name: 'PCS',
      uom_precision: 0,
      description: 'Packed in 5 standard polyboxes',
    },
    {
      line: 30,
      product_code: 'PART-ST-2045',
      product_name: 'Reinforcement Floor Center',
      locator_name: 'FG-B2-04',
      qty: 120,
      uom_name: 'PCS',
      uom_precision: 0,
      description: 'Pallet #12',
    },
  ],
};

async function renderSingleElement(doc, el, shipment, lines, template, colMetaMap, pageW, topMargin, bottomMargin) {
  const x = Number(el.x || 0);
  const y = Number(el.y || 0);
  const w = Number(el.w || 40);
  const h = Number(el.h || 10);

  if (el.type === 'textbox') {
    if (el.bgColor) {
      doc.setFillColor(...hexToRgb(el.bgColor));
      doc.rect(x, y, w, h, el.border ? 'FD' : 'F');
    } else if (el.border) {
      doc.setDrawColor(...hexToRgb(el.borderColor || '#cbd5e1'));
      doc.setLineWidth(Number(el.borderWidth || 0.3));
      doc.rect(x, y, w, h, 'S');
    }
    if (el.border && el.bgColor) {
      doc.setDrawColor(...hexToRgb(el.borderColor || '#cbd5e1'));
      doc.setLineWidth(Number(el.borderWidth || 0.3));
      doc.rect(x, y, w, h, 'S');
    }

    const fontFam = ['helvetica', 'courier', 'times'].includes(el.fontFamily) ? el.fontFamily : 'helvetica';
    const fontWeight = ['bold', 'italic', 'bolditalic'].includes(el.fontWeight) ? el.fontWeight : 'normal';
    const fontSize = Number(el.fontSize || 9);
    doc.setFont(fontFam, fontWeight);
    doc.setFontSize(fontSize);
    doc.setTextColor(...hexToRgb(el.color || '#0f172a'));

    const resolved = resolveBindings(el.value || '', shipment);
    const padX = el.border || el.bgColor ? 2.5 : 0.5;
    const maxTextW = Math.max(5, w - padX * 2);
    const wrapped = doc.splitTextToSize(resolved, maxTextW);
    const lineH = fontSize * 0.42;
    const align = el.align || 'left';
    const tx = align === 'center' ? x + w / 2 : align === 'right' ? x + w - padX : x + padX;
    const ty = wrapped.length === 1 ? y + h / 2 + fontSize * 0.13 : y + padX + lineH * 0.8;
    doc.text(wrapped, tx, ty, { align, lineHeightFactor: 1.25 });
  } else if (el.type === 'line') {
    doc.setDrawColor(...hexToRgb(el.color || '#94a3b8'));
    doc.setLineWidth(Number(el.borderWidth || 0.5));
    doc.line(x, y + h / 2, x + w, y + h / 2);
  } else if (el.type === 'logo') {
    try {
      const logoSrc = shipment?.logo_base64 || (await loadLogoBase64(logoUrl));
      if (logoSrc) {
        let drawW = w;
        let drawH = h;
        try {
          const props = doc.getImageProperties(logoSrc);
          if (props?.width && props?.height) {
            const ratio = props.height / props.width;
            drawW = w;
            drawH = drawW * ratio;
            if (drawH > h) {
              drawH = h;
              drawW = drawH / ratio;
            }
          }
        } catch {
          // fallback to w x h
        }
        const imgFmt =
          logoSrc.startsWith('data:image/jpeg') || logoSrc.startsWith('data:image/jpg')
            ? 'JPEG'
            : 'PNG';
        const drawX = x + (w - drawW); // right-aligned inside box like Material Receipt
        doc.addImage(logoSrc, imgFmt, drawX, y, drawW, drawH);
      }
    } catch {
      // ignore logo error
    }
  } else if (el.type === 'surat_jalan_header') {
    const data = enrichShipmentTenantDefaults(shipment);
    const fontFam = ['helvetica', 'courier', 'times'].includes(el.fontFamily) ? el.fontFamily : 'helvetica';
    const baseSize = Number(el.fontSize || 8.5);
    const textColor = hexToRgb(el.color || '#000000');
    const bColor = hexToRgb(el.borderColor || '#000000');
    const bWidth = Number(el.borderWidth ?? 0.35);

    const row1H = Math.min(16, h * 0.24);
    const row2Y = y + row1H;
    const row2H = h - row1H;
    const leftW = w * 0.58;
    const rightX = x + leftW;
    const rightW = w - leftW;
    const midW = rightW / 2;

    const sub1H = row2H * 0.48;
    const sub2H = row2H * 0.18;
    const sub3Y = row2Y + sub1H + sub2H;
    const sub3H = row2H - sub1H - sub2H;

    // Outer & inner borders
    doc.setDrawColor(...bColor);
    doc.setLineWidth(bWidth);
    doc.rect(x, y, w, h, 'S');
    // Horizontal divider between Row 1 and Row 2
    doc.line(x, row2Y, x + w, row2Y);
    // Vertical divider between Left and Right
    doc.line(rightX, y, rightX, y + h);
    // Vertical divider in Row 1 (Reg No | Date)
    doc.line(rightX + midW, y, rightX + midW, row2Y);
    // Horizontal dividers in Right Column (Row 2)
    doc.line(rightX, row2Y + sub1H, x + w, row2Y + sub1H);
    doc.line(rightX, sub3Y, x + w, sub3Y);
    // Vertical divider in Sub-row 3 (Time Out | Checked by)
    doc.line(rightX + midW, sub3Y, rightX + midW, y + h);

    // Row 1 Left: Title ("Surat Jalan")
    doc.setFont(fontFam, 'bold');
    doc.setFontSize(baseSize + 5.5);
    doc.setTextColor(...textColor);
    doc.text(el.value || 'Surat Jalan', x + leftW / 2, y + row1H / 2 + 1.8, { align: 'center' });

    // Row 1 Middle: Reg No.
    doc.setFont(fontFam, 'normal');
    doc.setFontSize(baseSize - 0.8);
    doc.setTextColor(71, 85, 105);
    doc.text('Reg No.', rightX + 2, y + 4.2);
    doc.setFont(fontFam, 'bold');
    doc.setFontSize(baseSize + 2.5);
    doc.setTextColor(...textColor);
    doc.text(String(data.documentno || '-'), rightX + midW / 2, y + row1H - 3.2, { align: 'center' });

    // Row 1 Right: Date (M/D/Y)
    doc.setFont(fontFam, 'normal');
    doc.setFontSize(baseSize - 0.8);
    doc.setTextColor(71, 85, 105);
    doc.text('Date (M/D/Y)', rightX + midW + 2, y + 4.2);
    doc.setFont(fontFam, 'bold');
    doc.setFontSize(baseSize + 2.5);
    doc.setTextColor(...textColor);
    doc.text(String(data.movementdate_mdy || '-'), rightX + midW + midW / 2, y + row1H - 3.2, { align: 'center' });

    // Row 2 Left: Ship To + Customer + Address + Status/Admin
    doc.setFont(fontFam, 'normal');
    doc.setFontSize(baseSize - 0.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Ship To', x + 2.5, row2Y + 4.8);

    doc.setFont(fontFam, 'bold');
    doc.setFontSize(baseSize + 0.5);
    doc.setTextColor(...textColor);
    doc.text(String(data.customer_name || '-'), x + 2.5, row2Y + 9.5);

    doc.setFont(fontFam, 'normal');
    doc.setFontSize(baseSize);
    const addrLines = doc.splitTextToSize(String(data.location_name || '-'), leftW - 5);
    doc.text(addrLines.slice(0, 4), x + 2.5, row2Y + 14.2, { lineHeightFactor: 1.3 });

    // Bottom-right of Left cell: Status & Admin
    doc.setFont(fontFam, 'normal');
    doc.setFontSize(baseSize);
    doc.setTextColor(...textColor);
    doc.text(`Status : ${data.status_label || '-'}`, rightX - 2.5, y + h - 7.5, { align: 'right' });
    doc.text(`Admin : ${data.created_by_name || '-'}`, rightX - 2.5, y + h - 3.2, { align: 'right' });

    // Row 2 Right Sub-row 1: Sales Order, PO Cust, DO No
    doc.setFont(fontFam, 'normal');
    doc.setFontSize(baseSize);
    doc.setTextColor(...textColor);
    doc.text(`Sales Order : ${data.so_documentno || '-'}`, rightX + 2.5, row2Y + 5);
    doc.text(`PO Cust : ${data.poreference || '-'}`, rightX + 2.5, row2Y + 9.5);
    doc.text(`DO No : ${data.doreference || '-'}`, rightX + 2.5, row2Y + 14);

    // Row 2 Right Sub-row 2: Transportation Data Filled by Security
    doc.setFont(fontFam, 'italic');
    doc.setFontSize(baseSize);
    doc.setTextColor(...textColor);
    doc.text(
      'Transportation Data Filled by Security',
      rightX + rightW / 2,
      row2Y + sub1H + sub2H / 2 + 1.2,
      { align: 'center' }
    );

    // Row 2 Right Sub-row 3 Left: Time Out & Car Police No (value on next line)
    doc.setFont(fontFam, 'normal');
    doc.setFontSize(baseSize);
    doc.text('Time Out :', rightX + 2.5, sub3Y + 4.5);
    doc.text('Car Police No :', rightX + 2.5, sub3Y + 9.2);
    doc.setFont(fontFam, 'bold');
    const unitLines = doc.splitTextToSize(String(data.unit_name || '-'), midW - 4);
    doc.text(unitLines.slice(0, 2), rightX + 2.5, sub3Y + 13.5, { lineHeightFactor: 1.2 });

    // Row 2 Right Sub-row 3 Right: Checked by & Name:
    doc.setFont(fontFam, 'italic');
    doc.setFontSize(baseSize - 0.3);
    doc.text('Checked by', x + w - 2.5, sub3Y + 4.8, { align: 'right' });
    doc.setFont(fontFam, 'normal');
    doc.setFontSize(baseSize);
    doc.text('Name:', rightX + midW + 2.5, y + h - 3.2);
  } else if (el.type === 'qrcode') {
    try {
      const qrText = resolveBindings(el.value || 'DOC:{{documentno}}', shipment);
      const qrDataUrl = await QRCode.toDataURL(qrText, { margin: 1, width: 140 });
      const size = Math.min(w, h);
      doc.addImage(qrDataUrl, 'PNG', x, y, size, size);
    } catch {
      // ignore QR error
    }
  } else if (el.type === 'table') {
    const mergedList = Array.isArray(el.merged_columns) ? el.merged_columns : [];
    const mergedMap = Object.fromEntries(mergedList.map((m) => [m.id, m]));
    const fullColMetaMap = {
      ...colMetaMap,
      ...Object.fromEntries(mergedList.map((m) => [m.id, m.label || `${m.field1} / ${m.field2}`])),
    };

    const activeCols = (
      Array.isArray(el.columns) && el.columns.length > 0
        ? el.columns
        : ['line', 'product_code', 'product_name', 'qty', 'uom']
    ).filter((id) => fullColMetaMap[id]);
    const headRow = activeCols.map((id) => fullColMetaMap[id]);

    const resolveLineField = (l, idx, fieldId) => {
      const prec = Number(l.uom_precision ?? 0);
      const formattedQty = Number(l.qty || 0).toLocaleString('en-US', {
        minimumFractionDigits: prec,
        maximumFractionDigits: prec,
      });
      switch (fieldId) {
        case 'line': return String(l.line || (idx + 1) * 10);
        case 'product_code': return l.product_code || '-';
        case 'product_name': return l.product_name || '-';
        case 'product_code_name': return `${l.product_code || '-'}\n${l.product_name || '-'}`;
        case 'locator': return l.locator_name || '-';
        case 'qty': return formattedQty;
        case 'uom': return l.uom_name || '-';
        case 'description': return l.description || '-';
        default: return '-';
      }
    };

    const bodyRows = (lines || []).map((l, idx) =>
      activeCols.map((id) => {
        if (mergedMap[id]) {
          const m = mergedMap[id];
          return `${resolveLineField(l, idx, m.field1)}\n${resolveLineField(l, idx, m.field2)}`;
        }
        return resolveLineField(l, idx, id);
      })
    );

    const columnStyles = {};
    const customWidths = el.column_widths && typeof el.column_widths === 'object' ? el.column_widths : {};
    activeCols.forEach((id, idx) => {
      const style = {};
      if (id === 'line') {
        style.cellWidth = 11;
        style.halign = 'center';
      } else if (id === 'qty') {
        style.halign = 'right';
        style.fontStyle = 'bold';
        style.cellWidth = 20;
      } else if (id === 'uom') {
        style.cellWidth = 15;
        style.halign = 'center';
      }
      const cw = Number(customWidths[id]);
      if (cw > 0) {
        style.cellWidth = (cw / 100) * w;
      }
      if (Object.keys(style).length > 0) {
        columnStyles[idx] = style;
      }
    });

    const hasCustomHeaderBorder =
      el.headerBorderTop !== undefined ||
      el.headerBorderBottom !== undefined ||
      el.headerBorderLeft !== undefined ||
      el.headerBorderRight !== undefined;
    const hdrBorderColor = hexToRgb(el.headerBorderColor || '#000000');
    const hdrBorderWidth = Number(el.headerBorderWidth ?? 0.5);

    const hasCustomBodyBorder =
      el.bodyBorderTop !== undefined ||
      el.bodyBorderBottom !== undefined ||
      el.bodyBorderLeft !== undefined ||
      el.bodyBorderRight !== undefined;
    const bodyBorderColor = hexToRgb(el.bodyBorderColor || '#e2e8f0');
    const bodyBorderWidth = Number(el.bodyBorderWidth ?? 0.2);

    const hasLastRowBorder = Boolean(el.lastRowBorderBottom);
    const lastRowBorderColor = hexToRgb(el.lastRowBorderColor || '#000000');
    const lastRowBorderWidth = Number(el.lastRowBorderWidth ?? 0.5);

    autoTable(doc, {
      startY: y,
      head: [headRow],
      body:
        bodyRows.length > 0
          ? bodyRows
          : [activeCols.map((_, i) => (i === 0 ? '-' : i === 1 ? 'No shipment lines' : '-'))],
      margin: {
        top: topMargin,
        left: x,
        right: Math.max(5, pageW - (x + w)),
        bottom: bottomMargin,
      },
      tableWidth: w,
      theme: 'grid',
      headStyles: {
        fillColor: hexToRgb(el.headerBg || template.accent_color || '#1e3a8a'),
        textColor: hexToRgb(el.headerColor || '#ffffff'),
        font: ['helvetica', 'courier', 'times'].includes(el.headerFontFamily || el.fontFamily)
          ? (el.headerFontFamily || el.fontFamily)
          : 'helvetica',
        fontSize: Number(el.headerFontSize ?? el.fontSize ?? 8.2),
        fontStyle: ['normal', 'bold', 'italic', 'bolditalic'].includes(el.headerFontWeight)
          ? el.headerFontWeight
          : 'bold',
        ...(hasCustomHeaderBorder ? { lineWidth: 0 } : {}),
      },
      bodyStyles: {
        fillColor: hexToRgb(el.bodyBg || '#ffffff'),
        font: ['helvetica', 'courier', 'times'].includes(el.bodyFontFamily || el.fontFamily)
          ? (el.bodyFontFamily || el.fontFamily)
          : 'helvetica',
        fontSize: Number(el.bodyFontSize ?? el.fontSize ?? 8),
        fontStyle: ['normal', 'bold', 'italic', 'bolditalic'].includes(el.bodyFontWeight || el.fontWeight)
          ? (el.bodyFontWeight || el.fontWeight)
          : 'normal',
        textColor: hexToRgb(el.bodyColor || el.color || '#000000'),
        cellPadding: 2,
        ...(hasCustomBodyBorder ? { lineWidth: 0 } : {}),
      },
      alternateRowStyles: {
        fillColor: el.bodyBg ? hexToRgb(el.bodyBg) : [248, 250, 252],
      },
      columnStyles,
      didParseCell: (data) => {
        if (data.section === 'head') {
          const colStyle = columnStyles[data.column.index];
          if (colStyle?.halign) {
            data.cell.styles.halign = colStyle.halign;
          }
        }
      },
      didDrawCell: (data) => {
        if (data.section === 'head' && hasCustomHeaderBorder && hdrBorderWidth > 0) {
          const { x: cx, y: cy, width: cw, height: ch } = data.cell;
          doc.setDrawColor(...hdrBorderColor);
          doc.setLineWidth(hdrBorderWidth);
          if (el.headerBorderTop) doc.line(cx, cy, cx + cw, cy);
          if (el.headerBorderBottom) doc.line(cx, cy + ch, cx + cw, cy + ch);
          if (el.headerBorderLeft) doc.line(cx, cy, cx, cy + ch);
          if (el.headerBorderRight) doc.line(cx + cw, cy, cx + cw, cy + ch);
        }
        if (data.section === 'body') {
          const { x: cx, y: cy, width: cw, height: ch } = data.cell;
          const isLastRow = data.row.index === data.table.body.length - 1;
          if (hasCustomBodyBorder && bodyBorderWidth > 0) {
            doc.setDrawColor(...bodyBorderColor);
            doc.setLineWidth(bodyBorderWidth);
            if (el.bodyBorderTop) doc.line(cx, cy, cx + cw, cy);
            if (el.bodyBorderBottom && !(isLastRow && hasLastRowBorder)) {
              doc.line(cx, cy + ch, cx + cw, cy + ch);
            }
            if (el.bodyBorderLeft) doc.line(cx, cy, cx, cy + ch);
            if (el.bodyBorderRight) doc.line(cx + cw, cy, cx + cw, cy + ch);
          }
          if (isLastRow && hasLastRowBorder && lastRowBorderWidth > 0) {
            doc.setDrawColor(...lastRowBorderColor);
            doc.setLineWidth(lastRowBorderWidth);
            doc.line(cx, cy + ch, cx + cw, cy + ch);
          }
        }
      },
    });
  } else if (el.type === 'shipment_footer') {
    const data = enrichShipmentTenantDefaults(shipment);
    const fontFam = ['helvetica', 'courier', 'times'].includes(el.fontFamily) ? el.fontFamily : 'helvetica';
    const baseSize = Number(el.fontSize || 8.5);
    const textColor = hexToRgb(el.color || '#000000');
    const bColor = hexToRgb(el.borderColor || '#000000');
    const bWidth = Number(el.borderWidth ?? 0.35);

    const gapBetweenAreas = 4;
    const leftAreaW = (w - gapBetweenAreas) * 0.52;
    const rightAreaX = x + leftAreaW + gapBetweenAreas;
    const rightAreaW = w - leftAreaW - gapBetweenAreas;

    // Section titles (italic)
    doc.setFont(fontFam, 'italic');
    doc.setFontSize(baseSize + 0.5);
    doc.setTextColor(...textColor);
    doc.text('Transfered Legalization (Supplier Area)', x, y + 3.5);
    doc.text('Transfered Legalization (Buyer Area)', rightAreaX, y + 3.5);

    // Left 3 boxes
    const boxGap = 2.5;
    const leftBoxW = (leftAreaW - boxGap * 2) / 3;
    const leftBoxY = y + 5.2;
    const leftBoxH = Math.max(16, h - 5.5);

    const supplierBoxes = [
      { top: 'Transfered by,', bottom: String(data.created_by_name || '-') },
      { top: 'Approved by,', bottom: 'Dept/Div. Head' },
      { top: 'Delivered by,', bottom: 'Delivery' },
    ];

    doc.setDrawColor(...bColor);
    doc.setLineWidth(bWidth);
    supplierBoxes.forEach((box, idx) => {
      const bx = x + idx * (leftBoxW + boxGap);
      doc.rect(bx, leftBoxY, leftBoxW, leftBoxH, 'S');
      doc.setFont(fontFam, 'italic');
      doc.setFontSize(baseSize - 0.3);
      doc.setTextColor(...textColor);
      doc.text(box.top, bx + 1.8, leftBoxY + 4.2);
      doc.setFont(fontFam, 'normal');
      doc.setFontSize(baseSize);
      doc.text(box.bottom, bx + leftBoxW / 2, leftBoxY + leftBoxH - 2.2, { align: 'center' });
    });

    // Right area: Time in / Time out row + Received by box
    doc.setFont(fontFam, 'italic');
    doc.setFontSize(baseSize - 0.5);
    doc.setTextColor(...textColor);
    doc.text('Time in :', rightAreaX, y + 8);
    doc.text('Time out :', rightAreaX + rightAreaW * 0.48, y + 8);

    const rightBoxY = y + 9.6;
    const rightBoxH = Math.max(14, h - 9.9);
    doc.setDrawColor(...bColor);
    doc.setLineWidth(bWidth);
    doc.rect(rightAreaX, rightBoxY, rightAreaW, rightBoxH, 'S');

    doc.setFont(fontFam, 'italic');
    doc.setFontSize(baseSize - 0.3);
    doc.text('Received by,', rightAreaX + 2, rightBoxY + 4.2);
    doc.text('Signature & Comp. Stamp', rightAreaX + rightAreaW - 2, rightBoxY + 4.2, { align: 'right' });

    doc.setFont(fontFam, 'normal');
    doc.setFontSize(baseSize - 0.2);
    doc.text('Name :', rightAreaX + 2, rightBoxY + rightBoxH - 6.2);
    doc.text('Occupation :', rightAreaX + 2, rightBoxY + rightBoxH - 2);
  } else if (el.type === 'signature') {
    const sigCols =
      Array.isArray(el.columns) && el.columns.length > 0
        ? el.columns
        : ['Prepared By', 'Received By'];
    const colW = w / sigCols.length;
    doc.setDrawColor(...hexToRgb(el.borderColor || '#cbd5e1'));
    doc.setLineWidth(0.3);
    doc.rect(x, y, w, h);
    const sigFontFam = ['helvetica', 'courier', 'times'].includes(el.fontFamily) ? el.fontFamily : 'helvetica';
    const sigFontStyle = ['normal', 'bold', 'italic', 'bolditalic'].includes(el.fontWeight) ? el.fontWeight : 'bold';
    const sigFontSize = Number(el.fontSize || 8);
    sigCols.forEach((title, idx) => {
      const cx = x + idx * colW;
      if (idx > 0) doc.line(cx, y, cx, y + h);
      doc.setFillColor(248, 250, 252);
      doc.rect(cx, y, colW, 6.5, 'FD');
      doc.setFont(sigFontFam, sigFontStyle);
      doc.setFontSize(sigFontSize);
      doc.setTextColor(...hexToRgb(el.color || '#000000'));
      doc.text(String(title), cx + colW / 2, y + 4.4, { align: 'center' });
      doc.setDrawColor(148, 163, 184);
      doc.line(cx + 5, y + h - 5, cx + colW - 5, y + h - 5);
      doc.setFont(sigFontFam, 'normal');
      doc.setFontSize(Math.max(6, sigFontSize - 1.5));
      doc.setTextColor(148, 163, 184);
      doc.text('( Name & Date )', cx + colW / 2, y + h - 1.8, { align: 'center' });
    });
  }
}

async function renderCanvasElementsPdf(doc, shipment, lines, template) {
  const elements = template.canvas_elements || [];
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const colMetaMap = Object.fromEntries(ALL_TABLE_COLUMNS.map((c) => [c.id, c.label]));

  const headerEls = elements.filter((e) => e.band === 'header');
  const footerEls = elements.filter((e) => e.band === 'footer');
  const bodyEls = elements.filter((e) => e.band !== 'header' && e.band !== 'footer');

  const repeatHeader = template.repeat_header !== false;
  const repeatFooter = Boolean(template.repeat_footer);
  const hasFooter = footerEls.length > 0;

  const headerMaxY = headerEls.reduce((mx, e) => Math.max(mx, Number(e.y || 0) + Number(e.h || 0)), 0);
  const footerMinY = hasFooter
    ? footerEls.reduce((mn, e) => Math.min(mn, Number(e.y || pageH)), pageH)
    : pageH;

  // Smart pagination margins for Lines Table:
  // - topMargin reserves Header space on Page 2+ when repeatHeader is true
  // - bottomMargin reserves Footer space on every page when repeatFooter is true;
  //   when hasFooter is false (no footer), table uses full page height (12mm margin)
  const topMargin = repeatHeader && headerEls.length > 0 ? headerMaxY + 4 : 12;
  const bottomMargin = hasFooter && repeatFooter ? Math.max(14, pageH - footerMinY + 4) : 12;

  // 1. Render body elements (including Lines Table with automatic multi-page flow)
  for (const el of bodyEls) {
    await renderSingleElement(doc, el, shipment, lines, template, colMetaMap, pageW, topMargin, bottomMargin);
  }

  // 2. If footer exists but does NOT loop on every page, ensure it doesn't overlap last page's table
  if (hasFooter && !repeatFooter) {
    const lastY = doc.lastAutoTable?.finalY || 0;
    if (lastY > footerMinY - 3) {
      doc.addPage();
    }
  }

  // 3. Stamp Header & Footer bands across pages based on repeat_header / repeat_footer
  const totalPages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    if (headerEls.length > 0 && (p === 1 || repeatHeader)) {
      for (const el of headerEls) {
        await renderSingleElement(doc, el, shipment, lines, template, colMetaMap, pageW, topMargin, bottomMargin);
      }
    }
    if (hasFooter && (p === totalPages || repeatFooter)) {
      for (const el of footerEls) {
        await renderSingleElement(doc, el, shipment, lines, template, colMetaMap, pageW, topMargin, bottomMargin);
      }
    }

    const now = new Date();
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const dd = String(now.getDate()).padStart(2, '0');
    const mon = months[now.getMonth()];
    const yyyy = now.getFullYear();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const printedAt = `${dd} ${mon} ${yyyy} ${hh}:${mm}`;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(148, 163, 184);
    doc.text(`Printed At : ${printedAt}`, 12, pageH - 4);
    doc.text(`Page ${p} of ${totalPages}`, pageW - 12, pageH - 4, { align: 'right' });
  }
}

export async function generateCustomerShipmentPdf(shipment, lines = [], template = {}) {
  const basePaper = PAPER_DIMENSIONS_MM[template.paper_size || 'A4'] || PAPER_DIMENSIONS_MM.A4;
  const customW = Number(template.custom_width_mm || 0);
  const customH = Number(template.custom_height_mm || 0);
  const orientation = template.orientation === 'landscape' ? 'l' : 'p';

  let format = (template.paper_size || 'A4').toLowerCase();
  if (template.paper_size === 'Custom' || customW > 0 || customH > 0) {
    const wMm = customW > 0 ? customW : basePaper.w;
    const hMm = customH > 0 ? customH : basePaper.h;
    format = [wMm, hMm];
  }

  const doc = new jsPDF({
    orientation,
    unit: 'mm',
    format,
  });

  if (Array.isArray(template.canvas_elements) && template.canvas_elements.length > 0) {
    await renderCanvasElementsPdf(doc, shipment, lines, template);
    return doc;
  }

  // Fallback to default canvas elements if none defined yet
  await renderCanvasElementsPdf(doc, shipment, lines, {
    ...template,
    canvas_elements: DEFAULT_CANVAS_ELEMENTS,
  });
  return doc;
}
