import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import logoUrl from '../assets/logo_adw.png';
import { idempiereConfig } from '../config/idempiere.js';

export const DEFAULT_AR_LOGO_URL = logoUrl;

export const PAPER_DIMENSIONS_MM = {
  A4: { w: 210, h: 297 },
  A5: { w: 148, h: 210 },
  Letter: { w: 216, h: 279 },
};

export const FONT_COLOR_PRESETS = [
  { label: 'Black', value: '#000000' },
  { label: 'Navy Blue', value: '#1e3a8a' },
  { label: 'Blue', value: '#2563eb' },
  { label: 'Green', value: '#16a34a' },
  { label: 'Red', value: '#dc2626' },
];

export const AR_BINDING_FIELDS = [
  { token: '{{client_name}}', label: 'Tenant / Company Name' },
  { token: '{{client_name_upper}}', label: 'Tenant Name (UPPERCASE)' },
  { token: '{{org_address}}', label: 'Company Full Address' },
  { token: '{{org_address1}}', label: 'Company Address Line 1' },
  { token: '{{org_address2}}', label: 'Company Address Line 2' },
  { token: '{{org_address3}}', label: 'Company City & Postal' },
  { token: '{{document_no}}', label: 'Invoice No' },
  { token: '{{date_invoiced}}', label: 'Invoice Date' },
  { token: '{{date_acct}}', label: 'Accounting Date' },
  { token: '{{date_received}}', label: 'Date Received' },
  { token: '{{due_date}}', label: 'Due Date' },
  { token: '{{vat_no}}', label: 'VAT / Tax Inv No' },
  { token: '{{po_reference}}', label: 'PO Reference' },
  { token: '{{payment_term_name}}', label: 'Payment Term' },
  { token: '{{customer_name}}', label: 'Customer Name' },
  { token: '{{customer_address}}', label: 'Customer Address' },
  { token: '{{customer_tax_id}}', label: 'Customer NPWP / Tax ID' },
  { token: '{{currency_code}}', label: 'Currency Code' },
  { token: '{{subtotal}}', label: 'Subtotal' },
  { token: '{{dpp_nilai_lain}}', label: 'DPP Nilai Lain (11/12)' },
  { token: '{{tax_amount}}', label: 'Total Tax (PPN)' },
  { token: '{{other_tax}}', label: 'Other Tax (Withholding)' },
  { token: '{{grand_total}}', label: 'Grand Total' },
  { token: '{{amount_in_words}}', label: 'Amount in Words (Say#)' },
  { token: '{{description}}', label: 'Description' },
];

export const ALL_AR_TABLE_COLUMNS = [
  { id: 'no', label: 'NO', align: 'left' },
  { id: 'line', label: 'Line', align: 'left' },
  { id: 'product_code', label: 'Product Key', align: 'left' },
  { id: 'product_name', label: 'Product Name', align: 'left' },
  { id: 'product_code_name', label: 'Product Key / Nama', align: 'left' },
  { id: 'qty', label: 'Qty', align: 'right' },
  { id: 'uom', label: 'UOM', align: 'left' },
  { id: 'price', label: 'Price', align: 'right' },
  { id: 'tax', label: 'Tax', align: 'right' },
  { id: 'amount', label: 'Amount', align: 'right' },
  { id: 'description', label: 'Description', align: 'left' },
];

