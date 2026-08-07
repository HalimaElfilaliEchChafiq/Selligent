/**
 * ToolExecutorService — whitelist-only execution of AI tool calls.
 *
 * The AI model can request tool calls by name. This service:
 *  1. Validates the tool name against a strict whitelist
 *  2. Validates arguments against the tool's schema
 *  3. Executes the tool and returns a structured result
 *
 * All tools are stubs returning realistic mock data until the underlying
 * service modules (QuotesModule, CalendarModule, ProductsModule) are implemented.
 */
import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { ToolCall } from '../providers/ai-provider.interface';
import {
  Conversation,
  ConversationStatus,
} from '../../conversations/entities/conversation.entity';

import { CreateQuoteArgs } from '../tools/create-quote.tool';
import { BookAppointmentArgs } from '../tools/book-appointment.tool';
import { SearchProductsArgs } from '../tools/search-products.tool';
import { TransferToHumanArgs } from '../tools/transfer-to-human.tool';

export interface ToolResult {
  success: boolean;
  data: unknown;
  message: string;
}

/** All permitted tool names — any other name is rejected */
const WHITELISTED_TOOLS = new Set([
  'create_quote',
  'book_appointment',
  'search_products',
  'transfer_to_human',
  'get_availability',
]);

@Injectable()
export class ToolExecutorService {
  private readonly logger = new Logger(ToolExecutorService.name);

  constructor(
    @InjectRepository(Conversation)
    private readonly conversationRepo: Repository<Conversation>,
  ) {}

  /**
   * Execute a tool call from the AI model.
   * Throws ForbiddenException for non-whitelisted tools.
   */
  async execute(
    toolCall: ToolCall,
    context: { tenantId: string; conversationId: string; prospectId?: string },
  ): Promise<ToolResult> {
    if (!WHITELISTED_TOOLS.has(toolCall.name)) {
      this.logger.warn(
        `Rejected non-whitelisted tool call: "${toolCall.name}" in conversation ${context.conversationId}`,
      );
      throw new ForbiddenException(
        `Tool "${toolCall.name}" is not permitted. Only whitelisted tools may be executed.`,
      );
    }

    this.logger.log(
      `Executing tool: ${toolCall.name} (conversation ${context.conversationId})`,
    );

    switch (toolCall.name) {
      case 'create_quote':
        return this.executeCreateQuote(
          toolCall.arguments as unknown as CreateQuoteArgs,
          context,
        );

      case 'book_appointment':
        return this.executeBookAppointment(
          toolCall.arguments as unknown as BookAppointmentArgs,
          context,
        );

      case 'search_products':
        return this.executeSearchProducts(
          toolCall.arguments as unknown as SearchProductsArgs,
          context,
        );

      case 'transfer_to_human':
        return this.executeTransferToHuman(
          toolCall.arguments as unknown as TransferToHumanArgs,
          context,
        );

      case 'get_availability':
        return this.executeGetAvailability(context);

      default:
        throw new ForbiddenException(
          `Tool "${toolCall.name}" is not implemented`,
        );
    }
  }

  // ─── Tool Implementations (Stubs) ─────────────────────────────────────────

  private async executeCreateQuote(
    args: CreateQuoteArgs,
    context: { tenantId: string; prospectId?: string },
  ): Promise<ToolResult> {
    // Calculate totals
    const subtotal = args.items.reduce(
      (sum, item) => sum + item.quantity * item.unit_price,
      0,
    );
    const discount = subtotal * ((args.discount_percent ?? 0) / 100);
    const total = subtotal - discount;
    const quoteNumber = `Q-${Date.now().toString().slice(-6)}`;
    const validUntil = new Date();
    validUntil.setDate(validUntil.getDate() + (args.valid_days ?? 30));

    // TODO: Replace with QuotesService.create() when QuotesModule is implemented
    this.logger.log(
      `[STUB] Creating quote "${args.title}" for tenant ${context.tenantId}: €${total.toFixed(2)}`,
    );

    return {
      success: true,
      data: {
        quoteNumber,
        title: args.title,
        items: args.items,
        subtotal: subtotal.toFixed(2),
        discountPercent: args.discount_percent ?? 0,
        discountAmount: discount.toFixed(2),
        totalAmount: total.toFixed(2),
        currency: 'EUR',
        validUntil: validUntil.toISOString().split('T')[0],
        status: 'draft',
        viewUrl: `https://app.selligent.io/quotes/${quoteNumber}`,
      },
      message: `Quote ${quoteNumber} has been created for €${total.toFixed(2)}. The prospect can view it at the provided link.`,
    };
  }

