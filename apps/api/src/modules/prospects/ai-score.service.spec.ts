/**
 * AiScoreService — unit tests
 *
 * Coverage:
 *  - calculate():  all BANT combinations, engagement bonus, recency decay, max clamp
 *  - recalculateForProspect(): loads interactions, recalculates, persists
 */
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import { AiScoreService } from './ai-score.service';
import { Prospect } from './entities/prospect.entity';
import { Conversation } from '../conversations/entities/conversation.entity';
import { Activity } from '../crm/entities/activity.entity';
import { ProspectNote } from './entities/prospect-note.entity';
import { makeProspect } from '../../test/helpers/factories';

describe('AiScoreService', () => {
  let service: AiScoreService;
  let prospectRepo: jest.Mocked<any>;
  let conversationRepo: jest.Mocked<any>;
  let activityRepo: jest.Mocked<any>;
  let noteRepo: jest.Mocked<any>;

  const validProspect = makeProspect() as unknown as Prospect;

  beforeEach(async () => {
    prospectRepo = {
      findOne: jest.fn().mockResolvedValue(validProspect),
      save: jest.fn().mockImplementation((p) => Promise.resolve(p)),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    conversationRepo = {
      count: jest.fn().mockResolvedValue(3),
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn().mockResolvedValue(null),
    };
    activityRepo = {
      count: jest.fn().mockResolvedValue(2),
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn().mockResolvedValue(null),
    };
    noteRepo = {
      count: jest.fn().mockResolvedValue(1),
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn().mockResolvedValue(null),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AiScoreService,
        { provide: getRepositoryToken(Prospect), useValue: prospectRepo },
        {
          provide: getRepositoryToken(Conversation),
          useValue: conversationRepo,
        },
        { provide: getRepositoryToken(Activity), useValue: activityRepo },
        { provide: getRepositoryToken(ProspectNote), useValue: noteRepo },
      ],
    }).compile();

    service = module.get(AiScoreService);
  });

  afterEach(() => jest.clearAllMocks());

  // ─── calculate() ─────────────────────────────────────────────────────────────

  describe('calculate()', () => {
    it('returns 0 when all BANT is false and no interactions', () => {
      const score = service.calculate({}, 0, null);
      expect(score).toBe(0);
    });

    it('returns 25 when only budget is confirmed', () => {
      const score = service.calculate({ budget: true }, 0, null);
      expect(score).toBe(25);
    });

    it('returns 50 when budget and authority are confirmed', () => {
      const score = service.calculate(
        { budget: true, authority: true },
        0,
        null,
      );
      expect(score).toBe(50);
    });

    it('returns 75 when budget, authority, and need are confirmed', () => {
      const score = service.calculate(
        { budget: true, authority: true, need: true },
        0,
        null,
      );
      expect(score).toBe(75);
    });

    it('returns 100 when full BANT is confirmed and no engagement', () => {
      const score = service.calculate(
        { budget: true, authority: true, need: true, timeline: true },
        0,
        null,
      );
      expect(score).toBe(100);
    });

    it('adds engagement bonus when interactions exist and are recent', () => {
      const score = service.calculate(
        { budget: true, authority: true, need: true, timeline: true },
        10,
        new Date(), // Just now — full recency
      );
      expect(score).toBeGreaterThan(100);
    });

    it('score is clamped to maximum of 110', () => {
      const score = service.calculate(
        { budget: true, authority: true, need: true, timeline: true },
        10000, // Very high interaction count
        new Date(),
      );
      expect(score).toBeLessThanOrEqual(110);
    });

    it('score is never negative', () => {
      const score = service.calculate({}, 0, null);
      expect(score).toBeGreaterThanOrEqual(0);
    });

    it('engagement bonus decays with stale last interaction (>30 days)', () => {
      const staleDate = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000); // 31 days ago
      const freshDate = new Date(); // Now

      const staleScore = service.calculate({ budget: true }, 10, staleDate);
      const freshScore = service.calculate({ budget: true }, 10, freshDate);

      // Fresh interaction should give more bonus than stale
      expect(freshScore).toBeGreaterThan(staleScore);
    });

    it('no engagement bonus added when interactionCount is 0', () => {
      const baseScore = service.calculate({ budget: true }, 0, new Date());
      expect(baseScore).toBe(25); // Pure BANT, no bonus
    });
  });

  // ─── recalculateForProspect() ─────────────────────────────────────────────

  describe('recalculateForProspect()', () => {
    it('loads interaction count from conversations, activities, and notes', async () => {
      await service.recalculateForProspect('tenant-uuid-1', 'prospect-uuid-1');
      expect(conversationRepo.count).toHaveBeenCalled();
      expect(activityRepo.count).toHaveBeenCalled();
      expect(noteRepo.count).toHaveBeenCalled();
    });

    it('saves updated aiScore to prospect', async () => {
      await service.recalculateForProspect('tenant-uuid-1', 'prospect-uuid-1');
      expect(prospectRepo.update).toHaveBeenCalledWith(
        { id: 'prospect-uuid-1', tenantId: 'tenant-uuid-1' },
        { aiScore: expect.any(Number) },
      );
    });

    it('returns the new calculated score', async () => {
      const score = await service.recalculateForProspect(
        'tenant-uuid-1',
        'prospect-uuid-1',
      );
      expect(typeof score).toBe('number');
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(110);
    });
  });
});
