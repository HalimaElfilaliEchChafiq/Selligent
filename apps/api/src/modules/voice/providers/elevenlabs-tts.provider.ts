/**
 * ElevenLabsTtsProvider — ElevenLabs API for text-to-speech synthesis.
 *
 * Supports:
 *  - Batch synthesis via /v1/text-to-speech/{voice_id}
 *  - Streaming synthesis via /v1/text-to-speech/{voice_id}/stream
 *  - Voice listing
 *
 * Env vars:
 *   ELEVENLABS_API_KEY
 *   ELEVENLABS_DEFAULT_VOICE_ID (default: 21m00Tcm4TlvDq8ikWAM — "Rachel")
 *   ELEVENLABS_MODEL            (default: eleven_multilingual_v2)
 */
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type {
  TextToSpeechProvider,
  TtsOptions,
  TtsResult,
} from '../interfaces/voice-provider.interface';

const ELEVENLABS_BASE = 'https://api.elevenlabs.io';

@Injectable()
export class ElevenLabsTtsProvider implements TextToSpeechProvider {
  readonly providerName = 'elevenlabs';
  private readonly logger = new Logger(ElevenLabsTtsProvider.name);
  private readonly apiKey: string;
  private readonly defaultVoiceId: string;
  private readonly defaultModel: string;

  constructor(private readonly configService: ConfigService) {
    this.apiKey = this.configService.get<string>('ELEVENLABS_API_KEY') ?? '';
    this.defaultVoiceId =
      this.configService.get<string>('ELEVENLABS_DEFAULT_VOICE_ID') ??
      '21m00Tcm4TlvDq8ikWAM'; // "Rachel"
    this.defaultModel =
      this.configService.get<string>('ELEVENLABS_MODEL') ??
      'eleven_multilingual_v2';
  }

  async synthesize(text: string, options?: TtsOptions): Promise<TtsResult> {
    if (!this.apiKey) {
      throw new Error('ELEVENLABS_API_KEY not configured — TTS unavailable');
    }

    const voiceId = options?.voice ?? this.defaultVoiceId;
    const url = `${ELEVENLABS_BASE}/v1/text-to-speech/${voiceId}`;
    const outputFormat = options?.outputFormat ?? 'mp3_44100_128';

    const startTime = Date.now();

    const response = await fetch(`${url}?output_format=${outputFormat}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'xi-api-key': this.apiKey,
      },
      body: JSON.stringify({
        text,
        model_id: options?.model ?? this.defaultModel,
        voice_settings: {
          stability: options?.stability ?? 0.5,
          similarity_boost: options?.similarityBoost ?? 0.75,
          style: 0,
          use_speaker_boost: true,
        },
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      this.logger.error(`ElevenLabs API error: ${error}`);
      throw new Error(`TTS synthesis failed: ${error}`);
    }

    const audioBuffer = Buffer.from(await response.arrayBuffer());
    const latencyMs = Date.now() - startTime;

    this.logger.debug(
      `TTS synthesized ${text.length} chars in ${latencyMs}ms — ${audioBuffer.length} bytes`,
    );

    return {
      audio: audioBuffer,
      contentType: this.getContentType(outputFormat),
      durationMs: this.estimateDurationMs(audioBuffer.length, outputFormat),
    };
  }

  async *synthesizeStream(
    text: string,
    options?: TtsOptions,
  ): AsyncGenerator<Buffer> {
    if (!this.apiKey) {
      throw new Error('ELEVENLABS_API_KEY not configured');
    }

    const voiceId = options?.voice ?? this.defaultVoiceId;
    const outputFormat = options?.outputFormat ?? 'mp3_44100_128';
    const url = `${ELEVENLABS_BASE}/v1/text-to-speech/${voiceId}/stream?output_format=${outputFormat}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'xi-api-key': this.apiKey,
      },
      body: JSON.stringify({
        text,
        model_id: options?.model ?? this.defaultModel,
        voice_settings: {
          stability: options?.stability ?? 0.5,
          similarity_boost: options?.similarityBoost ?? 0.75,
        },
      }),
    });

    if (!response.ok || !response.body) {
      const error = await response.text();
      throw new Error(`TTS stream failed: ${error}`);
    }

    // Node.js ReadableStream → chunks
    const reader = response.body.getReader();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        yield Buffer.from(value);
      }
    } finally {
      reader.releaseLock();
    }
  }

  async listVoices(): Promise<
    Array<{
      id: string;
      name: string;
      language: string;
      gender?: string;
      previewUrl?: string;
    }>
  > {
    if (!this.apiKey) return [];

    const response = await fetch(`${ELEVENLABS_BASE}/v1/voices`, {
      headers: { 'xi-api-key': this.apiKey },
    });

    if (!response.ok) return [];

    const data = (await response.json()) as {
      voices: Array<{
        voice_id: string;
        name: string;
        labels?: Record<string, string>;
        preview_url?: string;
      }>;
    };

    return data.voices.map((v) => ({
      id: v.voice_id,
      name: v.name,
      language: v.labels?.language ?? 'en',
      gender: v.labels?.gender,
      previewUrl: v.preview_url,
    }));
  }

  async isAvailable(): Promise<boolean> {
    return !!this.apiKey;
  }

  // ─── Helpers ───────────────────────────────────────────────────────────────

  private getContentType(format: string): string {
    if (format.startsWith('mp3')) return 'audio/mpeg';
    if (format.startsWith('pcm')) return 'audio/pcm';
    if (format.startsWith('ulaw')) return 'audio/basic';
    if (format.startsWith('ogg')) return 'audio/ogg';
    return 'audio/mpeg';
  }

  private estimateDurationMs(bytes: number, format: string): number {
    // Rough estimates based on format bitrate
    if (format.includes('128')) return (bytes / 16000) * 1000; // 128kbps
    if (format.includes('64')) return (bytes / 8000) * 1000; // 64kbps
    if (format.includes('pcm_16000')) return (bytes / 32000) * 1000; // 16kHz 16-bit
    return (bytes / 16000) * 1000; // Default estimate
  }
}
