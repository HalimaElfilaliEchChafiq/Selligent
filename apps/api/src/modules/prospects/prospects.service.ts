/**
 * ProspectsService — prospect management business logic.
 *
 * Responsibilities:
 *  - findAll:              Paginated, filterable prospect list (tenant-scoped)
 *  - findById:             Single prospect lookup (tenant-scoped)
 *  - findByIdWithTimeline: Prospect + chronological history across all entities
 *  - create:               Create prospect with auto language detection + AI score
 *  - update:               Partial update with AI score recalculation
 *  - softDelete:           Soft delete via TypeORM (sets deletedAt)
 *  - addNote:              Add a note to a prospect
 *  - assign:               Assign prospect to a commercial user
 *  - findDuplicates:       3-tier deduplication (email → phone → fuzzy name+company)
 *  - merge:                Merge duplicate prospect into target
 *  - anonymize:            GDPR "right to be forgotten" — hash PII, preserve stats
 *
 * Security:
 *  - All queries are tenant-scoped — prospects never cross tenant boundaries
 *  - Audit logs written for all state-changing operations
 */
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import * as crypto from 'crypto';

import {
  Prospect,
  ProspectMetadata,
  ProspectSource,
} from './entities/prospect.entity';
import { ProspectNote } from './entities/prospect-note.entity';
import { Conversation } from '../conversations/entities/conversation.entity';
import { Quote } from '../quotes/entities/quote.entity';
import { Appointment } from '../calendar/entities/appointment.entity';
import { Activity } from '../crm/entities/activity.entity';
import { AuditLog } from '../../common/entities/audit-log.entity';
import { EventBusService } from '../../events/event-bus.service';
import { EventTypes } from '../../events/event-types';
import { paginated } from '../../common/dto/api-response.dto';

import { CreateProspectDto } from './dto/create-prospect.dto';
import { UpdateProspectDto } from './dto/update-prospect.dto';
import { ListProspectsQueryDto } from './dto/list-prospects-query.dto';
import { CreateNoteDto } from './dto/create-note.dto';
import { AiScoreService, BantData } from './ai-score.service';

// ── Country → language mapping for auto-detection ────────────────────────────
const COUNTRY_LANGUAGE_MAP: Record<string, string> = {
  morocco: 'fr',
  france: 'fr',
  belgium: 'fr',
  tunisia: 'fr',
  algeria: 'fr',
  senegal: 'fr',
  'ivory coast': 'fr',
  canada: 'fr',
  switzerland: 'fr',
  spain: 'es',
  mexico: 'es',
  argentina: 'es',
  colombia: 'es',
  chile: 'es',
  peru: 'es',
  germany: 'de',
  austria: 'de',
  portugal: 'pt',
  brazil: 'pt',
  italy: 'it',
  netherlands: 'nl',
  japan: 'ja',
  china: 'zh',
  'south korea': 'ko',
  'saudi arabia': 'ar',
  egypt: 'ar',
  uae: 'ar',
  'united arab emirates': 'ar',
  turkey: 'tr',
  russia: 'ru',
  poland: 'pl',
  sweden: 'sv',
  norway: 'no',
  denmark: 'da',
  finland: 'fi',
  india: 'en',
  'united states': 'en',
  'united kingdom': 'en',
  australia: 'en',
  ireland: 'en',
  'new zealand': 'en',
  singapore: 'en',
  'south africa': 'en',
  nigeria: 'en',
  ghana: 'en',
  kenya: 'en',
};

/** Minimum trigram similarity threshold for fuzzy name+company matching. */
const FUZZY_MATCH_THRESHOLD = 0.4;

/** Raw row returned by the pg_trgm fuzzy duplicate query. */
interface FuzzyRawRow {
  p_id: string;
  p_name: string;
  p_email: string | null;
  p_phone: string | null;
  p_company: string | null;
  name_sim: string;
  company_sim: string;
}

