/**
 * ToolExecutorService — whitelist-only execution of AI tool calls.
 *
 * The AI model can request tool calls by name. This service:
 *  1. Validates the tool name against a strict whitelist
 *  2. Validates the arguments (never trusting prices or ids from the model)
 *  3. Calls the real business services (catalogue, quotes, calendar, CRM)
 *
 * Every result carries a `message` written for the model: the AI service
 * feeds it back to the model, which then answers the prospect in their
 * own language.
 */
import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';

import { ToolCall } from '../providers/ai-provider.interface';
import {
  Conversation,
  ConversationStatus,
} from '../../conversations/entities/conversation.entity';
import { Prospect } from '../../prospects/entities/prospect.entity';
import { Product } from '../../products/entities/product.entity';
import { Tenant } from '../../tenants/entities/tenant.entity';
import { ProductsService } from '../../products/products.service';
import { QuotesService } from '../../quotes/quotes.service';
import { AppointmentsService } from '../../calendar/appointments.service';
import { AppointmentType } from '../../calendar/entities/appointment.entity';

import { CreateQuoteArgs } from '../tools/create-quote.tool';
import { BookAppointmentArgs } from '../tools/book-appointment.tool';
import { SearchProductsArgs } from '../tools/search-products.tool';
import { TransferToHumanArgs } from '../tools/transfer-to-human.tool';
import { SaveContactInfoArgs } from '../tools/save-contact-info.tool';
import { CheckAvailabilityArgs } from '../tools/check-availability.tool';

export interface ToolResult {
  success: boolean;
  data: unknown;
  message: string;
}

interface ToolContext {
  tenantId: string;
  conversationId: string;
  prospectId?: string;
  /** What the prospect just wrote: contact details must come from it */
  lastUserMessage?: string;
}

/** All permitted tool names — any other name is rejected */
const WHITELISTED_TOOLS = new Set([
  'create_quote',
  'book_appointment',
  'search_products',
  'transfer_to_human',
  'save_contact_info',
  'check_availability',
]);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

import { EventBusService } from '../../../events/event-bus.service';
import { EventTypes } from '../../../events/event-types';
@Injectable()
export class ToolExecutorService {
  private readonly logger = new Logger(ToolExecutorService.name);

  constructor(
    @InjectRepository(Conversation)
    private readonly conversationRepo: Repository<Conversation>,
    @InjectRepository(Prospect)
    private readonly prospectRepo: Repository<Prospect>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(Tenant)
    private readonly tenantRepo: Repository<Tenant>,
    private readonly productsService: ProductsService,
    private readonly quotesService: QuotesService,
    private readonly appointmentsService: AppointmentsService,
    private readonly configService: ConfigService,
    private readonly eventBus: EventBusService,
  ) {}

  /**
   * Execute a tool call from the AI model.
   * Throws ForbiddenException for non-whitelisted tools.
   */
  async execute(toolCall: ToolCall, context: ToolContext): Promise<ToolResult> {
    if (!WHITELISTED_TOOLS.has(toolCall.name)) {
      this.logger.warn(
        `Rejected non-whitelisted tool call: "${toolCall.name}" in conversation ${context.conversationId}`,
      );
      throw new ForbiddenException(
        `Tool "${toolCall.name}" is not permitted. Only whitelisted tools may be executed.`,
      );
    }

    this.logger.log(
      `Executing tool: ${toolCall.name} ${JSON.stringify(toolCall.arguments)} (conversation ${context.conversationId})`,
    );

    const args = this.normaliseArgs(toolCall.arguments ?? {}) as Record<
      string,
      unknown
    >;
    switch (toolCall.name) {
      case 'create_quote':
        return this.executeCreateQuote(
          args as unknown as CreateQuoteArgs,
          context,
        );
      case 'book_appointment':
        return this.executeBookAppointment(
          args as unknown as BookAppointmentArgs,
          context,
        );
      case 'check_availability':
        return this.executeCheckAvailability(
          args as unknown as CheckAvailabilityArgs,
          context,
        );
      case 'search_products':
        return this.executeSearchProducts(
          args as unknown as SearchProductsArgs,
          context,
        );
      case 'save_contact_info':
        return this.executeSaveContactInfo(
          args as unknown as SaveContactInfoArgs,
          context,
        );
      case 'transfer_to_human':
        return this.executeTransferToHuman(
          args as unknown as TransferToHumanArgs,
          context,
        );
      default:
        throw new ForbiddenException(
          `Tool "${toolCall.name}" is not implemented`,
        );
    }
  }

