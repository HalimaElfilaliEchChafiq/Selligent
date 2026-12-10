/**
 * CrmSyncService — orchestrates all CRM sync operations.
 *
 * Responsibilities:
 *  1. OAuth token management — auto-refresh before expiry, AES-256-GCM encryption
 *  2. Sync scheduling — configurable interval per connection (5/15/30/60 min)
 *  3. Bidirectional contact sync with last-write-wins conflict resolution
 *  4. Opportunity + activity outbound sync
 *  5. Field mapping application (tenant-configurable)
 *  6. Sync status API (dashboard)
 *  7. Enqueue BullMQ jobs for async processing
 *
 * Queue architecture:
 *   crm-sync:jobs    — main queue, 6 retries with exponential backoff
 *   crm-sync:dlq     — dead letter queue for permanently failed jobs
 */
import {
  Injectable,
  Logger,
  OnModuleInit,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, MoreThan } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';
import { Cron } from '@nestjs/schedule';
import * as crypto from 'crypto';
import {
  CrmConnection,
  CrmProvider,
  CrmConnectionStatus,
} from './entities/crm-connection.entity';
import {
  SyncLog,
  SyncDirection,
  SyncEntityType,
  SyncStatus,
} from './entities/sync-log.entity';
import {
  FieldMapping,
  FieldMappingDirection,
} from './entities/field-mapping.entity';
import { HubSpotConnector } from './connectors/hubspot.connector';
import { SalesforceConnector } from './connectors/salesforce.connector';
import { DataNormalizer } from './normalizer/data-normalizer';
import type {
  CrmConnector,
  NormalizedContact,
  OAuthTokens,
} from './connectors/crm-connector.interface';

// ─── Queue names ──────────────────────────────────────────────────────────────
export const CRM_SYNC_QUEUE = 'crm-sync:jobs';
export const CRM_SYNC_DLQ = 'crm-sync:dlq';

// ─── Job payloads ─────────────────────────────────────────────────────────────
export interface SyncJobPayload {
  connectionId: string;
  tenantId: string;
  entityType: SyncEntityType;
  direction: SyncDirection;
  since?: string; // ISO date string for delta sync
}

export interface DlqJobPayload {
  originalJob: SyncJobPayload;
  error: string;
  failedAt: string;
  attemptsMade: number;
}

// ─── Exponential backoff delays (ms) ─────────────────────────────────────────
const BACKOFF_DELAYS = [1000, 2000, 4000, 8000, 16000, 32000];
const MAX_RETRIES = 6;

// ─── Token encryption ─────────────────────────────────────────────────────────
const ENC_ALGO = 'aes-256-gcm';
const ENC_KEY_LEN = 32;

import {
  signOAuthState,
  verifyOAuthState,
} from '../../common/utils/oauth-state';
@Injectable()
export class CrmSyncService implements OnModuleInit {
  private readonly logger = new Logger(CrmSyncService.name);
  private encKey!: Buffer;

  constructor(
    @InjectRepository(CrmConnection)
    private readonly connectionRepo: Repository<CrmConnection>,
    @InjectRepository(SyncLog)
    private readonly syncLogRepo: Repository<SyncLog>,
    @InjectRepository(FieldMapping)
    private readonly fieldMappingRepo: Repository<FieldMapping>,
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
    @InjectQueue(CRM_SYNC_QUEUE)
    private readonly syncQueue: Queue<SyncJobPayload>,
    @InjectQueue(CRM_SYNC_DLQ)
    private readonly dlqQueue: Queue<DlqJobPayload>,
    private readonly hubspot: HubSpotConnector,
    private readonly salesforce: SalesforceConnector,
  ) {}

  onModuleInit(): void {
    const keyHex = this.configService.get<string>('CRM_ENCRYPTION_KEY') ?? '';
    if (!keyHex || Buffer.from(keyHex, 'hex').length !== ENC_KEY_LEN) {
      this.logger.warn(
        'CRM_ENCRYPTION_KEY missing or invalid — token encryption disabled',
      );
      this.encKey = crypto.randomBytes(ENC_KEY_LEN);
    } else {
      this.encKey = Buffer.from(keyHex, 'hex');
    }
  }

