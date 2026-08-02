import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import type { TenantSettings } from './tenant-settings.interface';

export enum TenantStatus {
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  DELETED = 'deleted',
}

@Entity('tenants')
@Index('idx_tenants_slug', ['slug'], { unique: true })
@Index('idx_tenants_domain', ['domain'], { unique: true })
@Index('idx_tenants_status', ['status'])
export class Tenant {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'name', type: 'varchar', length: 255 })
  name!: string;

  @Column({ name: 'slug', type: 'varchar', length: 100, unique: true })
  slug!: string;

  @Column({
    name: 'domain',
    type: 'varchar',
    length: 255,
    unique: true,
    nullable: true,
  })
  domain!: string | null;

  @Column({ name: 'logo_url', type: 'text', nullable: true })
  logoUrl!: string | null;

  @Column({ name: 'plan_id', type: 'uuid', nullable: true })
  @Index('idx_tenants_plan_id')
  planId!: string | null;

  @Column({
    name: 'status',
    type: 'enum',
    enum: TenantStatus,
    default: TenantStatus.ACTIVE,
  })
  status!: TenantStatus;

  @Column({ name: 'settings', type: 'jsonb', default: {} })
  settings!: TenantSettings;

  @Column({ name: 'timezone', type: 'varchar', length: 50, default: 'UTC' })
  timezone!: string;

  @Column({
    name: 'default_language',
    type: 'varchar',
    length: 10,
    default: 'en',
  })
  defaultLanguage!: string;

  @Column({
    name: 'default_currency',
    type: 'varchar',
    length: 3,
    default: 'USD',
  })
  defaultCurrency!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;

  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deletedAt!: Date | null;

  @OneToMany('User', 'tenant')
  users!: unknown[];

  @OneToMany('Prospect', 'tenant')
  prospects!: unknown[];
}