  // ─── save_contact_info ────────────────────────────────────────────────────

  private async executeSaveContactInfo(
    args: SaveContactInfoArgs,
    context: ToolContext,
  ): Promise<ToolResult> {
    const prospect = await this.loadProspect(context);
    if (!prospect)
      return this.fail('No prospect is linked to this conversation.');

    const clean = (v: unknown, max: number) =>
      typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined;

    // Only keep values the prospect actually wrote (small models invent
    // or mix up fields, e.g. "c'est moi qui décide" as a name)
    const said = (v: string | undefined, compact = false) => {
      if (!v || context.lastUserMessage === undefined) return v;
      const norm = (x: string) =>
        x
          .toLowerCase()
          .replace(compact ? /[\s.\-()]/g : /\s+/g, compact ? '' : ' ');
      return norm(context.lastUserMessage).includes(norm(v)) ? v : undefined;
    };
    const update: {
      name?: string;
      email?: string;
      phone?: string;
      company?: string;
      city?: string;
    } = {};
    const name = said(clean(args.name, 255));
    const email = said(clean(args.email, 255)?.toLowerCase());
    const phone = said(clean(args.phone, 20), true);
    const company = said(clean(args.company, 255));
    const city = said(clean(args.city, 100));

    if (email && !EMAIL_RE.test(email)) {
      return this.fail(
        `"${email}" is not a valid email address. Ask the prospect to check it.`,
      );
    }
    if (name && !/^visiteur du site|^website visitor/i.test(name))
      update.name = name;
    if (email) update.email = email;
    if (phone) update.phone = phone;
    if (company) update.company = company;
    if (city) update.city = city;

    if (!Object.keys(update).length) {
      return this.fail('No contact detail was provided.');
    }

    await this.prospectRepo.update(
      { id: prospect.id, tenantId: context.tenantId },
      { ...update, lastContactedAt: new Date() },
    );
    const saved = { ...prospect, ...update };

    return {
      success: true,
      data: {
        name: this.isPlaceholderName(saved.name) ? null : saved.name,
        email: saved.email,
        phone: saved.phone,
        company: saved.company,
        city: saved.city,
      },
      message:
        `Contact details saved (${Object.keys(update).join(', ')}). ` +
        (saved.email
          ? 'You can now create a quote or book an appointment if the prospect wants one.'
          : 'An email address is still needed before sending a quote or booking a meeting.'),
    };
  }

  // ─── search_products ──────────────────────────────────────────────────────

  private async executeSearchProducts(
    args: SearchProductsArgs,
    context: ToolContext,
  ): Promise<ToolResult> {
    const query = String(args.query ?? '').trim();
    if (!query) return this.fail('The search query is empty.');
    const limit = Math.min(Math.max(Number(args.max_results) || 3, 1), 10);

    const results = await this.productsService.semanticSearch(
      context.tenantId,
      query,
      limit,
    );
    const products = results.map(({ product, similarity }) =>
      this.describeProduct(product, similarity),
    );

    return {
      success: true,
      data: { products },
      message: products.length
        ? `Found ${products.length} products. Prices are listed excluding tax (HT) and including tax (TTC).`
        : 'No product matches this request in the catalogue.',
    };
  }

  // ─── create_quote ─────────────────────────────────────────────────────────

