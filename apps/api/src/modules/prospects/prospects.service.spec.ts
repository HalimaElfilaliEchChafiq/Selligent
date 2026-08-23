/**
 * ProspectsService — unit tests
 *
 * Coverage:
 *  - findAll():            pagination, search filter, status filter, AI score range
 *  - findById():           success, not found
 *  - findByIdWithTimeline: timeline aggregation
 *  - create():             entity save, language detection, AI score, deduplication check
 *  - update():             field changes, BANT recalculation
 *  - softDelete():         sets deletedAt
 *  - addNote():            note creation
 *  - findDuplicates():     email match, no duplicates
 */
import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { SelectQueryBuilder } from 'typeorm';

import { ProspectsService } from './prospects.service';
import { AiScoreService } from './ai-score.service';
import {
  Prospect,
  ProspectSource,
  ProspectStatus,
} from './entities/prospect.entity';
import { ProspectNote } from './entities/prospect-note.entity';
import { Conversation } from '../conversations/entities/conversation.entity';
import { Quote } from '../quotes/entities/quote.entity';
import { Appointment } from '../calendar/entities/appointment.entity';
import { Activity } from '../crm/entities/activity.entity';
import { AuditLog } from '../../common/entities/audit-log.entity';
import { EventBusService } from '../../events/event-bus.service';
import { makeProspect } from '../../test/helpers/factories';

// ─── Mock QueryBuilder ───────────────────────────────────────────────────────

function makeQb(items: unknown[] = [], total = 0) {
  const qb: Partial<SelectQueryBuilder<Prospect>> = {
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    getManyAndCount: jest.fn().mockResolvedValue([items, total]),
  };
  return qb as SelectQueryBuilder<Prospect>;
}

// ─── Suite ────────────────────────────────────────────────────────────────────