export const SAMPLE_AR_INVOICE_DATA = {
  invoice: {
    c_invoice_id: 0,
    document_no: '139438.',
    date_invoiced: '2026-09-23',
    date_acct: '2026-09-23',
    date_received: '2026-09-23',
    vat_no: '-',
    po_reference: 'CI-2609069',
    payment_term_name: '30 Days After Invoice Received FDD-0-30-1',
    customer_name: 'PT.Cubic Indonesia',
    customer_address: 'Bekasi International Industrial Estate\nBlok C-6 No.7 Cikarang Bekasi',
    customer_tax_id: '01.072.006.8-052.000',
    currency_code: 'IDR',
    currency_precision: 2,
    total_lines: 3748024,
    tax_amount: 412282.64,
    other_tax: 0,
    grand_total: 4160306.64,
    client_name: 'PT. Adyawinsa Plastics Industry',
    org_address1: 'Jl. Angsana Raya Blok L6 No. 1, Delta Silicon I',
    org_address2: 'Lippo Cikarang, Cikarang Selatan',
    org_address3: 'Kabupaten Bekasi, 17530',
  },
  lines: [
    { line: 10, product_value: 'P012676640000 1/2', product_name: 'BEZEL FRT DOOR INJ, RH', qty_invoiced: 108, uom_name: 'PCS', uom_precision: 0, price_actual: 7133, line_net_amt: 770364, tax_amount: 84740.04 },
    { line: 20, product_value: 'P012676680000 1/2', product_name: 'BEZEL ARM REST FRT INJ, RH', qty_invoiced: 76, uom_name: 'PCS', uom_precision: 0, price_actual: 4445, line_net_amt: 337820, tax_amount: 37160.2 },
    { line: 30, product_value: 'P012676690000 1/2', product_name: 'BEZEL ARM REST FRT INJ, LH', qty_invoiced: 92, uom_name: 'PCS', uom_precision: 0, price_actual: 4684, line_net_amt: 430928, tax_amount: 47402.08 },
    { line: 40, product_value: 'P012770100000 1/2', product_name: 'BEZEL RR DOOR INJ, RH', qty_invoiced: 104, uom_name: 'PCS', uom_precision: 0, price_actual: 5536, line_net_amt: 575744, tax_amount: 63331.84 },
    { line: 50, product_value: 'P012774000000 1/2', product_name: 'BEZEL RR DOOR INJ, LH', qty_invoiced: 118, uom_name: 'PCS', uom_precision: 0, price_actual: 5536, line_net_amt: 653248, tax_amount: 71857.28 },
    { line: 60, product_value: 'P012774030000 1/2', product_name: 'BEZEL ARM REST RR INJ, LH', qty_invoiced: 120, uom_name: 'PCS', uom_precision: 0, price_actual: 4083, line_net_amt: 489960, tax_amount: 53895.6 },
    { line: 70, product_value: 'P012774040000 1/2', product_name: 'BEZEL ARM REST RR INJ, RH', qty_invoiced: 120, uom_name: 'PCS', uom_precision: 0, price_actual: 4083, line_net_amt: 489960, tax_amount: 53895.6 },
  ],
};

