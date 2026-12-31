import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatShortDate(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  const dd = String(d.getDate()).padStart(2, '0');
  const mmm = MONTHS[d.getMonth()];
  const yy = String(d.getFullYear()).slice(-2);
  return `${dd}-${mmm}-${yy}`;
}

function fmtID(val, maxDec = 0) {
  const num = Number(val || 0);
  const isInt = Math.abs(num - Math.round(num)) < 0.0001;
  const dec = isInt ? 0 : maxDec;
  return num.toLocaleString('de-DE', {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  });
}

function groupLinesByProduct(lines = []) {
  const groups = [];
  const map = new Map();
  for (const l of lines) {
    const key = l.product_code || l.product_name || 'Unknown';
    let grp = map.get(key);
    if (!grp) {
      grp = {
        product_code: l.product_code || '',
        product_name: l.product_name || '',
        lines: [],
        sumQty: 0,
        sumTotal: 0,
      };
      map.set(key, grp);
      groups.push(grp);
    }
    grp.lines.push(l);
    grp.sumQty += Number(l.qty || 0);
    grp.sumTotal += Number(l.total || 0);
  }
  return groups;
}

export function generateSppPdf(data) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 8;
  const usableWidth = pageWidth - marginX * 2;

  const drawHeader = () => {
    // Left Title
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(17);
    doc.setTextColor(0, 0, 0);
    doc.text('Surat Perintah Penagihan', marginX, 16);

    // Right Boxes (Last DN Date | Invoice No) with vertical dividers
    const box2Right = pageWidth - marginX;
    const box2Width = 38;
    const box1Width = 38;
    const div2X = box2Right - box2Width;
    const div1X = div2X - box1Width;

    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.35);
    doc.line(div1X, 7, div1X, 18);
    doc.line(div2X, 7, div2X, 18);

    // Last DN Date
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text('Last DN Date', div1X + box1Width / 2, 11, { align: 'center' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(data.last_dn_date_formatted || '-', div1X + box1Width / 2, 16.5, { align: 'center' });

    // Invoice No
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text('Invoice No', div2X + box2Width / 2, 11, { align: 'center' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(data.invoice_no || '-', div2X + box2Width / 2, 16.5, { align: 'center' });

    // Thick bottom border under header
    doc.setLineWidth(0.5);
    doc.line(marginX, 19.5, pageWidth - marginX, 19.5);
  };

  // Build grouped body rows for main table
  const productGroups = groupLinesByProduct(data.lines || []);
  const mainBody = [];

  // Sub-header row: SPP No (left) & Customer Name (middle-right italic)
  mainBody.push([
    {
      content: `SPP No : ${data.sppno || '-'}`,
      colSpan: 4,
      styles: {
        fontStyle: 'bold',
        fontSize: 8,
        textColor: [0, 0, 0],
        cellPadding: { top: 2, bottom: 1.2, left: 0.8, right: 0.8 },
        lineWidth: 0,
      },
    },
    {
      content: data.customer_name || '',
      colSpan: 5,
      styles: {
        fontStyle: 'bolditalic',
        fontSize: 8.5,
        textColor: [0, 0, 0],
        cellPadding: { top: 2, bottom: 1.2, left: 0.8, right: 0.8 },
        lineWidth: 0,
      },
    },
  ]);

  for (const grp of productGroups) {
    // Product Group Header Row
    mainBody.push([
      {
        content: grp.product_code,
        styles: {
          fontStyle: 'bold',
          fontSize: 7.8,
          textColor: [0, 0, 0],
          cellPadding: { top: 1.8, bottom: 0.8, left: 0.8, right: 0.8 },
          lineWidth: 0,
        },
      },
      {
        content: grp.product_name,
        colSpan: 8,
        styles: {
          fontStyle: 'bold',
          fontSize: 7.8,
          textColor: [0, 0, 0],
          cellPadding: { top: 1.8, bottom: 0.8, left: 0.8, right: 0.8 },
          lineWidth: 0,
        },
      },
    ]);

    // Line Item Rows
    for (const l of grp.lines) {
      mainBody.push([
        { content: '', styles: { lineWidth: 0 } },
        { content: l.poref || '-', styles: { lineWidth: 0 } },
        { content: formatShortDate(l.dn_date), styles: { halign: 'center', lineWidth: 0 } },
        { content: l.dn_no || '-', styles: { lineWidth: 0 } },
        { content: l.line_description || '', styles: { lineWidth: 0 } },
        { content: fmtID(l.price, 2), styles: { halign: 'right', lineWidth: 0 } },
        { content: fmtID(l.qty, 2), styles: { halign: 'right', lineWidth: 0 } },
        { content: fmtID(l.total, 0), styles: { halign: 'right', lineWidth: 0 } },
        { content: l.currency || 'IDR', styles: { halign: 'left', lineWidth: 0 } },
      ]);
    }

    // Sub Total Group By Product Row
    mainBody.push([
      {
        content: 'Sub Total Group By Product :',
        colSpan: 6,
        styles: {
          fontStyle: 'bolditalic',
          halign: 'right',
          fontSize: 7.8,
          textColor: [0, 0, 0],
          lineColor: [180, 180, 180],
          lineWidth: { top: 0.2, bottom: 0.2 },
          cellPadding: { top: 1.4, bottom: 1.4, left: 0.8, right: 1.5 },
        },
      },
      {
        content: fmtID(grp.sumQty, 2),
        styles: {
          fontStyle: 'bold',
          halign: 'right',
          fontSize: 7.8,
          textColor: [0, 0, 0],
          lineColor: [180, 180, 180],
          lineWidth: { top: 0.2, bottom: 0.2 },
          cellPadding: { top: 1.4, bottom: 1.4, left: 0.8, right: 0.8 },
        },
      },
      {
        content: fmtID(grp.sumTotal, 0),
        styles: {
          fontStyle: 'bold',
          halign: 'right',
          fontSize: 7.8,
          textColor: [0, 0, 0],
          lineColor: [180, 180, 180],
          lineWidth: { top: 0.2, bottom: 0.2 },
          cellPadding: { top: 1.4, bottom: 1.4, left: 0.8, right: 0.8 },
        },
      },
      {
        content: '',
        styles: {
          lineColor: [180, 180, 180],
          lineWidth: { top: 0.2, bottom: 0.2 },
        },
      },
    ]);
  }

  // Main Detail Table
  autoTable(doc, {
    startY: 22,
    margin: { top: 22, left: marginX, right: marginX, bottom: 12 },
    head: [[
      'Part No / Part Name',
      'PORef.',
      'DN Date',
      'DN No',
      'Description',
      'Price',
      'Qty',
      'Total Price',
      'Curr',
    ]],
    body: mainBody,
    theme: 'plain',
    styles: {
      font: 'helvetica',
      fontSize: 7.8,
      textColor: [0, 0, 0],
      cellPadding: { top: 1.1, bottom: 1.1, left: 0.8, right: 0.8 },
      overflow: 'ellipsize',
    },
    headStyles: {
      fontStyle: 'bold',
      fontSize: 8,
      textColor: [0, 0, 0],
      fillColor: [255, 255, 255],
      lineColor: [0, 0, 0],
      lineWidth: { bottom: 0.4 },
      cellPadding: { top: 1.5, bottom: 1.8, left: 0.8, right: 0.8 },
    },
    columnStyles: {
      0: { cellWidth: 32, halign: 'left' },
      1: { cellWidth: 28, halign: 'left' },
      2: { cellWidth: 18, halign: 'center' },
      3: { cellWidth: 16, halign: 'left' },
      4: { cellWidth: 26, halign: 'left' },
      5: { cellWidth: 22, halign: 'right' },
      6: { cellWidth: 14, halign: 'right' },
      7: { cellWidth: 25, halign: 'right' },
      8: { cellWidth: usableWidth - 181, halign: 'left' },
    },
    didDrawPage: () => {
      drawHeader();
    },
  });

  // Totals Block (Right-aligned, italic / bolditalic)
  const afterMainY = (doc.lastAutoTable?.finalY || 60) + 2;
  autoTable(doc, {
    startY: afterMainY,
    margin: { left: marginX + 100, right: marginX },
    body: [
      [
        { content: `Total ${data.sppno || ''}  :`, styles: { fontStyle: 'bolditalic', halign: 'right' } },
        { content: fmtID(data.total_qty, 2), styles: { fontStyle: 'bolditalic', halign: 'right' } },
        { content: fmtID(data.total_amount, 0), styles: { fontStyle: 'bolditalic', halign: 'right' } },
      ],
      [
        { content: 'DPP Nilai Lain  :', styles: { fontStyle: 'italic', halign: 'right' } },
        { content: '' },
        { content: fmtID(data.dpp_nilai_lain, 0), styles: { fontStyle: 'bolditalic', halign: 'right' } },
      ],
      [
        { content: 'PPN 12%  :', styles: { fontStyle: 'italic', halign: 'right' } },
        { content: '' },
        { content: fmtID(data.ppn_12, 0), styles: { fontStyle: 'bolditalic', halign: 'right' } },
      ],
      [
        { content: 'Grand Total  :', styles: { fontStyle: 'italic', halign: 'right' } },
        { content: '' },
        { content: fmtID(data.grand_total, 0), styles: { fontStyle: 'bolditalic', halign: 'right' } },
      ],
    ],
    theme: 'plain',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      textColor: [0, 0, 0],
      cellPadding: { top: 0.9, bottom: 0.9, left: 1, right: 1 },
    },
    columnStyles: {
      0: { cellWidth: 46 },
      1: { cellWidth: 18 },
      2: { cellWidth: usableWidth - 164 },
    },
  });

  // SUMMARY Section
  const afterTotalsY = (doc.lastAutoTable?.finalY || afterMainY + 24) + 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(0, 0, 0);
  doc.text(`SUMMARY : ${data.total_shipments || 0} DN`, marginX, afterTotalsY);
  doc.text(`SPP NO : ${data.sppno || '-'}`, marginX, afterTotalsY + 4.5);

  const summaryBody = (data.summary_lines || []).map((l) => [
    l.product_name || '-',
    l.product_code || '-',
    l.poref || '-',
    fmtID(l.price, 2),
    fmtID(l.qty, 2),
    fmtID(l.total, 0),
  ]);

  summaryBody.push([
    {
      content: 'TOTAL AMOUNT',
      colSpan: 4,
      styles: { fontStyle: 'bold', halign: 'left', cellPadding: { top: 1.8, bottom: 1.8, left: 6, right: 1.5 } },
    },
    { content: fmtID(data.total_qty, 2), styles: { fontStyle: 'bold', halign: 'right' } },
    { content: fmtID(data.total_amount, 0), styles: { fontStyle: 'bold', halign: 'right' } },
  ]);

  autoTable(doc, {
    startY: afterTotalsY + 7,
    margin: { left: marginX, right: marginX, bottom: 12 },
    head: [['PART NAME', 'PART NO', 'PO REF', 'PRICE', 'QTY', 'TOTAL']],
    body: summaryBody,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.8,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.25,
      cellPadding: { top: 1.6, bottom: 1.6, left: 1.8, right: 1.8 },
    },
    headStyles: {
      fontStyle: 'bold',
      fontSize: 8,
      textColor: [0, 0, 0],
      fillColor: [255, 255, 255],
      lineColor: [0, 0, 0],
      lineWidth: 0.3,
    },
    columnStyles: {
      0: { cellWidth: 62, halign: 'left' },
      1: { cellWidth: 34, halign: 'left' },
      2: { cellWidth: 38, halign: 'left' },
      3: { cellWidth: 20, halign: 'right' },
      4: { cellWidth: 16, halign: 'right' },
      5: { cellWidth: usableWidth - 170, halign: 'right' },
    },
  });

  return doc;
}