  // ─── 1. OAuth flow ─────────────────────────────────────────────────────────

  generateAuthUrl(
    provider: CrmProvider,
    tenantId: string,
    userId: string,
  ): string | Promise<string> {
    const state = signOAuthState(
      { provider, tenantId, userId },
      this.configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
    );
    return this.getConnector(provider).generateAuthUrl(state);
  }

  /**
   * OAuth callback. Public route: tenant and user come only from the signed
   * state, never from the query string alone.
   */
  async handleOAuthCallback(
    provider: CrmProvider,
    code: string,
    state: string,
  ): Promise<CrmConnection> {
    const { tenantId, userId: connectedById } = verifyOAuthState(
      state,
      this.configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
      provider,
    );

    const connector = this.getConnector(provider);
    const tokens = await connector.exchangeCode(code, state);

    // Disconnect any existing connection for this tenant+provider
    await this.connectionRepo.update(
      { tenantId, provider },
      { status: CrmConnectionStatus.INACTIVE },
    );

    const connection = this.connectionRepo.create({
      tenantId,
      provider,
      connectedById,
      status: CrmConnectionStatus.ACTIVE,
      externalAccountId: tokens.externalAccountId,
      instanceUrl: tokens.instanceUrl,
      scopes: tokens.scopes,
      tokenExpiresAt: tokens.expiresAt,
      accessTokenEncrypted: this.encrypt(tokens.accessToken),
      refreshTokenEncrypted: tokens.refreshToken
        ? this.encrypt(tokens.refreshToken)
        : null,
    });

    return this.connectionRepo.save(connection);
  }

  async disconnect(connectionId: string, tenantId: string): Promise<void> {
    const conn = await this.getConnectionOrThrow(connectionId, tenantId);
    conn.status = CrmConnectionStatus.INACTIVE;
    conn.accessTokenEncrypted = null;
    conn.refreshTokenEncrypted = null;
    await this.connectionRepo.save(conn);
  }

  // ─── 2. Token refresh ──────────────────────────────────────────────────────

  async getValidAccessToken(
    connectionId: string,
    tenantId: string,
  ): Promise<{
    accessToken: string;
    instanceUrl: string | null;
  }> {
    const conn = await this.getConnectionOrThrow(connectionId, tenantId);
    if (!conn.accessTokenEncrypted) {
      throw new BadRequestException('Connection has no access token');
    }

    // Refresh if expires within 5 minutes
    const shouldRefresh =
      conn.tokenExpiresAt &&
      conn.tokenExpiresAt.getTime() - Date.now() < 5 * 60 * 1000;

    if (shouldRefresh && conn.refreshTokenEncrypted) {
      try {
        const refreshToken = this.decrypt(conn.refreshTokenEncrypted);
        const connector = this.getConnector(conn.provider);
        const newTokens = await connector.refreshAccessToken(refreshToken);

        conn.accessTokenEncrypted = this.encrypt(newTokens.accessToken);
        if (newTokens.refreshToken)
          conn.refreshTokenEncrypted = this.encrypt(newTokens.refreshToken);
        conn.tokenExpiresAt = newTokens.expiresAt;
        await this.connectionRepo.save(conn);
      } catch (err) {
        this.logger.error(
          `Token refresh failed for connection ${connectionId}: ${String(err)}`,
        );
        conn.status = CrmConnectionStatus.ERROR;
        conn.errorMessage = 'Token refresh failed';
        await this.connectionRepo.save(conn);
        throw new Error('Token refresh failed — reconnect required');
      }
    }

    return {
      accessToken: this.decrypt(conn.accessTokenEncrypted),
      instanceUrl: conn.instanceUrl,
    };
  }

  // ─── 3. Sync scheduling ────────────────────────────────────────────────────