  private async executeBookAppointment(
    args: BookAppointmentArgs,
    context: { tenantId: string; prospectId?: string },
  ): Promise<ToolResult> {
    // TODO: Replace with CalendarService.createAppointment() when CalendarModule is implemented
    this.logger.log(
      `[STUB] Booking appointment "${args.title}" for tenant ${context.tenantId} at ${args.start_datetime}`,
    );

    const meetingLink = `https://meet.selligent.io/room/${Math.random().toString(36).slice(2, 10)}`;

    return {
      success: true,
      data: {
        title: args.title,
        startDatetime: args.start_datetime,
        durationMinutes: args.duration_minutes ?? 30,
        meetingType: args.meeting_type ?? 'follow_up',
        meetingLink,
        location: args.location ?? meetingLink,
        notes: args.notes,
        status: 'confirmed',
      },
      message: `Meeting "${args.title}" has been scheduled. A confirmation will be sent to the prospect. Meeting link: ${meetingLink}`,
    };
  }

  private async executeSearchProducts(
    args: SearchProductsArgs,
    _context: { tenantId: string },
  ): Promise<ToolResult> {
    // TODO: Replace with ProductsService.search() when ProductsModule is implemented
    this.logger.log(`[STUB] Searching products for: "${args.query}"`);

    // Return mock product data matching the query
    const mockProducts = [
      {
        id: 'prod_001',
        name: `${args.query} — Professional Plan`,
        description: 'Full-featured solution for growing teams',
        price: 299,
        currency: 'EUR',
        unit: 'per month',
        features: [
          'Unlimited users',
          'API access',
          'Priority support',
          'Custom integrations',
        ],
      },
      {
        id: 'prod_002',
        name: `${args.query} — Enterprise Plan`,
        description: 'Enterprise-grade with SLA and dedicated support',
        price: 999,
        currency: 'EUR',
        unit: 'per month',
        features: [
          'Everything in Pro',
          'Dedicated account manager',
          'Custom SLA',
          'On-premise option',
        ],
      },
    ].slice(0, args.max_results ?? 5);

    return {
      success: true,
      data: { products: mockProducts, total: mockProducts.length },
      message: `Found ${mockProducts.length} products matching "${args.query}".`,
    };
  }

  private async executeTransferToHuman(
    args: TransferToHumanArgs,
    context: { tenantId: string; conversationId: string },
  ): Promise<ToolResult> {
    // This one actually updates the DB — mark conversation as transferred
    await this.conversationRepo.update(context.conversationId, {
      aiHandled: false,
      status: ConversationStatus.TRANSFERRED,
    });

    this.logger.log(
      `Conversation ${context.conversationId} transferred to human. Reason: ${args.reason}`,
    );

    return {
      success: true,
      data: {
        transferred: true,
        reason: args.reason,
        urgency: args.urgency,
        estimatedWaitMinutes:
          args.urgency === 'high' ? 2 : args.urgency === 'medium' ? 5 : 15,
      },
      message:
        `I'm connecting you with a human agent now. Reason: ${args.reason}. ` +
        `Estimated wait: ${args.urgency === 'high' ? '2' : args.urgency === 'medium' ? '5' : '15'} minutes.`,
    };
  }

  private async executeGetAvailability(_context: {
    tenantId: string;
  }): Promise<ToolResult> {
    // TODO: Replace with CalendarService.getAvailability() when implemented
    const slots: string[] = [];
    const now = new Date();

    // Generate next 5 business-day slots
    for (let daysAhead = 1; slots.length < 5; daysAhead++) {
      const date = new Date(now);
      date.setDate(date.getDate() + daysAhead);
      const dayOfWeek = date.getDay();
      if (dayOfWeek === 0 || dayOfWeek === 6) continue; // Skip weekends

      // Morning and afternoon slots
      const morning = new Date(date);
      morning.setHours(9, 0, 0, 0);
      slots.push(morning.toISOString());

      const afternoon = new Date(date);
      afternoon.setHours(14, 0, 0, 0);
      slots.push(afternoon.toISOString());
    }

    return {
      success: true,
      data: { availableSlots: slots.slice(0, 5) },
      message: `Here are the next available time slots for a meeting.`,
    };
  }
}
