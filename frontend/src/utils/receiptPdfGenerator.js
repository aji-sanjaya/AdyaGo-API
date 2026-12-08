import { jsPDF } from 'jspdf';
import jsPDFDefault from 'jspdf';
import autoTable, { autoTable as autoTableNamed } from 'jspdf-autotable';
import QRCode, { toDataURL } from 'qrcode';
import logoUrl from '../assets/logo_adw.png';
import { idempiereConfig } from '../config/idempiere.js';

// Load logo PNG via canvas so RGBA transparency is flattened → jsPDF can render it
const loadLogoBase64 = (src) =>
  new Promise((resolve) => {
    if (!src) return resolve(null);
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
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.crossOrigin = 'anonymous';
    img.src = src;
  });

const getJsPDF = () => {
  if (typeof jsPDF === 'function') return jsPDF;
  if (typeof jsPDFDefault === 'function') return jsPDFDefault;
  if (jsPDFDefault && typeof jsPDFDefault.jsPDF === 'function') return jsPDFDefault.jsPDF;
  if (typeof window !== 'undefined' && window.jspdf && typeof window.jspdf.jsPDF === 'function') {
    return window.jspdf.jsPDF;
  }
  return jsPDF;
};

const callAutoTable = (doc, options) => {
  if (typeof doc.autoTable === 'function') {
    doc.autoTable(options);
    return;
  }
  const fn =
    typeof autoTable === 'function'
      ? autoTable
      : typeof autoTableNamed === 'function'
      ? autoTableNamed
      : autoTable?.default;
  if (typeof fn === 'function') {
    fn(doc, options);
    return;
  }
  throw new Error('autoTable plugin is not available');
};

export const formatDateDMY = (dateStr) => {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return String(dateStr);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    return `${day}/${month}/${d.getFullYear()}`;
  } catch {
    return String(dateStr);
  }
};

export const formatDateTimeDMY = (dateStr) => {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return String(dateStr);
    const day = String(d.getDate()).padStart(2, '0');
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    const ss = String(d.getSeconds()).padStart(2, '0');
    return `${day}-${months[d.getMonth()]}-${d.getFullYear()} ${hh}:${mm}:${ss}`;
  } catch {
    return String(dateStr);
  }
};

const generateQRCodeDataUrl = async (text) => {
  if (!text) return null;
  try {
    const fn =
      typeof toDataURL === 'function'
        ? toDataURL
        : QRCode?.toDataURL || QRCode?.default?.toDataURL;
    if (!fn) return null;
    return await fn(text, { width: 100, margin: 1, errorCorrectionLevel: 'M' });
  } catch {
    return null;
  }
};

function trim(str) {
  return str ? String(str).trim() : '';
}

// ─── Layout constants ────────────────────────────────────────────────────────
const ML = 14;          // marginLeft
const MR = 14;          // marginRight
const CW = 182;         // contentWidth (210 - 14 - 14)
const HEADER_H = 72;    // height reserved at top for header (company + separator + info box + gap)
const FOOTER_H = 42;    // height reserved at bottom for footer (sig box + printed row)
const SIG_BOX_H = 32;   // height of the LEGALIZATION box
const NOTE_LEFT_RATIO = 0.46; // Note box takes 46% of content width

