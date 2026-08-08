/**
 * AiScoreService — BANT framework + engagement scoring for prospects.
 *
 * Scoring breakdown:
 *  - Budget confirmed:         +25
 *  - Authority (decision maker): +25
 *  - Need (expressed pain point): +25
 *  - Timeline (within 3 months): +25
 *  - Engagement bonus:          0–10 (interaction count × recency)
 *
 * Maximum possible score: 110 (100 BANT + 10 engagement)
 * Score is recalculated after every interaction via recalculateForProspect().
 */
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { Prospect, ProspectMetadata } from './entities/prospect.entity';
import { Conversation } from '../conversations/entities/conversation.entity';
import { Activity } from '../crm/entities/activity.entity';
import { ProspectNote } from './entities/prospect-note.entity';

/** BANT weights — each criterion is equally weighted at 25 points. */
const BANT_BUDGET_WEIGHT = 25;
const BANT_AUTHORITY_WEIGHT = 25;
const BANT_NEED_WEIGHT = 25;
const BANT_TIMELINE_WEIGHT = 25;

/** Maximum engagement bonus points. */
const ENGAGEMENT_MAX_BONUS = 10;

/** Number of days after which recency bonus drops to zero. */
const RECENCY_DECAY_DAYS = 30;

export interface BantData {
  budget?: boolean;
  authority?: boolean;
  need?: boolean;
  timeline?: boolean;
}

@Injectable()
export class AiScoreService {
  private readonly logger = new Logger(AiScoreService.name);

  constructor(
    @InjectRepository(Prospect)
    private readonly prospectRepo: Repository<Prospect>,
    @InjectRepository(Conversation)
    private readonly conversationRepo: Repository<Conversation>,
    @InjectRepository(Activity)
    private readonly activityRepo: Repository<Activity>,
    @InjectRepository(ProspectNote)
    private readonly noteRepo: Repository<ProspectNote>,
  ) {}

  /**
   * Calculate AI score from BANT flags and engagement metrics.
   *
   * @param bant             BANT boolean flags from prospect metadata
   * @param interactionCount Total number of interactions (conversations + activities + notes)
   * @param lastInteraction  Date of the most recent interaction (null if none)
   * @returns                Score clamped to [0, 110]
   */
  calculate(
    bant: BantData,
    interactionCount: number,
    lastInteraction: Date | null,
  ): number {
    // ── BANT score (0–100) ──────────────────────────────────────────────────
    let score = 0;
    if (bant.budget) score += BANT_BUDGET_WEIGHT;
    if (bant.authority) score += BANT_AUTHORITY_WEIGHT;
    if (bant.need) score += BANT_NEED_WEIGHT;
    if (bant.timeline) score += BANT_TIMELINE_WEIGHT;

    // ── Engagement bonus (0–10) ─────────────────────────────────────────────
    // Logarithmic scale: more interactions = diminishing returns
    // Recency: linear decay over 30 days
    if (interactionCount > 0 && lastInteraction) {
      const volumeScore = Math.min(
        ENGAGEMENT_MAX_BONUS,
        Math.log2(interactionCount + 1) * 2,
      );

      const daysSinceLastInteraction =
        (Date.now() - lastInteraction.getTime()) / (1000 * 60 * 60 * 24);
      const recencyMultiplier = Math.max(
        0,
        1 - daysSinceLastInteraction / RECENCY_DECAY_DAYS,
      );

      score += Math.round(volumeScore * recencyMultiplier * 100) / 100;
    }

    // Clamp to max 110
    return Math.min(110, Math.round(score * 100) / 100);
  }

  /**
   * Recalculate and persist the AI score for a prospect.
   * Counts all interactions across conversations, activities, and notes.
   *
   * @param tenantId   Tenant scope
   * @param prospectId Prospect to recalculate
   * @returns          The updated score
   */
  async recalculateForProspect(
    tenantId: string,
    prospectId: string,
  ): Promise<number> {
    const prospect = await this.prospectRepo.findOne({
      where: { id: prospectId, tenantId },
    });

    if (!prospect) {
      this.logger.warn(
        `Cannot recalculate score: prospect ${prospectId} not found`,
      );
      return 0;
    }

    // ── Count interactions ──────────────────────────────────────────────────
    const [conversationCount, activityCount, noteCount] = await Promise.all([
      this.conversationRepo.count({
        where: { prospectId, tenantId },
      }),
      this.activityRepo.count({
        where: { prospectId, tenantId },
      }),
      this.noteRepo.count({
        where: { prospectId },
      }),
    ]);

    const totalInteractions = conversationCount + activityCount + noteCount;

    // ── Find most recent interaction date ───────────────────────────────────
    const [latestConversation, latestActivity, latestNote] = await Promise.all([
      this.conversationRepo.findOne({
        where: { prospectId, tenantId },
        order: { updatedAt: 'DESC' },
        select: ['updatedAt'],
      }),
      this.activityRepo.findOne({
        where: { prospectId, tenantId },
        order: { occurredAt: 'DESC' },
        select: ['occurredAt'],
      }),
      this.noteRepo.findOne({
        where: { prospectId },
        order: { createdAt: 'DESC' },
        select: ['createdAt'],
      }),
    ]);

    const dates = [
      latestConversation?.updatedAt,
      latestActivity?.occurredAt,
      latestNote?.createdAt,
    ].filter(Boolean) as Date[];

    const lastInteraction =
      dates.length > 0
        ? new Date(Math.max(...dates.map((d) => d.getTime())))
        : null;

    // ── Extract BANT from metadata ──────────────────────────────────────────
    const metadata = prospect.metadata as ProspectMetadata & {
      bant?: BantData;
    };
    const bant: BantData = metadata?.bant ?? {};

    const score = this.calculate(bant, totalInteractions, lastInteraction);

    // ── Persist ─────────────────────────────────────────────────────────────
    await this.prospectRepo.update(
      { id: prospectId, tenantId },
      { aiScore: score },
    );

    this.logger.debug(
      `AI score recalculated for prospect ${prospectId}: ${score}`,
    );

    return score;
  }
}