export const DEFAULT_AR_CANVAS_ELEMENTS = [
  {
    id: 'el-company',
    type: 'textbox',
    band: 'header',
    name: 'CompanyName',
    x: 12,
    y: 10,
    w: 125,
    h: 7,
    value: '{{client_name}}',
    fontFamily: 'helvetica',
    fontSize: 13,
    fontWeight: 'bold',
    align: 'left',
    color: '#000000',
    bgColor: '',
    border: false,
    borderColor: '#000000',
    borderWidth: 0.3,
  },
  {
    id: 'el-address',
    type: 'textbox',
    band: 'header',
    name: 'CompanyAddress',
    x: 12,
    y: 17,
    w: 125,
    h: 14,
    value: '{{org_address}}',
    fontFamily: 'helvetica',
    fontSize: 8.5,
    fontWeight: 'normal',
    align: 'left',
    color: '#000000',
    bgColor: '',
    border: false,
    borderColor: '#000000',
    borderWidth: 0.3,
  },
  {
    id: 'el-logo',
    type: 'logo',
    band: 'header',
    name: 'CompanyLogo',
    x: 164,
    y: 9,
    w: 34,
    h: 12,
    border: false,
    borderColor: '#cbd5e1',
    borderWidth: 0.3,
  },
  {
    id: 'el-title',
    type: 'textbox',
    band: 'header',
    name: 'DocumentTitle',
    x: 140,
    y: 22,
    w: 58,
    h: 8,
    value: 'AR INVOICE',
    fontFamily: 'helvetica',
    fontSize: 14,
    fontWeight: 'bold',
    align: 'right',
    color: '#000000',
    bgColor: '',
    border: false,
    borderColor: '#000000',
    borderWidth: 0.3,
  },
  {
    id: 'el-meta-left',
    type: 'textbox',
    band: 'header',
    name: 'CustomerInfo',
    x: 12,
    y: 34,
    w: 94,
    h: 24,
    value: 'To : {{customer_name}}\nAddress : {{customer_address}}\nNPWP : {{customer_tax_id}}',
    keyValueMode: true,
    labelWidth: 17,
    boldLabels: true,
    boldValueRows: [0],
    fontFamily: 'helvetica',
    fontSize: 8.5,
    fontWeight: 'normal',
    align: 'left',
    color: '#000000',
    bgColor: '',
    border: false,
    borderColor: '#cbd5e1',
    borderWidth: 0.3,
  },
  {
    id: 'el-meta-right',
    type: 'textbox',
    band: 'header',
    name: 'InvoiceMeta',
    x: 112,
    y: 34,
    w: 86,
    h: 24,
    value: 'Invoice No : {{document_no}}\nDate : {{date_invoiced}}\nVat No : {{vat_no}}\nPayment Term : {{payment_term_name}}',
    keyValueMode: true,
    labelWidth: 25,
    boldLabels: true,
    boldValueRows: [0, 1],
    fontFamily: 'helvetica',
    fontSize: 8.5,
    fontWeight: 'normal',
    align: 'left',
    color: '#000000',
    bgColor: '',
    border: false,
    borderColor: '#cbd5e1',
    borderWidth: 0.3,
  },
  {
    id: 'el-table',
    type: 'table',
    band: 'body',
    name: 'InvoiceLinesTable',
    x: 12,
    y: 63,
    w: 186,
    h: 102,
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
  },
  {
    id: 'el-totals',
    type: 'ar_totals',
    band: 'footer',
    name: 'InvoiceTotals',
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
  },
  {
    id: 'el-say-words',
    type: 'textbox',
    band: 'footer',
    name: 'AmountInWords',
    x: 12,
    y: 198,
    w: 186,
    h: 9,
    value: '{{amount_in_words}}',
    fontFamily: 'helvetica',
    fontSize: 8.5,
    fontWeight: 'bolditalic',
    align: 'left',
    color: '#000000',
    bgColor: '',
    border: true,
    borderColor: '#000000',
    borderWidth: 0.3,
  },
  {
    id: 'el-bank-info',
    type: 'textbox',
    band: 'footer',
    name: 'BankTransferInfo',
    x: 12,
    y: 211,
    w: 116,
    h: 34,
    value: 'PO Ref : {{po_reference}}\nPembayaran tagihan mohon ditransferkan ke rekening:\n{{client_name_upper}}\nPT Bank SMBC Indonesia Tbk., A/C No : 1011772001 (IDR)\nPiutang dianggap lunas bila dana sudah masuk ke rekening kami.',
    fontFamily: 'helvetica',
    fontSize: 8.5,
    fontWeight: 'normal',
    align: 'left',
    color: '#000000',
    bgColor: '',
    border: false,
    borderColor: '#cbd5e1',
    borderWidth: 0.3,
  },
  {
    id: 'el-signatory',
    type: 'ar_signatory',
    band: 'footer',
    name: 'InvoiceSignatory',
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
  },
];

