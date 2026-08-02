import { Entity, Column, Index, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { CrmConnection } from './crm-connection.entity';
import { CrmProvider } from './crm-connection.entity';

export enum FieldMappingDirection {
  TO_CRM = 'to_crm',
  FROM_CRM = 'from_crm',
  BIDIRECTIONAL = 'bidirectional',
}

export enum MappedEntityType {
  PROSPECT = 'prospect',
  CONTACT = 'contact',
  DEAL = 'deal',
  OPPORTUNITY = 'opportunity',
  ACTIVITY = 'activity',
  COMPANY = 'company',
}

/**
 * FieldMapping entity — configures how Selligent fields map to external CRM fields.
 * Supports bidirectional field-level transformation rules.
 */
@Entity('field_mappings')
@Index('idx_field_mappings_tenant_id', ['tenantId'])
@Index('idx_field_mappings_connection_id', ['connectionId'])
@Index('idx_field_mappings_entity_type', ['entityType'])
export class FieldMapping extends BaseEntity {
  @Column({ name: 'connection_id', type: 'uuid' })
  @Index('idx_field_mappings_connection_id_fk')
  connectionId!: string;

  @Column({
    name: 'provider',
    type: 'enum',
    enum: CrmProvider,
  })
  provider!: CrmProvider;

  @Column({
    name: 'entity_type',
    type: 'enum',
    enum: MappedEntityType,
  })
  entityType!: MappedEntityType;

  @Column({ name: 'selligent_field', type: 'varchar', length: 255 })
  selligentField!: string;

  @Column({ name: 'crm_field', type: 'varchar', length: 255 })
  crmField!: string;

  @Column({
    name: 'direction',
    type: 'enum',
    enum: FieldMappingDirection,
    default: FieldMappingDirection.BIDIRECTIONAL,
  })
  direction!: FieldMappingDirection;

  @Column({ name: 'is_required', type: 'boolean', default: false })
  isRequired!: boolean;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;

  @Column({ name: 'transform_expression', type: 'text', nullable: true })
  transformExpression!: string | null;

  @Column({ name: 'default_value', type: 'jsonb', nullable: true })
  defaultValue!: unknown;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata!: Record<string, unknown>;

  // ── Relations ──────────────────────────────────────────────────────────────
  @ManyToOne(() => CrmConnection, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'connection_id' })
  connection!: CrmConnection;
}
