import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import { LOGO_ADW_BASE64 } from '../assets/logoData.js';

const fmtNum = (val, precision = 2) => {
  const p = Math.max(0, Math.min(6, Number.isFinite(Number(precision)) ? Number(precision) : 2));
  return Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: p,
    maximumFractionDigits: p,
  });
};

const fmtDate = (dateStr) => {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

const numberToEnglishWords = (num) => {
  const n = Math.floor(Math.abs(Number(num || 0)));
  if (n === 0) return 'Zero';
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const scales = ['', 'Thousand', 'Million', 'Billion', 'Trillion'];

  const chunkToWords = (c) => {
    let str = '';
    if (c >= 100) {
      str += `${ones[Math.floor(c / 100)]} Hundred`;
      c %= 100;
      if (c > 0) str += ' ';
    }
    if (c >= 20) {
      str += tens[Math.floor(c / 10)];
      if (c % 10 > 0) str += `-${ones[c % 10].toLowerCase()}`;
    } else if (c > 0) {
      str += ones[c];
    }
    return str;
  };

  let rem = n;
  let scaleIdx = 0;
  const parts = [];
  while (rem > 0) {
    const chunk = rem % 1000;
    if (chunk > 0) {
      const w = chunkToWords(chunk);
      parts.unshift(scales[scaleIdx] ? `${w} ${scales[scaleIdx]}` : w);
    }
    rem = Math.floor(rem / 1000);
    scaleIdx++;
  }
  return parts.join(' ');
};

export async function generateApInvoicePdfBlobUrl(header, lines = [], companyName = 'PT. Adyawinsa Plastics Industry') {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const margin = 12;
  const contentWidth = pageWidth - margin * 2; // 186mm
  const curCode = header?.currency_code || 'IDR';
  const curPrec = Number(header?.currency_precision ?? 2);

  // 1. Top Header: Company Info (Left) + ADW Logo & AP INVOICE (Right)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(companyName, margin, 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text('Jl. Angsana Raya Blok L6 No. 1, Delta Silicon I', margin, 21);
  doc.text('Lippo Cikarang, Cikarang Selatan', margin, 25);
  doc.text('Kabupaten Bekasi, 17530', margin, 29);

  const clientLogo = header?.logo_base64 || LOGO_ADW_BASE64;
  if (clientLogo) {
    try {
      let logoWidth = 34;
      let logoHeight = 16.8;
      const props = doc.getImageProperties(clientLogo);
      if (props && props.width && props.height) {
        const ratio = props.height / props.width;
        logoWidth = 34;
        logoHeight = logoWidth * ratio;
        if (logoHeight > 16) {
          logoHeight = 16;
          logoWidth = logoHeight / ratio;
        }
      }
      doc.addImage(clientLogo, 'PNG', pageWidth - margin - logoWidth, 8, logoWidth, logoHeight);
    } catch {
      // ignore if logo fails
    }
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text('AP INVOICE', pageWidth - margin, 29, { align: 'right' });

  // 2. Two-Column Document Info Block with Center Vertical Divider
  const infoTopY = 39;
  const midX = pageWidth / 2;

  // Left Column: Vendor, Address, Contact Person
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('Vendor', margin + 2, infoTopY);
  doc.text(':', margin + 26, infoTopY);
  const vendorLines = doc.splitTextToSize(header?.vendor_name || '-', midX - margin - 32);
  doc.text(vendorLines, margin + 29, infoTopY);

  const addrY = infoTopY + Math.max(1, vendorLines.length) * 4.5 + 1;
  doc.setFont('helvetica', 'bold');
  doc.text('Address', margin + 2, addrY);
  doc.text(':', margin + 26, addrY);
  doc.setFont('helvetica', 'normal');
  const addrText = header?.vendor_address || '-';
  const addrLines = doc.splitTextToSize(addrText, midX - margin - 32);
  doc.text(addrLines, margin + 29, addrY);

  const cpY = addrY + Math.max(1, addrLines.length) * 4.2 + 2;
  doc.setFont('helvetica', 'bold');
  doc.text('Contact Person', margin + 2, cpY);
  doc.text(':', margin + 26, cpY);
  doc.setFont('helvetica', 'normal');
  doc.text(header?.user_name || '', margin + 29, cpY);

  // Right Column: TTI No, Date, Vat No, Due Date, Payment Term
  const rLabelX = midX + 5;
  const rColonX = midX + 34;
  const rValX = midX + 37;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('TTI No', rLabelX, infoTopY);
  doc.text(':', rColonX, infoTopY);
  doc.setFontSize(10.5);
  doc.text(header?.document_no || '-', rValX, infoTopY);

  doc.setFontSize(8.5);
  let rY = infoTopY + 5.5;
  doc.setFont('helvetica', 'bold');
  doc.text('Date', rLabelX, rY);
  doc.text(':', rColonX, rY);
  doc.setFont('helvetica', 'normal');
  doc.text(fmtDate(header?.date_invoiced), rValX, rY);

  rY += 5;
  doc.setFont('helvetica', 'bold');
  doc.text('Vat No', rLabelX, rY);
  doc.text(':', rColonX, rY);
  doc.setFont('helvetica', 'normal');
  doc.text(header?.vat_no || '-', rValX, rY);

  rY += 5;
  doc.setFont('helvetica', 'bold');
  doc.text('Due Date', rLabelX, rY);
  doc.text(':', rColonX, rY);
  doc.setFont('helvetica', 'normal');
  doc.text(fmtDate(header?.date_received || header?.date_invoiced), rValX, rY);

  rY += 5;
  doc.setFont('helvetica', 'bold');
  doc.text('Payment Term', rLabelX, rY);
  doc.text(':', rColonX, rY);
  doc.setFont('helvetica', 'normal');
  const ptLines = doc.splitTextToSize(header?.payment_term_name || '-', pageWidth - margin - rValX);
  doc.text(ptLines, rValX, rY);

  const infoBottomY = Math.max(cpY + 5, rY + Math.max(1, ptLines.length) * 4.2 + 2);
  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.3);
  doc.line(midX, infoTopY - 4, midX, infoBottomY);

  // 3. Line Items Table (clean top & bottom black borders, no vertical lines)
  const tableBody = lines.map((ln, idx) => {
    const code = ln.product_code || '';
    const name = ln.product_name || ln.charge_name || ln.description || '-';
    const uomPrec = Number(ln.uom_precision ?? 0);
    return [
      String(idx + 1),
      { content: code ? `${code}\n${name}` : name, code, name },
      fmtNum(ln.qty_invoiced, uomPrec),
      ln.uom_symbol || '',
      fmtNum(ln.price_actual, curPrec),
      fmtNum(ln.line_net_amt, curPrec),
    ];
  });

  let headTopY = null;
  let headBottomY = null;

  autoTable(doc, {
    startY: infoBottomY + 5,
    margin: { left: margin, right: margin },
    head: [['NO', 'Description', 'Qty', 'UOM', 'Price', 'Amount']],
    body: tableBody,
    theme: 'plain',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      textColor: [15, 23, 42],
      cellPadding: { top: 2.5, bottom: 2.5, left: 2, right: 2 },
      valign: 'top',
    },
    headStyles: {
      fontStyle: 'bold',
      textColor: [15, 23, 42],
      fillColor: false,
      lineWidth: 0,
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'left' },
      1: { cellWidth: 'auto', halign: 'left' },
      2: { cellWidth: 14, halign: 'right' },
      3: { cellWidth: 14, halign: 'left' },
      4: { cellWidth: 28, halign: 'right' },
      5: { cellWidth: 30, halign: 'right' },
    },
    didDrawCell: (data) => {
      if (data.section === 'head' && data.column.index === 0) {
        headTopY = data.cell.y;
        headBottomY = data.cell.y + data.cell.height;
      }
      if (data.section === 'body' && data.column.index === 1 && data.cell.raw?.code) {
        const { x, y } = data.cell;
        doc.setFillColor(255, 255, 255);
        doc.rect(x, y + 0.5, data.cell.width, Math.max(0, data.cell.height - 1), 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(15, 23, 42);
        doc.text(data.cell.raw.code, x + 2, y + 4.8);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(71, 85, 105);
        const wrappedName = doc.splitTextToSize(data.cell.raw.name, data.cell.width - 4);
        doc.text(wrappedName, x + 2, y + 8.8);
      }
    },
  });

  if (headTopY !== null && headBottomY !== null) {
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.4);
    doc.line(margin, headTopY, pageWidth - margin, headTopY);
    doc.line(margin, headBottomY, pageWidth - margin, headBottomY);
  }

  let y = doc.lastAutoTable.finalY + 2;
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.4);
  doc.line(margin, y, pageWidth - margin, y);

  // 4. Totals Block (Right-aligned)
  const subtotal = Number(header?.total_lines || 0);
  const taxAmt = Number(header?.tax_amt || (Number(header?.grand_total || 0) - subtotal));
  const grandTotal = Number(header?.grand_total || 0);
  const withholdingAmt = Number(header?.withholding_amt || 0);
  const taxLabel = header?.tax_name || 'PPN';
  const isPpn12 = taxLabel.toUpperCase().includes('12');
  const dppNilaiLain = isPpn12 ? Math.round((subtotal * 11) / 12) : 0;

  y += 8;
  const totLabelX = pageWidth - margin - 42;
  const totValX = pageWidth - margin;

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`Subtotal : ${curCode}`, totLabelX, y, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.text(fmtNum(subtotal, curPrec), totValX, y, { align: 'right' });

  if (dppNilaiLain > 0) {
    y += 5.5;
    doc.setFont('helvetica', 'bold');
    doc.text(`DPP Nilai Lain : ${curCode}`, totLabelX, y, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.text(fmtNum(dppNilaiLain, curPrec), totValX, y, { align: 'right' });
  }

  y += 5.5;
  doc.setFont('helvetica', 'bold');
  doc.text(`${taxLabel} : ${curCode}`, totLabelX, y, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.text(fmtNum(taxAmt, curPrec), totValX, y, { align: 'right' });

  if (withholdingAmt > 0) {
    y += 5.5;
    doc.setFont('helvetica', 'bold');
    doc.text(`Withholding : ${curCode}`, totLabelX, y, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.text(`-${fmtNum(withholdingAmt, curPrec)}`, totValX, y, { align: 'right' });
  }

  y += 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(`Total : ${curCode}`, totLabelX, y, { align: 'right' });
  doc.text(fmtNum(grandTotal, curPrec), totValX, y, { align: 'right' });

  // 5. Say# Box
  y += 7;
  const sayText = `Say# ${numberToEnglishWords(grandTotal)}#`;
  doc.setDrawColor(71, 85, 105);
  doc.setLineWidth(0.3);
  doc.rect(margin, y, contentWidth, 9);
  doc.setFont('helvetica', 'bolditalic');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(sayText, margin + 3, y + 5.8);

  // 6. PO Ref
  y += 18;
  const poRefVal = header?.po_reference || lines.find((l) => l.po_number)?.po_number || '-';
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`PO Ref : ${poRefVal}`, margin, y);

  // 7. Signature Section (Prepared By, Checked By, Approved By)
  const sigY = Math.max(y + 14, 232);
  const colW = contentWidth / 3;
  const qrPayload = `AP-INVOICE|${header?.document_no || ''}|${header?.created_by_name || ''}|${header?.created || ''}`;
  let qrDataUrl = null;
  try {
    qrDataUrl = await QRCode.toDataURL(qrPayload, { width: 120, margin: 1 });
  } catch {
    qrDataUrl = null;
  }

  const sigCols = [
    {
      title: 'Prepared By',
      name: header?.created_by_name || '-',
      sub: header?.created ? `(${header.created})` : '',
      showQr: true,
    },
    {
      title: 'Checked By',
      name: '',
      sub: '(Pending)',
      showQr: false,
    },
    {
      title: 'Approved By',
      name: '',
      sub: '(Pending)',
      showQr: false,
    },
  ];

  sigCols.forEach((col, i) => {
    const cx = margin + colW * i + colW / 2;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text(col.title, cx, sigY, { align: 'center' });

    if (col.showQr && qrDataUrl) {
      doc.addImage(qrDataUrl, 'PNG', cx - 10, sigY + 3, 20, 20);
    }

    const nameY = sigY + 28;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    if (col.name) {
      doc.text(col.name, cx, nameY, { align: 'center' });
    }
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.3);
    doc.line(cx - 18, nameY + 1.2, cx + 18, nameY + 1.2);

    if (col.sub) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);
      doc.text(col.sub, cx, nameY + 5, { align: 'center' });
    }
  });

  const blob = doc.output('blob');
  return {
    doc,
    blob,
    blobUrl: URL.createObjectURL(blob),
    fileName: `AP_Invoice_${header?.document_no || header?.id || 'document'}.pdf`,
  };
}
