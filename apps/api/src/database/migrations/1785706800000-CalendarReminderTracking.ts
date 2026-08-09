import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration: Calendar — reminder tracking + 1h reminder flag.
 *
 * The core calendar_connections and appointments tables were created
 * in earlier migrations. This migration adds:
 *  1. reminder_24h_sent column (track 24h reminder)
 *  2. reminder_1h_sent  column (track 1h reminder separate from reminderSent)
 *  3. CALENDAR_ENCRYPTION_KEY note in comments
 *
 * NOTE: Generate CALENDAR_ENCRYPTION_KEY with:
 *   openssl rand -hex 32
 *   and add to .env before running this migration.
 */
export class CalendarReminderTracking1785706800000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add separate tracking columns for each reminder window
    await queryRunner.query(`
      ALTER TABLE appointments
        ADD COLUMN IF NOT EXISTS reminder_24h_sent BOOLEAN NOT NULL DEFAULT FALSE,
        ADD COLUMN IF NOT EXISTS reminder_1h_sent  BOOLEAN NOT NULL DEFAULT FALSE
    `);

    // Index for reminder scheduler query
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_appointments_reminders
        ON appointments (tenant_id, status, start_time)
        WHERE reminder_sent = FALSE AND deleted_at IS NULL
    `);

    // Ensure calendar_connections has the externalUserId column
    await queryRunner.query(`
      ALTER TABLE calendar_connections
        ADD COLUMN IF NOT EXISTS external_user_id VARCHAR(500)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_appointments_reminders`);
    await queryRunner.query(`
      ALTER TABLE appointments
        DROP COLUMN IF EXISTS reminder_24h_sent,
        DROP COLUMN IF EXISTS reminder_1h_sent
    `);
    await queryRunner.query(`
      ALTER TABLE calendar_connections
        DROP COLUMN IF EXISTS external_user_id
    `);
  }
}
