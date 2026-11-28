import PDFDocument from 'pdfkit';
import { Writable } from 'stream';

/** Renders the simple Markdown produced by tailorResume() into a clean one-column PDF. */
export function resumeToPdf(text: string, out: Writable) {
  const doc = new PDFDocument({ margin: 50, size: 'A4' });
  doc.pipe(out);
  const clean = (s: string) => s.replace(/\*\*/g, '').replace(/`/g, '');

  for (const raw of text.split('\n')) {
    const line = raw.trimEnd();
    if (!line.trim()) { doc.moveDown(0.3); continue; }
    if (line.startsWith('# ')) {
      doc.font('Helvetica-Bold').fontSize(20).fillColor('#1E1B4B').text(clean(line.slice(2)));
    } else if (line.startsWith('## ')) {
      doc.moveDown(0.5).font('Helvetica-Bold').fontSize(11.5).fillColor('#1E1B4B').text(clean(line.slice(3)).toUpperCase());
      doc.moveTo(50, doc.y + 1).lineTo(545, doc.y + 1).lineWidth(0.7).strokeColor('#B9A9F5').stroke();
      doc.moveDown(0.3);
    } else if (line.startsWith('### ')) {
      doc.moveDown(0.2).font('Helvetica-Bold').fontSize(10.5).fillColor('#222').text(clean(line.slice(4)));
    } else if (/^\s*[-*•]\s+/.test(line)) {
      doc.font('Helvetica').fontSize(10).fillColor('#222').text('•  ' + clean(line.replace(/^\s*[-*•]\s+/, '')), { indent: 8 });
    } else {
      doc.font('Helvetica').fontSize(10).fillColor('#222').text(clean(line));
    }
  }
  doc.end();
}
