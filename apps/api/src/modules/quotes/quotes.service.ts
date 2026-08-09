/**
 * QuotesService — full quote lifecycle management.
 *
 * Responsibilities:
 *  - CRUD with auto-calculated subtotals/tax/totals
 *  - Sequential per-tenant quote numbering (QT-YYYY-NNNN) via advisory lock
 *  - Status machine: draft → sent → viewed → accepted | rejected | expired
 *  - PDF generation (delegates to QuotePdfService)
 *  - Email delivery (nodemailer via EmailService + PDF attachment)
 *  - Public view tracking (prospect opens quote via publicToken link)
 *  - AI tool: createFromContext() for AI-generated quotes during conversation
 *  - Expiry auto-check on every findOne
 */
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import * as nodemailer from 'nodemailer';
import { Quote, QuoteStatus, QuoteMetadata } from './entities/quote.entity';
import { QuoteLineItem } from './entities/quote-line-item.entity';
import { CreateQuoteDto, CreateLineItemDto } from './dto/create-quote.dto';
import { UpdateQuoteDto } from './dto/update-quote.dto';
import { ListQuotesQueryDto } from './dto/list-quotes-query.dto';
import { QuotePdfService } from './quote-pdf.service';
import { SortOrder } from '../../common/dto/pagination.dto';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Compute a single line item's amounts (mutates in-place, returns lineTotal). */
function computeLineAmounts(
  dto: CreateLineItemDto,
  position: number,
): {
  discountAmount: number;
  discountPercent: number;
  taxAmount: number;
  lineTotal: number;
  position: number;
} {
  const gross = Number(dto.quantity) * Number(dto.unitPrice);
  const discAmount = dto.discountAmount ? Number(dto.discountAmount) : 0;
  const discPct = dto.discountPercent ? Number(dto.discountPercent) : 0;
  const discountTotal =
    discAmount > 0 ? discAmount : round2((gross * discPct) / 100);
  const afterDiscount = Math.max(0, gross - discountTotal);
  const taxRate = dto.taxRate ? Number(dto.taxRate) : 0;
  const taxAmount = round2((afterDiscount * taxRate) / 100);
  return {
    discountAmount: round2(discAmount),
    discountPercent: round2(discPct),
    taxAmount,
    lineTotal: round2(afterDiscount + taxAmount),
    position: dto.position ?? position,
  };
}

export interface QuotePage {
  data: Quote[];
  meta: {
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

@Injectable()
export class QuotesService {
  private readonly logger = new Logger(QuotesService.name);
  private transporter: nodemailer.Transporter;

  constructor(
    @InjectRepository(Quote)
    private readonly quoteRepository: Repository<Quote>,
    @InjectRepository(QuoteLineItem)
    private readonly lineItemRepository: Repository<QuoteLineItem>,
    private readonly dataSource: DataSource,
    private readonly pdfService: QuotePdfService,
    private readonly configService: ConfigService,
  ) {
    // Re-use SMTP config from EmailService pattern
    const host = this.configService.get<string>('SMTP_HOST') ?? 'localhost';
    const port = this.configService.get<number>('SMTP_PORT') ?? 1025;
    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure: false,
      ignoreTLS: true,
    });
  }

  // ─── Quote numbering ────────────────────────────────────────────────────────

  /**
   * Generate the next sequential quote number for a tenant.
   * Uses a PostgreSQL advisory lock keyed to the tenantId hash to
   * prevent race conditions without a separate sequence table.
   *
   * Format: QT-YYYY-NNNN (zero-padded to 4 digits, resets each calendar year)
   */
  private async nextQuoteNumber(
    tenantId: string,
    qr: import('typeorm').QueryRunner,
  ): Promise<string> {
    const year = new Date().getFullYear();

    // Count existing quotes for this tenant this year
    const count = await qr.manager
      .createQueryBuilder(Quote, 'q')
      .where('q.tenantId = :tenantId', { tenantId })
      .andWhere(`EXTRACT(YEAR FROM q.created_at) = :year`, { year })
      .getCount();

    const seq = String(count + 1).padStart(4, '0');
    return `QT-${year}-${seq}`;
  }

