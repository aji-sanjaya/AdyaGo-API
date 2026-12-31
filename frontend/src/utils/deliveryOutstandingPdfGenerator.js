import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatShortDate(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  const dd = String(d.getDate()).padStart(2, '0');
  const mmm = MONTHS[d.getMonth()];
  const yy = String(d.getFullYear()).slice(-2);
  return `${dd}-${mmm}-${yy}`;
}

export function formatHeaderDate(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  const dd = String(d.getDate()).padStart(2, '0');
  const mmm = MONTHS[d.getMonth()];
  const yyyy = d.getFullYear();
  return `${dd}-${mmm}-${yyyy}`;
}

export function formatQtyDisplay(val) {
  const num = Number(val || 0);
  const isInt = Math.abs(num - Math.round(num)) < 0.0001;
  return num.toLocaleString('de-DE', {
    minimumFractionDigits: isInt ? 0 : 2,
    maximumFractionDigits: isInt ? 0 : 2,
  });
}

/**
 * Group flat rows into Customer -> SO -> Lines preserving query order.
 */
export function groupOutstandingRows(rows = []) {
  const customers = [];
  const customerMap = new Map();

  for (const r of rows) {
    const custName = r.customer_name || 'UNKNOWN CUSTOMER';
    let cust = customerMap.get(custName);
    if (!cust) {
      cust = { customer_name: custName, orders: [], orderMap: new Map() };
      customerMap.set(custName, cust);
      customers.push(cust);
    }

    const soNo = r.documentno || '-';
    let ord = cust.orderMap.get(soNo);
    if (!ord) {
      ord = {
        documentno: soNo,
        poreference: r.poreference || '-',
        doreference: r.doreference || '-',
        dateordered: r.dateordered || '',
        datepromised: r.datepromised || '',
        lines: [],
      };
      cust.orderMap.set(soNo, ord);
      cust.orders.push(ord);
    }

    ord.lines.push(r);
  }

  return customers;
}

