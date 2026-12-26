/**
 * GdprService — implements GDPR Article 17 (erasure), Article 20 (portability),
 * consent tracking, and retention enforcement.
 *
 * Tenant isolation is enforced on every operation: a tenant can only
 * operate on its own prospects.
 *
 * What is anonymised vs deleted:
 *  - Prospect PII (name, email, phone) → replaced with anonymised placeholders
 *  - Conversations → soft-deleted (preserved for aggregate analytics)
 *  - AI scores, source, status → preserved (non-personal aggregate)
 *  - Linked foreign keys → SET NULL or CASCADE as per entity definitions
 */
import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import { Prospect } from '../prospects/entities/prospect.entity';
import { Tenant } from '../tenants/entities/tenant.entity';
import { TenantSettings } from '../tenants/entities/tenant-settings.interface';

/** Consent columns that older prospect rows may not carry. */
type ConsentFields = Partial<
  Pick<ProspectExport, 'consentGivenAt' | 'consentMethod' | 'consentScope'>
>;

/** Default retention period in days if tenant has not configured one */
const DEFAULT_RETENTION_DAYS = 365 * 2; // 2 years

export interface DataExportResult {
  exportedAt: string;
  tenantId: string;
  totals: { prospects: number };
  prospects: ProspectExport[];
}

interface ProspectExport {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  country: string | null;
  city: string | null;
  source: string;
  status: string;
  consentGivenAt: Date | null;
  consentMethod: string | null;
  consentScope: string | null;
  createdAt: Date;
  updatedAt: Date;
}

@Injectable()
export class GdprService {
  private readonly logger = new Logger(GdprService.name);

  constructor(
    @InjectRepository(Prospect)
    private readonly prospectRepo: Repository<Prospect>,
    @InjectRepository(Tenant)
    private readonly tenantRepo: Repository<Tenant>,
  ) {}

  // ── Article 20: Data portability ─────────────────────────────────────────

  async exportTenantData(tenantId: string): Promise<DataExportResult> {
    const prospects = await this.prospectRepo.find({
      where: { tenantId },
      order: { createdAt: 'DESC' },
    });

    const exported: ProspectExport[] = prospects.map((p) => ({
      id: p.id,
      name: p.name,
      email: p.email,
      phone: p.phone,
      company: p.company,
      country: p.country,
      city: p.city,
      source: p.source,
      status: p.status,
      consentGivenAt: (p as ConsentFields).consentGivenAt ?? null,
      consentMethod: (p as ConsentFields).consentMethod ?? null,
      consentScope: (p as ConsentFields).consentScope ?? null,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    }));

    this.logger.log(`GDPR export generated for tenant ${tenantId}`, {
      count: prospects.length,
    });

    return {
      exportedAt: new Date().toISOString(),
      tenantId,
      totals: { prospects: prospects.length },
      prospects: exported,
    };
  }

  // ── Article 17: Right to erasure ─────────────────────────────────────────

