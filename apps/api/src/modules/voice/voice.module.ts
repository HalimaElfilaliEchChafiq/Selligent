/**
 * VoiceModule — AI-powered voice call system (Phase 2 priority).
 *
 * Sub-systems:
 *  - TwilioTelephonyProvider: Inbound/outbound calls via Twilio Voice API
 *  - WhisperSttProvider:      Speech-to-text via OpenAI Whisper
 *  - ElevenLabsTtsProvider:   Text-to-speech via ElevenLabs
 *  - VoicePipelineService:    Real-time STT → LLM → TTS (<500ms target)
 *  - VoiceService:            Call lifecycle, recording storage, compliance
 *  - VoiceController:         REST + webhook endpoints
 *
 * Status: Module structure and interfaces are production-grade.
 * Phase 2 items:
 *  - S3 upload integration for call recordings
 *  - WebSocket media stream gateway (Twilio bidirectional)
 *  - LLM integration in VoicePipelineService (ModelRouterService)
 *  - Automated retention cleanup cron job
 */
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';

// ── Entity ────────────────────────────────────────────────────────────────────
import { CallRecording } from './entities/call-recording.entity';

// ── Providers ─────────────────────────────────────────────────────────────────
import { TwilioTelephonyProvider } from './providers/twilio-telephony.provider';
import { WhisperSttProvider } from './providers/whisper-stt.provider';
import { ElevenLabsTtsProvider } from './providers/elevenlabs-tts.provider';

// ── Services ──────────────────────────────────────────────────────────────────
import { VoiceService } from './voice.service';
import { VoicePipelineService } from './voice-pipeline.service';

// ── Controller ────────────────────────────────────────────────────────────────
import { VoiceController } from './voice.controller';

@Module({
  imports: [ConfigModule, TypeOrmModule.forFeature([CallRecording])],
  controllers: [VoiceController],
  providers: [
    // ── Vendor providers ──────────────────────────────────────────────────
    TwilioTelephonyProvider,
    WhisperSttProvider,
    ElevenLabsTtsProvider,

    // ── Core services ─────────────────────────────────────────────────────
    VoiceService,
    VoicePipelineService,
  ],
  exports: [VoiceService, VoicePipelineService],
})
export class VoiceModule {}
