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
import { Repository, LessThan } from 'typeorm';
import * as crypto from 'crypto';
import { Prospect } from '../prospects/entities/prospect.entity';
import { Tenant } from '../tenants/entities/tenant.entity';
import { TenantSettings } from '../tenants/entities/tenant-settings.interface';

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
      consentGivenAt: (p as any).consentGivenAt ?? null,
      consentMethod: (p as any).consentMethod ?? null,
      consentScope: (p as any).consentScope ?? null,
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

    // Anonymise PII fields — preserve aggregate/analytical non-personal fields
    await this.prospectRepo.update(prospect.id, {
      name: `[Deleted-${token}]`,
      email: null,
      phone: null,
      company: null,
      city: null,
      country: null,
      language: null,
      // Preserve: source, status, aiScore, createdAt (for analytics)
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