  private async executeCreateQuote(
    args: CreateQuoteArgs,
    context: ToolContext,
  ): Promise<ToolResult> {
    const prospect = await this.loadProspect(context);
    if (!prospect)
      return this.fail('No prospect is linked to this conversation.');

    // "Kit Villa avec batterie 5 kWh" → two products
    const items = (Array.isArray(args.items) ? args.items : []).flatMap(
      (item) => {
        const label = String(item.product ?? item.name ?? '').trim();
        const parts = label
          .split(/\s+(?:avec|\+|et|and|with|plus)\s+/i)
          .map((p) => p.trim())
          .filter(Boolean);
        return parts.length > 1
          ? parts.map((product) => ({ product, quantity: 1 }))
          : [item];
      },
    );
    if (!items.length) return this.fail('The quote has no products.');

    const tenant = await this.tenantRepo.findOne({
      where: { id: context.tenantId },
    });

    const lineItems: Array<{
      productId: string;
      description: string;
      quantity: number;
      unitPrice: number;
      taxRate: number;
      unitOfMeasure?: string;
      currency: string;
    }> = [];
    const unknown: string[] = [];

    for (const item of items) {
      const label = String(item.product ?? item.name ?? '').trim();
      const product = label
        ? await this.resolveProduct(context.tenantId, label)
        : null;
      if (!product) {
        unknown.push(label || '(empty)');
        continue;
      }
      lineItems.push({
        productId: product.id,
        description: product.name,
        quantity: Math.max(1, Math.round(Number(item.quantity) || 1)),
        unitPrice: Number(product.unitPrice),
        taxRate: Number(product.taxRate ?? 0),
        unitOfMeasure: product.unitOfMeasure ?? undefined,
        currency: product.currency,
      });
    }

    if (!lineItems.length) {
      return this.fail(
        `The quote was NOT created: these products are not in the catalogue: ${unknown.join(', ')}. ` +
          'Use search_products to find the exact product names.',
      );
    }

    if (!prospect.email) {
      // Remember the request: it runs as soon as the email is given
      await this.setPendingAction(context, {
        name: 'create_quote',
        arguments: { ...args, items },
      });
      const preview = this.previewTotals(lineItems);
      return {
        success: false,
        data: { priceEstimate: preview },
        message:
          'The quote was NOT created yet because the prospect email is unknown: ask for their full ' +
          'name and email address (it will be created automatically once given). Exact catalogue ' +
          `prices for information: ${preview.lines.join(' ; ')} — total ${preview.totalInclTax} incl. tax.`,
      };
    }

    const currency = lineItems[0].currency ?? tenant?.defaultCurrency ?? 'USD';

    const quote = await this.quotesService.create(context.tenantId, {
      title: String(args.title || 'Devis').slice(0, 255),
      prospectId: prospect.id,
      currency,
      validUntil: new Date(Date.now() + 30 * 86_400_000)
        .toISOString()
        .slice(0, 10),
      metadata: {
        source: 'ai_agent',
        conversationId: context.conversationId,
        ...(args.notes ? { notes: String(args.notes).slice(0, 1000) } : {}),
      },
      lineItems: lineItems.map(({ currency: _c, ...l }, position) => {
        void _c;
        return { ...l, position };
      }),
    });

    await this.setPendingAction(context, null);

    // Mark as sent: generates the PDF and emails it to the prospect
    const sent = await this.quotesService.send(context.tenantId, quote.id);
    const viewUrl = this.quotesService.publicUrl(sent);

    return {
      success: true,
      data: {
        quoteNumber: sent.quoteNumber,
        lines: lineItems.map((l) => ({
          product: l.description,
          quantity: l.quantity,
          unitPriceExclTax: l.unitPrice,
        })),
        subtotalExclTax: Number(sent.subtotal),
        tax: Number(sent.taxAmount),
        totalInclTax: Number(sent.totalAmount),
        currency: sent.currency,
        validUntil: sent.validUntil,
        emailedTo: prospect.email,
        viewUrl,
      },
      message:
        `Quote ${sent.quoteNumber} created and emailed as a PDF to ${prospect.email}. ` +
        `Total: ${this.money(Number(sent.totalAmount), sent.currency)} incl. tax ` +
        `(${this.money(Number(sent.subtotal), sent.currency)} excl. tax). ` +
        `The prospect can view and accept it online: ${viewUrl}` +
        (unknown.length
          ? `. Not included because not found in the catalogue: ${unknown.join(', ')}.`
          : ''),
    };
  }

  // ─── check_availability ───────────────────────────────────────────────────

  private async executeCheckAvailability(
    args: CheckAvailabilityArgs,
    context: ToolContext,
  ): Promise<ToolResult> {
    const tz = await this.tenantTimezone(context.tenantId);
    const date = /^\d{4}-\d{2}-\d{2}/.exec(String(args.date ?? ''))?.[0];
    if (!date) return this.fail('The date must use the format YYYY-MM-DD.');

    const free = await this.freeSlots(context.tenantId, date, tz);

    return {
      success: true,
      data: { date, timezone: tz, freeSlots: free },
      message: free.length
        ? `Free one-hour slots on ${date} (${tz}): ${free.join(' ; ')}.`
        : `No free slot on ${date}. Suggest another day.`,
    };
  }

