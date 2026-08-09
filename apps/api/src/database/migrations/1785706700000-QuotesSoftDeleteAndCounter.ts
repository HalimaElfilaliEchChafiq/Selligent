import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration: Quotes — add soft-delete column + quote_counter table.
 *
 * Changes:
 *  1. Add deleted_at to quotes
 *  2. Add deleted_at to quote_line_items
 *  3. Create quote_counters table for per-tenant sequential numbering
 */
export class QuotesSoftDeleteAndCounter1785706700000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Soft delete on quotes
    await queryRunner.query(`
      ALTER TABLE quotes
        ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ
    `);

    // 2. Soft delete on quote_line_items
    await queryRunner.query(`
      ALTER TABLE quote_line_items
        ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ
    `);

    // 3. Quote counters for sequential numbering (if not relying on COUNT)
    //    This table is optional — current impl uses COUNT(*) per year.
    //    Kept here for future migration to atomic sequences.
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS quote_counters (
        tenant_id UUID NOT NULL,
        year      INTEGER NOT NULL,
        counter   INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (tenant_id, year)
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS quote_counters`);
    await queryRunner.query(
      `ALTER TABLE quote_line_items DROP COLUMN IF EXISTS deleted_at`,
    );
    await queryRunner.query(
      `ALTER TABLE quotes DROP COLUMN IF EXISTS deleted_at`,
    );
  }
}