export function generateDeliveryOutstandingPdf(rows, startDate, endDate) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 8;

  const grouped = groupOutstandingRows(rows);
  const body = [];

  for (const cust of grouped) {
    // Level 1: Customer Header Row
    body.push([
      {
        content: cust.customer_name.toUpperCase(),
        colSpan: 13,
        styles: {
          fontStyle: 'bold',
          fontSize: 9.5,
          textColor: [15, 23, 42],
          cellPadding: { top: 3.5, bottom: 1, left: 1, right: 1 },
          lineWidth: 0,
        },
      },
    ]);

    for (const ord of cust.orders) {
      // Level 2A: SO No + [Cust. PO: ...] [DO: ...]
      body.push([
        {
          content: `${ord.documentno} [Cust. PO: ${ord.poreference || '-'} ] [DO: ${ord.doreference || '-'} ]`,
          colSpan: 13,
          styles: {
            fontStyle: 'bold',
            fontSize: 8,
            textColor: [30, 41, 59],
            cellPadding: { top: 1.5, bottom: 0.5, left: 1, right: 1 },
            lineWidth: 0,
          },
        },
      ]);

      // Level 2B: Date Ordered & Date Promised under cols 2 and 3
      body.push([
        { content: '', styles: { lineWidth: 0, cellPadding: { top: 0.3, bottom: 1.2, left: 1, right: 1 } } },
        {
          content: formatShortDate(ord.dateordered),
          styles: {
            halign: 'center',
            fontSize: 7.5,
            textColor: [30, 41, 59],
            lineWidth: 0,
            cellPadding: { top: 0.3, bottom: 1.2, left: 1, right: 1 },
          },
        },
        {
          content: formatShortDate(ord.datepromised),
          styles: {
            halign: 'center',
            fontSize: 7.5,
            textColor: [30, 41, 59],
            lineWidth: 0,
            cellPadding: { top: 0.3, bottom: 1.2, left: 1, right: 1 },
          },
        },
        { content: '', colSpan: 10, styles: { lineWidth: 0, cellPadding: { top: 0.3, bottom: 1.2, left: 1, right: 1 } } },
      ]);

      // Level 3: Line Items (indented from col 4..13)
      for (const l of ord.lines) {
        body.push([
          { content: '', styles: { lineWidth: 0 } },
          { content: '', styles: { lineWidth: 0 } },
          { content: '', styles: { lineWidth: 0 } },
          { content: String(l.line ?? ''), styles: { halign: 'right' } },
          { content: l.product_id || '' },
          { content: l.product_name || '' },
          { content: l.jo_number || '', styles: { halign: 'center' } },
          { content: formatQtyDisplay(l.qtyordered), styles: { halign: 'right' } },
          { content: formatQtyDisplay(l.qtydelivered), styles: { halign: 'right' } },
          { content: formatQtyDisplay(l.qtytodeliver2), styles: { halign: 'right' } },
          { content: formatQtyDisplay(l.qtyunconfirmed), styles: { halign: 'right' } },
          { content: formatQtyDisplay(l.qtyintransit), styles: { halign: 'right' } },
          { content: l.uomsymbol || '', styles: { halign: 'center' } },
        ]);
      }
    }
  }

  autoTable(doc, {
    startY: 22,
    margin: { top: 22, left: marginX, right: marginX, bottom: 12 },
    head: [[
      'SO No',
      'Date\nOrdered',
      'Date\nPromised',
      'Line',
      'Product ID',
      'Product Name',
      'JO Number',
      'QTY\nOrdered',
      'QTY\nDelivered',
      'QTY Minus\nDelivery',
      'QTY Un-\nconfirmed',
      'QTY\nIn Transit',
      'UoM',
    ]],
    body,
    theme: 'plain',
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      textColor: [15, 23, 42],
      cellPadding: { top: 1.3, bottom: 1.3, left: 1.2, right: 1.2 },
      overflow: 'ellipsize',
      lineColor: [226, 232, 240],
      lineWidth: { bottom: 0.15 },
    },
    headStyles: {
      fontStyle: 'bold',
      fontSize: 7.5,
      textColor: [15, 23, 42],
      fillColor: [255, 255, 255],
      lineColor: [15, 23, 42],
      lineWidth: { top: 0.4, bottom: 0.4 },
      valign: 'middle',
      cellPadding: { top: 2, bottom: 2, left: 1.2, right: 1.2 },
    },
    columnStyles: {
      0: { cellWidth: 18, halign: 'left' },
      1: { cellWidth: 19, halign: 'center' },
      2: { cellWidth: 19, halign: 'center' },
      3: { cellWidth: 10, halign: 'right' },
      4: { cellWidth: 34, halign: 'left' },
      5: { cellWidth: 66, halign: 'left' },
      6: { cellWidth: 20, halign: 'center' },
      7: { cellWidth: 17, halign: 'right' },
      8: { cellWidth: 17, halign: 'right' },
      9: { cellWidth: 18, halign: 'right' },
      10: { cellWidth: 17, halign: 'right' },
      11: { cellWidth: 16, halign: 'right' },
      12: { cellWidth: 10, halign: 'center' },
    },
    didDrawPage: (data) => {
      // Right-aligned Report Header on every page
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(15);
      doc.setTextColor(15, 23, 42);
      doc.text('Delivery Outstanding Status', pageWidth - marginX, 12, { align: 'right' });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(51, 65, 85);
      doc.text(
        `[Start Date : ${formatHeaderDate(startDate)}] [End Date : ${formatHeaderDate(endDate)}]`,
        pageWidth - marginX,
        17.5,
        { align: 'right' }
      );

      // Footer
      const pageCount = doc.internal.getNumberOfPages();
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Printed: ${new Date().toLocaleString('en-GB')}`,
        marginX,
        doc.internal.pageSize.getHeight() - 6
      );
      doc.text(
        `Page ${data.pageNumber} of ${pageCount}`,
        pageWidth - marginX,
        doc.internal.pageSize.getHeight() - 6,
        { align: 'right' }
      );
    },
  });

  return doc;
}
