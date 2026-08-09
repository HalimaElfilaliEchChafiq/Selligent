import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration: CrmOpportunityLinksAndExchangeRates
 *
 * Changes:
 *  1. activities   — add opportunity_id (nullable UUID FK → opportunities)
 *  2. tasks        — add opportunity_id (nullable UUID FK → opportunities)
 *  3. exchange_rates — new table for tenant-managed FX rates
 */
export class CrmOpportunityLinksAndExchangeRates1785706500000 implements MigrationInterface {
  name = 'CrmOpportunityLinksAndExchangeRates1785706500000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ── 1. activities.opportunity_id ─────────────────────────────────────────
    await queryRunner.query(
      `ALTER TABLE "activities" ADD COLUMN "opportunity_id" uuid`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_activities_opportunity_id_fk" ON "activities" ("opportunity_id")`,
    );
    await queryRunner.query(
      `ALTER TABLE "activities"
         ADD CONSTRAINT "fk_activities_opportunity_id"
         FOREIGN KEY ("opportunity_id")
         REFERENCES "opportunities"("id")
         ON DELETE CASCADE`,
    );

    // ── 2. tasks.opportunity_id ──────────────────────────────────────────────
    await queryRunner.query(
      `ALTER TABLE "tasks" ADD COLUMN "opportunity_id" uuid`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_tasks_opportunity_id_fk" ON "tasks" ("opportunity_id")`,
    );
    await queryRunner.query(
      `ALTER TABLE "tasks"
         ADD CONSTRAINT "fk_tasks_opportunity_id"
         FOREIGN KEY ("opportunity_id")
         REFERENCES "opportunities"("id")
         ON DELETE CASCADE`,
    );

    // ── 3. exchange_rates table ──────────────────────────────────────────────
    await queryRunner.query(
      `CREATE TABLE "exchange_rates" (
         "id"              uuid          NOT NULL DEFAULT uuid_generate_v4(),
         "tenant_id"       uuid          NOT NULL,
         "from_currency"   varchar(3)    NOT NULL,
         "to_currency"     varchar(3)    NOT NULL,
         "rate"            numeric(20,6) NOT NULL,
         "effective_date"  date          NOT NULL,
         "created_at"      TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
         "updated_at"      TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
         CONSTRAINT "pk_exchange_rates" PRIMARY KEY ("id")
       )`,
    );

    // Indexes on exchange_rates
    await queryRunner.query(
      `CREATE INDEX "idx_exchange_rates_tenant_id" ON "exchange_rates" ("tenant_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_exchange_rates_tenant_id_fk" ON "exchange_rates" ("tenant_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_exchange_rates_tenant_pair"
         ON "exchange_rates" ("tenant_id", "from_currency", "to_currency")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_exchange_rates_effective_date" ON "exchange_rates" ("effective_date")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop exchange_rates
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."idx_exchange_rates_effective_date"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."idx_exchange_rates_tenant_pair"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."idx_exchange_rates_tenant_id_fk"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."idx_exchange_rates_tenant_id"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "exchange_rates"`);

    // Drop tasks.opportunity_id
    await queryRunner.query(
      `ALTER TABLE "tasks" DROP CONSTRAINT IF EXISTS "fk_tasks_opportunity_id"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."idx_tasks_opportunity_id_fk"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tasks" DROP COLUMN IF EXISTS "opportunity_id"`,
    );

    // Drop activities.opportunity_id
    await queryRunner.query(
      `ALTER TABLE "activities" DROP CONSTRAINT IF EXISTS "fk_activities_opportunity_id"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."idx_activities_opportunity_id_fk"`,
    );
    await queryRunner.query(
      `ALTER TABLE "activities" DROP COLUMN IF EXISTS "opportunity_id"`,
    );
  }
}
