/**
 * EmailAiReplyService — AI-powered auto-reply for incoming emails.
 *
 * Generates draft replies using ModelRouterService, stored for human review by default.
 * Tenant-level setting can enable full auto-send.
 */
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { InjectQueue } from '@nestjs/bull';
import { Repository } from 'typeorm';
import { Queue } from 'bull';

import { Prospect } from '../prospects/entities/prospect.entity';
import { EmailEvent, EmailEventType } from './entities/email-event.entity';
import { ModelRouterService } from '../ai/services/model-router.service';
import { TaskType } from '../ai/providers/ai-provider.interface';
import { QUEUES } from '../../jobs/jobs.module';
import { EventBusService } from '../../events/event-bus.service';

/** Shape of an incoming email parsed from webhook/IMAP */
export interface IncomingEmail {
  from: string;
  to: string;
  subject: string;
  textBody: string;
  htmlBody?: string;
  messageId?: string;
  inReplyTo?: string;
  headers?: Record<string, string>;
}

/** AI-generated email reply draft */
export interface AiEmailDraft {
  id: string;
  tenantId: string;
  prospectId: string | null;
  incomingFrom: string;
  incomingSubject: string;
  incomingBody: string;
  replySubject: string;
  replyBody: string;
  status: 'pending' | 'approved' | 'rejected' | 'sent';
  createdAt: Date;
}

@Injectable()
export class EmailAiReplyService {
  private readonly logger = new Logger(EmailAiReplyService.name);

  /** In-memory draft storage (production would use a database table) */
  private readonly drafts = new Map<string, AiEmailDraft>();

  constructor(
    @InjectRepository(Prospect)
    private readonly prospectRepo: Repository<Prospect>,
    @InjectRepository(EmailEvent)
    private readonly eventRepo: Repository<EmailEvent>,
    private readonly modelRouter: ModelRouterService,
    @InjectQueue(QUEUES.EMAIL)
    private readonly emailQueue: Queue,
    private readonly eventBus: EventBusService,
  ) {}

  /**
   * Process an incoming email and generate an AI reply draft.
   */
  async processIncomingEmail(
    tenantId: string,
    incoming: IncomingEmail,
  ): Promise<AiEmailDraft> {
    this.logger.log(
      `Processing incoming email — from=${incoming.from}, subject="${incoming.subject}"`,
    );

    // Look up the prospect by sender email
    const prospect = await this.prospectRepo.findOne({
      where: { email: incoming.from, tenantId },
    });

    // Generate AI reply
    const replyBody = await this.generateReply(incoming, prospect);

    // Create draft
    const draftId = `draft_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    const draft: AiEmailDraft = {
      id: draftId,
      tenantId,
      prospectId: prospect?.id ?? null,
      incomingFrom: incoming.from,
      incomingSubject: incoming.subject,
      incomingBody: incoming.textBody,
      replySubject: `Re: ${incoming.subject}`,
      replyBody,
      status: 'pending',
      createdAt: new Date(),
    };

    this.drafts.set(draftId, draft);

    this.logger.log(
      `AI reply draft created — id=${draftId}, prospect=${prospect?.id ?? 'unknown'}`,
    );

    return draft;
  }

  /**
   * Generate an AI-powered email reply using the model router.
   */
  private async generateReply(
    incoming: IncomingEmail,
    prospect: Prospect | null,
  ): Promise<string> {
    const prospectContext = prospect
      ? `Prospect: ${prospect.name} (${prospect.email}), Company: ${prospect.company ?? 'N/A'}, Status: ${prospect.status}`
      : `Unknown sender: ${incoming.from}`;

    const systemPrompt = [
      'You are a professional sales assistant for a B2B SaaS company called Selligent.',
      'Generate a helpful, professional email reply to the incoming email.',
      'Keep the tone warm but professional. Be concise.',
      'Write only the email reply body (no subject line, no email headers).',
      'If the email asks about products or pricing, mention that you will follow up with detailed information.',
      'If the email is a complaint, be empathetic and offer to help resolve the issue.',
      '',
      `--- Prospect Context ---`,
      prospectContext,
    ].join('\n');

    const userMessage = [
      `From: ${incoming.from}`,
      `Subject: ${incoming.subject}`,
      '',
      incoming.textBody,
    ].join('\n');

    try {
      // Stream the response and collect into a single string
      let reply = '';
      const stream = this.modelRouter.route(TaskType.SIMPLE_QA, {
        systemPrompt,
        messages: [{ role: 'user', content: userMessage }],
        temperature: 0.7,
        maxTokens: 1024,
      });

      for await (const chunk of stream) {
        if (chunk.type === 'text') {
          reply += chunk.content;
        }
      }

      return (
        reply ||
        'Thank you for your email. I will review your message and get back to you shortly.'
      );
    } catch (err) {
      this.logger.error(
        `AI reply generation failed: ${(err as Error).message}`,
      );
      // Fallback reply
      return 'Thank you for your email. I have received your message and will get back to you as soon as possible.';
    }
  }

  /**
   * Get all pending AI-generated drafts for review.
   */
  getAiDrafts(tenantId: string): AiEmailDraft[] {
    const drafts: AiEmailDraft[] = [];
    for (const draft of this.drafts.values()) {
      if (draft.tenantId === tenantId && draft.status === 'pending') {
        drafts.push(draft);
      }
    }
    return drafts.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  /**
   * Approve and send an AI draft.
   */
  async approveDraft(draftId: string): Promise<void> {
    const draft = this.drafts.get(draftId);
    if (!draft) {
      throw new Error(`Draft ${draftId} not found`);
    }

    draft.status = 'approved';

    // Queue the email for sending
    await this.emailQueue.add(
      'send-email',
      {
        tenantId: draft.tenantId,
        prospectId: draft.prospectId,
        recipientEmail: draft.incomingFrom,
        subject: draft.replySubject,
        html: `<div style="font-family:Arial,sans-serif;line-height:1.6">${draft.replyBody.replace(/\n/g, '<br>')}</div>`,
        text: draft.replyBody,
      },
      { attempts: 3 },
    );

    draft.status = 'sent';
    this.logger.log(`AI draft approved and sent — id=${draftId}`);
  }

  /**
   * Reject an AI draft.
   */
  rejectDraft(draftId: string): void {
    const draft = this.drafts.get(draftId);
    if (draft) {
      draft.status = 'rejected';
    }
  }

  /**
   * Queue an incoming email for async AI processing.
   */
  async queueIncomingEmail(
    tenantId: string,
    incoming: IncomingEmail,
  ): Promise<void> {
    await this.emailQueue.add(
      'ai-reply',
      { tenantId, incoming },
      {
        attempts: 2,
        backoff: { type: 'exponential', delay: 5000 },
      },
    );
  }
}
