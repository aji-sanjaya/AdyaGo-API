import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const formatLineMoney = (val) => {
  const num = Number(val || 0);
  if (Number.isInteger(num)) {
    return num.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  }
  return num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const formatDateShort = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dd = String(d.getDate()).padStart(2, '0');
  const yy = String(d.getFullYear()).slice(-2);
  return `${dd}-${months[d.getMonth()]}-${yy}`;
};

export function generateApPaymentPdf(data) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 10;

  // Left Info Block
  let y = 14;
  const leftLabelX = margin;
  const leftValX = margin + 26;

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.text('Payment No', leftLabelX, y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(String(data.documentno || ''), leftValX, y);

  y += 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text('Created Date', leftLabelX, y);
  doc.text(String(data.created_date || ''), leftValX, y);

  y += 4.5;
  doc.text('Vendor Name', leftLabelX, y);
  doc.text(String(data.vendor_name || '').toUpperCase(), leftValX, y);

  y += 4.5;
  doc.text('Beneficiary', leftLabelX, y);
  doc.text(String(data.beneficiary || ''), leftValX, y);

  y += 4.5;
  doc.text('Bank Name', leftLabelX, y);
  doc.text(String(data.bank_name || ''), leftValX, y);

  // Right Info Block
  let ry = 14;
  const rightX = pageWidth - margin;
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'italic');
  doc.text('Acc / Service :', rightX - 58, ry, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.text(`${data.acc_no || ''}   ${data.service_code || ''}`, rightX - 56, ry);

  ry += 4.5;
  doc.setFont('helvetica', 'italic');
  doc.text('Mode [Date/Session] :', rightX - 58, ry, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.text(String(data.mode_date_session || ''), rightX - 56, ry);

  ry += 5;
  doc.text(`${data.currency_code || 'IDR'}      ${data.bank_charge || 'BEN'}`, rightX - 30, ry);

  ry += 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  const payAmtStr = Number(data.payamt || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  doc.text(payAmtStr, rightX, ry, { align: 'right' });

  // Lines Table
  const rows = (data.lines || []).map((line) => [
    line.tti_no || '',
    line.bpinvoiceno || '',
    line.vatno || '',
    formatDateShort(line.dateinvoiced),
    formatDateShort(line.datereceived),
    formatDateShort(line.duedate),
    line.netdays > 0 ? String(line.netdays) : '-',
    formatLineMoney(line.totallines),
    formatLineMoney(line.grandtotal),
  ]);

  if (rows.length === 0) {
    rows.push([{ content: 'No invoice allocations found for this payment.', colSpan: 9, styles: { halign: 'center' } }]);
  }

  autoTable(doc, {
    startY: 40,
    margin: { left: margin, right: margin },
    head: [['TTI NO', 'BP INVOICE NO', 'VAT NO', 'INVOICED', 'RECEIVED', 'DUEDATE', 'T', 'TOTAL LINES', 'GRAND TOTAL']],
    body: rows,
    foot: [
      [
        { content: 'API/RC/FAT/02/03', colSpan: 5, styles: { fontStyle: 'italic', halign: 'left' } },
        { content: 'TOTAL :', colSpan: 2, styles: { halign: 'right', fontStyle: 'bold' } },
        { content: formatLineMoney(data.total_lines_sum), styles: { halign: 'right', fontStyle: 'bold' } },
        { content: formatLineMoney(data.grand_total_sum), styles: { halign: 'right', fontStyle: 'bold' } },
      ],
    ],
    theme: 'plain',
    styles: {
      fontSize: 7.5,
      cellPadding: 1.5,
      textColor: [0, 0, 0],
    },
    headStyles: {
      fontStyle: 'bold',
      lineWidth: { bottom: 0.4 },
      lineColor: [0, 0, 0],
    },
    footStyles: {
      lineWidth: { top: 0.4 },
      lineColor: [0, 0, 0],
    },
    columnStyles: {
      2: { halign: 'center' },
      3: { halign: 'center' },
      4: { halign: 'center' },
      5: { halign: 'center' },
      6: { halign: 'center' },
      7: { halign: 'right' },
      8: { halign: 'right' },
    },
  });

  // Footer
  const finalY = (doc.lastAutoTable?.finalY || 60) + 12;
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'italic');
  doc.text('Printed at', margin, finalY);
  doc.setFont('helvetica', 'normal');
  doc.text(String(data.printed_at || ''), margin + 16, finalY);

  doc.setFont('helvetica', 'italic');
  doc.text('By', margin, finalY + 4);
  doc.setFont('helvetica', 'normal');
  doc.text(String(data.printed_by || ''), margin + 16, finalY + 4);

  doc.text('MCM TRX# : ____________________', margin + 72, finalY + 4);
  doc.text('Approved By : ____________________', rightX, finalY + 4, { align: 'right' });

  return doc;
}
