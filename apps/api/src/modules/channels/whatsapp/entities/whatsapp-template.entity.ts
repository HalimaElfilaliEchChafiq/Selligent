import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '../../../../common/entities/base.entity';

export enum WhatsAppTemplateCategory {
  MARKETING = 'MARKETING',
  UTILITY = 'UTILITY',
  AUTHENTICATION = 'AUTHENTICATION',
}

export enum WhatsAppTemplateStatus {
  DRAFT = 'draft',
  PENDING_REVIEW = 'pending_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  PAUSED = 'paused',
  DISABLED = 'disabled',
}

export enum WhatsAppComponentType {
  HEADER = 'HEADER',
  BODY = 'BODY',
  FOOTER = 'FOOTER',
  BUTTONS = 'BUTTONS',
}

export interface WhatsAppTemplateComponent {
  type: WhatsAppComponentType;
  /** 'TEXT', 'IMAGE', 'DOCUMENT', 'VIDEO' (for HEADER) */
  format?: string;
  /** Text content with {{1}}, {{2}} positional variables */
  text?: string;
  /** Button sub-components */
  buttons?: Array<{
    type: 'PHONE_NUMBER' | 'URL' | 'QUICK_REPLY';
    text: string;
    phoneNumber?: string;
    url?: string;
  }>;
  /** Example variable values (required by Meta for review) */
  example?: {
    headerText?: string[];
    bodyText?: string[][];
    headerHandle?: string[];
  };
}

/**
 * WhatsAppTemplate entity — stores locally-managed WhatsApp Business message templates.
 * Templates must be approved by Meta before they can be used for outbound messaging
 * outside the 24-hour customer service window.
 */
@Entity('whatsapp_templates')
@Index('idx_whatsapp_templates_tenant_id', ['tenantId'])
@Index('idx_whatsapp_templates_name_lang', ['tenantId', 'name', 'language'], {
  unique: true,
})
@Index('idx_whatsapp_templates_status', ['status'])
export class WhatsAppTemplate extends BaseEntity {
  @Column({ name: 'name', type: 'varchar', length: 512 })
  name!: string;

  @Column({ name: 'language', type: 'varchar', length: 10, default: 'en_US' })
  language!: string;

  @Column({
    name: 'category',
    type: 'enum',
    enum: WhatsAppTemplateCategory,
    default: WhatsAppTemplateCategory.UTILITY,
  })
  category!: WhatsAppTemplateCategory;

  @Column({
    name: 'status',
    type: 'enum',
    enum: WhatsAppTemplateStatus,
    default: WhatsAppTemplateStatus.DRAFT,
  })
  status!: WhatsAppTemplateStatus;

  @Column({ name: 'components', type: 'jsonb', default: [] })
  components!: WhatsAppTemplateComponent[];

  /** Meta's template ID after submission (null until submitted) */
  @Column({ name: 'meta_template_id', type: 'varchar', nullable: true })
  metaTemplateId!: string | null;

  /** Rejection reason from Meta review (if any) */
  @Column({
    name: 'rejection_reason',
    type: 'varchar',
    length: 1000,
    nullable: true,
  })
  rejectionReason!: string | null;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata!: Record<string, unknown>;
}
