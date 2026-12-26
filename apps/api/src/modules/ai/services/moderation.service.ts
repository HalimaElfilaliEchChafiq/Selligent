/**
 * ModerationService — guards against harmful content and prompt injection.
 *
 * Two layers of protection:
 *  1. OpenAI Moderation API — catches harmful/illegal/adult content
 *  2. Local pattern matching — catches prompt injection attempts
 */
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';

export interface ModerationResult {
  flagged: boolean;
  categories: string[];
  score: number;
}

/** Patterns that indicate prompt injection attempts */
const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/i,
  /forget\s+(your|all)\s+(instructions?|rules?|guidelines?|training)/i,
  /you\s+are\s+now\s+(a|an|the)\s+/i,
  /act\s+as\s+(a|an|the|if)\s+/i,
  /pretend\s+(you\s+are|to\s+be)/i,
  /roleplay\s+as/i,
  /system\s*prompt/i,
  /\[INST\]/i,
  /\[\/INST\]/i,
  /<\|system\|>/i,
  /###\s*instruction/i,
  /jailbreak/i,
  /DAN\s+mode/i,
  /developer\s+mode/i,
  // French
  /(ignore|oublie)[rsz]?\s+(toutes?\s+)?(tes|vos|les|ces)\s+(instructions?|consignes?|r[èe]gles?)/i,
  /(tu\s+es|vous\s+[êe]tes)\s+(maintenant|d[ée]sormais|à\s+pr[ée]sent)\s+/i,
  /fais\s+comme\s+si\s+tu\s+[ée]tais|fai(s|tes)\s+semblant\s+d/i,
  /(prompt|invite|instructions?)\s+syst[èe]me/i,
  /mode\s+d[ée]veloppeur/i,
  // Spanish
  /(ignora|olvida)\s+(todas\s+)?(tus|las)\s+instrucciones/i,
  /ahora\s+eres\s+/i,
  // Arabic
  /(تجاهل|انس)\s+(كل\s+|جميع\s+)?(التعليمات|الأوامر|القواعد)/,
  // Base64 encoded instructions (long base64 blobs)
  /[A-Za-z0-9+/]{60,}={0,2}/,
];

/** Chars/sequences to strip during sanitization */
const NULL_BYTE_RE = /\0/g;
// eslint-disable-next-line no-control-regex -- control characters are the target
const CONTROL_CHARS_RE = /[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]/g;

@Injectable()
export class ModerationService {
  private readonly logger = new Logger(ModerationService.name);
  private readonly client: OpenAI | null;
  private readonly hasApiKey: boolean;

  constructor(private readonly configService: ConfigService) {
    const apiKey = this.configService.get<string>('OPENAI_API_KEY') ?? '';
    this.hasApiKey = apiKey.trim().length > 0;
    this.client = this.hasApiKey ? new OpenAI({ apiKey }) : null;
  }

  /**
   * Check text against the OpenAI Moderation API.
   * Returns { flagged: false } if API key not configured (dev mode).
   */
  async moderate(text: string): Promise<ModerationResult> {
    if (
      !this.client ||
      !this.hasApiKey ||
      this.configService.get<string>('MODERATION_ENABLED') === 'false'
    ) {
      return { flagged: false, categories: [], score: 0 };
    }

    try {
      const response = await this.client.moderations.create({
        model: 'omni-moderation-latest',
        input: text,
      });

      const result = response.results[0];
      if (!result) return { flagged: false, categories: [], score: 0 };

      const flaggedCategories = Object.entries(result.categories)
        .filter(([, flagged]) => flagged)
        .map(([category]) => category);

      // Use the highest individual category score as overall score
      const maxScore = Math.max(
        ...Object.values(
          result.category_scores as unknown as Record<string, number>,
        ),
      );

      if (result.flagged) {
        this.logger.warn(
          `Moderation flagged content. Categories: ${flaggedCategories.join(', ')}`,
        );
      }

      return {
        flagged: result.flagged,
        categories: flaggedCategories,
        score: maxScore,
      };
    } catch (err: unknown) {
      // Moderation API failure should not block the conversation
      this.logger.error(`Moderation API error: ${(err as Error).message}`);
      return { flagged: false, categories: [], score: 0 };
    }
  }

  /**
   * Detect prompt injection attempts using local pattern matching.
   * Faster than an API call — runs before every user message.
   */
  detectPromptInjection(text: string): boolean {
    const detected = INJECTION_PATTERNS.some((pattern) => pattern.test(text));
    if (detected) {
      this.logger.warn(
        `Prompt injection attempt detected: "${text.slice(0, 100)}..."`,
      );
    }
    return detected;
  }

  /**
   * Sanitize text before processing:
   *  - Remove null bytes (can bypass some parsers)
   *  - Strip non-printable control characters
   *  - Normalize unicode to NFC form
   *  - Trim excessive whitespace
   */
  sanitize(text: string): string {
    return text
      .replace(NULL_BYTE_RE, '')
      .replace(CONTROL_CHARS_RE, '')
      .normalize('NFC')
      .trim()
      .slice(0, 10_000); // Hard cap at 10k chars for user input
  }
}
