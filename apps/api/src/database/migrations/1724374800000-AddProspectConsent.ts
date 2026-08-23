import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds GDPR consent tracking fields to the prospects table:
 *  - consent_given_at   TIMESTAMPTZ  — when consent was recorded
 *  - consent_method     VARCHAR(100) — how consent was obtained (e.g. 'widget_checkbox', 'email_opt_in')
 *  - consent_scope      TEXT         — what the prospect consented to (e.g. 'marketing,ai_processing')
 */
export class AddProspectConsent1724374800000 implements MigrationInterface {
  name = 'AddProspectConsent1724374800000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "prospects"
        ADD COLUMN IF NOT EXISTS "consent_given_at"  TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS "consent_method"    VARCHAR(100),
        ADD COLUMN IF NOT EXISTS "consent_scope"     TEXT
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "prospects"
        DROP COLUMN IF EXISTS "consent_given_at",
        DROP COLUMN IF EXISTS "consent_method",
        DROP COLUMN IF EXISTS "consent_scope"
    `);
  }
}