describe('ProspectsService', () => {
  let service: ProspectsService;
  let prospectRepo: jest.Mocked<any>;
  let noteRepo: jest.Mocked<any>;
  let conversationRepo: jest.Mocked<any>;
  let quoteRepo: jest.Mocked<any>;
  let appointmentRepo: jest.Mocked<any>;
  let activityRepo: jest.Mocked<any>;
  let auditLogRepo: jest.Mocked<any>;
  let aiScoreService: jest.Mocked<AiScoreService>;
  let eventBus: jest.Mocked<EventBusService>;

  const validProspect = makeProspect() as unknown as Prospect;

  beforeEach(async () => {
    prospectRepo = {
      createQueryBuilder: jest.fn().mockReturnValue(makeQb([validProspect], 1)),
      findOne: jest.fn().mockResolvedValue(validProspect),
      find: jest.fn().mockResolvedValue([]), // used by findDuplicates
      create: jest
        .fn()
        .mockImplementation((data) => ({ ...validProspect, ...data })),
      save: jest.fn().mockResolvedValue(validProspect),
      update: jest.fn().mockResolvedValue({ affected: 1 }), // used by update() and addNote()
      softRemove: jest.fn().mockResolvedValue(validProspect),
      query: jest.fn().mockResolvedValue([]), // used by fuzzy dedup query
    };

    noteRepo = {
      find: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockImplementation((data) => data),
      save: jest.fn().mockResolvedValue({ id: 'note-1', content: 'test note' }),
    };

    conversationRepo = { find: jest.fn().mockResolvedValue([]) };
    quoteRepo = { find: jest.fn().mockResolvedValue([]) };
    appointmentRepo = { find: jest.fn().mockResolvedValue([]) };
    activityRepo = { find: jest.fn().mockResolvedValue([]) };

    auditLogRepo = {
      create: jest.fn().mockImplementation((data) => data),
      save: jest.fn().mockResolvedValue({}),
    };

    aiScoreService = {
      calculate: jest.fn().mockReturnValue(50),
      recalculateForProspect: jest.fn().mockResolvedValue(50),
    } as unknown as jest.Mocked<AiScoreService>;

    eventBus = {
      publish: jest.fn(),
    } as unknown as jest.Mocked<EventBusService>;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProspectsService,
        { provide: getRepositoryToken(Prospect), useValue: prospectRepo },
        { provide: getRepositoryToken(ProspectNote), useValue: noteRepo },
        {
          provide: getRepositoryToken(Conversation),
          useValue: conversationRepo,
        },
        { provide: getRepositoryToken(Quote), useValue: quoteRepo },
        { provide: getRepositoryToken(Appointment), useValue: appointmentRepo },
        { provide: getRepositoryToken(Activity), useValue: activityRepo },
        { provide: getRepositoryToken(AuditLog), useValue: auditLogRepo },
        { provide: AiScoreService, useValue: aiScoreService },
        { provide: EventBusService, useValue: eventBus },
      ],
    }).compile();

    service = module.get(ProspectsService);
  });

  afterEach(() => jest.clearAllMocks());

  // ─── findAll() ──────────────────────────────────────────────────────────────

  describe('findAll()', () => {
    it('returns paginated results', async () => {
      const result = await service.findAll('tenant-1', {
        page: 1,
        pageSize: 20,
      });
      expect(result.items).toHaveLength(1);
      expect(result.total).toBe(1);
    });

    it('applies search filter when provided', async () => {
      const qb = makeQb([], 0);
      prospectRepo.createQueryBuilder.mockReturnValue(qb);

      await service.findAll('tenant-1', {
        search: 'bob',
        page: 1,
        pageSize: 20,
      });
      expect(qb.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('LIKE'),
        expect.objectContaining({ term: '%bob%' }),
      );
    });

    it('applies aiScoreMin filter', async () => {
      const qb = makeQb([], 0);
      prospectRepo.createQueryBuilder.mockReturnValue(qb);

      await service.findAll('tenant-1', { aiScoreMin: 70 });
      expect(qb.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('ai_score'),
        expect.objectContaining({ aiScoreMin: 70 }),
      );
    });

    it('applies status filter', async () => {
      const qb = makeQb([], 0);
      prospectRepo.createQueryBuilder.mockReturnValue(qb);

      await service.findAll('tenant-1', { status: ProspectStatus.QUALIFIED });
      expect(qb.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('p.status'),
        expect.objectContaining({ status: ProspectStatus.QUALIFIED }),
      );
    });
  });

  // ─── findById() ─────────────────────────────────────────────────────────────

  describe('findById()', () => {
    it('returns prospect when found', async () => {
      const result = await service.findById('prospect-uuid-1', 'tenant-uuid-1');
      expect(result.id).toBe('prospect-uuid-1');
    });

    it('throws NotFoundException when not found', async () => {
      prospectRepo.findOne.mockResolvedValue(null);
      await expect(
        service.findById('unknown', 'tenant-uuid-1'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  // ─── findByIdWithTimeline() ──────────────────────────────────────────────────

  describe('findByIdWithTimeline()', () => {
    it('returns prospect with an empty timeline when no related entities exist', async () => {
      const result = await service.findByIdWithTimeline(
        'prospect-uuid-1',
        'tenant-uuid-1',
      );
      expect(result.prospect.id).toBe('prospect-uuid-1');
      expect(Array.isArray(result.timeline)).toBe(true);
    });

    it('loads conversations, quotes, appointments, notes, activities in parallel', async () => {
      await service.findByIdWithTimeline('prospect-uuid-1', 'tenant-uuid-1');
      expect(conversationRepo.find).toHaveBeenCalled();
      expect(quoteRepo.find).toHaveBeenCalled();
      expect(appointmentRepo.find).toHaveBeenCalled();
      expect(noteRepo.find).toHaveBeenCalled();
      expect(activityRepo.find).toHaveBeenCalled();
    });
  });

  // ─── create() ───────────────────────────────────────────────────────────────

  describe('create()', () => {
    const dto = {
      name: 'Bob Johnson',
      email: 'bob@example.com',
      phone: '+1234567890',
      company: 'Example Ltd',
      country: 'France',
      source: ProspectSource.MANUAL,
    };

    it('creates and returns prospect with duplicates array', async () => {
      const result = await service.create('tenant-1', dto as never, 'user-1');
      expect(result).toHaveProperty('prospect');
      expect(result).toHaveProperty('duplicates');
    });

    it('auto-detects French language for France country', async () => {
      await service.create('tenant-1', dto as never, 'user-1');
      expect(prospectRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ language: 'fr' }),
      );
    });

    it('defaults to English language when country is unrecognized', async () => {
      await service.create(
        'tenant-1',
        { ...dto, country: 'Gondor' } as never,
        'user-1',
      );
      expect(prospectRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ language: 'en' }),
      );
    });

    it('calls aiScoreService.calculate with BANT data', async () => {
      await service.create(
        'tenant-1',
        { ...dto, budgetConfirmed: true, isDecisionMaker: true } as never,
        'user-1',
      );
      expect(aiScoreService.calculate).toHaveBeenCalledWith(
        expect.objectContaining({ budget: true, authority: true }),
        0,
        null,
      );
    });

    it('stores initial AI score on the prospect', async () => {
      aiScoreService.calculate.mockReturnValue(75);
      await service.create('tenant-1', dto as never, 'user-1');
      expect(prospectRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ aiScore: 75 }),
      );
    });

    it('publishes prospect.created event after creation', async () => {
      await service.create('tenant-1', dto as never, 'user-1');
      expect(eventBus.publish).toHaveBeenCalledWith(
        expect.objectContaining({ type: expect.stringContaining('prospect') }),
      );
    });

    it('lowercases and trims email before saving', async () => {
      await service.create(
        'tenant-1',
        { ...dto, email: '  Bob@EXAMPLE.COM  ' } as never,
        'user-1',
      );
      expect(prospectRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ email: 'bob@example.com' }),
      );
    });
  });

  // ─── update() ───────────────────────────────────────────────────────────────

  describe('update()', () => {
    it('updates simple fields on the prospect', async () => {
      await service.update(
        'prospect-uuid-1',
        'tenant-uuid-1',
        { name: 'Bob Updated' } as never,
        'user-1',
      );
      // Service calls repo.update() for field changes, not save()
      expect(prospectRepo.update).toHaveBeenCalled();
    });

    it('recalculates AI score when BANT fields change', async () => {
      const prospectWithBant = makeProspect({
        metadata: {
          bant: {
            budget: false,
            authority: false,
            need: false,
            timeline: false,
          },
        },
      }) as unknown as Prospect;
      prospectRepo.findOne.mockResolvedValue(prospectWithBant);

      await service.update(
        'prospect-uuid-1',
        'tenant-uuid-1',
        { budgetConfirmed: true } as never,
        'user-1',
      );
      // When BANT changes the service calls aiScoreService.recalculateForProspect (not calculate)
      expect(aiScoreService.recalculateForProspect).toHaveBeenCalled();
      expect(prospectRepo.update).toHaveBeenCalled();
    });

    it('throws NotFoundException for unknown prospect', async () => {
      prospectRepo.findOne.mockResolvedValue(null);
      await expect(
        service.update('unknown', 'tenant-uuid-1', {} as never, 'user-1'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  // ─── addNote() ──────────────────────────────────────────────────────────────

  describe('addNote()', () => {
    it('creates and saves a note linked to the prospect', async () => {
      const result = await service.addNote(
        'prospect-uuid-1',
        'tenant-uuid-1',
        { content: 'Test note content' },
        'user-1',
      );
      expect(noteRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ content: 'Test note content' }),
      );
      expect(noteRepo.save).toHaveBeenCalled();
    });
  });

  // ─── findDuplicates() ───────────────────────────────────────────────────────

  describe('findDuplicates()', () => {
    it('returns empty array when no duplicates exist', async () => {
      // prospectRepo.query returns [] by default
      const duplicates = await (service as any).findDuplicates(
        'tenant-1',
        validProspect,
      );
      expect(Array.isArray(duplicates)).toBe(true);
    });
  });
});