  // ─── book_appointment ─────────────────────────────────────────────────────

  private async executeBookAppointment(
    args: BookAppointmentArgs,
    context: ToolContext,
  ): Promise<ToolResult> {
    const prospect = await this.loadProspect(context);
    if (!prospect)
      return this.fail('No prospect is linked to this conversation.');
    if (!prospect.email) {
      await this.setPendingAction(context, {
        name: 'book_appointment',
        arguments: { ...args },
      });
      return this.fail(
        'The appointment was NOT booked yet because the prospect email is unknown: ask for their ' +
          'full name and email address (it will be booked automatically once given).',
      );
    }

    const tz = await this.tenantTimezone(context.tenantId);
    const start = this.localToUtc(String(args.start_datetime ?? ''), tz);
    if (!start) {
      return this.fail(
        'The date is not valid. Use the format YYYY-MM-DDTHH:mm in local time.',
      );
    }
    if (start.getTime() < Date.now() + 30 * 60_000) {
      return this.fail(
        'The appointment was NOT booked: this date is in the past. Ask for a future date.',
      );
    }
    const duration = Math.min(
      Math.max(Number(args.duration_minutes) || 60, 15),
      240,
    );
    const end = new Date(start.getTime() + duration * 60_000);
    const type = Object.values(AppointmentType).includes(
      args.meeting_type as AppointmentType,
    )
      ? (args.meeting_type as AppointmentType)
      : AppointmentType.MEETING;

    try {
      const { appointment } = await this.appointmentsService.bookFromContext({
        tenantId: context.tenantId,
        prospectId: prospect.id,
        title: String(args.title || 'Rendez-vous').slice(0, 255),
        startTime: start.toISOString(),
        endTime: end.toISOString(),
        type,
        timezone: tz,
        description: args.notes ? String(args.notes).slice(0, 2000) : undefined,
      });

      await this.setPendingAction(context, null);
      const when = this.formatLocal(appointment.startTime, tz);
      const organizer = appointment.organizer
        ? `${appointment.organizer.firstName} ${appointment.organizer.lastName}`
        : undefined;

      return {
        success: true,
        data: {
          appointmentId: appointment.id,
          title: appointment.title,
          when,
          timezone: tz,
          durationMinutes: duration,
          advisor: organizer,
          confirmationSentTo: prospect.email,
        },
        message:
          `Appointment booked on ${when} (${tz}) for ${duration} minutes` +
          (organizer ? ` with ${organizer}` : '') +
          `. A confirmation email was sent to ${prospect.email}.`,
      };
    } catch (err) {
      // Offer real alternatives on the same day instead of a dead end
      const day = this.formatLocalIsoDate(start, tz);
      const alternatives = await this.freeSlots(context.tenantId, day, tz);
      return {
        success: false,
        data: {
          requested: this.formatLocal(start, tz),
          reason: (err as Error).message,
          alternatives,
        },
        message:
          `The appointment was NOT booked: ${(err as Error).message}. ` +
          (alternatives.length
            ? `Free slots that day: ${alternatives.join(' ; ')}.`
            : 'No free slot that day: suggest another day.'),
      };
    }
  }

  // ─── transfer_to_human ────────────────────────────────────────────────────

