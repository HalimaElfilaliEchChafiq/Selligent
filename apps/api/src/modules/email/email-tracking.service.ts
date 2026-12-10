/**
 * EmailTrackingService — open/click tracking via tracking pixel and redirect links.
 */
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';

import { EmailEvent, EmailEventType } from './entities/email-event.entity';

/** 1×1 transparent GIF pixel (43 bytes) */
const TRACKING_PIXEL = Buffer.from(
  'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
  'base64',
);

@Injectable()
export class EmailTrackingService {
  private readonly logger = new Logger(EmailTrackingService.name);
  private readonly baseUrl: string;
  private readonly linkSecret: string;

  constructor(
    @InjectRepository(EmailEvent)
    private readonly eventRepo: Repository<EmailEvent>,
    private readonly configService: ConfigService,
  ) {
    // Links in emails must reach the API (tracking/unsubscribe routes), not
    // the web app: the old default pointed to port 3000 and gave 404s
    this.baseUrl =
      this.configService.get<string>('APP_URL') ??
      `${this.configService.get<string>('API_URL') ?? 'http://localhost:3001'}/api/v1`;
    this.linkSecret =
      this.configService.get<string>('UNSUBSCRIBE_SECRET') ??
      this.configService.get<string>('JWT_ACCESS_SECRET') ??
      'default-link-secret';
  }

  /**
   * Generate a unique tracking ID for an email send.
   */
  generateTrackingId(
    tenantId: string,
    prospectId: string,
    templateId?: string,
    sequenceId?: string,
  ): string {
    const payload = JSON.stringify({
      t: tenantId,
      p: prospectId,
      tpl: templateId ?? '',
      seq: sequenceId ?? '',
      ts: Date.now(),
    });
    return Buffer.from(payload).toString('base64url');
  }

  /**
   * Decode a tracking ID back into its components.
   */
  decodeTrackingId(trackingId: string): {
    tenantId: string;
    prospectId: string;
    templateId: string;
    sequenceId: string;
  } | null {
    try {
      const decoded = JSON.parse(
        Buffer.from(trackingId, 'base64url').toString('utf-8'),
      ) as Record<string, string>;
      return {
        tenantId: decoded.t ?? '',
        prospectId: decoded.p ?? '',
        templateId: decoded.tpl ?? '',
        sequenceId: decoded.seq ?? '',
      };
    } catch {
      this.logger.warn(`Failed to decode tracking ID: ${trackingId}`);
      return null;
    }
  }

  /**
   * Get the tracking pixel URL for embedding in email HTML.
   */
  getTrackingPixelUrl(trackingId: string): string {
    return `${this.baseUrl}/email/track/open/${trackingId}`;
  }

  /**
   * Get a tracked redirect URL that wraps the original link.
   */
  getTrackedLinkUrl(trackingId: string, originalUrl: string): string {
    const encodedUrl = encodeURIComponent(originalUrl);
    const sig = this.signLink(trackingId, originalUrl);
    return `${this.baseUrl}/email/track/click/${trackingId}?url=${encodedUrl}&s=${sig}`;
  }

  /**
   * Links are signed when the email is built, so the redirect endpoint can
   * refuse URLs it did not issue (otherwise it is an open redirect that
   * phishing emails can abuse with our domain).
   */
  signLink(trackingId: string, url: string): string {
    return crypto
      .createHmac('sha256', this.linkSecret)
      .update(`${trackingId}|${url}`)
      .digest('base64url');
  }

