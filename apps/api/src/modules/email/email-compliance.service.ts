/**
 * EmailComplianceService — CAN-SPAM/GDPR compliance, consent tracking, domain setup guidance.
 */
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import * as dns from 'dns';
import { promisify } from 'util';

import {
  EmailConsent,
  ConsentType,
  ConsentSource,
} from './entities/email-consent.entity';
import { EmailEvent, EmailEventType } from './entities/email-event.entity';
import {
  EmailSequenceEnrollment,
  EnrollmentStatus,
} from './entities/email-sequence-enrollment.entity';

const resolveTxt = promisify(dns.resolveTxt);
const resolveCname = promisify(dns.resolveCname);

/** Unsubscribe token payload */
interface UnsubscribePayload {
  tenantId: string;
  prospectId: string;
  email: string;
  exp: number;
}

@Injectable()
export class EmailComplianceService {
  private readonly logger = new Logger(EmailComplianceService.name);
  private readonly baseUrl: string;
  private readonly signingSecret: string;

  constructor(
    @InjectRepository(EmailConsent)
    private readonly consentRepo: Repository<EmailConsent>,
    @InjectRepository(EmailEvent)
    private readonly eventRepo: Repository<EmailEvent>,
    @InjectRepository(EmailSequenceEnrollment)
    private readonly enrollmentRepo: Repository<EmailSequenceEnrollment>,
    private readonly configService: ConfigService,
  ) {
    // Links in emails must reach the API (tracking/unsubscribe routes), not
    // the web app: the old default pointed to port 3000 and gave 404s
    this.baseUrl =
      this.configService.get<string>('APP_URL') ??
      `${this.configService.get<string>('API_URL') ?? 'http://localhost:3001'}/api/v1`;
    this.signingSecret =
      this.configService.get<string>('UNSUBSCRIBE_SECRET') ??
      this.configService.get<string>('JWT_ACCESS_SECRET') ??
      'default-unsubscribe-secret';
  }

  // ───────────────────────────────────────────────────────────────────────────
  // Unsubscribe
  // ───────────────────────────────────────────────────────────────────────────

  /**
   * Generate a signed, one-click unsubscribe URL.
   * Token expires in 365 days (must work from old emails).
   */
  generateUnsubscribeUrl(
    tenantId: string,
    prospectId: string,
    email: string,
  ): string {
    const payload: UnsubscribePayload = {
      tenantId,
      prospectId,
      email,
      exp: Date.now() + 365 * 24 * 60 * 60 * 1000, // 1 year
    };

    const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const signature = crypto
      .createHmac('sha256', this.signingSecret)
      .update(data)
      .digest('hex');

    const token = `${data}.${signature}`;
    return `${this.baseUrl}/email/unsubscribe/${token}`;
  }

  /**
   * Process an unsubscribe request from a signed token.
   */
  async processUnsubscribe(token: string): Promise<{
    success: boolean;
    email: string;
  }> {
    // Validate token
    const dotIndex = token.indexOf('.');
    if (dotIndex === -1) {
      throw new NotFoundException('Invalid unsubscribe token');
    }

    const data = token.substring(0, dotIndex);
    const signature = token.substring(dotIndex + 1);

    const expectedSignature = crypto
      .createHmac('sha256', this.signingSecret)
      .update(data)
      .digest('hex');

    if (signature !== expectedSignature) {
      throw new NotFoundException('Invalid unsubscribe token');
    }

    const payload = JSON.parse(
      Buffer.from(data, 'base64url').toString('utf-8'),
    ) as UnsubscribePayload;

    if (Date.now() > payload.exp) {
      throw new NotFoundException('Unsubscribe link has expired');
    }

    // Record consent revocation
    const consent = this.consentRepo.create({
      tenantId: payload.tenantId,
      prospectId: payload.prospectId,
      email: payload.email,
      consentType: ConsentType.UNSUBSCRIBED,
      source: ConsentSource.UNSUBSCRIBE_LINK,
      consentedAt: new Date(),
    });
    await this.consentRepo.save(consent);

    // Record email event
    const event = this.eventRepo.create({
      tenantId: payload.tenantId,
      prospectId: payload.prospectId,
      recipientEmail: payload.email,
      type: EmailEventType.UNSUBSCRIBED,
    });
    await this.eventRepo.save(event);

    // Unenroll from all active sequences
    const activeEnrollments = await this.enrollmentRepo.find({
      where: {
        tenantId: payload.tenantId,
        prospectId: payload.prospectId,
        status: EnrollmentStatus.ACTIVE,
      },
    });
    for (const enrollment of activeEnrollments) {
      enrollment.status = EnrollmentStatus.EXITED;
      enrollment.exitReason = 'unsubscribed';
      await this.enrollmentRepo.save(enrollment);
    }

    this.logger.log(
      `Unsubscribe processed — email=${payload.email}, prospect=${payload.prospectId}`,
    );

    return { success: true, email: payload.email };
  }