// ─── Build the repeating header on a given page ──────────────────────────────
function drawPageHeader(doc, {
  clientName, orgAddress1, orgAddress2, orgCityPostal,
  clientLogo, logoWidth, logoHeight,
  vendorName, vendorCode, poRef,
  documentNo, poDocNo, movementDate, statusLabel,
}) {
  const topY = 10;

  // Company name
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(0, 0, 0);
  doc.text(clientName, ML, topY + 5);

  // Address lines
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(orgAddress1, ML, topY + 10.5);
  doc.text(orgAddress2, ML, topY + 15);
  doc.text(orgCityPostal, ML, topY + 19.5);

  // Logo (top-right)
  const logoX = ML + CW - logoWidth;
  if (clientLogo) {
    try {
      const imgFmt = clientLogo.startsWith('data:image/jpeg') || clientLogo.startsWith('data:image/jpg') ? 'JPEG' : 'PNG';
      doc.addImage(clientLogo, imgFmt, logoX, topY, logoWidth, logoHeight);
    } catch { /* ignore */ }
  }

  // "Material Receipt" title below logo
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('Material Receipt', ML + CW, topY + logoHeight + 4, { align: 'right' });

  // ── Info Box (2-column bordered table) ──
  // infoY = topY+24: the box top border acts as the separator — no extra line needed
  const infoY = topY + 24;
  const infoH = 32;        // 4 rows × 7mm + 4mm padding
  const halfW = CW / 2;

  doc.setLineWidth(0.3);
  doc.rect(ML, infoY, CW, infoH, 'S');
  doc.line(ML + halfW, infoY, ML + halfW, infoY + infoH);

  const drawInfoRow = (x, y, label, val, bold = false, labelW = 28) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(0, 0, 0);
    doc.text(label, x, y);
    doc.text(':', x + labelW, y);
    if (bold) doc.setFont('helvetica', 'bold');
    const maxW = halfW - labelW - 10;
    const truncated = doc.splitTextToSize(String(val || '-'), maxW)[0] || '-';
    doc.text(truncated, x + labelW + 3, y);
    doc.setFont('helvetica', 'normal');
  };

  // Left column — labelW=32 so "Supplier DN No." (longest label) fits without colon overlap
  const lx = ML + 3;
  let ly = infoY + 7;
  drawInfoRow(lx, ly, 'Supplier Name', vendorName, false, 32);
  ly += 7;
  drawInfoRow(lx, ly, 'Vendor Code', vendorCode, false, 32);
  ly += 7;
  drawInfoRow(lx, ly, 'Supplier DN No.', poRef, false, 32);

  // Right column
  const rx = ML + halfW + 3;
  let ry = infoY + 7;
  drawInfoRow(rx, ry, 'No.', documentNo, true);
  ry += 7;
  drawInfoRow(rx, ry, 'PO Number', poDocNo, true);
  ry += 7;
  drawInfoRow(rx, ry, 'Date', movementDate, true);
  ry += 7;
  drawInfoRow(rx, ry, 'Status', statusLabel);
}

// ─── Build the repeating footer on a given page ──────────────────────────────
function drawPageFooter(doc, pageHeight, { description, sigList, printedAt }) {
  const sigBoxY = pageHeight - FOOTER_H + 2;
  const noteW = CW * NOTE_LEFT_RATIO;
  const legW = CW - noteW;
  const legHeaderH = 8;
  const nameRowH = 8;
  const qrRowH = SIG_BOX_H - legHeaderH - nameRowH;

  // ── Outer border ──
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.3);
  doc.rect(ML, sigBoxY, CW, SIG_BOX_H, 'S');

  // Vertical divider: Note | Legalization
  doc.line(ML + noteW, sigBoxY, ML + noteW, sigBoxY + SIG_BOX_H);

  // ── Note section (left) ──
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(0, 0, 0);
  doc.text('Note :', ML + 3, sigBoxY + 5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const noteText = trim(description) || '-';
  const noteLines = doc.splitTextToSize(noteText, noteW - 6);
  doc.text(noteLines.slice(0, 3), ML + 3, sigBoxY + 11);

  // ── LEGALIZATION header ──
  const legX = ML + noteW;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('LEGALIZATION', legX + legW / 2, sigBoxY + 5, { align: 'center' });

  // Horizontal line below LEGALIZATION header
  doc.setLineWidth(0.3);
  doc.line(legX, sigBoxY + legHeaderH, legX + legW, sigBoxY + legHeaderH);

  // ── Signature columns ──
  const numCols = sigList.length;
  const sigColW = legW / numCols;

  // Vertical dividers between sig columns
  for (let i = 1; i < numCols; i++) {
    const divX = legX + sigColW * i;
    doc.line(divX, sigBoxY + legHeaderH, divX, sigBoxY + SIG_BOX_H);
  }

  // Horizontal line above name row
  const nameRowY = sigBoxY + SIG_BOX_H - nameRowH;
  doc.line(legX, nameRowY, legX + legW, nameRowY);

  const qrAreaY = sigBoxY + legHeaderH;
  const qrSize = Math.min(qrRowH - 4, 14);

  for (let i = 0; i < numCols; i++) {
    const col = sigList[i];
    const centerX = legX + sigColW * i + sigColW / 2;
    const qrX = centerX - qrSize / 2;
    const qrY = qrAreaY + (qrRowH - qrSize) / 2;

    // QR code or status text
    if (col.qrUrl) {
      try {
        doc.addImage(col.qrUrl, 'PNG', qrX, qrY, qrSize, qrSize);
      } catch { /* ignore */ }
    } else if (col.status === 'RE') {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(220, 38, 38);
      doc.text('REJECTED', centerX, qrAreaY + qrRowH / 2, { align: 'center' });
      doc.setTextColor(0, 0, 0);
    }
    // else empty (supplier column or pending without QR)

    // Name label row
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(0, 0, 0);
    const label = col.signerName || col.label || '-';
    const labelTxt = doc.getTextWidth(label) > sigColW - 4
      ? label.substring(0, Math.floor((sigColW - 4) / (doc.getTextWidth(label) / label.length))) + '…'
      : label;
    doc.text(labelTxt, centerX, nameRowY + 5.5, { align: 'center' });
  }

  // ── Printed row ──
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(0, 0, 0);
  doc.text('API/RC/PURCH/01/03', ML, sigBoxY + SIG_BOX_H + 4.5);
  doc.text(`Printed : ${printedAt}`, ML + CW, sigBoxY + SIG_BOX_H + 4.5, { align: 'right' });
}