/** SHA-256 hash for GDPR anonymization. */
function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

/** Timeline event shape returned by findByIdWithTimeline. */
export interface TimelineEvent {
  type: 'conversation' | 'quote' | 'appointment' | 'note' | 'activity';
  id: string;
  date: Date;
  title: string;
  description?: string | null;
  metadata?: Record<string, unknown>;
}

/** Duplicate match result. */
export interface DuplicateMatch {
  prospectId: string;
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  matchType: 'email' | 'phone' | 'fuzzy_name_company';
  confidence: number;
}

@Injectable()
export class ProspectsService {
  private readonly logger = new Logger(ProspectsService.name);

  constructor(
    @InjectRepository(Prospect)
    private readonly prospectRepo: Repository<Prospect>,
    @InjectRepository(ProspectNote)
    private readonly noteRepo: Repository<ProspectNote>,
    @InjectRepository(Conversation)
    private readonly conversationRepo: Repository<Conversation>,
    @InjectRepository(Quote)
    private readonly quoteRepo: Repository<Quote>,
    @InjectRepository(Appointment)
    private readonly appointmentRepo: Repository<Appointment>,
    @InjectRepository(Activity)
    private readonly activityRepo: Repository<Activity>,
    @InjectRepository(AuditLog)
    private readonly auditLogRepo: Repository<AuditLog>,
    private readonly aiScoreService: AiScoreService,
    private readonly eventBus: EventBusService,
  ) {}