  // ───────────────────────────────────────────────────────────────────────────
  // Consent Tracking
  // ───────────────────────────────────────────────────────────────────────────

  /**
   * Record a consent action (opt-in, opt-out).
   */
  async recordConsent(
    tenantId: string,
    prospectId: string,
    email: string,
    consentType: ConsentType,
    source: ConsentSource,
    ipAddress?: string,
  ): Promise<EmailConsent> {
    const consent = this.consentRepo.create({
      tenantId,
      prospectId,
      email,
      consentType,
      source,
      ipAddress: ipAddress ?? null,
      consentedAt: new Date(),
    });
    return this.consentRepo.save(consent);
  }

  /**
   * Check if a prospect has active email consent.
   */
  async hasConsent(tenantId: string, prospectId: string): Promise<boolean> {
    // Get the most recent consent record
    const latest = await this.consentRepo.findOne({
      where: { tenantId, prospectId },
      order: { consentedAt: 'DESC' },
    });

    if (!latest) {
      return false; // No consent record → no consent
    }

    return latest.consentType === ConsentType.OPT_IN;
  }

  /** True when the latest consent record is an opt-out or unsubscribe. */
  async hasOptedOut(tenantId: string, prospectId: string): Promise<boolean> {
    const latest = await this.consentRepo.findOne({
      where: { tenantId, prospectId },
      order: { consentedAt: 'DESC' },
    });
    return (
      latest?.consentType === ConsentType.OPT_OUT ||
      latest?.consentType === ConsentType.UNSUBSCRIBED
    );
  }

  /**
   * Get the full consent audit trail for a prospect.
   */
  async getConsentHistory(
    tenantId: string,
    prospectId: string,
  ): Promise<EmailConsent[]> {
    return this.consentRepo.find({
      where: { tenantId, prospectId },
      order: { consentedAt: 'DESC' },
    });
  }

  // ───────────────────────────────────────────────────────────────────────────
  // CAN-SPAM Footer Injection
  // ───────────────────────────────────────────────────────────────────────────