// ─── Main export ──────────────────────────────────────────────────────────────
export const generateReceiptPdf = async (receipt = {}, lines = [], options = {}) => {
  const JsPDFClass = getJsPDF();
  const doc = new JsPDFClass({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageHeight = doc.internal.pageSize.getHeight(); // 297

  // ── Data extraction ──
  const clientName =
    receipt?.client_name || options?.clientName ||
    idempiereConfig?.tenant?.name || 'PT. Adyawinsa Plastics Industry';
  const orgAddress1 = receipt?.org_address1 || 'Jl. Angsana Raya Blok L6 No. 1, Delta Silicon I';
  const orgAddress2 = receipt?.org_address2 || 'Lippo Cikarang, Cikarang Selatan';
  const orgCityPostal = 'Kabupaten Bekasi, 17530';

  const documentNo  = receipt?.documentno || 'DRAFT';
  const movementDate = formatDateDMY(receipt?.movementdate);
  const statusLabel  = receipt?.status_label || receipt?.docstatus || 'Draft';
  const vendorName   = receipt?.vendor_name || '-';
  const vendorCode   = receipt?.vendor_code || (receipt?.c_bpartner_id ? String(receipt.c_bpartner_id) : '-');
  const poDocNo      = receipt?.order_docno || '-';
  const poRef        = receipt?.poreference || '-';
  const description  = trim(receipt?.description || '');

  const printedAt = formatDateTimeDMY(new Date().toISOString());

  // ── Logo ──
  // Load logo via canvas to flatten RGBA transparency (jsPDF can't render raw RGBA PNGs)
  const clientLogo = receipt?.logo_base64 || options?.logoBase64
    || await loadLogoBase64(logoUrl);
  let logoWidth = 32, logoHeight = 10;
  if (clientLogo) {
    try {
      const props = doc.getImageProperties(clientLogo);
      if (props?.width && props?.height) {
        const ratio = props.height / props.width;
        logoWidth = 32;
        logoHeight = logoWidth * ratio;
        if (logoHeight > 15) { logoHeight = 15; logoWidth = logoHeight / ratio; }
      }
    } catch { /* ignore */ }
  }

  // ── Build signature list ──
  const preparedBy   = receipt?.createdby || receipt?.created_by_name || options?.preparedBy || 'Warehouse Staff';
  const rawCreatedAt = receipt?.created_at || receipt?.movementdate || new Date().toISOString();
  const preparedQr   = await generateQRCodeDataUrl(`Received by ${preparedBy} on ${rawCreatedAt}`);

  const rawAuthorizers = options?.authorizers || receipt?.authorizers || [];
  let sortedAuthorizers = Array.isArray(rawAuthorizers) ? [...rawAuthorizers] : [];
  sortedAuthorizers.sort((a, b) => Number(a.sequence ?? a.seq ?? 0) - Number(b.sequence ?? b.seq ?? 0));

  const isDocCompleted = ['CO', 'CL'].includes((receipt?.docstatus || '').toUpperCase());

  if (sortedAuthorizers.length === 0) {
    sortedAuthorizers = [
      {
        name: 'Checked By',
        responsible_role: receipt?.checked_by_name || 'Warehouse Supervisor',
        user_name: receipt?.checked_by_name || 'Warehouse Supervisor',
        doc_status: isDocCompleted && receipt?.checked_by_name ? 'AP' : 'IP',
        updated: isDocCompleted ? rawCreatedAt : null,
        sequence: 10,
      },
      {
        name: 'Approved By',
        responsible_role: receipt?.approved_by_name || 'Purchasing',
        user_name: receipt?.approved_by_name || 'Purchasing',
        doc_status: isDocCompleted && receipt?.approved_by_name ? 'AP' : 'IP',
        updated: isDocCompleted ? rawCreatedAt : null,
        sequence: 20,
      },
    ];
  }

  // Column 1: creator
  const sigList = [
    {
      title: 'Received By',
      signerName: preparedBy,
      qrUrl: preparedQr,
      status: 'AP',
      label: preparedBy,
    },
  ];

  for (let idx = 0; idx < sortedAuthorizers.length; idx++) {
    const auth = sortedAuthorizers[idx];
    const title = trim(auth.name || auth.node_description || '') || (idx === 0 ? 'Checked By' : 'Approved By');
    const statusCode = ((auth.doc_status || auth.isapproved || auth.approval_status || '')).toUpperCase();
    const decision   = ((auth.approval_decision || auth.approved_decision || auth.decision || '')).toLowerCase();
    const isApproved = statusCode === 'AP' || statusCode === 'CO' || decision === 'approve' || decision === 'approved';
    const isRejected = statusCode === 'RE' || decision === 'reject' || decision === 'rejected';

    const responsibleRole = auth.responsible_role || auth.user_description || '';
    let signerName = '';
    if (isApproved) {
      signerName = auth.action_by || auth.user_name || responsibleRole || 'Authorized User';
    } else {
      signerName = responsibleRole || auth.user_name || 'Pending';
    }

    const updateDate = auth.updated || auth.updated_at;
    let qrUrl = null;
    if (isApproved && updateDate) {
      const cleanTitle = title.replace(/\s+by$/i, '');
      qrUrl = await generateQRCodeDataUrl(`${cleanTitle} by ${signerName} on ${updateDate}`);
    }

    sigList.push({
      title,
      signerName: isApproved ? signerName : (signerName === 'Pending' ? 'Pending' : signerName),
      label: isApproved ? signerName : (isRejected ? 'REJECTED' : signerName),
      qrUrl,
      status: isApproved ? 'AP' : isRejected ? 'RE' : 'IP',
    });
  }

  // ── Prepare header draw params ──
  const headerParams = {
    clientName, orgAddress1, orgAddress2, orgCityPostal,
    clientLogo, logoWidth, logoHeight,
    vendorName, vendorCode, poRef,
    documentNo, poDocNo, movementDate, statusLabel,
  };

  const footerParams = {
    description,
    sigList,
    printedAt,
  };

  // ── Build items table body ──
  const tableBody = (lines || []).map((l, idx) => {
    const qty = Number(l.movementqty ?? l.qtyentered ?? 0);
    return [
      String(idx + 1),
      l.product_code || '-',
      l.product_name || '-',
      qty.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: l.uom_precision ?? 0 }),
      l.uom_name || '-',
    ];
  });

  // ── Run autoTable ──
  callAutoTable(doc, {
    startY: HEADER_H,
    margin: { top: HEADER_H, left: ML, right: MR, bottom: FOOTER_H },
    head: [['NO', 'Item No', 'Item Name', 'Qty', 'UoM']],
    body: tableBody.length > 0
      ? tableBody
      : [['1', '-', 'No receipt line items recorded.', '0', '-']],
    theme: 'plain',
    styles: {
      font: 'helvetica',
      fontSize: 9,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0,
      cellPadding: { top: 3.5, right: 3, bottom: 3.5, left: 3 },
    },
    headStyles: {
      fontStyle: 'bold',
      halign: 'center',
      lineWidth: { top: 0.5, bottom: 0.5 },
      lineColor: [0, 0, 0],
      fillColor: false,
      textColor: [0, 0, 0],
      cellPadding: { top: 4, right: 3, bottom: 4, left: 3 },
    },
    bodyStyles: {
      lineWidth: 0,
    },
    alternateRowStyles: {
      fillColor: false,
    },
    footStyles: false,
    columnStyles: {
      0: { cellWidth: 12,  halign: 'center' },
      1: { cellWidth: 32,  halign: 'left'   },
      2: { cellWidth: 'auto', halign: 'left' },
      3: { cellWidth: 20,  halign: 'right'  },
      4: { cellWidth: 16,  halign: 'center' },
    },
    // Draw thin row separator
    didDrawCell: (data) => {
      if (data.section === 'body') {
        const { doc: d, cell } = data;
        d.setDrawColor(220, 220, 220);
        d.setLineWidth(0.1);
        d.line(cell.x, cell.y + cell.height, cell.x + cell.width, cell.y + cell.height);
      }
    },
  });

  // ── Bold bottom border after last item row ──
  const tableEndY = doc.lastAutoTable?.finalY;
  if (tableEndY !== undefined) {
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.5);
    doc.line(ML, tableEndY, ML + CW, tableEndY);
  }

  // ── Draw header + footer on every page ──
  const totalPages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    drawPageHeader(doc, headerParams);
    drawPageFooter(doc, pageHeight, footerParams);
    // Page number inside the footer row
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(0, 0, 0);
    // bottom-center inside the footer area, after the sig box
  }

  const blob    = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);
  return { doc, blob, blobUrl };
};