  private async executeTransferToHuman(
    args: TransferToHumanArgs,
    context: ToolContext,
  ): Promise<ToolResult> {
    await this.conversationRepo.update(
      { id: context.conversationId, tenantId: context.tenantId },
      { aiHandled: false, status: ConversationStatus.TRANSFERRED },
    );

    this.logger.log(
      `Conversation ${context.conversationId} transferred to human. Reason: ${args.reason}`,
    );

    // Notify the advisor in charge of the prospect, or the company admins.
    try {
      const rows = (await this.conversationRepo.query(
        `SELECT COALESCE(c.assigned_to_id, p.assigned_to_id) AS owner,
                p.name AS prospect_name
         FROM conversations c LEFT JOIN prospects p ON p.id = c.prospect_id
         WHERE c.id = $1 AND c.tenant_id = $2`,
        [context.conversationId, context.tenantId],
      )) as Array<{ owner: string | null; prospect_name: string | null }>;
      const owner = rows[0]?.owner;
      const targets = owner
        ? [owner]
        : (
            (await this.conversationRepo.query(
              `SELECT id FROM users WHERE tenant_id = $1
                 AND role = 'company_admin' AND status = 'active'
                 AND deleted_at IS NULL`,
              [context.tenantId],
            )) as Array<{ id: string }>
          ).map((u) => u.id);
      for (const targetUserId of targets) {
        this.eventBus.publish({
          type: EventTypes.CONVERSATION.HANDOFF_REQUESTED,
          occurredAt: new Date().toISOString(),
          tenantId: context.tenantId,
          payload: {
            targetUserId,
            transferredByName: 'Agent IA',
            prospectName: rows[0]?.prospect_name ?? undefined,
            conversationId: context.conversationId,
            reason: args.reason,
          },
        });
      }
    } catch (err) {
      this.logger.warn(
        `Handoff notification failed: ${(err as Error).message}`,
      );
    }

    return {
      success: true,
      data: { transferred: true, reason: args.reason, urgency: args.urgency },
      message:
        'The conversation was transferred to a human advisor of the team, who will reply here ' +
        'or by email as soon as possible.',
    };
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────

  /**
   * A quote or booking asked before the email was known. AiService runs it
   * right after the prospect gives their email.
   */
  async getPendingAction(
    context: ToolContext,
  ): Promise<{ name: string; arguments: Record<string, unknown> } | null> {
    const conv = await this.conversationRepo.findOne({
      where: { id: context.conversationId, tenantId: context.tenantId },
    });
    const pending = (conv?.metadata as Record<string, unknown> | undefined)?.[
      'pendingAction'
    ] as { name: string; arguments: Record<string, unknown> } | undefined;
    return pending?.name ? pending : null;
  }

  private async setPendingAction(
    context: ToolContext,
    action: { name: string; arguments: Record<string, unknown> } | null,
  ): Promise<void> {
    await this.conversationRepo.query(
      `UPDATE conversations
       SET metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('pendingAction', $1::jsonb)
       WHERE id = $2 AND tenant_id = $3`,
      [JSON.stringify(action), context.conversationId, context.tenantId],
    );
  }

  async prospectHasEmail(context: ToolContext): Promise<boolean> {
    return Boolean((await this.loadProspect(context))?.email);
  }

  private isPlaceholderName(name: string | null | undefined): boolean {
    return !name || /^visiteur du site|^website visitor/i.test(name);
  }

  /** Free one-hour slots (any advisor) on a day, formatted in local time. */
  private async freeSlots(
    tenantId: string,
    date: string,
    tz: string,
  ): Promise<string[]> {
    const slots = await this.appointmentsService.getAvailableSlots(tenantId, {
      date,
      duration: 60,
    });
    const seen = new Set<number>();
    return slots
      .filter((s) => s.start.getTime() > Date.now())
      .filter((s) => s.start.getUTCMinutes() === 0)
      .filter((s) => {
        const t = s.start.getTime();
        if (seen.has(t)) return false;
        seen.add(t);
        return true;
      })
      .slice(0, 8)
      .map((s) => this.formatLocal(s.start, tz));
  }

  private formatLocalIsoDate(date: Date, tz: string): string {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(date);
    } catch {
      return date.toISOString().slice(0, 10);
    }
  }

  /** Small models sometimes wrap values: {"name": {"value": "Karim"}} */
  private normaliseArgs(value: unknown): unknown {
    if (Array.isArray(value)) return value.map((v) => this.normaliseArgs(v));
    if (value && typeof value === 'object') {
      const obj = value as Record<string, unknown>;
      const keys = Object.keys(obj);
      if (keys.length === 1 && keys[0] === 'value') return obj['value'];
      if (keys.length === 0) return undefined;
      return Object.fromEntries(
        keys.map((k) => [k, this.normaliseArgs(obj[k])]),
      );
    }
    return value;
  }