  isValidLink(trackingId: string, url: string, sig?: string): boolean {
    if (!sig || !/^https?:\/\//i.test(url)) return false;
    const expected = Buffer.from(this.signLink(trackingId, url));
    const given = Buffer.from(sig);
    return (
      expected.length === given.length &&
      crypto.timingSafeEqual(expected, given)
    );
  }

  /**
   * Return the 1×1 transparent GIF pixel buffer.
   */
  getPixelBuffer(): Buffer {
    return TRACKING_PIXEL;
  }

  /**
   * Record an email open event.
   */
  async recordOpen(
    trackingId: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<void> {
    const data = this.decodeTrackingId(trackingId);
    if (!data) return;

    const event = this.eventRepo.create({
      tenantId: data.tenantId,
      prospectId: data.prospectId || null,
      templateId: data.templateId || null,
      sequenceId: data.sequenceId || null,
      recipientEmail: '',
      type: EmailEventType.OPENED,
      ipAddress: ipAddress ?? null,
      userAgent: userAgent ?? null,
    });

    await this.eventRepo.save(event);
    this.logger.debug(`Open recorded — tracking=${trackingId}`);
  }

  /**
   * Record an email click event and return the original URL for redirect.
   */
  async recordClick(
    trackingId: string,
    originalUrl: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<string> {
    const data = this.decodeTrackingId(trackingId);
    if (data) {
      const event = this.eventRepo.create({
        tenantId: data.tenantId,
        prospectId: data.prospectId || null,
        templateId: data.templateId || null,
        sequenceId: data.sequenceId || null,
        recipientEmail: '',
        type: EmailEventType.CLICKED,
        clickedUrl: originalUrl,
        ipAddress: ipAddress ?? null,
        userAgent: userAgent ?? null,
      });

      await this.eventRepo.save(event);
      this.logger.debug(
        `Click recorded — tracking=${trackingId}, url=${originalUrl}`,
      );
    }

    return originalUrl;
  }

  /**
   * Inject tracking pixel and rewrite links in HTML email content.
   */
  injectTracking(
    html: string,
    tenantId: string,
    prospectId: string,
    templateId?: string,
    sequenceId?: string,
  ): string {
    const trackingId = this.generateTrackingId(
      tenantId,
      prospectId,
      templateId,
      sequenceId,
    );

    // Rewrite all <a href="..."> links to go through tracking redirect
    let tracked = html.replace(
      /<a\s+([^>]*?)href="([^"]+)"([^>]*?)>/gi,
      (_match, before: string, href: string, after: string) => {
        // Don't rewrite mailto: or anchor links
        if (href.startsWith('mailto:') || href.startsWith('#')) {
          return `<a ${before}href="${href}"${after}>`;
        }
        const trackedUrl = this.getTrackedLinkUrl(trackingId, href);
        return `<a ${before}href="${trackedUrl}"${after}>`;
      },
    );

    // Append tracking pixel before </body> or at the end
    const pixelHtml = `<img src="${this.getTrackingPixelUrl(trackingId)}" width="1" height="1" alt="" style="display:none" />`;

    if (tracked.includes('</body>')) {
      tracked = tracked.replace('</body>', `${pixelHtml}</body>`);
    } else {
      tracked += pixelHtml;
    }

    return tracked;
  }

  /**
   * Get aggregate tracking stats for a template or sequence.
   */
  async getTrackingStats(
    tenantId: string,
    templateId?: string,
    sequenceId?: string,
  ) {
    const qb = this.eventRepo
      .createQueryBuilder('e')
      .select('e.type', 'type')
      .addSelect('COUNT(*)', 'count')
      .where('e.tenant_id = :tenantId', { tenantId })
      .groupBy('e.type');

    if (templateId) {
      qb.andWhere('e.template_id = :templateId', { templateId });
    }
    if (sequenceId) {
      qb.andWhere('e.sequence_id = :sequenceId', { sequenceId });
    }

    const raw = (await qb.getRawMany()) as Array<{
      type: string;
      count: string;
    }>;
    const stats: Record<string, number> = {};
    for (const row of raw) {
      stats[row.type] = parseInt(row.count, 10);
    }

    const sent = stats[EmailEventType.SENT] ?? 0;
    const opened = stats[EmailEventType.OPENED] ?? 0;
    const clicked = stats[EmailEventType.CLICKED] ?? 0;

    return {
      sent,
      opened,
      clicked,
      bounced: stats[EmailEventType.BOUNCED] ?? 0,
      unsubscribed: stats[EmailEventType.UNSUBSCRIBED] ?? 0,
      openRate: sent > 0 ? (opened / sent) * 100 : 0,
      clickRate: sent > 0 ? (clicked / sent) * 100 : 0,
    };
  }
}
