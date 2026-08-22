/**
 * VoiceService — core orchestrator for voice call lifecycle.
 *
 * Manages:
 *  - Outbound call initiation via TelephonyProvider
 *  - Inbound call webhook processing
 *  - Call recording storage (S3) and metadata persistence
 *  - Call history queries
 *  - TCPA/GDPR compliance enforcement
 */
import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';

import { CallRecording } from './entities/call-recording.entity';
import { TwilioTelephonyProvider } from './providers/twilio-telephony.provider';
import {
  CallDirection,
  CallStatus,
  CallWebhookEvent,
} from './interfaces/voice-provider.interface';
import {
  InitiateCallDto,
  ListCallsQueryDto,
  CallStatusFilter,
} from './dto/voice.dto';

@Injectable()
export class VoiceService {
  private readonly logger = new Logger(VoiceService.name);
  private readonly s3Bucket: string;
  private readonly retentionDays: number;

  constructor(
    @InjectRepository(CallRecording)
    private readonly callRecordingRepo: Repository<CallRecording>,
    private readonly telephony: TwilioTelephonyProvider,
    private readonly configService: ConfigService,
  ) {
    this.s3Bucket =
      this.configService.get<string>('VOICE_S3_BUCKET') ??
      'selligent-call-recordings';
    this.retentionDays =
      this.configService.get<number>('VOICE_RETENTION_DAYS') ?? 90;
  }

  // ─── Outbound Calls ────────────────────────────────────────────────────────

  /**
   * Initiate an outbound voice call.
   */
  async initiateCall(
    tenantId: string,
    dto: InitiateCallDto,
  ): Promise<CallRecording> {
    // TCPA compliance check
    if (!dto.prospectId) {
      this.logger.warn(
        'Outbound call without prospectId — TCPA compliance risk',
      );
    }

    const callerNumber =
      dto.from ?? this.configService.get<string>('TWILIO_PHONE_NUMBER') ?? '';

    const result = await this.telephony.makeCall({
      to: dto.to,
      from: callerNumber,
      record: dto.record !== false,
      timeout: dto.timeout ?? 30,
      metadata: {
        tenantId,
        prospectId: dto.prospectId,
        systemPrompt: dto.systemPrompt,
        voice: dto.voice,
        language: dto.language,
      },
    });

    // Persist call record
    const recording = this.callRecordingRepo.create({
      tenantId,
      callId: result.callId,
      direction: CallDirection.OUTBOUND,
      status: result.status,
      fromNumber: callerNumber,
      toNumber: dto.to,
      prospectId: dto.prospectId ?? null,
      s3Bucket: this.s3Bucket,
      retentionExpiresAt: this.calculateRetentionExpiry(),
      metadata: {
        systemPrompt: dto.systemPrompt,
        voice: dto.voice,
        language: dto.language ?? 'en-US',
      },
    });

    const saved = await this.callRecordingRepo.save(recording);

    this.logger.log(
      `Outbound call initiated — callId=${result.callId}, to=${dto.to}, tenant=${tenantId}`,
    );

    return saved;
  }

  // ─── Webhook Processing ────────────────────────────────────────────────────

  /**
   * Process a telephony webhook (call status update, recording ready, etc.).
   */
  async processWebhookEvent(payload: Record<string, unknown>): Promise<void> {
    const event = this.telephony.parseWebhookEvent(payload);
    if (!event) {
      this.logger.debug('Webhook payload produced no event — ignoring');
      return;
    }

    await this.updateCallStatus(event);

    // Handle recording URL if present
    if (event.recordingUrl) {
      await this.processRecordingUrl(event.callId, event.recordingUrl);
    }
  }

  /**
   * Update call recording status from a webhook event.
   */
  private async updateCallStatus(event: CallWebhookEvent): Promise<void> {
    const recording = await this.callRecordingRepo.findOne({
      where: { callId: event.callId },
    });

    if (!recording) {
      // Inbound call — create a new record
      if (event.direction === CallDirection.INBOUND) {
        const newRecording = this.callRecordingRepo.create({
          tenantId: 'pending', // Will be resolved by channel router
          callId: event.callId,
          direction: CallDirection.INBOUND,
          status: event.status,
          fromNumber: event.from,
          toNumber: event.to,
          s3Bucket: this.s3Bucket,
          retentionExpiresAt: this.calculateRetentionExpiry(),
          metadata: { rawEvent: event.rawPayload },
        });
        await this.callRecordingRepo.save(newRecording);
      }
      return;
    }

    recording.status = event.status;
    if (event.duration) {
      recording.durationSeconds = event.duration;
    }
    await this.callRecordingRepo.save(recording);

    this.logger.debug(`Call ${event.callId} status updated → ${event.status}`);
  }

