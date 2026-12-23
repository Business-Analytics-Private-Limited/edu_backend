/**
 * THE ORGANIZATION'S LOOK ON ITS PDFs (ADR-0043), shared by report cards and progress reports:
 * the brand color, the logo as a light watermark on every page, and the foot with the signature
 * lines, the principal's signature and the branch's stamp.
 */
export interface PdfLook {
  /** "#1d4ed8"; null = plain grey. */
  primaryColor: string | null;
  watermark: boolean;
  logo: Buffer | null;
}

/** The signature lines and what is printed on them. */
export interface PdfFoot {
  signatureLabels: string[];
  footerNote: string | null;
  /** The branch's principal's signature and stamp (PNG / JPG). */
  signature: Buffer | null;
  stamp: Buffer | null;
}

type Doc = PDFKit.PDFDocument;
/** Draws an image if pdfkit can read it; a broken one is left out rather than failing the PDF. */
export type DrawImage = (image: Buffer | null, x: number, y: number, fit: [number, number]) => void;

/** The colors made from the brand color: bars with their text color, light rows, lines. */
export function colorsOf(primaryColor: string | null) {
  if (!primaryColor) return { bar: '#e8e8e8', onBar: '#000000', light: '#f4f4f4', line: '#999999' };
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(primaryColor.slice(i, i + 2), 16));
  // How bright the eye sees it (0 to 255): black text on a light color, white on a dark one.
  const brightness = 0.299 * r + 0.587 * g + 0.114 * b;
  const mix = (n: number) => Math.round(255 - (255 - n) * 0.1); // 10 % of the color on white
  const hex = (n: number) => n.toString(16).padStart(2, '0');
  return {
    bar: primaryColor,
    onBar: brightness > 150 ? '#000000' : '#ffffff',
    light: `#${[r, g, b].map((n) => hex(mix(n))).join('')}`,
    line: primaryColor,
  };
}

/**
 * Prepares a document: from now on every new page starts with the watermark. Returns a function
 * that draws images. Each image is put into the PDF once, however many pages show it (a section's
 * cards would otherwise hold the logo hundreds of times).
 */
export function brand(doc: Doc, look: PdfLook): DrawImage {
  const opened = new Map<Buffer, unknown>();
  const open = (image: Buffer) => {
    if (!opened.has(image)) {
      try {
        // openImage exists in pdfkit but not in its types.
        opened.set(image, (doc as Doc & { openImage(src: Buffer): unknown }).openImage(image));
      } catch {
        opened.set(image, null);
      }
    }
    return opened.get(image);
  };
  const draw = (image: Buffer | null, x: number, y: number, fit: [number, number]) => {
    const source = image && open(image);
    if (source) doc.image(source as Buffer, x, y, { fit, align: 'center', valign: 'center' });
  };
  if (look.watermark && look.logo) {
    const size = 280;
    doc.on('pageAdded', () => {
      doc.save().opacity(0.06);
      draw(look.logo, (doc.page.width - size) / 2, (doc.page.height - size) / 2, [size, size]);
      doc.restore();
    });
  }
  return draw;
}

/** The height drawFoot needs above its lines (signature, stamp) and below them (labels, note). */
export const FOOT_ABOVE = 58;
export const FOOT_BELOW = 50;

/**
 * The signature lines at height `y`, their labels and the footer note below. The principal's
 * signature stands on the line whose label says "Principal", with the stamp left of it; without
 * such a label they stand on the last line.
 */
export function drawFoot(
  doc: Doc,
  draw: DrawImage,
  foot: PdfFoot,
  y: number,
  left: number,
  width: number,
) {
  const n = foot.signatureLabels.length;
  const each = width / Math.max(n, 1);
  const named = foot.signatureLabels.findIndex((l) => /principal/i.test(l));
  const x = left + (named >= 0 ? named : Math.max(n - 1, 0)) * each;
  draw(foot.stamp, x, y - FOOT_ABOVE + 4, [Math.min(54, each / 2), 54]);
  draw(foot.signature, x + each * 0.3, y - 34, [each * 0.65, 32]);
  foot.signatureLabels.forEach((label, i) => {
    const at = left + i * each;
    doc
      .moveTo(at + 10, y)
      .lineTo(at + each - 10, y)
      .lineWidth(0.7)
      .strokeColor('#999')
      .stroke();
    doc.font('Helvetica').fontSize(9).fillColor('#000');
    doc.text(label, at, y + 4, { width: each, align: 'center' });
  });
  if (foot.footerNote) {
    doc.font('Helvetica').fontSize(8).fillColor('#555');
    doc.text(foot.footerNote, left, y + 24, { width, align: 'center' });
  }
}