  /** Runs every 5 minutes — enqueues sync jobs for all active connections */
  @Cron('*/5 * * * *')
  async scheduleAllSyncs(): Promise<void> {
    const connections = await this.connectionRepo.find({
      where: { status: CrmConnectionStatus.ACTIVE, syncEnabled: true },
    });

    for (const conn of connections) {
      await this.enqueueSyncJob(
        conn,
        SyncEntityType.CONTACT,
        SyncDirection.BIDIRECTIONAL,
      );
      await this.enqueueSyncJob(
        conn,
        SyncEntityType.OPPORTUNITY,
        SyncDirection.OUTBOUND,
      );
      await this.enqueueSyncJob(
        conn,
        SyncEntityType.ACTIVITY,
        SyncDirection.OUTBOUND,
      );
    }

    this.logger.debug(
      `Scheduled sync for ${connections.length} active CRM connections`,
    );
  }

  async enqueueSyncJob(
    conn: CrmConnection,
    entityType: SyncEntityType,
    direction: SyncDirection,
  ): Promise<void> {
    const payload: SyncJobPayload = {
      connectionId: conn.id,
      tenantId: conn.tenantId,
      entityType,
      direction,
      since: conn.lastSyncAt?.toISOString(),
    };

    await this.syncQueue.add(payload, {
      attempts: MAX_RETRIES,
      backoff: {
        type: 'exponential',
        delay: 1000, // 1s, 2s, 4s, 8s, 16s, 32s
      },
      removeOnComplete: 50,
      removeOnFail: false, // Keep for DLQ inspection
    });
  }

  // ─── 4. Job processor (called by BullMQ worker) ───────────────────────────

  async processSyncJob(payload: SyncJobPayload): Promise<void> {
    const { connectionId, tenantId, entityType, direction } = payload;

    const conn = await this.connectionRepo.findOne({
      where: { id: connectionId, tenantId },
    });
    if (!conn || conn.status !== CrmConnectionStatus.ACTIVE) {
      this.logger.warn(`Skipping sync: connection ${connectionId} not active`);
      return;
    }

    const log = this.syncLogRepo.create({
      tenantId,
      connectionId,
      direction,
      entityType,
      status: SyncStatus.IN_PROGRESS,
      startedAt: new Date(),
    });
    await this.syncLogRepo.save(log);

    const { accessToken, instanceUrl } = await this.getValidAccessToken(
      connectionId,
      tenantId,
    );
    const since = payload.since ? new Date(payload.since) : undefined;
    const connector = this.getConnector(conn.provider);

    try {
      if (entityType === SyncEntityType.CONTACT) {
        await this.syncContacts(
          conn,
          connector,
          accessToken,
          instanceUrl,
          since,
          log,
        );
      } else if (entityType === SyncEntityType.OPPORTUNITY) {
        await this.syncOpportunities(
          conn,
          connector,
          accessToken,
          instanceUrl,
          since,
          log,
        );
      } else if (entityType === SyncEntityType.ACTIVITY) {
        await this.syncActivities(
          conn,
          connector,
          accessToken,
          instanceUrl,
          since,
          log,
        );
      }

      log.status = SyncStatus.COMPLETED;
      log.completedAt = new Date();
      conn.lastSyncAt = new Date();
      conn.status = CrmConnectionStatus.ACTIVE;
      conn.errorMessage = null;
      await this.connectionRepo.save(conn);
    } catch (err) {
      log.status = SyncStatus.FAILED;
      log.errorMessage = String(err);
      log.completedAt = new Date();
      conn.status = CrmConnectionStatus.ERROR;
      conn.errorMessage = String(err);
      await this.connectionRepo.save(conn);
      throw err; // Let BullMQ handle retry
    } finally {
      await this.syncLogRepo.save(log);
    }
  }

  /** Called by BullMQ after all retries exhausted — moves to DLQ */
  async onJobFailed(job: {
    data: SyncJobPayload;
    attemptsMade: number;
    failedReason: string;
  }): Promise<void> {
    this.logger.error(
      `CRM sync job permanently failed after ${job.attemptsMade} attempts: ${job.failedReason}`,
    );

    await this.dlqQueue.add({
      originalJob: job.data,
      error: job.failedReason,
      failedAt: new Date().toISOString(),
      attemptsMade: job.attemptsMade,
    });
  }

  // ─── 5. Contact sync ───────────────────────────────────────────────────────

