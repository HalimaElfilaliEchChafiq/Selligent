import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import {
  CallDirection,
  CallStatus,
} from '../interfaces/voice-provider.interface';

/**
 * CallRecording entity — stores metadata for voice call recordings.
 * Actual audio files are stored in S3; this entity holds the reference.
 */
@Entity('call_recordings')
@Index('idx_call_recordings_tenant_id', ['tenantId'])
@Index('idx_call_recordings_prospect_id', ['prospectId'])
@Index('idx_call_recordings_call_id', ['callId'])
@Index('idx_call_recordings_status', ['status'])
export class CallRecording extends BaseEntity {
  /** Provider-specific call SID/ID (e.g. Twilio CallSid) */
  @Column({ name: 'call_id', type: 'varchar', length: 255 })
  callId!: string;

  @Column({
    name: 'direction',
    type: 'enum',
    enum: CallDirection,
  })
  direction!: CallDirection;

  @Column({
    name: 'status',
    type: 'enum',
    enum: CallStatus,
    default: CallStatus.QUEUED,
  })
  status!: CallStatus;

  /** Caller phone number (E.164) */
  @Column({ name: 'from_number', type: 'varchar', length: 20 })
  fromNumber!: string;

  /** Recipient phone number (E.164) */
  @Column({ name: 'to_number', type: 'varchar', length: 20 })
  toNumber!: string;

  /** Associated prospect (nullable for unknown callers) */
  @Column({ name: 'prospect_id', type: 'uuid', nullable: true })
  prospectId!: string | null;

  /** Associated conversation (nullable) */
  @Column({ name: 'conversation_id', type: 'uuid', nullable: true })
  conversationId!: string | null;

  /** Call duration in seconds */
  @Column({ name: 'duration_seconds', type: 'int', default: 0 })
  durationSeconds!: number;

  /** S3 key for the recording file */
  @Column({ name: 's3_key', type: 'varchar', length: 1000, nullable: true })
  s3Key!: string | null;

  /** S3 bucket name */
  @Column({
    name: 's3_bucket',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  s3Bucket!: string | null;

  /** Recording file size in bytes */
  @Column({ name: 'file_size_bytes', type: 'bigint', default: 0 })
  fileSizeBytes!: number;

  /** Audio content type (e.g. audio/wav, audio/mp3) */
  @Column({
    name: 'content_type',
    type: 'varchar',
    length: 50,
    default: 'audio/wav',
  })
  contentType!: string;

  /** Full transcript of the call (populated after STT processing) */
  @Column({ name: 'transcript', type: 'text', nullable: true })
  transcript!: string | null;

  /** AI-generated call summary */
  @Column({ name: 'summary', type: 'text', nullable: true })
  summary!: string | null;

  /** Sentiment analysis result */
  @Column({ name: 'sentiment', type: 'varchar', length: 20, nullable: true })
  sentiment!: string | null;

  /** Pipeline latency metrics (for performance tracking) */
  @Column({ name: 'metrics', type: 'jsonb', default: {} })
  metrics!: Record<string, unknown>;

  /** TCPA/GDPR consent tracking */
  @Column({ name: 'consent_recorded', type: 'boolean', default: false })
  consentRecorded!: boolean;

  /** Retention policy: when this recording should be deleted */
  @Column({ name: 'retention_expires_at', type: 'timestamptz', nullable: true })
  retentionExpiresAt!: Date | null;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata!: Record<string, unknown>;
}
