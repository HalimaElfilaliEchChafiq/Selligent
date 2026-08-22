/**
 * VoicePipelineService — real-time STT → LLM → TTS pipeline.
 *
 * Target: <500ms end-to-end latency per conversational turn.
 *
 * Architecture:
 *  1. Audio stream from Twilio Media Stream (WebSocket)
 *  2. STT: Whisper or Google STT processes audio chunks → transcript
 *  3. LLM: ModelRouterService generates a response from transcript
 *  4. TTS: ElevenLabs or Google TTS synthesizes speech from response
 *  5. Audio stream back to Twilio for playback
 *
 * Latency optimizations (Phase 2):
 *  - Streaming STT with interim results for early LLM invocation
 *  - LLM streaming + sentence-level chunking for early TTS
 *  - TTS streaming for first-byte-to-playback < 200ms
 *  - Audio buffer pre-warming
 *
 * This service provides the pipeline orchestration. Actual WebSocket
 * handling is done by the VoiceGateway (Phase 2).
 */
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { WhisperSttProvider } from './providers/whisper-stt.provider';
import { ElevenLabsTtsProvider } from './providers/elevenlabs-tts.provider';
import type {
  VoicePipelineConfig,
  VoicePipelineMetrics,
  SttResult,
  TtsResult,
} from './interfaces/voice-provider.interface';

export interface PipelineTurnResult {
  /** User's speech (STT output) */
  userTranscript: string;
  /** AI response text (LLM output) */
  aiResponse: string;
  /** Synthesized audio (TTS output) */
  audio: Buffer;
  /** Audio content type */
  contentType: string;
  /** Performance metrics for this turn */
  metrics: VoicePipelineMetrics;
}

@Injectable()
export class VoicePipelineService {
  private readonly logger = new Logger(VoicePipelineService.name);
  private readonly targetLatencyMs: number;

  constructor(
    private readonly sttProvider: WhisperSttProvider,
    private readonly ttsProvider: ElevenLabsTtsProvider,
    private readonly configService: ConfigService,
  ) {
    this.targetLatencyMs =
      this.configService.get<number>('VOICE_TARGET_LATENCY_MS') ?? 500;
  }

  /**
   * Process a single conversational turn: Audio → Text → LLM → Speech.
   *
   * Phase 2: This will be replaced with a streaming pipeline where
   * STT/LLM/TTS all operate concurrently on streams.
   */
  async processTurn(
    audioBuffer: Buffer,
    conversationHistory: Array<{ role: string; content: string }>,
    config: VoicePipelineConfig,
  ): Promise<PipelineTurnResult> {
    const totalStart = Date.now();
    let turnCount = conversationHistory.length;

    // ── Step 1: Speech-to-Text ──────────────────────────────────────────────
    const sttStart = Date.now();
    const sttResult: SttResult = await this.sttProvider.transcribe(
      audioBuffer,
      {
        language: config.language,
        automaticPunctuation: true,
      },
    );
    const sttLatencyMs = Date.now() - sttStart;

    if (!sttResult.transcript.trim()) {
      this.logger.debug('Empty transcript — silence detected');
      return this.createEmptyResult(sttLatencyMs, turnCount);
    }

    this.logger.debug(
      `STT (${sttLatencyMs}ms): "${sttResult.transcript.substring(0, 80)}"`,
    );

    // ── Step 2: LLM Response Generation ─────────────────────────────────────
    const llmStart = Date.now();

    // Phase 2: Use ModelRouterService.route() with streaming
    // For now, generate a placeholder indicating the pipeline structure
    const aiResponse = await this.generateLlmResponse(
      sttResult.transcript,
      conversationHistory,
      config.systemPrompt,
    );
    const llmLatencyMs = Date.now() - llmStart;

    this.logger.debug(
      `LLM (${llmLatencyMs}ms): "${aiResponse.substring(0, 80)}"`,
    );

    // ── Step 3: Text-to-Speech ──────────────────────────────────────────────
    const ttsStart = Date.now();
    const ttsResult: TtsResult = await this.ttsProvider.synthesize(aiResponse, {
      voice: config.voice,
      outputFormat: 'mp3_44100_128',
    });
    const ttsFirstByteMs = Date.now() - ttsStart;

    const totalLatencyMs = Date.now() - totalStart;

    this.logger.log(
      `Pipeline turn complete — STT=${sttLatencyMs}ms, LLM=${llmLatencyMs}ms, TTS=${ttsFirstByteMs}ms, Total=${totalLatencyMs}ms (target: ${this.targetLatencyMs}ms)`,
    );

    if (totalLatencyMs > this.targetLatencyMs) {
      this.logger.warn(
        `Pipeline exceeded latency target: ${totalLatencyMs}ms > ${this.targetLatencyMs}ms`,
      );
    }

    turnCount++;

    return {
      userTranscript: sttResult.transcript,
      aiResponse,
      audio: ttsResult.audio,
      contentType: ttsResult.contentType,
      metrics: {
        sttLatencyMs,
        llmLatencyMs,
        ttsFirstByteMs,
        totalLatencyMs,
        turnCount,
      },
    };
  }

  /**
   * Check if all pipeline providers are available.
   */
  async checkAvailability(): Promise<{
    stt: boolean;
    tts: boolean;
    overall: boolean;
  }> {
    const [stt, tts] = await Promise.all([
      this.sttProvider.isAvailable(),
      this.ttsProvider.isAvailable(),
    ]);

    return { stt, tts, overall: stt && tts };
  }

  /**
   * List available TTS voices.
   */
  async listVoices() {
    return this.ttsProvider.listVoices();
  }

  // ─── Private Helpers ───────────────────────────────────────────────────────

  /**
   * Generate LLM response.
   * Phase 2: Replace with ModelRouterService.route() streaming call.
   */
  private async generateLlmResponse(
    userMessage: string,
    _history: Array<{ role: string; content: string }>,
    _systemPrompt: string,
  ): Promise<string> {
    // Phase 2 implementation will use:
    // const stream = this.modelRouter.route(TaskType.CONVERSATIONAL, {
    //   systemPrompt,
    //   messages: [...history, { role: 'user', content: userMessage }],
    //   temperature: 0.7,
    //   maxTokens: 150, // Keep responses short for voice
    // });
    //
    // For now, return a structured placeholder that confirms the pipeline works:
    return `I heard you say: "${userMessage.substring(0, 100)}". The voice AI pipeline is operational but LLM integration is pending Phase 2 activation.`;
  }

  private createEmptyResult(
    sttLatencyMs: number,
    turnCount: number,
  ): PipelineTurnResult {
    return {
      userTranscript: '',
      aiResponse: '',
      audio: Buffer.alloc(0),
      contentType: 'audio/mpeg',
      metrics: {
        sttLatencyMs,
        llmLatencyMs: 0,
        ttsFirstByteMs: 0,
        totalLatencyMs: sttLatencyMs,
        turnCount,
      },
    };
  }
}