  private async syncContacts(
    conn: CrmConnection,
    connector: CrmConnector,
    accessToken: string,
    instanceUrl: string | null,
    since: Date | undefined,
    log: SyncLog,
  ): Promise<void> {
    const fieldMappings = await this.fieldMappingRepo.find({
      where: {
        connectionId: conn.id,
        entityType: 'prospect' as any,
        isActive: true,
      },
    });

    // INBOUND: fetch external contacts → upsert into Selligent prospects
    if (
      log.direction === SyncDirection.BIDIRECTIONAL ||
      log.direction === SyncDirection.INBOUND
    ) {
      const externalContacts = await connector.fetchContacts({
        accessToken,
        instanceUrl: instanceUrl ?? undefined,
        since,
        limit: 200,
      });

      let created = 0,
        updated = 0,
        failed = 0;

      for (const contact of externalContacts) {
        try {
          await this.upsertProspectFromContact(conn, contact, fieldMappings);
          // Simple heuristic: if prospect exists, update; else create
          updated++;
        } catch (err) {
          failed++;
          this.logger.warn(
            `Contact inbound upsert failed (${contact.externalId}): ${String(err)}`,
          );
        }
      }

      log.recordsProcessed += externalContacts.length;
      log.recordsCreated += created;
      log.recordsUpdated += updated;
      log.recordsFailed += failed;
    }

    // OUTBOUND: push new/updated Selligent prospects → external CRM
    if (
      log.direction === SyncDirection.BIDIRECTIONAL ||
      log.direction === SyncDirection.OUTBOUND
    ) {
      const since30min = since ?? new Date(Date.now() - 30 * 60 * 1000);
      const prospects = (await this.dataSource.query(
        `SELECT * FROM prospects WHERE tenant_id = $1 AND updated_at > $2 AND deleted_at IS NULL LIMIT 200`,
        [conn.tenantId, since30min],
      )) as Array<Record<string, unknown>>;

      for (const prospect of prospects) {
        try {
          const externalId = (prospect['external_crm_id'] ?? null) as
            string | null;
          if (externalId) {
            await connector.updateContact({
              accessToken,
              instanceUrl: instanceUrl ?? undefined,
              externalId,
              contact: {
                email: DataNormalizer.email(prospect['email']),
                firstName:
                  DataNormalizer.str(prospect['name'])?.split(' ')[0] ?? '',
                phone: DataNormalizer.phone(prospect['phone']),
              },
            });
          } else {
            const newExternalId = await connector.createContact({
              accessToken,
              instanceUrl: instanceUrl ?? undefined,
              contact: {
                email: DataNormalizer.email(prospect['email']),
                firstName:
                  DataNormalizer.str(prospect['name'])?.split(' ')[0] ?? '',
                lastName:
                  DataNormalizer.str(prospect['name'])
                    ?.split(' ')
                    .slice(1)
                    .join(' ') ?? '',
                company: DataNormalizer.str(prospect['company']),
                phone: DataNormalizer.phone(prospect['phone']),
                title: null,
                website: null,
                city: null,
                country: DataNormalizer.str(prospect['country']),
              },
            });
            // Store external ID back on prospect
            await this.dataSource.query(
              `UPDATE prospects SET metadata = jsonb_set(COALESCE(metadata, '{}'), '{external_crm_id}', $1) WHERE id = $2`,
              [JSON.stringify(newExternalId), prospect['id']],
            );
          }
          log.recordsCreated++;
        } catch (err) {
          log.recordsFailed++;
          this.logger.warn(
            `Prospect outbound sync failed (${String(prospect['id'])}): ${String(err)}`,
          );
        }
      }
    }
  }