  /**
   * Download a recording from the provider and store in S3.
   * Phase 2: implement actual S3 upload.
   */
  private async processRecordingUrl(
    callId: string,
    recordingUrl: string,
  ): Promise<void> {
    const recording = await this.callRecordingRepo.findOne({
      where: { callId },
    });

    if (!recording) return;

    // Phase 2: Download from recordingUrl, upload to S3
    // For now, store the provider URL as metadata
    const s3Key = `recordings/${recording.tenantId}/${callId}/${Date.now()}.wav`;
    recording.s3Key = s3Key;
    recording.metadata = {
      ...recording.metadata,
      providerRecordingUrl: recordingUrl,
      s3UploadPending: true,
    };

    await this.callRecordingRepo.save(recording);

    this.logger.log(
      `Recording URL received for call ${callId} — S3 upload pending (Phase 2)`,
    );
  }

  // ─── Call History ──────────────────────────────────────────────────────────

  /**
   * List call recordings for a tenant with filtering and pagination.
   */
  async listCalls(
    tenantId: string,
    query: ListCallsQueryDto,
  ): Promise<{ data: CallRecording[]; total: number }> {
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 100);

    const qb = this.callRecordingRepo
      .createQueryBuilder('call')
      .where('call.tenantId = :tenantId', { tenantId })
      .orderBy('call.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    if (query.status && query.status !== CallStatusFilter.ALL) {
      const statusMap: Record<string, CallStatus[]> = {
        [CallStatusFilter.ACTIVE]: [
          CallStatus.QUEUED,
          CallStatus.RINGING,
          CallStatus.IN_PROGRESS,
        ],
        [CallStatusFilter.COMPLETED]: [CallStatus.COMPLETED],
        [CallStatusFilter.FAILED]: [
          CallStatus.FAILED,
          CallStatus.BUSY,
          CallStatus.NO_ANSWER,
          CallStatus.CANCELLED,
        ],
      };
      const statuses = statusMap[query.status] ?? [];
      if (statuses.length > 0) {
        qb.andWhere('call.status IN (:...statuses)', { statuses });
      }
    }

    if (query.prospectId) {
      qb.andWhere('call.prospectId = :prospectId', {
        prospectId: query.prospectId,
      });
    }

    const [data, total] = await qb.getManyAndCount();
    return { data, total };
  }

  /**
   * Get a single call recording by ID.
   */
  async getCall(tenantId: string, id: string): Promise<CallRecording> {
    const recording = await this.callRecordingRepo.findOne({
      where: { id, tenantId },
    });
    if (!recording) {
      throw new NotFoundException(`Call recording ${id} not found`);
    }
    return recording;
  }

  /**
   * End an active call.
   */
  async hangUp(tenantId: string, callId: string): Promise<void> {
    const recording = await this.callRecordingRepo.findOne({
      where: { callId, tenantId },
    });
    if (!recording) {
      throw new NotFoundException(`Call ${callId} not found`);
    }

    await this.telephony.hangUp(callId);
    recording.status = CallStatus.COMPLETED;
    await this.callRecordingRepo.save(recording);
  }

  /**
   * Generate a pre-signed URL for downloading a call recording.
   * Phase 2: implement actual S3 pre-signed URL generation.
   */
  async getRecordingUrl(
    tenantId: string,
    id: string,
  ): Promise<{ url: string; expiresIn: number }> {
    const recording = await this.getCall(tenantId, id);

    if (!recording.s3Key) {
      throw new BadRequestException('No recording available for this call');
    }

    // Phase 2: Generate actual S3 pre-signed URL
    // For now, return the provider URL from metadata
    const providerUrl = (recording.metadata as Record<string, unknown>)
      .providerRecordingUrl as string;

    return {
      url: providerUrl ?? `s3://${recording.s3Bucket}/${recording.s3Key}`,
      expiresIn: 3600,
    };
  }

  // ─── Helpers ───────────────────────────────────────────────────────────────

  private calculateRetentionExpiry(): Date {
    const expiry = new Date();
    expiry.setDate(expiry.getDate() + this.retentionDays);
    return expiry;
  }
}