function getImageDimensions(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.onload = () => {
      resolve({
        w: img.naturalWidth || img.width || 1,
        h: img.naturalHeight || img.height || 1,
      });
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function hexToRgb(hex) {
  const clean = String(hex || '#000000').replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [0, 0, 0];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function formatNum(val, dec = 2) {
  const n = Number(val);
  if (Number.isNaN(n)) return '0';
  return n.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
}

function formatDate(d) {
  if (!d) return '-';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return String(d);
  return dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function intToWords(n) {
  if (n === 0) return 'Zero';
  const helper = (num) => {
    if (num === 0) return '';
    if (num < 20) return ONES[num] + ' ';
    if (num < 100) return TENS[Math.floor(num / 10)] + (num % 10 ? ' ' + ONES[num % 10] : '') + ' ';
    return ONES[Math.floor(num / 100)] + ' Hundred ' + helper(num % 100);
  };
  const scales = ['', 'Thousand', 'Million', 'Billion', 'Trillion'];
  let res = '';
  let i = 0;
  let num = Math.floor(Math.abs(n));
  while (num > 0) {
    const chunk = num % 1000;
    if (chunk !== 0) {
      res = helper(chunk) + (scales[i] ? scales[i] + ' ' : '') + res;
    }
    num = Math.floor(num / 1000);
    i++;
  }
  return res.trim();
}

export function amountToWords(val) {
  const fixed = Math.abs(Number(val) || 0).toFixed(2);
  const [intPart, decPart] = fixed.split('.');
  let words = intToWords(parseInt(intPart, 10));
  if (decPart && decPart !== '00') {
    const digits = decPart.split('').map((d) => (d === '0' ? 'zero' : ONES[Number(d)].toLowerCase())).join(' ');
    words += ` point ${digits}`;
  }
  return `Say# ${words}#`;
}

export function enrichArInvoiceData(invoice = {}) {
  const client_name =
    invoice?.client_name || idempiereConfig?.tenant?.name || 'PT. Adyawinsa Plastics Industry';
  const org_address1 = invoice?.org_address1 || 'Jl. Angsana Raya Blok L6 No. 1, Delta Silicon I';
  const org_address2 = invoice?.org_address2 || 'Lippo Cikarang, Cikarang Selatan';
  const org_address3 = invoice?.org_address3 || 'Kabupaten Bekasi, 17530';
  const org_address = [org_address1, org_address2, org_address3].filter(Boolean).join('\n');

  const curDec = invoice?.currency_precision ?? 2;
  const subtotalNum = Number(invoice?.totallines ?? invoice?.total_lines ?? 0);
  const dppNum = Math.round((subtotalNum * 11) / 12);
  const taxNum = Number(invoice?.tax_total ?? invoice?.tax_amount ?? 0);
  const otherTaxNum = Number(invoice?.other_tax ?? 0);
  const grandTotalNum = Number(invoice?.grandtotal ?? invoice?.grand_total ?? 0);

  return {
    ...invoice,
    client_name,
    client_name_upper: client_name.toUpperCase(),
    org_address1,
    org_address2,
    org_address3,
    org_address,
    document_no: invoice?.documentno || invoice?.document_no || '-',
    date_invoiced: formatDate(invoice?.dateinvoiced || invoice?.date_invoiced),
    date_acct: formatDate(invoice?.dateacct || invoice?.date_acct),
    date_received: formatDate(invoice?.datereceived || invoice?.date_received),
    customer_address: invoice?.customer_address || invoice?.location_name || '-',
    customer_tax_id: invoice?.customer_tax_id || '-',
    vat_no: invoice?.vatno || invoice?.vat_no || '-',
    po_reference: invoice?.poreference || invoice?.po_reference || '-',
    payment_term_name: invoice?.paymentterm_name || invoice?.payment_term_name || '-',
    currency_code: invoice?.currency_code || 'IDR',
    subtotal: formatNum(subtotalNum, curDec),
    dpp_nilai_lain: formatNum(dppNum, curDec),
    tax_amount: formatNum(taxNum, curDec),
    other_tax: formatNum(otherTaxNum, curDec),
    grand_total: formatNum(grandTotalNum, curDec),
    amount_in_words: amountToWords(grandTotalNum),
  };
}

export function resolveArBindings(text, invoice = {}) {
  const enriched = enrichArInvoiceData(invoice);
  return String(text ?? '').replace(/\{\{(\w+)\}\}/g, (_, key) => {
    const val = enriched?.[key];
    return val !== undefined && val !== null && String(val).trim() !== '' ? String(val) : '-';
  });
}

function getLineFieldValue(ln, idx, fieldId, curDec) {
  const uomDec = ln.uom_precision ?? 0;
  switch (fieldId) {
    case 'no':
      return String(idx + 1);
    case 'line':
      return String(ln.line ?? (idx + 1) * 10);
    case 'product_code':
      return ln.product_code || ln.product_value || '-';
    case 'product_name':
      return ln.product_name || ln.charge_name || ln.description || '-';
    case 'product_code_name': {
      const code = ln.product_code || ln.product_value || '';
      const name = ln.product_name || ln.charge_name || ln.description || '-';
      return code ? `${code}\n${name}` : name;
    }
    case 'qty':
      return formatNum(ln.qtyinvoiced ?? ln.qty_invoiced ?? 0, uomDec);
    case 'uom':
      return ln.uom_name || 'PCS';
    case 'price':
      return formatNum(ln.priceactual ?? ln.price_actual ?? 0, curDec);
    case 'tax':
      return formatNum(ln.taxamt ?? ln.tax_amount ?? 0, curDec);
    case 'amount':
      return formatNum(ln.linenetamt ?? ln.line_net_amt ?? 0, curDec);
    case 'description':
      return ln.description || '-';
    default:
      return '-';
  }
}

export async function generateArInvoicePdf(invoice, lines = [], template = null) {
  const tpl = template || {};
  const elements =
    Array.isArray(tpl.canvas_elements) && tpl.canvas_elements.length > 0
      ? tpl.canvas_elements
      : DEFAULT_AR_CANVAS_ELEMENTS;

  let format = (tpl.paper_size || 'A4').toLowerCase();
  if (format === 'custom' && Number(tpl.custom_width_mm) > 0 && Number(tpl.custom_height_mm) > 0) {
    format = [Number(tpl.custom_width_mm), Number(tpl.custom_height_mm)];
  }
  const orientation = tpl.orientation === 'landscape' ? 'l' : 'p';

  const doc = new jsPDF({ orientation, unit: 'mm', format });
  const pageHeight = doc.internal.pageSize.getHeight();
  const enriched = enrichArInvoiceData(invoice);
  const curDec = invoice?.currency_precision ?? 2;

  const headerEls = elements.filter((e) => (e.band || 'header') === 'header');
  const bodyEls = elements.filter((e) => e.band === 'body');
  const footerEls = elements.filter((e) => e.band === 'footer');
  const repeatHeaderEls = headerEls.filter((e) => Boolean(e.repeatOnEveryPage));
  const repeatFooterEls = footerEls.filter((e) => Boolean(e.repeatOnEveryPage));
  const flowFooterEls = footerEls.filter((e) => !e.repeatOnEveryPage);

  const repeatHeaderMarginTop =
    repeatHeaderEls.length > 0
      ? Math.max(...repeatHeaderEls.map((e) => Number(e.y || 0) + Number(e.h || 0))) + 4
      : 14;
  const repeatFooterMarginBottom =
    repeatFooterEls.length > 0
      ? Math.max(14, pageHeight - Math.min(...repeatFooterEls.map((e) => Number(e.y || 0))) + 4)
      : 14;

  const drawElement = async (el, yOverride = null) => {
    const x = Number(el.x || 0);
    const y = yOverride !== null ? yOverride : Number(el.y || 0);
    const w = Number(el.w || 40);
    const h = Number(el.h || 10);

    if (el.type === 'textbox') {
      if (el.bgColor) {
        doc.setFillColor(...hexToRgb(el.bgColor));
        doc.rect(x, y, w, h, 'F');
      }
      if (el.border) {
        doc.setDrawColor(...hexToRgb(el.borderColor || '#000000'));
        doc.setLineWidth(Number(el.borderWidth || 0.3));
        doc.rect(x, y, w, h, 'S');
      }
      const fam = el.fontFamily || 'helvetica';
      const weight = el.fontWeight || 'normal';
      const fs = Number(el.fontSize || 9);
      doc.setFont(fam, weight);
      doc.setFontSize(fs);
      doc.setTextColor(...hexToRgb(el.color || '#000000'));

      const pad = el.border || el.bgColor ? 2 : 0;
      const isKV = Boolean(el.keyValueMode) || el.id === 'el-meta-left' || el.id === 'el-meta-right';

      if (isKV) {
        const rawLines = String(el.value || '').split('\n').filter((l) => l.trim() !== '');
        const labelW = Number(el.labelWidth || (el.id === 'el-meta-left' ? 17 : 25));
        const colonX = x + pad + labelW;
        const valX = colonX + 2.5;
        const valMaxW = Math.max(10, w - pad * 2 - labelW - 2.5);
        const boldRows = Array.isArray(el.boldValueRows)
          ? el.boldValueRows
          : el.id === 'el-meta-left'
          ? [0]
          : el.id === 'el-meta-right'
          ? [0, 1]
          : [];
        let curY = y + (el.border || el.bgColor ? 4.8 : 4);

        rawLines.forEach((rawLine, idx) => {
          const colonIdx = rawLine.indexOf(':');
          if (colonIdx === -1) {
            doc.setFont(fam, weight);
            const wrapped = doc.splitTextToSize(resolveArBindings(rawLine, invoice), Math.max(5, w - pad * 2));
            doc.text(wrapped, x + pad, curY);
            curY += Math.max(4.4, wrapped.length * 4.1);
            return;
          }
          const lbl = rawLine.slice(0, colonIdx).trim();
          const valRaw = rawLine.slice(colonIdx + 1).trim();
          const valResolved = resolveArBindings(valRaw, invoice);

          doc.setFont(fam, el.boldLabels !== false ? 'bold' : weight);
          doc.text(lbl, x + pad, curY);
          doc.setFont(fam, 'normal');
          doc.text(':', colonX, curY);

          const isBoldVal = boldRows.includes(idx);
          doc.setFont(fam, isBoldVal ? 'bold' : weight);
          const wrappedVal = doc.splitTextToSize(valResolved, valMaxW);
          doc.text(wrappedVal, valX, curY);
          curY += Math.max(4.4, wrappedVal.length * 4.1);
        });
      } else {
        const resolved = resolveArBindings(el.value || '', invoice);
        const linesTxt = doc.splitTextToSize(resolved, Math.max(5, w - pad * 2));
        const align = el.align || 'left';
        const tx = align === 'right' ? x + w - pad : align === 'center' ? x + w / 2 : x + pad;
        const ty = y + (el.border || el.bgColor ? 4.8 : 4);
        doc.text(linesTxt, tx, ty, { align });
      }
    } else if (el.type === 'logo') {
      if (invoice?.logo_base64) {
        try {
          const dims = await getImageDimensions(invoice.logo_base64);
          let drawW = w;
          let drawH = h;
          let drawX = x;
          let drawY = y;
          if (dims && dims.w > 0 && dims.h > 0) {
            const ratio = dims.w / dims.h;
            const boxRatio = w / h;
            if (ratio > boxRatio) {
              drawW = w;
              drawH = w / ratio;
            } else {
              drawH = h;
              drawW = h * ratio;
            }
            drawX = x + (w - drawW) / 2;
            drawY = y + (h - drawH) / 2;
          }
          doc.addImage(invoice.logo_base64, 'PNG', drawX, drawY, drawW, drawH);
        } catch {
          // ignore
        }
      }
    } else if (el.type === 'qrcode') {
      try {
        const qrText = resolveArBindings(el.value || '{{document_no}}', invoice);
        const dataUrl = await QRCode.toDataURL(qrText, { margin: 0, width: 140 });
        doc.addImage(dataUrl, 'PNG', x, y, w, h);
      } catch {
        // ignore
      }
    } else if (el.type === 'line') {
      doc.setDrawColor(...hexToRgb(el.color || '#000000'));
      doc.setLineWidth(Number(el.borderWidth || 0.4));
      doc.line(x, y + h / 2, x + w, y + h / 2);
    } else if (el.type === 'table') {
      const cols = Array.isArray(el.columns) && el.columns.length > 0 ? el.columns : ['no', 'product_code_name', 'qty', 'uom', 'price', 'amount'];
      const mergedDefs = el.mergedColumns || {};
      const colWidths = el.columnWidths || {};

      const head = [
        cols.map((cid) => {
          if (mergedDefs[cid]) return mergedDefs[cid].label || cid;
          const def = ALL_AR_TABLE_COLUMNS.find((c) => c.id === cid);
          return def ? def.label : cid;
        }),
      ];

      const body = (lines || []).map((ln, idx) =>
        cols.map((cid) => {
          if (mergedDefs[cid]) {
            const v1 = getLineFieldValue(ln, idx, mergedDefs[cid].field1, curDec);
            const v2 = getLineFieldValue(ln, idx, mergedDefs[cid].field2, curDec);
            return `${v1}\n${v2}`;
          }
          return getLineFieldValue(ln, idx, cid, curDec);
        })
      );

      const columnStyles = {};
      cols.forEach((cid, i) => {
        const def = ALL_AR_TABLE_COLUMNS.find((c) => c.id === cid);
        const pct = Number(colWidths[cid] || 0);
        columnStyles[i] = {
          halign: def?.align || 'left',
          ...(pct > 0 ? { cellWidth: (w * pct) / 100 } : {}),
          ...(cid === 'product_code_name' ? { fontStyle: 'bold' } : {}),
        };
      });

      const hdrBg = hexToRgb(el.headerBg || '#ffffff');
      const hdrColor = hexToRgb(el.headerColor || '#000000');
      const bodyColor = hexToRgb(el.bodyColor || '#000000');
      const bodyBg = hexToRgb(el.bodyBg || '#ffffff');

      autoTable(doc, {
        startY: y,
        margin: {
          top: repeatHeaderMarginTop,
          left: x,
          right: Math.max(0, doc.internal.pageSize.getWidth() - (x + w)),
          bottom: repeatFooterMarginBottom,
        },
        tableWidth: w,
        head,
        body,
        theme: 'plain',
        styles: {
          font: el.bodyFontFamily || 'helvetica',
          fontSize: Number(el.bodyFontSize || 8.5),
          fontStyle: el.bodyFontWeight || 'normal',
          textColor: bodyColor,
          fillColor: bodyBg,
          cellPadding: { top: 1.8, bottom: 1.8, left: 1.5, right: 1.5 },
          valign: 'top',
          lineWidth: el.bodyBorderBottom ? { bottom: Number(el.bodyBorderWidth || 0.2) } : 0,
          lineColor: hexToRgb(el.bodyBorderColor || '#e2e8f0'),
        },
        headStyles: {
          font: el.headerFontFamily || 'helvetica',
          fontSize: Number(el.headerFontSize || 8.5),
          fontStyle: el.headerFontWeight || 'bold',
          fillColor: hdrBg,
          textColor: hdrColor,
          lineWidth: {
            top: el.headerBorderTop !== false ? Number(el.headerBorderWidth || 0.4) : 0,
            bottom: el.headerBorderBottom !== false ? Number(el.headerBorderWidth || 0.4) : 0,
            left: 0,
            right: 0,
          },
          lineColor: hexToRgb(el.headerBorderColor || '#000000'),
        },
        columnStyles,
        didParseCell: (data) => {
          if (data.section === 'head') {
            const cid = cols[data.column.index];
            const def = ALL_AR_TABLE_COLUMNS.find((c) => c.id === cid);
            if (def?.align === 'right') {
              data.cell.styles.halign = 'right';
            }
          }
          if (data.section === 'body' && data.row.index === body.length - 1 && el.lastRowBorderBottom !== false) {
            data.cell.styles.lineWidth = { bottom: Number(el.lastRowBorderWidth || 0.4) };
            data.cell.styles.lineColor = hexToRgb(el.lastRowBorderColor || '#000000');
          }
        },
      });
    } else if (el.type === 'ar_totals') {
      const fam = el.fontFamily || 'helvetica';
      const fs = Number(el.fontSize || 8.5);
      doc.setFont(fam, 'normal');
      doc.setFontSize(fs);
      doc.setTextColor(...hexToRgb(el.color || '#000000'));
      const labelX = x + w - 34;
      const valX = x + w;
      let ty = y + 4;

      doc.text(`Subtotal : ${enriched.currency_code}`, labelX, ty, { align: 'right' });
      doc.text(enriched.subtotal, valX, ty, { align: 'right' });
      ty += 4.5;

      if (el.showDppNilaiLain !== false) {
        doc.text('DPP Nilai Lain :', labelX, ty, { align: 'right' });
        doc.text(enriched.dpp_nilai_lain, valX, ty, { align: 'right' });
        ty += 4.5;
      }

      doc.text(`${el.taxLabel || 'PPN 12%'} :`, labelX, ty, { align: 'right' });
      doc.text(enriched.tax_amount, valX, ty, { align: 'right' });
      ty += 4.5;

      if (el.showOtherTax) {
        doc.text('Other Tax :', labelX, ty, { align: 'right' });
        doc.text(enriched.other_tax, valX, ty, { align: 'right' });
        ty += 4.5;
      }

      doc.setDrawColor(...hexToRgb(el.color || '#000000'));
      doc.setLineWidth(0.3);
      doc.line(x, ty - 2, x + w, ty - 2);
      ty += 2.5;

      doc.setFont(fam, 'bold');
      doc.text(`Total : ${enriched.currency_code}`, labelX, ty, { align: 'right' });
      doc.text(enriched.grand_total, valX, ty, { align: 'right' });
    } else if (el.type === 'ar_signatory') {
      const fam = el.fontFamily || 'helvetica';
      const fs = Number(el.fontSize || 8.5);
      const cx = x + w / 2;
      doc.setFont(fam, 'normal');
      doc.setFontSize(fs);
      doc.setTextColor(...hexToRgb(el.color || '#000000'));
      doc.text(el.greeting || 'Your faithfully,', cx, y + 4, { align: 'center' });

      const nameY = y + h - 8;
      doc.setFont(fam, 'bold');
      doc.text(el.signatoryName || 'Nur Aini', cx, nameY, { align: 'center' });
      doc.setDrawColor(...hexToRgb(el.color || '#000000'));
      doc.setLineWidth(0.3);
      doc.line(x + 8, nameY + 1.5, x + w - 8, nameY + 1.5);
      doc.setFont(fam, 'normal');
      doc.text(el.signatoryTitle || 'FAT Dept.', cx, nameY + 5.5, { align: 'center' });
    }
  };

  // 1. Draw Header elements
  for (const el of headerEls) {
    await drawElement(el);
  }

  // 2. Draw Body elements (Tables) and capture final Y
  let bodyEndY = 0;
  for (const el of bodyEls) {
    await drawElement(el);
    if (el.type === 'table' && doc.lastAutoTable?.finalY) {
      bodyEndY = Math.max(bodyEndY, doc.lastAutoTable.finalY);
    } else {
      bodyEndY = Math.max(bodyEndY, Number(el.y || 0) + Number(el.h || 0));
    }
  }

  // 3. Draw non-repeating Footer elements dynamically below the table (with auto page break if needed)
  if (flowFooterEls.length > 0) {
    const minFooterY = Math.min(...flowFooterEls.map((e) => Number(e.y || 0)));
    const maxFooterBottom = Math.max(...flowFooterEls.map((e) => Number(e.y || 0) + Number(e.h || 0)));
    const footerBlockHeight = maxFooterBottom - minFooterY;

    let targetFooterStartY = bodyEndY > 0 ? bodyEndY + 4 : minFooterY;
    if (targetFooterStartY + footerBlockHeight > pageHeight - repeatFooterMarginBottom) {
      doc.addPage();
      targetFooterStartY = repeatHeaderMarginTop;
    }
    const deltaY = targetFooterStartY - minFooterY;

    for (const el of flowFooterEls) {
      await drawElement(el, Number(el.y || 0) + deltaY);
    }
  }

  // 4. Repeat Header elements on pages 2..N, and Repeat Footer elements on pages 1..N
  const totalPages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    if (p > 1 && repeatHeaderEls.length > 0) {
      for (const el of repeatHeaderEls) {
        await drawElement(el);
      }
    }
    if (repeatFooterEls.length > 0) {
      for (const el of repeatFooterEls) {
        await drawElement(el);
      }
    }
  }

  return doc;
}