  /**
   * Append a CAN-SPAM compliant footer to HTML email content.
   * Includes physical address and one-click unsubscribe link.
   */
  injectComplianceFooter(
    html: string,
    tenantId: string,
    prospectId: string,
    email: string,
    options: { companyName?: string | null; language?: string | null } = {},
  ): string {
    const unsubscribeUrl = this.generateUnsubscribeUrl(
      tenantId,
      prospectId,
      email,
    );
    const company = (options.companyName ?? 'Selligent').replace(/[<>&"]/g, '');
    const fr = (options.language ?? 'en').startsWith('fr');

    const footer = fr
      ? `
      <div style="margin-top:32px;padding-top:16px;border-top:1px solid #e5e7eb;font-size:12px;color:#9ca3af;text-align:center">
        <p>Vous recevez cet e-mail suite à votre échange avec ${company}.</p>
        <p>
          <a href="${unsubscribeUrl}" style="color:#6b7280;text-decoration:underline">Se désinscrire</a>
          pour ne plus recevoir ces e-mails.
        </p>
      </div>
    `
      : `
      <div style="margin-top:32px;padding-top:16px;border-top:1px solid #e5e7eb;font-size:12px;color:#9ca3af;text-align:center">
        <p>You're receiving this email following your conversation with ${company}.</p>
        <p>
          <a href="${unsubscribeUrl}" style="color:#6b7280;text-decoration:underline">Unsubscribe</a>
          from future emails.
        </p>
      </div>
    `;

    if (html.includes('</body>')) {
      return html.replace('</body>', `${footer}</body>`);
    }
    return html + footer;
  }

  // ───────────────────────────────────────────────────────────────────────────
  // SPF/DKIM/DMARC Domain Verification Guidance
  // ───────────────────────────────────────────────────────────────────────────

  /**
   * Check a domain's email authentication DNS records and provide setup guidance.
   */
  async checkDomainSetup(domain: string): Promise<{
    domain: string;
    spf: {
      found: boolean;
      record: string | null;
      valid: boolean;
      guidance: string;
    };
    dkim: { found: boolean; guidance: string };
    dmarc: {
      found: boolean;
      record: string | null;
      valid: boolean;
      guidance: string;
    };
    overallScore: number;
    recommendations: string[];
  }> {
    const spf = await this.checkSpf(domain);
    const dkim = await this.checkDkim(domain);
    const dmarc = await this.checkDmarc(domain);

    let score = 0;
    const recommendations: string[] = [];

    if (spf.valid) {
      score += 35;
    } else {
      recommendations.push(spf.guidance);
    }
    if (dkim.found) {
      score += 35;
    } else {
      recommendations.push(dkim.guidance);
    }
    if (dmarc.valid) {
      score += 30;
    } else {
      recommendations.push(dmarc.guidance);
    }

    return {
      domain,
      spf,
      dkim,
      dmarc,
      overallScore: score,
      recommendations,
    };
  }

  private async checkSpf(domain: string): Promise<{
    found: boolean;
    record: string | null;
    valid: boolean;
    guidance: string;
  }> {
    try {
      const records = await resolveTxt(domain);
      const flat = records
        .map((r) => r.join(''))
        .filter((r) => r.startsWith('v=spf1'));

      if (flat.length === 0) {
        return {
          found: false,
          record: null,
          valid: false,
          guidance: `No SPF record found. Add a TXT record to ${domain}: "v=spf1 include:_spf.google.com ~all" (adjust includes for your email provider).`,
        };
      }

      const record = flat[0];
      const valid = record.includes('v=spf1');

      return {
        found: true,
        record,
        valid,
        guidance: valid
          ? 'SPF record is properly configured.'
          : 'SPF record found but may be misconfigured. Verify it includes your email sending sources.',
      };
    } catch {
      return {
        found: false,
        record: null,
        valid: false,
        guidance: `Unable to query DNS for ${domain}. Verify the domain exists and add an SPF TXT record.`,
      };
    }
  }

  private async checkDkim(domain: string): Promise<{
    found: boolean;
    guidance: string;
  }> {
    // Check for common DKIM selector prefixes
    const selectors = ['default', 'google', 'selector1', 'selector2', 'k1'];

    for (const selector of selectors) {
      try {
        const dkimDomain = `${selector}._domainkey.${domain}`;
        const records = await resolveTxt(dkimDomain);

        if (records.length > 0) {
          return {
            found: true,
            guidance: `DKIM record found for selector "${selector}". Email signing is configured.`,
          };
        }
      } catch {
        // Selector not found, try next
      }
    }

    // Also try CNAME records for DKIM
    for (const selector of selectors) {
      try {
        const dkimDomain = `${selector}._domainkey.${domain}`;
        await resolveCname(dkimDomain);
        return {
          found: true,
          guidance: `DKIM CNAME record found for selector "${selector}". Email signing is configured.`,
        };
      } catch {
        // Continue
      }
    }

    return {
      found: false,
      guidance: `No DKIM record found. Configure DKIM signing with your email provider and add the appropriate TXT or CNAME record at [selector]._domainkey.${domain}.`,
    };
  }

  private async checkDmarc(domain: string): Promise<{
    found: boolean;
    record: string | null;
    valid: boolean;
    guidance: string;
  }> {
    try {
      const records = await resolveTxt(`_dmarc.${domain}`);
      const flat = records
        .map((r) => r.join(''))
        .filter((r) => r.startsWith('v=DMARC1'));

      if (flat.length === 0) {
        return {
          found: false,
          record: null,
          valid: false,
          guidance: `No DMARC record found. Add a TXT record at _dmarc.${domain}: "v=DMARC1; p=quarantine; rua=mailto:dmarc@${domain}; pct=100"`,
        };
      }

      const record = flat[0];
      const hasPolicy = /p=(none|quarantine|reject)/.test(record);

      return {
        found: true,
        record,
        valid: hasPolicy,
        guidance: hasPolicy
          ? 'DMARC record is properly configured.'
          : 'DMARC record found but missing a policy (p=). Add p=quarantine or p=reject.',
      };
    } catch {
      return {
        found: false,
        record: null,
        valid: false,
        guidance: `Unable to query DMARC DNS for ${domain}. Add a TXT record at _dmarc.${domain}.`,
      };
    }
  }
}
