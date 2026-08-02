import {
  Entity,
  Column,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { Tenant } from '../../tenants/entities/tenant.entity';
import { User } from '../../users/entities/user.entity';

export enum ProspectSource {
  WIDGET = 'widget',
  WHATSAPP = 'whatsapp',
  EMAIL = 'email',
  PHONE = 'phone',
  MANUAL = 'manual',
  API = 'api',
  FACEBOOK = 'facebook',
  INSTAGRAM = 'instagram',
  TELEGRAM = 'telegram',
}

export enum ProspectStatus {
  NEW = 'new',
  CONTACTED = 'contacted',
  QUALIFIED = 'qualified',
  CONVERTED = 'converted',
  LOST = 'lost',
}

export interface ProspectMetadata {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  referrerUrl?: string;
  tags?: string[];
  customFields?: Record<string, unknown>;
  [key: string]: unknown;
}

@Entity('prospects')
@Index('idx_prospects_tenant_status', ['tenantId', 'status'])
@Index('idx_prospects_tenant_assigned', ['tenantId', 'assignedToId'])
@Index('idx_prospects_email', ['email'])
export class Prospect extends BaseEntity {
  @Column({ name: 'name', type: 'varchar', length: 255 })
  name!: string;

  @Column({ name: 'company', type: 'varchar', length: 255, nullable: true })
  company!: string | null;

  @Column({ name: 'email', type: 'varchar', length: 255, nullable: true })
  email!: string | null;

  @Column({ name: 'phone', type: 'varchar', length: 20, nullable: true })
  phone!: string | null;

  @Column({ name: 'country', type: 'varchar', length: 100, nullable: true })
  country!: string | null;

  @Column({ name: 'city', type: 'varchar', length: 100, nullable: true })
  city!: string | null;

  @Column({ name: 'language', type: 'varchar', length: 10, nullable: true })
  language!: string | null;

  @Column({
    name: 'source',
    type: 'enum',
    enum: ProspectSource,
    default: ProspectSource.MANUAL,
  })
  source!: ProspectSource;

  @Column({
    name: 'ai_score',
    type: 'decimal',
    precision: 5,
    scale: 2,
    nullable: true,
  })
  aiScore!: number | null;

  @Column({
    name: 'status',
    type: 'enum',
    enum: ProspectStatus,
    default: ProspectStatus.NEW,
  })
  status!: ProspectStatus;

  @Column({ name: 'assigned_to_id', type: 'uuid', nullable: true })
  @Index('idx_prospects_assigned_to_id')
  assignedToId!: string | null;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata!: ProspectMetadata;

  @Column({ name: 'linkedin_url', type: 'text', nullable: true })
  linkedinUrl!: string | null;

  @Column({ name: 'website', type: 'varchar', length: 255, nullable: true })
  website!: string | null;

  @Column({ name: 'job_title', type: 'varchar', length: 255, nullable: true })
  jobTitle!: string | null;

  @Column({ name: 'industry', type: 'varchar', length: 100, nullable: true })
  industry!: string | null;

  @Column({ name: 'company_size', type: 'varchar', length: 50, nullable: true })
  companySize!: string | null;

  @Column({
    name: 'annual_revenue',
    type: 'decimal',
    precision: 15,
    scale: 2,
    nullable: true,
  })
  annualRevenue!: number | null;

  @Column({ name: 'last_contacted_at', type: 'timestamptz', nullable: true })
  lastContactedAt!: Date | null;

  @ManyToOne(() => Tenant, (tenant) => tenant.prospects, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'tenant_id' })
  tenant!: Tenant;

  @ManyToOne(() => User, (user) => user.assignedProspects, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'assigned_to_id' })
  assignedTo!: User | null;

  @OneToMany('Conversation', 'prospect')
  conversations!: unknown[];

  @OneToMany('ProspectNote', 'prospect')
  notes!: unknown[];

  @OneToMany('Opportunity', 'prospect')
  opportunities!: unknown[];
}
