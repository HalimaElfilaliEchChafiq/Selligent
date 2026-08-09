import {
  Entity,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Stores tenant-managed currency exchange rates.
 * Used by CurrencyService to convert opportunity values to the tenant's base currency
 * when computing pipeline analytics.
 *
 * Convention: a rate of 1.25 for USD→EUR means 1 USD = 1.25 EUR.
 * Tenants should store rates relative to their base currency.
 *
 * When multiple rates exist for the same currency pair and tenant, the most recent
 * record with effectiveDate ≤ today is used (latest-wins).
 */
@Entity('exchange_rates')
@Index('idx_exchange_rates_tenant_id', ['tenantId'])
@Index('idx_exchange_rates_tenant_pair', [
  'tenantId',
  'fromCurrency',
  'toCurrency',
])
@Index('idx_exchange_rates_effective_date', ['effectiveDate'])
export class ExchangeRate {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'tenant_id', type: 'uuid' })
  @Index('idx_exchange_rates_tenant_id_fk')
  tenantId!: string;

  @Column({ name: 'from_currency', type: 'varchar', length: 3 })
  fromCurrency!: string;

  @Column({ name: 'to_currency', type: 'varchar', length: 3 })
  toCurrency!: string;

  @Column({
    name: 'rate',
    type: 'decimal',
    precision: 20,
    scale: 6,
  })
  rate!: number;

  /**
   * The date from which this rate is valid.
   * The system picks the most recent rate whose effectiveDate ≤ today.
   */
  @Column({ name: 'effective_date', type: 'date' })
  effectiveDate!: Date;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