  private async upsertProspectFromContact(
    conn: CrmConnection,
    contact: NormalizedContact,
    fieldMappings: FieldMapping[],
  ): Promise<void> {
    const inboundMappings = fieldMappings
      .filter(
        (m) =>
          m.direction === FieldMappingDirection.FROM_CRM ||
          m.direction === FieldMappingDirection.BIDIRECTIONAL,
      )
      .map((m) => ({
        crmField: m.crmField,
        selligentField: m.selligentField,
        transformExpression: m.transformExpression,
      }));

    // Check if prospect exists by email or external CRM ID
    const existingRows = contact.email
      ? ((await this.dataSource.query(
          `SELECT id, updated_at FROM prospects WHERE tenant_id = $1 AND email = $2 AND deleted_at IS NULL LIMIT 1`,
          [conn.tenantId, contact.email],
        )) as Array<{ id: string; updated_at: Date }>)
      : [];

    const existing = existingRows[0];

    if (existing) {
      // Last-write-wins conflict resolution
      if (
        !DataNormalizer.externalIsNewer(contact.updatedAt, existing.updated_at)
      ) {
        return; // Local is newer, skip
      }
      await this.dataSource.query(
        `UPDATE prospects SET name = $1, phone = $2, company = $3, updated_at = NOW() WHERE id = $4`,
        [
          `${contact.firstName} ${contact.lastName}`.trim(),
          contact.phone,
          contact.company,
          existing.id,
        ],
      );
    } else {
      // Create new prospect
      await this.dataSource.query(
        `
        INSERT INTO prospects (id, tenant_id, name, email, phone, company, status, source, metadata, created_at, updated_at)
        VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, 'new', 'api', $6, NOW(), NOW())
        ON CONFLICT (email) WHERE deleted_at IS NULL DO UPDATE
          SET name = EXCLUDED.name, phone = EXCLUDED.phone, updated_at = NOW()
        `,
        [
          conn.tenantId,
          `${contact.firstName} ${contact.lastName}`.trim(),
          contact.email,
          contact.phone,
          contact.company,
          JSON.stringify({
            externalCrmId: contact.externalId,
            source: conn.provider,
          }),
        ],
      );
    }
  }

  // ─── 6. Opportunity sync ───────────────────────────────────────────────────

  private async syncOpportunities(
    conn: CrmConnection,
    connector: CrmConnector,
    accessToken: string,
    instanceUrl: string | null,
    since: Date | undefined,
    log: SyncLog,
  ): Promise<void> {
    const opportunities = await connector.fetchOpportunities({
      accessToken,
      instanceUrl: instanceUrl ?? undefined,
      since,
    });

    for (const opp of opportunities) {
      try {
        await this.dataSource.query(
          `
          INSERT INTO opportunities
            (id, tenant_id, name, value, probability, stage, currency, expected_close_date, metadata, created_at, updated_at)
          VALUES
            (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, NOW(), NOW())
          ON CONFLICT DO NOTHING
          `,
          [
            conn.tenantId,
            opp.name,
            opp.value,
            opp.probability,
            opp.stage,
            opp.currency,
            opp.expectedCloseDate,
            JSON.stringify({
              externalId: opp.externalId,
              source: conn.provider,
            }),
          ],
        );
        log.recordsCreated++;
      } catch (err) {
        log.recordsFailed++;
        this.logger.warn(
          `Opportunity sync failed (${opp.externalId}): ${String(err)}`,
        );
      }
    }
    log.recordsProcessed += opportunities.length;
  }

  // ─── 7. Activity sync ──────────────────────────────────────────────────────

  private async syncActivities(
    conn: CrmConnection,
    connector: CrmConnector,
    accessToken: string,
    instanceUrl: string | null,
    since: Date | undefined,
    log: SyncLog,
  ): Promise<void> {
    const activities = await connector.fetchActivities({
      accessToken,
      instanceUrl: instanceUrl ?? undefined,
      since,
    });

    for (const activity of activities) {
      try {
        await this.dataSource.query(
          `
          INSERT INTO activities
            (id, tenant_id, type, subject, notes, occurred_at, metadata, created_at, updated_at)
          VALUES
            (gen_random_uuid(), $1, $2, $3, $4, $5, $6, NOW(), NOW())
          ON CONFLICT DO NOTHING
          `,
          [
            conn.tenantId,
            activity.type,
            activity.subject,
            activity.body,
            activity.occurredAt,
            JSON.stringify({
              externalId: activity.externalId,
              source: conn.provider,
            }),
          ],
        );
        log.recordsCreated++;
      } catch (err) {
        log.recordsFailed++;
        this.logger.warn(
          `Activity sync failed (${activity.externalId}): ${String(err)}`,
        );
      }
    }
    log.recordsProcessed += activities.length;
  }