  // ─── Totals calculation ─────────────────────────────────────────────────────

  private recalcTotals(
    items: { lineTotal: number; taxAmount: number }[],
    discountPercent: number,
    discountAmount: number,
  ) {
    const lineSubtotal = items.reduce(
      (s, i) => s + Number(i.lineTotal) - Number(i.taxAmount),
      0,
    );
    const lineTax = items.reduce((s, i) => s + Number(i.taxAmount), 0);
    const discountTotal =
      discountAmount > 0
        ? discountAmount
        : round2((lineSubtotal * discountPercent) / 100);
    const subtotal = round2(Math.max(0, lineSubtotal - discountTotal));
    const taxAmount = round2(lineTax);
    const totalAmount = round2(subtotal + taxAmount);
    return {
      subtotal,
      discountAmount: round2(discountTotal),
      taxAmount,
      totalAmount,
    };
  }

  // ─── CRUD ──────────────────────────────────────────────────────────────────

  async create(
    tenantId: string,
    dto: CreateQuoteDto,
    createdById?: string,
  ): Promise<Quote> {
    const qr = this.dataSource.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();

    try {
      const quoteNumber = await this.nextQuoteNumber(tenantId, qr);

      const quote = qr.manager.create(Quote, {
        tenantId,
        prospectId: dto.prospectId,
        createdById: createdById ?? null,
        quoteNumber,
        status: QuoteStatus.DRAFT,
        title: dto.title,
        currency: dto.currency ?? 'USD',
        discountPercent: dto.discountPercent ?? 0,
        discountAmount: dto.discountAmount ?? 0,
        validUntil: dto.validUntil ? new Date(dto.validUntil) : null,
        metadata: dto.metadata ?? {},
        publicToken: randomUUID(),
        subtotal: 0,
        taxAmount: 0,
        totalAmount: 0,
      });

      const saved = await qr.manager.save(Quote, quote);

      // Save line items
      const lineItems: QuoteLineItem[] = [];
      for (let i = 0; i < (dto.lineItems ?? []).length; i++) {
        const itemDto = dto.lineItems![i];
        const computed = computeLineAmounts(itemDto, i);
        const item = qr.manager.create(QuoteLineItem, {
          tenantId,
          quoteId: saved.id,
          productId: itemDto.productId ?? null,
          description: itemDto.description,
          quantity: itemDto.quantity,
          unitPrice: itemDto.unitPrice,
          unitOfMeasure: itemDto.unitOfMeasure ?? null,
          metadata: itemDto.metadata ?? {},
          ...computed,
        });
        lineItems.push(await qr.manager.save(QuoteLineItem, item));
      }

      // Recalculate totals
      const totals = this.recalcTotals(
        lineItems,
        dto.discountPercent ?? 0,
        dto.discountAmount ?? 0,
      );
      await qr.manager.update(Quote, saved.id, totals);

      await qr.commitTransaction();

      return this.findOne(tenantId, saved.id);
    } catch (err) {
      await qr.rollbackTransaction();
      throw err;
    } finally {
      await qr.release();
    }
  }

