/**
 * QuotePdfService — generates professional PDF documents using PDFKit.
 *
 * Layout:
 *  - Header:     company logo + name, "QUOTE" label, quote number + dates
 *  - Bill-to:    prospect name, company, address block
 *  - Line items: table with description, qty, unit price, discount, tax, total
 *  - Totals:     subtotal, discount, tax, grand total — right-aligned
 *  - Footer:     notes/terms, validity, branding tagline
 *
 * Returns a Buffer so the caller can attach it to an email or stream it.
 */
import { Injectable, Logger } from '@nestjs/common';
import PDFDocument = require('pdfkit');
import { Quote } from './entities/quote.entity';
import { QuoteLineItem } from './entities/quote-line-item.entity';

// ─── Colour palette ────────────────────────────────────────────────────────────
const BRAND_PURPLE = '#6046d1';
const DARK = '#1e2535';
const MUTED = '#6b7280';
const BORDER = '#e5e7eb';
const ROW_ALT = '#f9fafb';
const WHITE = '#ffffff';

// ─── Layout constants ──────────────────────────────────────────────────────────
const PAGE_MARGIN = 50;
// Sum must fit the printable width (A4 595pt - 2 x 50pt margins = 495pt)
const COL_WIDTHS = {
  description: 165,
  qty: 55,
  unitPrice: 80,
  discount: 65,
  tax: 55,
  total: 75,
};
const TABLE_LEFT = PAGE_MARGIN;
const TABLE_WIDTH = Object.values(COL_WIDTHS).reduce((s, v) => s + v, 0);

export interface QuoteBranding {
  companyName?: string | null;
  color?: string | null;
  language?: string | null;
}

const LABELS = {
  en: {
    quote: 'QUOTE',
    quoteNo: 'Quote',
    issued: 'Issued',
    validUntil: 'Valid until',
    billTo: 'BILL TO',
    cols: ['Description', 'Qty', 'Unit price', 'Discount', 'Tax', 'Total'],
    subtotal: 'Subtotal (excl. tax)',
    discount: 'Discount',
    tax: 'Tax',
    total: 'Total',
    notes: 'NOTES',
    terms: 'TERMS & CONDITIONS',
    page: (i: number, n: number) => `Page ${i} of ${n}`,
    generated: (c: string) => `${c} · generated with Selligent`,
    locale: 'en-GB',
  },
  fr: {
    quote: 'DEVIS',
    quoteNo: 'Devis',
    issued: 'Émis le',
    validUntil: "Valable jusqu'au",
    billTo: 'CLIENT',
    cols: ['Désignation', 'Qté', 'Prix unit. HT', 'Remise', 'TVA', 'Total TTC'],
    subtotal: 'Total HT',
    discount: 'Remise',
    tax: 'TVA',
    total: 'Total TTC',
    notes: 'REMARQUES',
    terms: 'CONDITIONS',
    page: (i: number, n: number) => `Page ${i} sur ${n}`,
    generated: (c: string) => `${c} · généré avec Selligent`,
    locale: 'fr-FR',
  },
};

@Injectable()
export class QuotePdfService {
  private readonly logger = new Logger(QuotePdfService.name);

  // Per-document theme. Rendering below is fully synchronous (everything is
  // drawn before doc.end()), so two documents can never interleave here.
  private brand = BRAND_PURPLE;
  private company = 'Selligent';
  private l = LABELS.en;

