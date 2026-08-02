import { Entity, Column, Index, Unique } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';

export interface WidgetBranding {
  primaryColor?: string;
  secondaryColor?: string;
  fontFamily?: string;
  borderRadius?: number;
  logoUrl?: string;
  avatarUrl?: string;
  companyName?: string;
}

export interface WidgetBehavior {
  autoOpen?: boolean;
  autoOpenDelaySeconds?: number;
  showOnMobile?: boolean;
  collectEmail?: boolean;
  collectPhone?: boolean;
  collectName?: boolean;
  position?: 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';
  offsetX?: number;
  offsetY?: number;
}

export interface WidgetLocalisation {
  greetingMessage?: string;
  inputPlaceholder?: string;
  offlineMessage?: string;
  language?: string;
  supportedLanguages?: string[];
}

/**
 * WidgetConfig entity — embeddable chat widget configuration per tenant.
 * One config per tenant (unique on tenant_id).
 */
@Entity('widget_configs')
@Unique('uq_widget_configs_tenant_id', ['tenantId'])
@Index('idx_widget_configs_tenant_id', ['tenantId'])
export class WidgetConfig extends BaseEntity {
  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;

  @Column({ name: 'allowed_domains', type: 'jsonb', default: [] })
  allowedDomains!: string[];

  @Column({ name: 'branding', type: 'jsonb', default: {} })
  branding!: WidgetBranding;

  @Column({ name: 'behavior', type: 'jsonb', default: {} })
  behavior!: WidgetBehavior;

  @Column({ name: 'localisation', type: 'jsonb', default: {} })
  localisation!: WidgetLocalisation;

  @Column({ name: 'knowledge_base_ids', type: 'jsonb', default: [] })
  knowledgeBaseIds!: string[];

  @Column({
    name: 'ai_persona_name',
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  aiPersonaName!: string | null;

  @Column({ name: 'ai_persona_prompt', type: 'text', nullable: true })
  aiPersonaPrompt!: string | null;

  @Column({ name: 'business_hours', type: 'jsonb', nullable: true })
  businessHours!: Record<
    string,
    { open: string; close: string; enabled: boolean }
  > | null;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata!: Record<string, unknown>;
}