  // ─────────────────────────────────────────────────────────────────────────────
  // Queries
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Return a paginated, filtered list of prospects scoped to the given tenant.
   *
   * Filters: search (name/email/company), status, source, assignedToId,
   * aiScoreMin/Max. Sort by whitelisted fields.
   */
  async findAll(
    tenantId: string,
    query: ListProspectsQueryDto,
  ): Promise<ReturnType<typeof paginated<Prospect>>> {
    const {
      page = 1,
      pageSize = 20,
      search,
      status,
      source,
      assignedToId,
      aiScoreMin,
      aiScoreMax,
      sortBy = 'createdAt',
      sortOrder = 'DESC',
    } = query;

    const qb = this.prospectRepo
      .createQueryBuilder('p')
      .where('p.tenant_id = :tenantId', { tenantId })
      .andWhere('p.deleted_at IS NULL');

    // ── Search across name, email, company ──────────────────────────────────
    if (search) {
      const term = `%${search.toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(p.name) LIKE :term OR LOWER(p.email) LIKE :term OR LOWER(p.company) LIKE :term)',
        { term },
      );
    }

    // ── Enum filters ────────────────────────────────────────────────────────
    if (status) {
      qb.andWhere('p.status = :status', { status });
    }
    if (source) {
      qb.andWhere('p.source = :source', { source });
    }
    if (assignedToId) {
      qb.andWhere('p.assigned_to_id = :assignedToId', { assignedToId });
    }

    // ── AI score range filter ───────────────────────────────────────────────
    if (aiScoreMin !== undefined) {
      qb.andWhere('p.ai_score >= :aiScoreMin', { aiScoreMin });
    }
    if (aiScoreMax !== undefined) {
      qb.andWhere('p.ai_score <= :aiScoreMax', { aiScoreMax });
    }

    // ── Sorting (whitelisted columns to prevent SQL injection) ──────────────
    const allowedSortFields: Record<string, string> = {
      createdAt: 'p.created_at',
      updatedAt: 'p.updated_at',
      name: 'p.name',
      email: 'p.email',
      company: 'p.company',
      status: 'p.status',
      source: 'p.source',
      aiScore: 'p.ai_score',
      lastContactedAt: 'p.last_contacted_at',
    };
    const orderColumn = allowedSortFields[sortBy] ?? 'p.created_at';
    qb.orderBy(orderColumn, sortOrder as 'ASC' | 'DESC');

    // ── Pagination ──────────────────────────────────────────────────────────
    const offset = (page - 1) * pageSize;
    qb.skip(offset).take(pageSize);

    const [items, total] = await qb.getManyAndCount();

    return paginated(items, total, page, pageSize);
  }

  /**
   * Find a single prospect by ID, scoped to the tenant.
   * Throws NotFoundException if not found.
   */
  async findById(id: string, tenantId: string): Promise<Prospect> {
    const prospect = await this.prospectRepo.findOne({
      where: { id, tenantId },
    });

    if (!prospect) {
      throw new NotFoundException({
        message: 'Prospect not found',
        error: 'PROSPECT_NOT_FOUND',
      });
    }

    return prospect;
  }

  /**
   * Load a prospect with its full history timeline.
   * Aggregates conversations, quotes, appointments, notes, and activities
   * into a single chronologically sorted array.
   */
  async findByIdWithTimeline(
    id: string,
    tenantId: string,
  ): Promise<{ prospect: Prospect; timeline: TimelineEvent[] }> {
    const prospect = await this.findById(id, tenantId);

    // ── Load all related entities in parallel ───────────────────────────────
    const [conversations, quotes, appointments, notes, activities] =
      await Promise.all([
        this.conversationRepo.find({
          where: { prospectId: id, tenantId },
          order: { createdAt: 'DESC' },
        }),
        this.quoteRepo.find({
          where: { prospectId: id, tenantId },
          order: { createdAt: 'DESC' },
        }),
        this.appointmentRepo.find({
          where: { prospectId: id, tenantId },
          order: { startTime: 'DESC' },
        }),
        this.noteRepo.find({
          where: { prospectId: id },
          order: { createdAt: 'DESC' },
        }),
        this.activityRepo.find({
          where: { prospectId: id, tenantId },
          order: { occurredAt: 'DESC' },
        }),
      ]);

    // ── Map to unified timeline events ──────────────────────────────────────
    const timeline: TimelineEvent[] = [];

    for (const c of conversations) {
      timeline.push({
        type: 'conversation',
        id: c.id,
        date: c.createdAt,
        title: c.subject ?? `${c.channel} conversation`,
        description: c.summary,
        metadata: {
          channel: c.channel,
          status: c.status,
          aiHandled: c.aiHandled,
        },
      });
    }

    for (const q of quotes) {
      timeline.push({
        type: 'quote',
        id: q.id,
        date: q.createdAt,
        title: q.title,
        description: `${q.quoteNumber} — ${q.currency} ${q.totalAmount}`,
        metadata: {
          status: q.status,
          totalAmount: q.totalAmount,
          currency: q.currency,
        },
      });
    }

    for (const a of appointments) {
      timeline.push({
        type: 'appointment',
        id: a.id,
        date: a.startTime,
        title: a.title,
        description: a.description,
        metadata: { status: a.status, type: a.type, location: a.location },
      });
    }

    for (const n of notes) {
      timeline.push({
        type: 'note',
        id: n.id,
        date: n.createdAt,
        title: 'Note',
        description: n.content,
        metadata: { createdById: n.createdById },
      });
    }

    for (const act of activities) {
      timeline.push({
        type: 'activity',
        id: act.id,
        date: act.occurredAt,
        title: act.title,
        description: act.description,
        metadata: {
          type: act.type,
          outcome: act.outcome,
          durationMinutes: act.durationMinutes,
        },
      });
    }

    // ── Sort chronologically (newest first) ─────────────────────────────────
    timeline.sort((a, b) => b.date.getTime() - a.date.getTime());

    return { prospect, timeline };
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Mutations
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Create a new prospect.
   * Auto-detects language from country and calculates initial AI score.
   */
  async create(
    tenantId: string,
    dto: CreateProspectDto,
    userId: string,
  ): Promise<{ prospect: Prospect; duplicates: DuplicateMatch[] }> {
    // ── Auto-detect language ────────────────────────────────────────────────
    const language = dto.country
      ? (COUNTRY_LANGUAGE_MAP[dto.country.toLowerCase()] ?? 'en')
      : 'en';

    // ── Build BANT metadata ─────────────────────────────────────────────────
    const bant: BantData = {
      budget: dto.budgetConfirmed ?? false,
      authority: dto.isDecisionMaker ?? false,
      need: dto.hasExpressedNeed ?? false,
      timeline: dto.timelineWithin3Months ?? false,
    };

    const metadata: ProspectMetadata = {
      ...(dto.metadata ?? {}),
      bant,
    };

    // ── Calculate initial AI score ──────────────────────────────────────────
    const aiScore = this.aiScoreService.calculate(bant, 0, null);

    // ── Create entity ───────────────────────────────────────────────────────
    const prospect = this.prospectRepo.create({
      tenantId,
      name: dto.name,
      email: dto.email?.toLowerCase().trim() ?? null,
      phone: dto.phone?.trim() ?? null,
      company: dto.company ?? null,
      country: dto.country ?? null,
      city: dto.city ?? null,
      language,
      source: dto.source ?? ProspectSource.MANUAL,
      jobTitle: dto.jobTitle ?? null,
      industry: dto.industry ?? null,
      companySize: dto.companySize ?? null,
      annualRevenue: dto.annualRevenue ?? null,
      linkedinUrl: dto.linkedinUrl ?? null,
      website: dto.website ?? null,
      aiScore,
      metadata,
    });

    const saved = await this.prospectRepo.save(prospect);

    // ── Check for duplicates (non-blocking — returned in response) ──────────
    const duplicates = await this.findDuplicates(tenantId, saved);

    // ── Audit log ───────────────────────────────────────────────────────────
    await this.writeAuditLog({
      tenantId,
      userId,
      action: 'prospect.create',
      resourceType: 'prospect',
      resourceId: saved.id,
      newValues: {
        name: saved.name,
        email: saved.email,
        source: saved.source,
        aiScore,
      },
    });

    // ── Emit event ──────────────────────────────────────────────────────────
    this.eventBus.publish({
      type: EventTypes.PROSPECT.CREATED,
      occurredAt: new Date().toISOString(),
      tenantId,
      payload: { prospectId: saved.id, source: saved.source },
    });

    this.logger.log(
      `Prospect ${saved.id} created (tenant ${tenantId}, score: ${aiScore})`,
    );

    return { prospect: saved, duplicates };
  }

  /**
   * Partial update of a prospect.
   * Recalculates AI score if BANT fields change.
   */
  async update(
    id: string,
    tenantId: string,
    dto: UpdateProspectDto,
    userId: string,
  ): Promise<Prospect> {
    const prospect = await this.findById(id, tenantId);
    const oldValues: Record<string, unknown> = {};

    // ── Build change set ────────────────────────────────────────────────────
    const changes: Partial<Prospect> = {};

    const simpleFields = [
      'name',
      'email',
      'phone',
      'company',
      'country',
      'city',
      'source',
      'status',
      'jobTitle',
      'industry',
      'companySize',
      'annualRevenue',
      'linkedinUrl',
      'website',
      'language',
    ] as const;

    for (const field of simpleFields) {
      if (dto[field] !== undefined) {
        oldValues[field] = prospect[field];
        (changes as Record<string, unknown>)[field] =
          field === 'email' && typeof dto[field] === 'string'
            ? dto[field].toLowerCase().trim()
            : dto[field];
      }
    }

    // ── Update BANT in metadata ─────────────────────────────────────────────
    let bantChanged = false;
    const currentMetadata = (prospect.metadata ?? {}) as ProspectMetadata & {
      bant?: BantData;
    };
    const currentBant: BantData = currentMetadata.bant ?? {};
    const newBant = { ...currentBant };

    if (
      dto.budgetConfirmed !== undefined &&
      dto.budgetConfirmed !== currentBant.budget
    ) {
      newBant.budget = dto.budgetConfirmed;
      bantChanged = true;
    }
    if (
      dto.isDecisionMaker !== undefined &&
      dto.isDecisionMaker !== currentBant.authority
    ) {
      newBant.authority = dto.isDecisionMaker;
      bantChanged = true;
    }
    if (
      dto.hasExpressedNeed !== undefined &&
      dto.hasExpressedNeed !== currentBant.need
    ) {
      newBant.need = dto.hasExpressedNeed;
      bantChanged = true;
    }
    if (
      dto.timelineWithin3Months !== undefined &&
      dto.timelineWithin3Months !== currentBant.timeline
    ) {
      newBant.timeline = dto.timelineWithin3Months;
      bantChanged = true;
    }

    // ── Merge metadata ──────────────────────────────────────────────────────
    if (bantChanged || dto.metadata) {
      const mergedMetadata = {
        ...currentMetadata,
        ...(dto.metadata ?? {}),
        bant: newBant,
      };
      changes.metadata = mergedMetadata;
    }

    // ── Apply changes ───────────────────────────────────────────────────────
    if (Object.keys(changes).length > 0) {
      await this.prospectRepo.update(
        { id, tenantId },
        changes as QueryDeepPartialEntity<Prospect>,
      );
    }

    // ── Recalculate AI score if BANT changed ────────────────────────────────
    if (bantChanged) {
      await this.aiScoreService.recalculateForProspect(tenantId, id);
    }

    // ── Audit log ───────────────────────────────────────────────────────────
    await this.writeAuditLog({
      tenantId,
      userId,
      action: 'prospect.update',
      resourceType: 'prospect',
      resourceId: id,
      oldValues,
      newValues: changes,
    });

    // ── Emit event ──────────────────────────────────────────────────────────
    this.eventBus.publish({
      type: EventTypes.PROSPECT.UPDATED,
      occurredAt: new Date().toISOString(),
      tenantId,
      payload: { prospectId: id, changedFields: Object.keys(changes) },
    });

    return this.findById(id, tenantId);
  }

  /**
   * Soft delete a prospect (sets deletedAt timestamp).
   */
  async softDelete(
    id: string,
    tenantId: string,
    userId: string,
  ): Promise<void> {
    const prospect = await this.findById(id, tenantId);

    await this.prospectRepo.softDelete({ id, tenantId });

    await this.writeAuditLog({
      tenantId,
      userId,
      action: 'prospect.delete',
      resourceType: 'prospect',
      resourceId: id,
      oldValues: { name: prospect.name, email: prospect.email },
    });

    this.eventBus.publish({
      type: EventTypes.PROSPECT.DELETED,
      occurredAt: new Date().toISOString(),
      tenantId,
      payload: { prospectId: id },
    });

    this.logger.log(`Prospect ${id} soft-deleted (tenant ${tenantId})`);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Notes
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Add a note to a prospect.
   * Triggers AI score recalculation (new interaction).
   */
  async addNote(
    tenantId: string,
    prospectId: string,
    dto: CreateNoteDto,
    userId: string,
  ): Promise<ProspectNote> {
    // Verify prospect exists and belongs to tenant
    await this.findById(prospectId, tenantId);

    const note = this.noteRepo.create({
      prospectId,
      content: dto.content,
      createdById: userId,
      tenantId,
    });

    const saved = await this.noteRepo.save(note);

    // Recalculate AI score (new interaction)
    await this.aiScoreService.recalculateForProspect(tenantId, prospectId);

    // Update lastContactedAt
    await this.prospectRepo.update(
      { id: prospectId, tenantId },
      { lastContactedAt: new Date() },
    );

    await this.writeAuditLog({
      tenantId,
      userId,
      action: 'prospect.note.add',
      resourceType: 'prospect_note',
      resourceId: saved.id,
      newValues: { prospectId, contentLength: dto.content.length },
    });

    this.eventBus.publish({
      type: EventTypes.PROSPECT.NOTE_ADDED,
      occurredAt: new Date().toISOString(),
      tenantId,
      payload: { prospectId, noteId: saved.id },
    });

    return saved;
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Assignment
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Assign a prospect to a commercial user.
   */
  async assign(
    id: string,
    tenantId: string,
    assignedToId: string,
    userId: string,
  ): Promise<Prospect> {
    const prospect = await this.findById(id, tenantId);
    const oldAssignedToId = prospect.assignedToId;

    await this.prospectRepo.update({ id, tenantId }, { assignedToId });

    await this.writeAuditLog({
      tenantId,
      userId,
      action: 'prospect.assign',
      resourceType: 'prospect',
      resourceId: id,
      oldValues: { assignedToId: oldAssignedToId },
      newValues: { assignedToId },
    });

    this.eventBus.publish({
      type: EventTypes.PROSPECT.ASSIGNED,
      occurredAt: new Date().toISOString(),
      tenantId,
      payload: {
        prospectId: id,
        assignedToId,
        previousAssignedToId: oldAssignedToId,
      },
    });

    this.logger.log(`Prospect ${id} assigned to user ${assignedToId}`);

    return this.findById(id, tenantId);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Deduplication
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Find potential duplicate prospects using 3-tier matching:
   *  1. Exact email match (confidence: 1.0)
   *  2. Exact phone match (confidence: 0.9)
   *  3. Fuzzy name + company match via trigram similarity (confidence: similarity score)
   */
  async findDuplicates(
    tenantId: string,
    prospect: Prospect,
  ): Promise<DuplicateMatch[]> {
    const duplicates: DuplicateMatch[] = [];

    // ── 1. Primary: exact email match ──────────────────────────────────────
    if (prospect.email) {
      const emailMatches = await this.prospectRepo.find({
        where: { tenantId, email: prospect.email },
        select: ['id', 'name', 'email', 'phone', 'company'],
      });

      for (const match of emailMatches) {
        if (match.id !== prospect.id) {
          duplicates.push({
            prospectId: match.id,
            name: match.name,
            email: match.email,
            phone: match.phone,
            company: match.company,
            matchType: 'email',
            confidence: 1.0,
          });
        }
      }
    }

    // ── 2. Secondary: exact phone match ────────────────────────────────────
    if (prospect.phone) {
      const phoneMatches = await this.prospectRepo.find({
        where: { tenantId, phone: prospect.phone },
        select: ['id', 'name', 'email', 'phone', 'company'],
      });

      for (const match of phoneMatches) {
        if (
          match.id !== prospect.id &&
          !duplicates.some((d) => d.prospectId === match.id)
        ) {
          duplicates.push({
            prospectId: match.id,
            name: match.name,
            email: match.email,
            phone: match.phone,
            company: match.company,
            matchType: 'phone',
            confidence: 0.9,
          });
        }
      }
    }

    // ── 3. Tertiary: fuzzy name + company (trigram similarity) ──────────────
    if (prospect.name && prospect.company) {
      try {
        const fuzzyMatches = await this.prospectRepo
          .createQueryBuilder('p')
          .select(['p.id', 'p.name', 'p.email', 'p.phone', 'p.company'])
          .addSelect(
            `similarity(LOWER(p.name), LOWER(:prospectName))`,
            'name_sim',
          )
          .addSelect(
            `similarity(LOWER(p.company), LOWER(:prospectCompany))`,
            'company_sim',
          )
          .where('p.tenant_id = :tenantId', { tenantId })
          .andWhere('p.id != :prospectId', { prospectId: prospect.id })
          .andWhere('p.deleted_at IS NULL')
          .andWhere(
            `similarity(LOWER(p.name), LOWER(:prospectName)) > :threshold`,
            {
              prospectName: prospect.name,
              threshold: FUZZY_MATCH_THRESHOLD,
            },
          )
          .andWhere(
            `similarity(LOWER(p.company), LOWER(:prospectCompany)) > :threshold2`,
            {
              prospectCompany: prospect.company,
              threshold2: FUZZY_MATCH_THRESHOLD,
            },
          )
          .setParameter('prospectName', prospect.name)
          .setParameter('prospectCompany', prospect.company)
          .orderBy('name_sim', 'DESC')
          .limit(10)
          .getRawMany();

        for (const raw of fuzzyMatches as FuzzyRawRow[]) {
          const matchId = raw.p_id;
          if (!duplicates.some((d) => d.prospectId === matchId)) {
            const nameSim = parseFloat(raw.name_sim) || 0;
            const companySim = parseFloat(raw.company_sim) || 0;
            const avgConfidence =
              Math.round(((nameSim + companySim) / 2) * 100) / 100;

            duplicates.push({
              prospectId: matchId,
              name: raw.p_name,
              email: raw.p_email,
              phone: raw.p_phone,
              company: raw.p_company,
              matchType: 'fuzzy_name_company',
              confidence: avgConfidence,
            });
          }
        }
      } catch {
        // pg_trgm extension not available — skip fuzzy matching
        this.logger.warn(
          'pg_trgm extension not available — skipping fuzzy deduplication. ' +
            'Run: CREATE EXTENSION IF NOT EXISTS pg_trgm;',
        );
      }
    }

    return duplicates;
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Merge
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Merge a source (duplicate) prospect into a target (surviving) prospect.
   *
   * Steps:
   *  1. Reassign all conversations, quotes, appointments, notes, activities
   *  2. Merge metadata (target takes precedence for conflicting keys)
   *  3. Fill empty fields on target from source
   *  4. Soft-delete the source prospect
   */
  async merge(
    targetId: string,
    sourceId: string,
    tenantId: string,
    userId: string,
  ): Promise<Prospect> {
    if (targetId === sourceId) {
      throw new BadRequestException({
        message: 'Cannot merge a prospect with itself',
        error: 'SELF_MERGE',
      });
    }

    const [target, source] = await Promise.all([
      this.findById(targetId, tenantId),
      this.findById(sourceId, tenantId),
    ]);

    // ── 1. Reassign all relationships ───────────────────────────────────────
    await Promise.all([
      this.conversationRepo.update(
        { prospectId: sourceId, tenantId },
        { prospectId: targetId },
      ),
      this.quoteRepo.update(
        { prospectId: sourceId, tenantId },
        { prospectId: targetId },
      ),
      this.appointmentRepo.update(
        { prospectId: sourceId, tenantId },
        { prospectId: targetId },
      ),
      this.noteRepo.update({ prospectId: sourceId }, { prospectId: targetId }),
      this.activityRepo.update(
        { prospectId: sourceId, tenantId },
        { prospectId: targetId },
      ),
    ]);

    // ── 2. Fill empty fields on target from source ──────────────────────────
    const fillableFields = [
      'email',
      'phone',
      'company',
      'country',
      'city',
      'language',
      'jobTitle',
      'industry',
      'companySize',
      'annualRevenue',
      'linkedinUrl',
      'website',
    ] as const;

    const updates: Partial<Prospect> = {};
    for (const field of fillableFields) {
      if (
        (target[field] === null || target[field] === undefined) &&
        source[field] !== null &&
        source[field] !== undefined
      ) {
        (updates as Record<string, unknown>)[field] = source[field];
      }
    }

    // ── 3. Merge metadata ───────────────────────────────────────────────────
    const mergedMetadata = {
      ...(source.metadata ?? {}),
      ...(target.metadata ?? {}),
      mergedFrom: sourceId,
      mergedAt: new Date().toISOString(),
    };
    updates.metadata = mergedMetadata;

    if (Object.keys(updates).length > 0) {
      await this.prospectRepo.update(
        { id: targetId, tenantId },
        updates as QueryDeepPartialEntity<Prospect>,
      );
    }

    // ── 4. Soft-delete source ───────────────────────────────────────────────
    await this.prospectRepo.softDelete({ id: sourceId, tenantId });

    // ── Recalculate AI score (new interactions from merge) ──────────────────
    await this.aiScoreService.recalculateForProspect(tenantId, targetId);

    // ── Audit log ───────────────────────────────────────────────────────────
    await this.writeAuditLog({
      tenantId,
      userId,
      action: 'prospect.merge',
      resourceType: 'prospect',
      resourceId: targetId,
      oldValues: {
        sourceProspect: {
          id: sourceId,
          name: source.name,
          email: source.email,
        },
      },
      newValues: { mergedInto: targetId },
    });

    this.eventBus.publish({
      type: EventTypes.PROSPECT.MERGED,
      occurredAt: new Date().toISOString(),
      tenantId,
      payload: { targetId, sourceId },
    });

    this.logger.log(
      `Prospect ${sourceId} merged into ${targetId} (tenant ${tenantId})`,
    );

    return this.findById(targetId, tenantId);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // GDPR Anonymization
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Anonymize a prospect's PII for GDPR "right to be forgotten".
   *
   * Hashes name, email, and phone with SHA-256.
   * Preserves aiScore, status, source, and tags for aggregate statistics.
   * Sets anonymizedAt timestamp in metadata.
   */
  async anonymize(
    id: string,
    tenantId: string,
    userId: string,
  ): Promise<Prospect> {
    const prospect = await this.findById(id, tenantId);

    const anonymizedData: Partial<Prospect> = {
      name: sha256(prospect.name),
      email: prospect.email ? sha256(prospect.email) : null,
      phone: prospect.phone ? sha256(prospect.phone) : null,
      company: null,
      country: null,
      city: null,
      jobTitle: null,
      linkedinUrl: null,
      website: null,
      annualRevenue: null,
      companySize: null,
      industry: null,
      metadata: {
        anonymizedAt: new Date().toISOString(),
        anonymizedBy: userId,
        // Preserve aggregate-useful metadata
        tags: prospect.metadata?.tags ?? [],
      },
    };

    await this.prospectRepo.update(
      { id, tenantId },
      anonymizedData as QueryDeepPartialEntity<Prospect>,
    );

    // Anonymize associated notes
    const notes = await this.noteRepo.find({ where: { prospectId: id } });
    for (const note of notes) {
      await this.noteRepo.update(note.id, {
        content: '[ANONYMIZED]',
      });
    }

    await this.writeAuditLog({
      tenantId,
      userId,
      action: 'prospect.anonymize',
      resourceType: 'prospect',
      resourceId: id,
      newValues: { anonymized: true },
    });

    this.eventBus.publish({
      type: EventTypes.PROSPECT.ANONYMIZED,
      occurredAt: new Date().toISOString(),
      tenantId,
      payload: { prospectId: id },
    });

    this.logger.log(`Prospect ${id} anonymized for GDPR compliance`);

    return this.findById(id, tenantId);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Private helpers
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Append an entry to the audit_logs table.
   * Errors are caught and logged so audit logging never breaks the primary flow.
   */
  private async writeAuditLog(data: {
    tenantId: string;
    userId: string;
    action: string;
    resourceType: string;
    resourceId: string;
    oldValues?: Record<string, unknown>;
    newValues?: Record<string, unknown>;
  }): Promise<void> {
    try {
      const log = this.auditLogRepo.create({
        tenantId: data.tenantId,
        userId: data.userId,
        action: data.action,
        resourceType: data.resourceType,
        resourceId: data.resourceId,
        oldValues: data.oldValues ?? null,
        newValues: data.newValues ?? null,
        ipAddress: null,
        userAgent: null,
        metadata: {},
      });
      await this.auditLogRepo.save(log);
    } catch (err) {
      this.logger.error('Failed to write audit log', err);
    }
  }
}
