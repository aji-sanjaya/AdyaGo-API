import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatDate(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  const dd = String(d.getDate()).padStart(2, '0');
  const mmm = MONTHS[d.getMonth()];
  const yyyy = d.getFullYear();
  return `${dd}-${mmm}-${yyyy}`;
}

function formatQty(val) {
  const num = Number(val || 0);
  const isInt = Math.abs(num - Math.round(num)) < 0.0001;
  return num.toLocaleString('en-US', {
    minimumFractionDigits: isInt ? 0 : 2,
    maximumFractionDigits: isInt ? 0 : 4,
  });
}

function formatPrice(val) {
  return Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function generateCustomerRecapShipmentPdf(rows, startDate, endDate, warehouseName = '') {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 8;

  autoTable(doc, {
    startY: 23,
    margin: { top: 23, left: marginX, right: marginX, bottom: 12 },
    head: [[
      'Document No',
      'SO Number',
      'Line',
      'Date',
      'Status',
      'PO Ref',
      'DO Ref',
      'Customer Name',
      'Product Code',
      'Product Name',
      'Locator',
      'Qty',
      'UoM',
      'Price',
    ]],
    body: (rows || []).map((r) => [
      r.documentno || '-',
      r.order_no || '-',
      String(r.line ?? ''),
      formatDate(r.movementdate),
      r.docstatus || '-',
      r.po_reference || '-',
      r.do_reference || '-',
      r.customer_name || '-',
      r.product_code || '-',
      r.product_name || '-',
      r.locatorvalue || '-',
      formatQty(r.movementqty),
      r.uomsymbol || '-',
      formatPrice(r.priceactual),
    ]),
    theme: 'plain',
    styles: {
      font: 'helvetica',
      fontSize: 7,
      textColor: [15, 23, 42],
      cellPadding: { top: 1.4, bottom: 1.4, left: 1.1, right: 1.1 },
      overflow: 'ellipsize',
      lineColor: [226, 232, 240],
      lineWidth: { bottom: 0.15 },
    },
    headStyles: {
      fontStyle: 'bold',
      fontSize: 7,
      textColor: [15, 23, 42],
      fillColor: [248, 250, 252],
      lineColor: [15, 23, 42],
      lineWidth: { top: 0.4, bottom: 0.4 },
      valign: 'middle',
    },
    columnStyles: {
      0: { cellWidth: 23 },
      1: { cellWidth: 22 },
      2: { cellWidth: 9, halign: 'center' },
      3: { cellWidth: 18, halign: 'center' },
      4: { cellWidth: 11, halign: 'center' },
      5: { cellWidth: 20 },
      6: { cellWidth: 20 },
      7: { cellWidth: 32 },
      8: { cellWidth: 24 },
      9: { cellWidth: 42 },
      10: { cellWidth: 18 },
      11: { cellWidth: 14, halign: 'right' },
      12: { cellWidth: 10, halign: 'center' },
      13: { cellWidth: 18, halign: 'right' },
    },
    didDrawPage: (data) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.setTextColor(15, 23, 42);
      doc.text('Customer Recap Shipment Details', pageWidth - marginX, 12, { align: 'right' });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(51, 65, 85);
      const whPart = warehouseName ? `[Warehouse : ${warehouseName}] ` : '';
      doc.text(
        `${whPart}[Start Date : ${formatDate(startDate)}] [End Date : ${formatDate(endDate)}]`,
        pageWidth - marginX,
        17.5,
        { align: 'right' }
      );

      const pageCount = doc.internal.getNumberOfPages();
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Printed: ${new Date().toLocaleString('en-GB')}  |  Total Lines: ${(rows || []).length}`,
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