  /** Generate a PDF buffer for the given quote, in the company's colours. */
  async generate(quote: Quote, branding: QuoteBranding = {}): Promise<Buffer> {
    this.brand = /^#[0-9a-f]{6}$/i.test(branding.color ?? '')
      ? (branding.color as string)
      : BRAND_PURPLE;
    this.company = branding.companyName || 'Selligent';
    this.l = (branding.language ?? 'en').startsWith('fr')
      ? LABELS.fr
      : LABELS.en;
    return new Promise<Buffer>((resolve, reject) => {
      try {
        const doc = new PDFDocument({
          size: 'A4',
          margins: {
            top: PAGE_MARGIN,
            bottom: PAGE_MARGIN,
            left: PAGE_MARGIN,
            right: PAGE_MARGIN,
          },
          info: {
            Title: `${this.l.quoteNo} ${quote.quoteNumber}`,
            Author: this.company,
            Subject: quote.title,
          },
          bufferPages: true,
        });

        const chunks: Buffer[] = [];
        doc.on('data', (chunk: Buffer) => chunks.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', reject);

        this.renderHeader(doc, quote);
        this.renderBillTo(doc, quote);
        this.renderLineItemsTable(doc, quote.lineItems as QuoteLineItem[]);
        this.renderTotals(doc, quote);
        this.renderFooter(doc, quote);
        this.addPageNumbers(doc);

        doc.end();
      } catch (err) {
        this.logger.error('PDF generation failed', err);
        reject(err);
      }
    });
  }

  // ─── Sections ──────────────────────────────────────────────────────────────

  private renderHeader(doc: PDFKit.PDFDocument, quote: Quote): void {
    // Background bar
    doc.rect(0, 0, doc.page.width, 110).fill(this.brand);

    // Company name
    doc
      .font('Helvetica-Bold')
      .fontSize(22)
      .fillColor(WHITE)
      .text(this.company, PAGE_MARGIN, 28, { continued: false });

    // "QUOTE" label — right side
    doc
      .font('Helvetica-Bold')
      .fontSize(30)
      .fillColor('rgba(255,255,255,0.2)')
      .text(this.l.quote, doc.page.width - PAGE_MARGIN - 160, 22, {
        width: 160,
        align: 'right',
      });

    // Quote number + date row beneath bar
    doc.fillColor(DARK).font('Helvetica-Bold').fontSize(14).moveDown(1.6);
    doc
      .text(`${this.l.quoteNo} ${quote.quoteNumber}`, PAGE_MARGIN, 125, {
        continued: true,
      })
      .font('Helvetica')
      .fontSize(10)
      .fillColor(MUTED)
      .text(
        `  ·  ${this.l.issued} ${this.formatDate(quote.createdAt)}` +
          (quote.validUntil
            ? `  ·  ${this.l.validUntil} ${this.formatDate(quote.validUntil)}`
            : ''),
        { align: 'right' },
      );

    // Title below
    doc
      .font('Helvetica-Bold')
      .fontSize(12)
      .fillColor(DARK)
      .text(quote.title, PAGE_MARGIN, 148);

    doc.moveDown(1);
  }

  private renderBillTo(doc: PDFKit.PDFDocument, quote: Quote): void {
    const prospect = quote.prospect as
      | {
          name?: string;
          company?: string | null;
          email?: string | null;
          phone?: string | null;
        }
      | undefined;

    const y = doc.y + 8;

    // "Bill To" label
    doc
      .font('Helvetica-Bold')
      .fontSize(9)
      .fillColor(MUTED)
      .text(this.l.billTo, PAGE_MARGIN, y)
      .moveDown(0.3);

    doc.font('Helvetica-Bold').fontSize(11).fillColor(DARK);
    if (prospect?.name) doc.text(prospect.name);
    doc.font('Helvetica').fontSize(10).fillColor(MUTED);
    if (prospect?.company) doc.text(prospect.company);
    if (prospect?.email) doc.text(prospect.email);
    if (prospect?.phone) doc.text(prospect.phone);

    doc.moveDown(1.5);
  }

  private renderLineItemsTable(
    doc: PDFKit.PDFDocument,
    items: QuoteLineItem[],
  ): void {
    const startY = doc.y + 4;

    // Table header row
    this.drawTableRow(doc, startY, this.l.cols, true);

    let y = startY + 24;
    let rowIndex = 0;

    for (const item of items) {
      // Page break guard
      if (y > doc.page.height - 160) {
        doc.addPage();
        y = PAGE_MARGIN;
      }

      const rowBg = rowIndex % 2 === 0 ? WHITE : ROW_ALT;
      const currency =
        (item.metadata?.['currency'] as string | undefined) ?? '';

      // Row background
      doc.rect(TABLE_LEFT, y, TABLE_WIDTH, 22).fill(rowBg);

      doc.fillColor(DARK).font('Helvetica').fontSize(9);

      let x = TABLE_LEFT + 4;

      // Description (may wrap — measure height)
      const descHeight = Math.max(
        22,
        doc.heightOfString(item.description, {
          width: COL_WIDTHS.description - 8,
        }),
      );
      doc.text(item.description, x, y + 5, {
        width: COL_WIDTHS.description - 8,
        ellipsis: true,
      });
      x += COL_WIDTHS.description;

      doc.text(String(Number(item.quantity)), x, y + 5, {
        width: COL_WIDTHS.qty,
        align: 'right',
      });
      x += COL_WIDTHS.qty;
      doc.text(this.money(item.unitPrice, currency), x, y + 5, {
        width: COL_WIDTHS.unitPrice,
        align: 'right',
      });
      x += COL_WIDTHS.unitPrice;

      const discStr =
        Number(item.discountPercent) > 0
          ? `${Number(item.discountPercent).toFixed(1)}%`
          : Number(item.discountAmount) > 0
            ? this.money(item.discountAmount, currency)
            : '—';
      doc.text(discStr, x, y + 5, {
        width: COL_WIDTHS.discount,
        align: 'right',
      });
      x += COL_WIDTHS.discount;
      doc.text(`${Number(item.taxRate).toFixed(1)}%`, x, y + 5, {
        width: COL_WIDTHS.tax,
        align: 'right',
      });
      x += COL_WIDTHS.tax;
      doc
        .fillColor(this.brand)
        .font('Helvetica-Bold')
        .text(this.money(item.lineTotal, currency), x, y + 5, {
          width: COL_WIDTHS.total,
          align: 'right',
        });

      // Bottom border
      doc
        .moveTo(TABLE_LEFT, y + 22)
        .lineTo(TABLE_LEFT + TABLE_WIDTH, y + 22)
        .strokeColor(BORDER)
        .lineWidth(0.5)
        .stroke();

      y += 22;
      rowIndex++;
    }

    doc.y = y + 8;
  }

  private renderTotals(doc: PDFKit.PDFDocument, quote: Quote): void {
    const RIGHT = PAGE_MARGIN + TABLE_WIDTH;
    const LABEL_W = 100;
    const VALUE_W = 90;

    const rows: [string, string][] = [
      [this.l.subtotal, this.money(quote.subtotal, quote.currency)],
    ];
    if (Number(quote.discountAmount) > 0) {
      rows.push([
        this.l.discount,
        `−${this.money(quote.discountAmount, quote.currency)}`,
      ]);
    }
    if (Number(quote.discountPercent) > 0) {
      rows.push([
        this.l.discount,
        `−${Number(quote.discountPercent).toFixed(1)}%`,
      ]);
    }
    rows.push([this.l.tax, this.money(quote.taxAmount, quote.currency)]);

    let y = doc.y + 4;

    for (const [label, value] of rows) {
      doc
        .font('Helvetica')
        .fontSize(10)
        .fillColor(MUTED)
        .text(label, RIGHT - LABEL_W - VALUE_W - 8, y, {
          width: LABEL_W,
          align: 'right',
        });
      doc
        .font('Helvetica')
        .fillColor(DARK)
        .text(value, RIGHT - VALUE_W, y, { width: VALUE_W, align: 'right' });
      y += 16;
    }

    // Grand total — highlighted
    y += 4;
    doc
      .rect(RIGHT - LABEL_W - VALUE_W - 12, y - 4, LABEL_W + VALUE_W + 16, 28)
      .fill(this.brand);
    doc
      .font('Helvetica-Bold')
      .fontSize(12)
      .fillColor(WHITE)
      .text(this.l.total, RIGHT - LABEL_W - VALUE_W - 8, y + 4, {
        width: LABEL_W,
        align: 'right',
      })
      .text(
        this.money(quote.totalAmount, quote.currency),
        RIGHT - VALUE_W,
        y + 4,
        { width: VALUE_W, align: 'right' },
      );

    doc.y = y + 36;
  }

  private renderFooter(doc: PDFKit.PDFDocument, quote: Quote): void {
    const notes = quote.metadata?.notes as string | undefined;
    const terms = quote.metadata?.terms as string | undefined;

    if (notes || terms) {
      doc.moveDown(0.5);
      doc.rect(PAGE_MARGIN, doc.y, TABLE_WIDTH, 1).fill(BORDER);
      doc.moveDown(0.5);

      if (notes) {
        doc
          .font('Helvetica-Bold')
          .fontSize(9)
          .fillColor(MUTED)
          .text(this.l.notes);
        doc
          .font('Helvetica')
          .fontSize(9)
          .fillColor(DARK)
          .text(notes, { width: TABLE_WIDTH });
        doc.moveDown(0.5);
      }
      if (terms) {
        doc
          .font('Helvetica-Bold')
          .fontSize(9)
          .fillColor(MUTED)
          .text(this.l.terms);
        doc
          .font('Helvetica')
          .fontSize(9)
          .fillColor(DARK)
          .text(terms, { width: TABLE_WIDTH });
      }
    }

    // Page bottom branding
    const bottomY = doc.page.height - PAGE_MARGIN - 14;
    doc.rect(PAGE_MARGIN, bottomY - 2, TABLE_WIDTH, 1).fill(BORDER);
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor(MUTED)
      .text(this.l.generated(this.company), PAGE_MARGIN, bottomY + 2, {
        width: TABLE_WIDTH,
        align: 'center',
      });
  }

  // ─── Helpers ───────────────────────────────────────────────────────────────

  private drawTableRow(
    doc: PDFKit.PDFDocument,
    y: number,
    cells: string[],
    isHeader: boolean,
  ): void {
    const heights = 24;
    doc
      .rect(TABLE_LEFT, y, TABLE_WIDTH, heights)
      .fill(isHeader ? DARK : ROW_ALT);

    doc
      .font(isHeader ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(isHeader ? 8 : 9)
      .fillColor(isHeader ? WHITE : DARK);

    const cols = Object.values(COL_WIDTHS);
    let x = TABLE_LEFT + 4;
    for (let i = 0; i < cells.length; i++) {
      const align = i === 0 ? 'left' : 'right';
      doc.text(cells[i], x, y + 8, { width: cols[i] - 4, align });
      x += cols[i];
    }
  }

  private addPageNumbers(doc: PDFKit.PDFDocument): void {
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor(MUTED)
        .text(
          this.l.page(i - range.start + 1, range.count),
          PAGE_MARGIN,
          doc.page.height - PAGE_MARGIN - 14,
          { width: TABLE_WIDTH, align: 'right' },
        );
    }
  }

  private money(
    value: number | string | null | undefined,
    currency = '',
  ): string {
    const num = Number(value ?? 0);
    // PDFKit's standard fonts lack the narrow no-break space used by fr-FR
    const formatted = num
      .toLocaleString(this.l.locale, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
      .replace(/[\u202f\u00a0]/g, ' ');
    return `${formatted} ${currency}`.trim();
  }

  private formatDate(date: Date | string | null | undefined): string {
    if (!date) return '—';
    return new Date(date).toLocaleDateString(this.l.locale, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }
}
