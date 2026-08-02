import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';

export enum EmailTemplateType {
  TRANSACTIONAL = 'transactional',
  MARKETING = 'marketing',
  AI_GENERATED = 'ai_generated',
  SEQUENCE = 'sequence',
}

export enum EmailTemplateStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  ARCHIVED = 'archived',
}

export interface EmailTemplateVariable {
  name?: string;
  label?: string;
  defaultValue?: string;
  required?: boolean;
}

/**
 * EmailTemplate entity — reusable email templates with variable substitution.
 * Supports AI-generated content and Handlebars/Mustache-style variables.
 */
@Entity('email_templates')
@Index('idx_email_templates_tenant_id', ['tenantId'])
@Index('idx_email_templates_type', ['type'])
@Index('idx_email_templates_status', ['status'])
export class EmailTemplate extends BaseEntity {
  @Column({ name: 'name', type: 'varchar', length: 255 })
  name!: string;

  @Column({ name: 'subject', type: 'varchar', length: 500 })
  subject!: string;

  @Column({
    name: 'preview_text',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  previewText!: string | null;

  @Column({
    name: 'type',
    type: 'enum',
    enum: EmailTemplateType,
    default: EmailTemplateType.TRANSACTIONAL,
  })
  type!: EmailTemplateType;

  @Column({
    name: 'status',
    type: 'enum',
    enum: EmailTemplateStatus,
    default: EmailTemplateStatus.DRAFT,
  })
  status!: EmailTemplateStatus;

  @Column({ name: 'html_content', type: 'text' })
  htmlContent!: string;

  @Column({ name: 'text_content', type: 'text', nullable: true })
  textContent!: string | null;

  @Column({ name: 'variables', type: 'jsonb', default: [] })
  variables!: EmailTemplateVariable[];

  @Column({ name: 'language', type: 'varchar', length: 10, default: 'en' })
  language!: string;

  @Column({ name: 'tags', type: 'jsonb', default: [] })
  tags!: string[];

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata!: Record<string, unknown>;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  @Index('idx_email_templates_created_by_id')
  createdById!: string | null;
}