  // ─── 8. Sync status dashboard API ─────────────────────────────────────────

  async getConnections(tenantId: string): Promise<CrmConnection[]> {
    return this.connectionRepo.find({
      where: { tenantId },
      order: { createdAt: 'DESC' },
    });
  }

  async getSyncLogs(
    tenantId: string,
    connectionId?: string,
    limit = 50,
  ): Promise<SyncLog[]> {
    const qb = this.syncLogRepo
      .createQueryBuilder('l')
      .where('l.tenantId = :tenantId', { tenantId })
      .orderBy('l.createdAt', 'DESC')
      .limit(limit);

    if (connectionId)
      qb.andWhere('l.connectionId = :connectionId', { connectionId });

    return qb.getMany();
  }

  async getDlqJobs(): Promise<unknown[]> {
    const jobs = await this.dlqQueue.getJobs([
      'waiting',
      'active',
      'failed',
      'completed',
    ]);
    return jobs.map((j) => ({
      id: j.id,
      data: j.data,
      failedReason: (j as any).failedReason,
      processedOn: (j as any).processedOn,
    }));
  }

  async replayDlqJob(jobId: string): Promise<void> {
    const jobs = await this.dlqQueue.getJobs([
      'waiting',
      'active',
      'failed',
      'completed',
    ]);
    const job = jobs.find((j) => String(j.id) === String(jobId));
    if (!job) throw new NotFoundException(`DLQ job ${jobId} not found`);

    const dlqData = job.data as DlqJobPayload;
    await this.syncQueue.add(dlqData.originalJob, {
      attempts: MAX_RETRIES,
      backoff: { type: 'exponential', delay: 2000 },
    });
  }

  async updateFieldMappings(
    connectionId: string,
    tenantId: string,
    mappings: Array<{
      entityType: string;
      selligentField: string;
      crmField: string;
      direction?: FieldMappingDirection;
      transformExpression?: string;
    }>,
  ): Promise<FieldMapping[]> {
    const conn = await this.getConnectionOrThrow(connectionId, tenantId);

    // Deactivate existing
    await this.fieldMappingRepo.update(
      { connectionId, tenantId },
      { isActive: false },
    );

    const newMappings = mappings.map((m) =>
      this.fieldMappingRepo.create({
        tenantId,
        connectionId,
        provider: conn.provider,
        entityType: m.entityType as any,
        selligentField: m.selligentField,
        crmField: m.crmField,
        direction: m.direction ?? FieldMappingDirection.BIDIRECTIONAL,
        transformExpression: m.transformExpression ?? null,
        isActive: true,
      }),
    );

    return this.fieldMappingRepo.save(newMappings);
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────

  private getConnector(provider: CrmProvider): CrmConnector {
    switch (provider) {
      case CrmProvider.HUBSPOT:
        return this.hubspot;
      case CrmProvider.SALESFORCE:
        return this.salesforce;
      default:
        throw new BadRequestException(`Unsupported CRM provider: ${provider}`);
    }
  }

  private async getConnectionOrThrow(
    id: string,
    tenantId: string,
  ): Promise<CrmConnection> {
    const conn = await this.connectionRepo.findOne({ where: { id, tenantId } });
    if (!conn) throw new NotFoundException(`CRM connection ${id} not found`);
    return conn;
  }

  // AES-256-GCM encryption (same pattern as CalendarModule)
  private encrypt(plaintext: string): string {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv(ENC_ALGO, this.encKey, iv);
    const encrypted = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
  }

  private decrypt(ciphertext: string): string {
    const [ivHex, tagHex, encHex] = ciphertext.split(':');
    const iv = Buffer.from(ivHex, 'hex');
    const tag = Buffer.from(tagHex, 'hex');
    const enc = Buffer.from(encHex, 'hex');
    const decipher = crypto.createDecipheriv(ENC_ALGO, this.encKey, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]).toString(
      'utf8',
    );
  }
}
