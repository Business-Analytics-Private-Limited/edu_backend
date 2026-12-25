/**
 * Turning a report table into a file: CSV, Excel (.xlsx, exceljs) or PDF (pdfkit). Every
 * attendance report is one table, so one writer per format serves all of them.
 */
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';

export type Cell = string | number | null;

export interface ReportTable {
  title: string;
  /** e.g. "KPHB · 1 Nov 2026 to 30 Nov 2026". */
  subtitle: string;
  columns: { key: string; label: string }[];
  rows: Record<string, Cell>[];
}

/**
 * The rows of one page for the screen, with `total` = every row. A branch can have thousands of
 * students: a browser needs seconds to draw them all. Without a page: every row.
 */
export function pageOf(table: ReportTable, page?: number, pageSize = 100) {
  const total = table.rows.length;
  if (!page) return { ...table, total };
  const start = (page - 1) * pageSize;
  return { ...table, rows: table.rows.slice(start, start + pageSize), total, page, pageSize };
}

export type ExportFormat = 'csv' | 'xlsx' | 'pdf';

export const MIME: Record<ExportFormat, string> = {
  csv: 'text/csv; charset=utf-8',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pdf: 'application/pdf',
};

/** A CSV cell: quoted when needed; a leading = + - @ is made safe for spreadsheets. */
function csvCell(value: Cell): string {
  if (value === null || value === undefined) return '';
  let text = String(value);
  if (/^[=+\-@]/.test(text) && typeof value !== 'number') text = `'${text}`;
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(table: ReportTable): Buffer {
  const lines = [
    table.columns.map((c) => csvCell(c.label)).join(','),
    ...table.rows.map((r) => table.columns.map((c) => csvCell(r[c.key])).join(',')),
  ];
  // A BOM, so Excel opens the file as UTF-8 (Telugu / Hindi names).
  return Buffer.from(`\uFEFF${lines.join('\r\n')}\r\n`, 'utf8');
}

export async function toXlsx(table: ReportTable): Promise<Buffer> {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet(table.title.slice(0, 31));
  sheet.addRow([table.title]).font = { bold: true, size: 13 };
  sheet.addRow([table.subtitle]);
  sheet.addRow([]);
  const header = sheet.addRow(table.columns.map((c) => c.label));
  header.font = { bold: true };
  for (const r of table.rows) sheet.addRow(table.columns.map((c) => r[c.key] ?? ''));
  table.columns.forEach((c, i) => {
    const longest = Math.max(
      c.label.length,
      ...table.rows.map((r) => String(r[c.key] ?? '').length),
    );
    sheet.getColumn(i + 1).width = Math.min(40, Math.max(4, longest + 2));
  });
  sheet.views = [{ state: 'frozen', ySplit: 4 }];
  return Buffer.from(await book.xlsx.writeBuffer());
}

export function toPdf(table: ReportTable): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const wide = table.columns.length > 9;
    const doc = new PDFDocument({
      size: 'A4',
      layout: wide ? 'landscape' : 'portrait',
      margin: 30,
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.info.Title = table.title;

    const left = doc.page.margins.left;
    const width = doc.page.width - left - doc.page.margins.right;
    // Text columns (names, sections) get more room than numbers.
    const weights = table.columns.map((c) =>
      /name|section|student|roles|reason|branch/i.test(c.key) ? 4 : c.key.length > 6 ? 1.6 : 1,
    );
    const total = weights.reduce((a, b) => a + b, 0);
    const widths = weights.map((w) => (w / total) * width);
    const size = table.columns.length > 25 ? 5.5 : table.columns.length > 12 ? 7 : 8.5;

    const heading = () => {
      doc.font('Helvetica-Bold').fontSize(13).fillColor('#000').text(table.title, left, doc.y);
      doc.font('Helvetica').fontSize(9).fillColor('#444').text(table.subtitle);
      doc.moveDown(0.6);
    };
    const row = (cells: Cell[], bold: boolean) => {
      const height = size + 6;
      if (doc.y + height > doc.page.height - doc.page.margins.bottom) {
        doc.addPage();
        heading();
        row(
          table.columns.map((c) => c.label),
          true,
        );
      }
      const y = doc.y;
      let x = left;
      doc
        .font(bold ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(size)
        .fillColor('#000');
      cells.forEach((cell, i) => {
        doc.text(cell === null || cell === undefined ? '' : String(cell), x + 2, y + 3, {
          width: widths[i] - 4,
          height,
          ellipsis: true,
          lineBreak: false,
        });
        x += widths[i];
      });
      doc
        .moveTo(left, y + height)
        .lineTo(left + width, y + height)
        .strokeColor('#ddd')
        .stroke();
      doc.y = y + height;
    };

    heading();
    row(
      table.columns.map((c) => c.label),
      true,
    );
    for (const r of table.rows)
      row(
        table.columns.map((c) => r[c.key]),
        false,
      );
    if (table.rows.length === 0)
      doc
        .font('Helvetica')
        .fontSize(10)
        .text('Nothing to show.', left, doc.y + 6);
    doc.end();
  });
}

export async function exportTable(table: ReportTable, format: ExportFormat): Promise<Buffer> {
  if (format === 'csv') return toCsv(table);
  if (format === 'xlsx') return toXlsx(table);
  return toPdf(table);
}