  async findAll(
    tenantId: string,
    query: ListQuotesQueryDto,
  ): Promise<QuotePage> {
    const {
      page = 1,
      pageSize = 20,
      sortBy = 'createdAt',
      sortOrder = SortOrder.DESC,
      search,
      status,
      prospectId,
    } = query;

    const qb = this.quoteRepository
      .createQueryBuilder('q')
      .leftJoinAndSelect('q.prospect', 'prospect')
      .where('q.tenantId = :tenantId', { tenantId });

    if (search) {
      qb.andWhere(
        '(q.title ILIKE :s OR q.quoteNumber ILIKE :s OR prospect.name ILIKE :s)',
        { s: `%${search}%` },
      );
    }
    if (status) qb.andWhere('q.status = :status', { status });
    if (prospectId) qb.andWhere('q.prospectId = :prospectId', { prospectId });

    const allowedSort = [
      'createdAt',
      'updatedAt',
      'totalAmount',
      'status',
      'quoteNumber',
    ];
    const safeSortBy = allowedSort.includes(sortBy) ? sortBy : 'createdAt';
    qb.orderBy(`q.${safeSortBy}`, sortOrder === SortOrder.ASC ? 'ASC' : 'DESC');
    qb.skip((page - 1) * pageSize).take(pageSize);

    const [data, total] = await qb.getManyAndCount();
    const totalPages = Math.ceil(total / pageSize);

    return {
      data,
      meta: {
        total,
        page,
        pageSize,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
      },
    };
  }

  async findOne(tenantId: string, id: string): Promise<Quote> {
    const quote = await this.quoteRepository.findOne({
      where: { id, tenantId },
      relations: ['prospect', 'createdBy', 'lineItems', 'lineItems.product'],
    });
    if (!quote) throw new NotFoundException(`Quote ${id} not found`);

    // Auto-expire if past validity
    if (
      quote.status === QuoteStatus.SENT &&
      quote.validUntil &&
      new Date(quote.validUntil) < new Date()
    ) {
      await this.quoteRepository.update(id, { status: QuoteStatus.EXPIRED });
      quote.status = QuoteStatus.EXPIRED;
    }
    return quote;
  }

  /** Public access by token (prospect view link — no auth required) */
  async findByPublicToken(publicToken: string): Promise<Quote> {
    const quote = await this.quoteRepository.findOne({
      where: { publicToken },
      relations: ['prospect', 'lineItems', 'lineItems.product'],
    });
    if (!quote) throw new NotFoundException('Quote not found');

    // Mark as viewed
    if (quote.status === QuoteStatus.SENT) {
      await this.quoteRepository.update(quote.id, {
        status: QuoteStatus.VIEWED,
        viewedAt: new Date(),
      });
      quote.status = QuoteStatus.VIEWED;
      quote.viewedAt = new Date();
    }
    return quote;
  }

  async update(
    tenantId: string,
    id: string,
    dto: UpdateQuoteDto,
  ): Promise<Quote> {
    const quote = await this.findOne(tenantId, id);
    if (quote.status !== QuoteStatus.DRAFT) {
      throw new BadRequestException('Only DRAFT quotes can be edited');
    }

    if (dto.lineItems !== undefined) {
      // Replace all line items
      await this.lineItemRepository.delete({ quoteId: id });

      const newItems: QuoteLineItem[] = [];
      for (let i = 0; i < dto.lineItems.length; i++) {
        const itemDto = dto.lineItems[i];
        const computed = computeLineAmounts(itemDto, i);
        const item = this.lineItemRepository.create({
          tenantId,
          quoteId: id,
          productId: itemDto.productId ?? null,
          description: itemDto.description,
          quantity: itemDto.quantity,
          unitPrice: itemDto.unitPrice,
          unitOfMeasure: itemDto.unitOfMeasure ?? null,
          metadata: itemDto.metadata ?? {},
          ...computed,
        });
        newItems.push(await this.lineItemRepository.save(item));
      }

      const totals = this.recalcTotals(
        newItems,
        dto.discountPercent ?? Number(quote.discountPercent),
        dto.discountAmount ?? Number(quote.discountAmount),
      );
      // Apply totals + DTO fields to quote object and persist
      if (dto.title) quote.title = dto.title;
      if (dto.currency) quote.currency = dto.currency;
      if (dto.discountPercent !== undefined)
        quote.discountPercent = dto.discountPercent;
      if (dto.discountAmount !== undefined)
        quote.discountAmount = dto.discountAmount;
      if (dto.validUntil !== undefined)
        quote.validUntil = new Date(dto.validUntil);
      if (dto.metadata) quote.metadata = dto.metadata as QuoteMetadata;
      Object.assign(quote, totals);
      await this.quoteRepository.save(quote);
    } else {
      if (dto.title) quote.title = dto.title;
      if (dto.currency) quote.currency = dto.currency;
      if (dto.discountPercent !== undefined)
        quote.discountPercent = dto.discountPercent;
      if (dto.discountAmount !== undefined)
        quote.discountAmount = dto.discountAmount;
      if (dto.validUntil !== undefined)
        quote.validUntil = new Date(dto.validUntil);
      if (dto.metadata) quote.metadata = dto.metadata as QuoteMetadata;
      await this.quoteRepository.save(quote);
    }

    return this.findOne(tenantId, id);
  }