  async eraseProspect(
    tenantId: string,
    prospectId: string,
  ): Promise<{ message: string; anonymisedFields: string[] }> {
    const prospect = await this.prospectRepo.findOne({
      where: { id: prospectId },
    });

    if (!prospect) {
      throw new NotFoundException(`Prospect ${prospectId} not found`);
    }

    // Strict tenant ownership check
    if (prospect.tenantId !== tenantId) {
      this.logger.warn('Cross-tenant GDPR erasure attempt blocked', {
        tenantId,
        prospectId,
        ownerTenantId: prospect.tenantId,
      });
      throw new ForbiddenException('Access denied');
    }

    const token = crypto.randomBytes(8).toString('hex');
    const erasedMessage = '[Contenu supprimé — RGPD / erased — GDPR]';

    // Personal data also lives outside the prospect row: chat messages (the
    // visitor types their email and phone), BANT evidence, IP addresses,
    // notes, signatures... Erase all of it in one transaction.
    await this.prospectRepo.manager.transaction(async (em) => {
      const q = (sql: string, params: unknown[] = [prospect.id, tenantId]) =>
        em.query(sql, params);

      await q(
        `UPDATE prospects SET name = $3, email = NULL, phone = NULL, company = NULL,
           city = NULL, country = NULL, language = NULL, job_title = NULL,
           linkedin_url = NULL, website = NULL, metadata = '{}'::jsonb
         WHERE id = $1 AND tenant_id = $2`,
        [prospect.id, tenantId, `[Deleted-${token}]`],
      );
      await q(
        `UPDATE messages SET content = $3, metadata = '{}'::jsonb
         WHERE conversation_id IN (SELECT id FROM conversations WHERE prospect_id = $1 AND tenant_id = $2)`,
        [prospect.id, tenantId, erasedMessage],
      );
      await q(
        `UPDATE conversations SET subject = NULL, summary = NULL, metadata = '{}'::jsonb
         WHERE prospect_id = $1 AND tenant_id = $2`,
      );
      await q(
        `UPDATE prospect_notes SET content = $3 WHERE prospect_id = $1 AND tenant_id = $2`,
        [prospect.id, tenantId, erasedMessage],
      );
      await q(
        `UPDATE email_events SET recipient_email = 'erased@gdpr.invalid', ip_address = NULL, user_agent = NULL
         WHERE prospect_id = $1 AND tenant_id = $2`,
      );
      await q(
        `UPDATE visitors SET fingerprint = NULL, ip_address = NULL, user_agent = NULL, city = NULL,
           country = NULL, referrer_url = NULL, landing_page = NULL, metadata = '{}'::jsonb
         WHERE prospect_id = $1 AND tenant_id = $2`,
      );
      await q(
        `UPDATE appointments SET description = NULL, location = NULL WHERE prospect_id = $1 AND tenant_id = $2`,
      );
      await q(
        `UPDATE activities SET description = NULL WHERE prospect_id = $1 AND tenant_id = $2`,
      );
      await q(
        `UPDATE tasks SET description = NULL WHERE prospect_id = $1 AND tenant_id = $2`,
      );
      await q(
        `UPDATE quotes SET metadata = metadata - 'signature' - 'notes' WHERE prospect_id = $1 AND tenant_id = $2`,
      );
      await q(
        `UPDATE call_recordings SET transcript = NULL, summary = NULL, from_number = 'erased', to_number = 'erased'
         WHERE prospect_id = $1 AND tenant_id = $2`,
      );
      // email_consents are kept: the record of an opt-out is a legal proof
    });

    this.logger.log(`GDPR erasure completed for prospect`, {
      tenantId,
      prospectId,
    });

    return {
      message: 'Prospect PII anonymised successfully',
      anonymisedFields: [
        'name',
        'email',
        'phone',
        'company',
        'city',
        'country',
        'language',
        'jobTitle',
        'linkedinUrl',
        'website',
        'metadata',
        'conversation messages',
        'notes',
        'email events',
        'visitor records',
        'appointment details',
        'quote signatures',
        'call transcripts',
      ],
    };
  }

  // ── Retention enforcement ─────────────────────────────────────────────────

  async runRetentionCleanup(): Promise<{ cleaned: number }> {
    const tenants = await this.tenantRepo.find();
    let totalCleaned = 0;

    for (const tenant of tenants) {
      const settings = tenant.settings as TenantSettings & {
        gdpr?: { retentionDays?: number };
      };
      const retentionDays =
        settings?.gdpr?.retentionDays ?? DEFAULT_RETENTION_DAYS;

      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - retentionDays);

      const result = await this.prospectRepo
        .createQueryBuilder()
        .delete()
        .from(Prospect)
        .where('tenant_id = :tenantId', { tenantId: tenant.id })
        .andWhere('created_at < :cutoff', { cutoff: cutoffDate })
        // Only delete anonymised records — name starts with [Deleted-
        .andWhere("name LIKE '[Deleted-%'")
        .execute();

      if (result.affected && result.affected > 0) {
        this.logger.log(`Retention cleanup for tenant ${tenant.id}`, {
          retentionDays,
          deleted: result.affected,
        });
        totalCleaned += result.affected;
      }
    }

    return { cleaned: totalCleaned };
  }
}
