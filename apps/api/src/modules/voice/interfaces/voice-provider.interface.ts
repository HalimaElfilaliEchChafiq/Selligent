/**
 * Voice AI — provider interfaces.
 *
 * Defines the contracts for telephony, speech-to-text, and text-to-speech
 * providers, allowing plug-and-play swapping between vendors.
 */

// ─── Telephony Provider ───────────────────────────────────────────────────────

export enum CallDirection {
  INBOUND = 'inbound',
  OUTBOUND = 'outbound',
}

export enum CallStatus {
  QUEUED = 'queued',
  RINGING = 'ringing',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
  BUSY = 'busy',
  NO_ANSWER = 'no_answer',
  CANCELLED = 'cancelled',
}

export interface CallOptions {
  /** Target phone number (E.164 format) */
  to: string;
  /** Caller ID phone number (E.164 format) */
  from: string;
  /** Webhook URL for call status updates */
  statusCallbackUrl?: string;
  /** Whether to record the call */
  record?: boolean;
  /** Max call duration in seconds (default: 3600) */
  timeout?: number;
  /** Custom metadata to attach to the call */
  metadata?: Record<string, unknown>;
}

export interface CallResult {
  /** Provider-specific call SID/ID */
  callId: string;
  /** Current call status */
  status: CallStatus;
  /** Call direction */
  direction: CallDirection;
  /** Call duration in seconds (available after completion) */
  duration?: number;
  /** Recording URL (if recording was enabled) */
  recordingUrl?: string;
}

export interface TelephonyProvider {
  readonly providerName: string;

  /** Initiate an outbound call */
  makeCall(options: CallOptions): Promise<CallResult>;

  /** End an active call */
  hangUp(callId: string): Promise<void>;

  /** Transfer an active call to another number or agent */
  transferCall(callId: string, to: string): Promise<void>;

  /** Generate TwiML/instruction XML for handling inbound calls */
  generateCallInstructions(config: CallFlowConfig): string;

  /** Verify webhook authenticity */
  verifyWebhook(rawBody: Buffer, headers: Record<string, string>): boolean;

  /** Parse a webhook payload into a normalized call event */
  parseWebhookEvent(payload: Record<string, unknown>): CallWebhookEvent | null;
}

export interface CallFlowConfig {
  /** Greeting message (played via TTS) */
  greeting?: string;
  /** URL to stream audio to for STT processing */
  streamUrl?: string;
  /** Whether to record the call */
  record?: boolean;
  /** URL for recording status callback */
  recordingStatusCallback?: string;
  /** Hold music URL */
  holdMusicUrl?: string;
  /** Max silence duration before timeout (seconds) */
  maxSilence?: number;
}

export interface CallWebhookEvent {
  callId: string;
  status: CallStatus;
  direction: CallDirection;
  from: string;
  to: string;
  duration?: number;
  recordingUrl?: string;
  /** Raw provider payload for traceability */
  rawPayload: Record<string, unknown>;
}

// ─── Speech-to-Text Provider ──────────────────────────────────────────────────

export interface SttOptions {
  /** Audio language (BCP-47 code, e.g. 'en-US') */
  language?: string;
  /** Audio sample rate in Hz (default: 16000) */
  sampleRate?: number;
  /** Audio encoding (e.g. 'LINEAR16', 'MULAW', 'OGG_OPUS') */
  encoding?: string;
  /** Enable profanity filtering */
  profanityFilter?: boolean;
  /** Enable automatic punctuation */
  automaticPunctuation?: boolean;
  /** Provide context phrases for better recognition */
  phraseHints?: string[];
}

export interface SttResult {
  /** Transcribed text */
  transcript: string;
  /** Confidence score (0-1) */
  confidence: number;
  /** Whether this is a final result (vs. interim) */
  isFinal: boolean;
  /** Duration of audio processed (ms) */
  audioDurationMs?: number;
  /** Individual word timings (if available) */
  words?: Array<{
    word: string;
    startMs: number;
    endMs: number;
    confidence: number;
  }>;
}

export interface SpeechToTextProvider {
  readonly providerName: string;

  /** Transcribe a complete audio buffer */
  transcribe(audio: Buffer, options?: SttOptions): Promise<SttResult>;

  /**
   * Open a streaming transcription session.
   * Returns an async generator that yields interim and final results.
   */
  transcribeStream(
    audioStream: AsyncIterable<Buffer>,
    options?: SttOptions,
  ): AsyncGenerator<SttResult>;

  /** Check if the provider is available and properly configured */
  isAvailable(): Promise<boolean>;
}

// ─── Text-to-Speech Provider ──────────────────────────────────────────────────

export interface TtsOptions {
  /** Voice ID or name */
  voice?: string;
  /** Audio output format ('mp3', 'pcm_16000', 'mulaw_8000', 'ogg_opus') */
  outputFormat?: string;
  /** Speaking speed (0.5 = half speed, 2.0 = double speed) */
  speed?: number;
  /** Pitch adjustment (-20 to +20 semitones) */
  pitch?: number;
  /** Model/quality tier (e.g. 'eleven_multilingual_v2', 'neural') */
  model?: string;
  /** Stability (ElevenLabs: 0-1, higher = more stable/less expressive) */
  stability?: number;
  /** Similarity boost (ElevenLabs: 0-1) */
  similarityBoost?: number;
}

export interface TtsResult {
  /** Synthesized audio data */
  audio: Buffer;
  /** Audio content type (e.g. 'audio/mpeg', 'audio/pcm') */
  contentType: string;
  /** Audio duration in milliseconds */
  durationMs: number;
}

export interface TextToSpeechProvider {
  readonly providerName: string;

  /** Synthesize speech from text */
  synthesize(text: string, options?: TtsOptions): Promise<TtsResult>;

  /**
   * Stream synthesized speech (for low-latency playback).
   * Yields audio chunks as they're generated.
   */
  synthesizeStream(text: string, options?: TtsOptions): AsyncGenerator<Buffer>;

  /** List available voices */
  listVoices(): Promise<
    Array<{
      id: string;
      name: string;
      language: string;
      gender?: string;
      previewUrl?: string;
    }>
  >;

  /** Check if the provider is available */
  isAvailable(): Promise<boolean>;
}

// ─── Voice Pipeline (STT → LLM → TTS) ────────────────────────────────────────

export interface VoicePipelineConfig {
  /** STT language */
  language: string;
  /** TTS voice ID */
  voice: string;
  /** LLM system prompt for the voice agent */
  systemPrompt: string;
  /** Max response length (tokens) */
  maxResponseTokens?: number;
  /** Silence threshold before processing (ms) */
  silenceThresholdMs?: number;
  /** End-of-speech detection timeout (ms) */
  endOfSpeechTimeoutMs?: number;
  /** Target end-to-end latency (ms) — pipeline will optimize for this */
  targetLatencyMs?: number;
}

export interface VoicePipelineMetrics {
  /** STT processing time (ms) */
  sttLatencyMs: number;
  /** LLM inference time (ms) */
  llmLatencyMs: number;
  /** TTS synthesis time to first byte (ms) */
  ttsFirstByteMs: number;
  /** Total end-to-end latency (ms) */
  totalLatencyMs: number;
  /** Total turn count in the conversation */
  turnCount: number;
}
