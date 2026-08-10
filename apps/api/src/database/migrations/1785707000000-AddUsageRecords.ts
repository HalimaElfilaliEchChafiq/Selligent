import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration: AddUsageRecords
 *
 * Creates the usage_records table for per-tenant daily usage metering.
 * Used by UsageMeterService to track conversations, AI tokens, storage,
 * users, emails, SMS, and API calls against plan limits.
 *
 * Key design:
 *  - Unique constraint on (tenant_id, date) enables safe upserts
 *  - ai_tokens and storage_bytes use BIGINT for large values
 *  - All counters default to 0 so INSERT … ON CONFLICT DO UPDATE is clean
 */
export class AddUsageRecords1785707000000 implements MigrationInterface {
  name = 'AddUsageRecords1785707000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "usage_records" (
        "id"            uuid                     NOT NULL DEFAULT uuid_generate_v4(),
        "tenant_id"     uuid                     NOT NULL,
        "date"          date                     NOT NULL,
        "conversations" integer                  NOT NULL DEFAULT 0,
        "ai_tokens"     bigint                   NOT NULL DEFAULT 0,
        "storage_bytes" bigint                   NOT NULL DEFAULT 0,
        "users"         integer                  NOT NULL DEFAULT 0,
        "emails_sent"   integer                  NOT NULL DEFAULT 0,
        "sms_sent"      integer                  NOT NULL DEFAULT 0,
        "api_calls"     integer                  NOT NULL DEFAULT 0,
        "metadata"      jsonb                    NOT NULL DEFAULT '{}',
        "created_at"    TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at"    TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_usage_records" PRIMARY KEY ("id")
      )
    `);

    // Unique index enables efficient upserts: INSERT … ON CONFLICT (tenant_id, date) DO UPDATE
    await queryRunner.query(`
      CREATE UNIQUE INDEX "idx_usage_records_tenant_date"
        ON "usage_records" ("tenant_id", "date")
    `);

    await queryRunner.query(`
      CREATE INDEX "idx_usage_records_tenant_id"
        ON "usage_records" ("tenant_id")
    `);

    await queryRunner.query(`
      CREATE INDEX "idx_usage_records_tenant_id_fk"
        ON "usage_records" ("tenant_id")
    `);

    // Foreign key to tenants (cascade delete — remove usage records when tenant is deleted)
    await queryRunner.query(`
      ALTER TABLE "usage_records"
        ADD CONSTRAINT "FK_usage_records_tenant_id"
        FOREIGN KEY ("tenant_id")
        REFERENCES "tenants" ("id")
        ON DELETE CASCADE
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP CONSTRAINT "FK_usage_records_tenant_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_usage_records_tenant_id_fk"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_usage_records_tenant_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_usage_records_tenant_date"`,
    );
    await queryRunner.query(`DROP TABLE "usage_records"`);
  }
}