  private previewTotals(
    lines: Array<{
      description: string;
      quantity: number;
      unitPrice: number;
      taxRate: number;
      currency: string;
    }>,
  ) {
    const currency = lines[0]?.currency ?? '';
    let ht = 0;
    let ttc = 0;
    const out = lines.map((l) => {
      const lineHt = l.unitPrice * l.quantity;
      const lineTtc = lineHt * (1 + l.taxRate / 100);
      ht += lineHt;
      ttc += lineTtc;
      return `${l.quantity} x ${l.description}: ${this.money(lineTtc, currency)} incl. tax`;
    });
    return {
      lines: out,
      totalExclTax: this.money(ht, currency),
      totalInclTax: this.money(Math.round(ttc * 100) / 100, currency),
    };
  }

  private fail(message: string): ToolResult {
    return { success: false, data: null, message };
  }

  private async loadProspect(context: ToolContext): Promise<Prospect | null> {
    if (!context.prospectId) return null;
    return this.prospectRepo.findOne({
      where: { id: context.prospectId, tenantId: context.tenantId },
    });
  }

  private async tenantTimezone(tenantId: string): Promise<string> {
    const tenant = await this.tenantRepo.findOne({ where: { id: tenantId } });
    return tenant?.timezone || 'UTC';
  }

  /** Find a catalogue product by SKU, exact name, partial name, then meaning. */
  private async resolveProduct(
    tenantId: string,
    label: string,
  ): Promise<Product | null> {
    const exact = await this.productRepo
      .createQueryBuilder('p')
      .where('p.tenantId = :tenantId AND p.isActive = true', { tenantId })
      .andWhere(
        "(LOWER(p.name) = LOWER(:label) OR LOWER(p.metadata->>'sku') = LOWER(:label))",
        { label },
      )
      .getOne();
    if (exact) return exact;

    const partial = await this.productRepo
      .createQueryBuilder('p')
      .where('p.tenantId = :tenantId AND p.isActive = true', { tenantId })
      .andWhere('p.name ILIKE :like', {
        like: `%${label.replace(/[%_\\]/g, '')}%`,
      })
      .orderBy('LENGTH(p.name)', 'ASC')
      .getOne();
    if (partial) return partial;

    try {
      const [best] = await this.productsService.semanticSearch(
        tenantId,
        label,
        1,
      );
      return best && best.similarity >= 0.5 ? best.product : null;
    } catch {
      return null;
    }
  }

  private describeProduct(product: Product, similarity?: number) {
    const ht = Number(product.unitPrice);
    const rate = Number(product.taxRate ?? 0);
    const meta = (product.metadata ?? {}) as Record<string, unknown>;
    return {
      name: product.name,
      sku: meta['sku'],
      description: product.shortDescription ?? product.description,
      priceExclTax: ht,
      priceInclTax: Math.round(ht * (1 + rate / 100) * 100) / 100,
      currency: product.currency,
      installationDelay: meta['installationDelay'],
      warranty: meta['warranty'],
      relevance:
        similarity !== undefined
          ? Math.round(similarity * 100) / 100
          : undefined,
    };
  }

  private money(amount: number, currency: string): string {
    return `${amount.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} ${currency}`;
  }

  /** Offset (ms) between the given time zone and UTC at a given instant. */
  private tzOffsetMs(tz: string, at: Date): number {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).formatToParts(at);
    const get = (t: string) =>
      Number(parts.find((p) => p.type === t)?.value ?? 0);
    const asUtc = Date.UTC(
      get('year'),
      get('month') - 1,
      get('day'),
      get('hour'),
      get('minute'),
      get('second'),
    );
    return asUtc - Math.floor(at.getTime() / 1000) * 1000;
  }

  /**
   * Parse a datetime given by the model. A value without offset is read as
   * local time in the tenant time zone (that is how prospects talk).
   */
  private localToUtc(value: string, tz: string): Date | null {
    const v = value.trim();
    if (/(Z|[+-]\d{2}:?\d{2})$/i.test(v)) {
      const d = new Date(v);
      return isNaN(d.getTime()) ? null : d;
    }
    const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{1,2}):(\d{2})/.exec(v);
    if (!m) return null;
    const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
    try {
      const offset = this.tzOffsetMs(tz, new Date(guess));
      return new Date(guess - offset);
    } catch {
      return new Date(guess);
    }
  }

  private formatLocal(date: Date, tz: string): string {
    try {
      return new Intl.DateTimeFormat('fr-FR', {
        timeZone: tz,
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(date);
    } catch {
      return date.toISOString();
    }
  }
}