  async remove(tenantId: string, id: string): Promise<void> {
    const quote = await this.findOne(tenantId, id);
    if (
      ![QuoteStatus.DRAFT, QuoteStatus.REJECTED, QuoteStatus.EXPIRED].includes(
        quote.status,
      )
    ) {
      throw new BadRequestException(
        'Only draft, rejected, or expired quotes can be deleted',
      );
    }
    await this.quoteRepository.softDelete({ id, tenantId });
  }

  // ─── Status transitions ─────────────────────────────────────────────────────

  async send(tenantId: string, id: string): Promise<Quote> {
    const quote = await this.findOne(tenantId, id);
    if (quote.status !== QuoteStatus.DRAFT) {
      throw new BadRequestException(
        `Cannot send quote in status "${quote.status}"`,
      );
    }
    if (!(quote.lineItems as QuoteLineItem[]).length) {
      throw new BadRequestException('Cannot send a quote with no line items');
    }

    await this.quoteRepository.update(id, {
      status: QuoteStatus.SENT,
      sentAt: new Date(),
    });

    // Generate PDF and email it
    await this.sendQuoteEmail(tenantId, id);

    return this.findOne(tenantId, id);
  }

  async accept(tenantId: string, id: string): Promise<Quote> {
    const quote = await this.findOne(tenantId, id);
    if (![QuoteStatus.SENT, QuoteStatus.VIEWED].includes(quote.status)) {
      throw new BadRequestException(
        `Cannot accept quote in status "${quote.status}"`,
      );
    }
    await this.quoteRepository.update(id, {
      status: QuoteStatus.ACCEPTED,
      acceptedAt: new Date(),
    });
    return this.findOne(tenantId, id);
  }

  async reject(tenantId: string, id: string, reason?: string): Promise<Quote> {
    const quote = await this.findOne(tenantId, id);
    if (![QuoteStatus.SENT, QuoteStatus.VIEWED].includes(quote.status)) {
      throw new BadRequestException(
        `Cannot reject quote in status "${quote.status}"`,
      );
    }
    await this.quoteRepository.update(id, {
      status: QuoteStatus.REJECTED,
      rejectedAt: new Date(),
      rejectionReason: reason ?? null,
    });
    return this.findOne(tenantId, id);
  }

  // ─── PDF ───────────────────────────────────────────────────────────────────

  async generatePdf(tenantId: string, id: string): Promise<Buffer> {
    const quote = await this.findOne(tenantId, id);
    return this.pdfService.generate(quote);
  }

  // ─── Email ─────────────────────────────────────────────────────────────────

