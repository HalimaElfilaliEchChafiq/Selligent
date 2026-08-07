/**
 * ScoringService — BANT qualification scoring using LLM analysis.
 *
 * Analyzes conversation history to extract Budget, Authority, Need, and Timeline
 * signals. Returns a structured score (0-110) with evidence and recommendations.
 */
import { Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';

import { ModelRouterService } from './model-router.service';
import { PromptService } from './prompt.service';
import { ChatMessage, TaskType } from '../providers/ai-provider.interface';

// ─── Zod Schema for structured BANT output ────────────────────────────────────

const BANTSignalSchema = z.object({
  score: z.number().min(0).max(25),
  evidence: z.string().nullable(),
  confirmed: z.boolean(),
});

const EngagementSchema = z.object({
  score: z.number().min(0).max(10),
  sentiment: z.enum(['positive', 'neutral', 'negative']),
});

export const QualificationScoreSchema = z.object({
  budget: BANTSignalSchema,
  authority: BANTSignalSchema,
  need: BANTSignalSchema,
  timeline: BANTSignalSchema,
  engagement: EngagementSchema,
  total: z.number().min(0).max(110),
  recommendation: z.enum(['low', 'medium', 'high']),
  summary: z.string(),
});

export type QualificationScore = z.infer<typeof QualificationScoreSchema>;

@Injectable()
export class ScoringService {
  private readonly logger = new Logger(ScoringService.name);

  constructor(
    private readonly modelRouter: ModelRouterService,
    private readonly promptService: PromptService,
  ) {}

  /**
   * Analyze a conversation and return a BANT qualification score.
   *
   * @param messages  Full conversation history (user + assistant messages)
   * @returns         Structured BANT scores with evidence and recommendation
   */
  async score(messages: ChatMessage[]): Promise<QualificationScore> {
    if (messages.length < 2) {
      // Not enough conversation to score meaningfully
      return this.emptyScore();
    }

    const qualificationPromptText =
      this.promptService.buildQualificationPrompt(messages);

    try {
      const result = await this.modelRouter.routeJson(
        TaskType.QUALIFICATION,
        {
          systemPrompt:
            'You are a sales qualification analyst. Analyze conversations and return BANT scores as JSON.',
          messages: [{ role: 'user', content: qualificationPromptText }],
          temperature: 0,
          maxTokens: 600,
        },
        QualificationScoreSchema,
      );

      this.logger.debug(
        `BANT score: ${result.total}/110 (${result.recommendation}) — ${result.summary}`,
      );

      return result;
    } catch (err: unknown) {
      this.logger.error(`BANT scoring failed: ${(err as Error).message}`);
      return this.emptyScore();
    }
  }

  /**
   * Convert a total score to a recommendation label.
   */
  getRecommendation(total: number): 'low' | 'medium' | 'high' {
    if (total < 30) return 'low';
    if (total < 60) return 'medium';
    return 'high';
  }

  /** Empty score returned when there's insufficient data or LLM failure. */
  private emptyScore(): QualificationScore {
    return {
      budget: { score: 0, evidence: null, confirmed: false },
      authority: { score: 0, evidence: null, confirmed: false },
      need: { score: 0, evidence: null, confirmed: false },
      timeline: { score: 0, evidence: null, confirmed: false },
      engagement: { score: 0, sentiment: 'neutral' },
      total: 0,
      recommendation: 'low',
      summary: 'Insufficient conversation data for qualification.',
    };
  }
}
