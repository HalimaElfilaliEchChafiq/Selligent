/**
 * WhisperSttProvider — OpenAI Whisper API for speech-to-text.
 *
 * Supports:
 *  - Batch transcription via /v1/audio/transcriptions
 *  - Streaming transcription (chunked audio → sequential API calls)
 *
 * Env vars:
 *   OPENAI_API_KEY (shared with AI module)
 *   WHISPER_MODEL  (default: whisper-1)
 */
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type {
  SpeechToTextProvider,
  SttOptions,
  SttResult,
} from '../interfaces/voice-provider.interface';

@Injectable()
export class WhisperSttProvider implements SpeechToTextProvider {
  readonly providerName = 'whisper';
  private readonly logger = new Logger(WhisperSttProvider.name);
  private readonly apiKey: string;
  private readonly model: string;

  constructor(private readonly configService: ConfigService) {
    this.apiKey = this.configService.get<string>('OPENAI_API_KEY') ?? '';
    this.model = this.configService.get<string>('WHISPER_MODEL') ?? 'whisper-1';
  }

  async transcribe(audio: Buffer, options?: SttOptions): Promise<SttResult> {
    if (!this.apiKey) {
      throw new Error(
        'OPENAI_API_KEY not configured — Whisper STT unavailable',
      );
    }

    const formData = new FormData();
    formData.append(
      'file',
      new Blob([new Uint8Array(audio)], { type: 'audio/wav' }),
      'audio.wav',
    );
    formData.append('model', this.model);
    formData.append('response_format', 'verbose_json');

    if (options?.language) {
      formData.append('language', options.language.split('-')[0]); // 'en-US' → 'en'
    }

    const startTime = Date.now();

    const response = await fetch(
      'https://api.openai.com/v1/audio/transcriptions',
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.apiKey}` },
        body: formData,
      },
    );

    if (!response.ok) {
      const error = await response.text();
      this.logger.error(`Whisper API error: ${error}`);
      throw new Error(`Whisper transcription failed: ${error}`);
    }

    const data = (await response.json()) as {
      text: string;
      duration?: number;
      words?: Array<{
        word: string;
        start: number;
        end: number;
      }>;
    };

    const latencyMs = Date.now() - startTime;
    this.logger.debug(
      `Whisper transcription completed in ${latencyMs}ms — "${data.text.substring(0, 80)}..."`,
    );

    return {
      transcript: data.text,
      confidence: 0.95, // Whisper doesn't return confidence; assume high
      isFinal: true,
      audioDurationMs: data.duration ? data.duration * 1000 : undefined,
      words: data.words?.map((w) => ({
        word: w.word,
        startMs: w.start * 1000,
        endMs: w.end * 1000,
        confidence: 0.95,
      })),
    };
  }

  async *transcribeStream(
    audioStream: AsyncIterable<Buffer>,
    options?: SttOptions,
  ): AsyncGenerator<SttResult> {
    // Whisper API doesn't support native streaming.
    // Strategy: accumulate audio chunks, transcribe periodically.
    const chunks: Buffer[] = [];
    let chunkDurationMs = 0;
    const flushIntervalMs = 3000; // Transcribe every 3 seconds of audio

    for await (const chunk of audioStream) {
      chunks.push(chunk);
      // Estimate duration: 16kHz, 16-bit mono = 32,000 bytes/sec
      const sampleRate = options?.sampleRate ?? 16000;
      chunkDurationMs += (chunk.length / (sampleRate * 2)) * 1000;

      if (chunkDurationMs >= flushIntervalMs) {
        const combined = Buffer.concat(chunks);
        const result = await this.transcribe(combined, options);
        yield { ...result, isFinal: false };

        // Keep accumulating (don't clear — Whisper works better with context)
        chunkDurationMs = 0;
      }
    }

    // Final transcription with all audio
    if (chunks.length > 0) {
      const combined = Buffer.concat(chunks);
      const result = await this.transcribe(combined, options);
      yield { ...result, isFinal: true };
    }
  }

  async isAvailable(): Promise<boolean> {
    return !!this.apiKey;
  }
}