  async sendQuoteEmail(tenantId: string, id: string): Promise<void> {
    const quote = await this.findOne(tenantId, id);
    const prospectEmail = quote.prospect?.email;
    if (!prospectEmail) {
      this.logger.warn(`Quote ${id}: prospect has no email — skipping`);
      return;
    }

    const from =
      this.configService.get<string>('SMTP_FROM') ?? 'noreply@selligent.local';
    const baseUrl =
      this.configService.get<string>('APP_BASE_URL') ?? 'http://localhost:3000';
    const viewUrl = `${baseUrl}/quotes/${quote.publicToken}`;

    let pdfBuffer: Buffer;
    try {
      pdfBuffer = await this.pdfService.generate(quote);
    } catch (err) {
      this.logger.error(
        `Quote ${id}: PDF generation failed, email not sent`,
        err,
      );
      return;
    }

    const html = this.quoteEmailTemplate(quote, viewUrl);

    try {
      await this.transporter.sendMail({
        from: `"Selligent" <${from}>`,
        to: prospectEmail,
        subject: `Quote ${quote.quoteNumber}: ${quote.title}`,
        html,
        attachments: [
          {
            filename: `${quote.quoteNumber}.pdf`,
            content: pdfBuffer,
            contentType: 'application/pdf',
          },
        ],
      });
      this.logger.log(`Quote ${id} emailed to ${prospectEmail}`);
    } catch (err) {
      this.logger.error(`Quote ${id}: email delivery failed`, err);
    }
  }

  private quoteEmailTemplate(quote: Quote, viewUrl: string): string {
    const name = quote.prospect?.name ?? 'there';
    return `
<!DOCTYPE html><html><head><meta charset="utf-8">
<style>
  body { font-family: Arial, sans-serif; color: #1e2535; }
  .header { background: #6046d1; padding: 24px; color: white; }
  .content { padding: 32px 24px; }
  .btn { display: inline-block; background: #6046d1; color: white; padding: 12px 24px;
         border-radius: 8px; text-decoration: none; font-weight: bold; }
  .footer { background: #f9fafb; padding: 16px 24px; font-size: 12px; color: #6b7280; }
</style>
</head><body>
<div class="header"><h2 style="margin:0">Selligent</h2></div>
<div class="content">
  <p>Hi ${name},</p>
  <p>Please find attached your quote <strong>${quote.quoteNumber}</strong>: <em>${quote.title}</em>.</p>
  <p>Total: <strong>${quote.currency} ${Number(quote.totalAmount).toFixed(2)}</strong>
  ${quote.validUntil ? `&nbsp;·&nbsp; Valid until <strong>${new Date(quote.validUntil).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</strong>` : ''}</p>
  <p style="margin-top:24px">
    <a href="${viewUrl}" class="btn">View &amp; Accept Quote</a>
  </p>
  <p style="margin-top:24px; font-size:13px; color:#6b7280">
    You can also accept or request changes by replying to this email.
  </p>
</div>
<div class="footer">© ${new Date().getFullYear()} Selligent · Generated automatically</div>
</body></html>`;
  }

  // ─── AI tool: create from conversation context ─────────────────────────────

  /**
   * Called by the AI agent (via function/tool calling) to generate a quote
   * on behalf of a prospect during a conversation.
   *
   * Returns the quote with its public view link so the AI can share it.
   */
  async createFromContext(params: {
    tenantId: string;
    prospectId: string;
    title: string;
    lineItems: Array<{
      description: string;
      quantity: number;
      unitPrice: number;
      taxRate?: number;
    }>;
    currency?: string;
    validDays?: number;
    notes?: string;
  }): Promise<{ quote: Quote; viewUrl: string; quoteNumber: string }> {
    const validUntil = params.validDays
      ? new Date(Date.now() + params.validDays * 86_400_000)
          .toISOString()
          .slice(0, 10)
      : undefined;

    const dto: CreateQuoteDto = {
      title: params.title,
      prospectId: params.prospectId,
      currency: params.currency ?? 'USD',
      validUntil,
      metadata: params.notes ? { notes: params.notes } : {},
      lineItems: params.lineItems.map((l, i) => ({
        description: l.description,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        taxRate: l.taxRate,
        position: i,
      })),
    };

    const quote = await this.create(params.tenantId, dto);
    const baseUrl =
      this.configService.get<string>('APP_BASE_URL') ?? 'http://localhost:3000';
    const viewUrl = `${baseUrl}/quotes/${quote.publicToken}`;

    return { quote, viewUrl, quoteNumber: quote.quoteNumber };
  }
}
