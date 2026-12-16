/** A single-page PDF using the standard Helvetica font. Inputs are escaped as PDF strings. */
export function receiptPdf(receipt: {
  receiptNumber: string;
  paymentId: string;
  invoiceId: string;
  amountPaise: number;
  refundedPaise: number;
  capturedAt: Date;
}): Buffer {
  const inr = (paise: number) =>
    'INR ' +
    Math.floor(paise / 100) +
    '.' +
    String(paise % 100).padStart(2, '0');
  const escape = (value: string) =>
    value.replace(/[^\x20-\x7e]/g, '?').replace(/[\\()]/g, '\\$&');
  const lines = [
    'FeeDesk payment receipt',
    '',
    'Receipt: ' + receipt.receiptNumber,
    'Payment: ' + receipt.paymentId,
    'Invoice: ' + receipt.invoiceId,
    'Captured: ' + new Date(receipt.capturedAt).toISOString(),
    'Amount: ' + inr(receipt.amountPaise),
    'Refunded: ' + inr(receipt.refundedPaise),
  ];
  const stream =
    'BT /F1 12 Tf 50 780 Td 20 TL\n' +
    lines
      .map((line, index) => (index ? 'T* ' : '') + '(' + escape(line) + ') Tj')
      .join('\n') +
    '\nET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' +
      Buffer.byteLength(stream) +
      ' >>\nstream\n' +
      stream +
      '\nendstream',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += index + 1 + ' 0 obj\n' + object + '\nendobj\n';
  }
  const xref = Buffer.byteLength(pdf);
  pdf += 'xref\n0 ' + offsets.length + '\n0000000000 65535 f \n';
  for (const offset of offsets.slice(1))
    pdf += String(offset).padStart(10, '0') + ' 00000 n \n';
  pdf +=
    'trailer\n<< /Size ' +
    offsets.length +
    ' /Root 1 0 R >>\nstartxref\n' +
    xref +
    '\n%%EOF\n';
  return Buffer.from(pdf, 'ascii');
}
