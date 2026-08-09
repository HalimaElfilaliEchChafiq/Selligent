import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration: Products — FTS, embeddings, promotions
 *
 * 1. product_promotions table
 * 2. Add search_vector (tsvector) + GIN index to products
 * 3. Add embedding (text) + embedded_at to products
 * 4. Add DB trigger to auto-update search_vector on INSERT/UPDATE
 * 5. Backfill search_vector for existing rows
 *
 * NOTE on pgvector:
 *   The embedding column is stored as TEXT and cast to vector() at query time.
 *   To enable native vector indexing, run:
 *     CREATE EXTENSION IF NOT EXISTS vector;
 *   and alter the column after this migration:
 *     ALTER TABLE products ALTER COLUMN embedding TYPE vector(1536) USING embedding::vector;
 *     CREATE INDEX idx_products_embedding ON products USING ivfflat (embedding vector_cosine_ops);
 */
export class ProductsFtsEmbeddingsPromotions1785706600000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // ── 1. Create product_promotions table ─────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS product_promotions (
        id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id       UUID        NOT NULL,
        product_id      UUID        NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        name            VARCHAR(255) NOT NULL,
        description     TEXT,
        discount_percent DECIMAL(5,2),
        discount_amount  DECIMAL(15,2),
        code            VARCHAR(50),
        starts_at       TIMESTAMPTZ,
        ends_at         TIMESTAMPTZ,
        usage_limit     INTEGER,
        usage_count     INTEGER     NOT NULL DEFAULT 0,
        is_active       BOOLEAN     NOT NULL DEFAULT TRUE,
        metadata        JSONB       NOT NULL DEFAULT '{}',
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        deleted_at      TIMESTAMPTZ
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_product_promotions_tenant_id  ON product_promotions(tenant_id);
      CREATE INDEX IF NOT EXISTS idx_product_promotions_product_id ON product_promotions(product_id);
      CREATE INDEX IF NOT EXISTS idx_product_promotions_code       ON product_promotions(code) WHERE code IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_product_promotions_active     ON product_promotions(tenant_id, is_active);
    `);

    // ── 2. Add search_vector column to products ────────────────────────────
    await queryRunner.query(`
      ALTER TABLE products
        ADD COLUMN IF NOT EXISTS search_vector TSVECTOR,
        ADD COLUMN IF NOT EXISTS embedding     TEXT,
        ADD COLUMN IF NOT EXISTS embedded_at   TIMESTAMPTZ
    `);

    // GIN index for fast full-text queries
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_products_search_vector
        ON products USING GIN(search_vector)
    `);

    // ── 3. Create trigger function ─────────────────────────────────────────
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION products_search_vector_update()
      RETURNS TRIGGER AS $$
      BEGIN
        NEW.search_vector :=
          to_tsvector(
            'english',
            coalesce(NEW.name, '') || ' ' ||
            coalesce(NEW.description, '') || ' ' ||
            coalesce(NEW.short_description, '')
          );
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);

    await queryRunner.query(`
      DROP TRIGGER IF EXISTS tg_products_search_vector ON products;

      CREATE TRIGGER tg_products_search_vector
        BEFORE INSERT OR UPDATE OF name, description, short_description
        ON products
        FOR EACH ROW
        EXECUTE FUNCTION products_search_vector_update();
    `);

    // ── 4. Backfill search_vector for existing rows ────────────────────────
    await queryRunner.query(`
      UPDATE products
      SET search_vector = to_tsvector(
        'english',
        coalesce(name, '') || ' ' ||
        coalesce(description, '') || ' ' ||
        coalesce(short_description, '')
      )
      WHERE search_vector IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP TRIGGER IF EXISTS tg_products_search_vector ON products`,
    );
    await queryRunner.query(
      `DROP FUNCTION IF EXISTS products_search_vector_update`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS idx_products_search_vector`);
    await queryRunner.query(`
      ALTER TABLE products
        DROP COLUMN IF EXISTS search_vector,
        DROP COLUMN IF EXISTS embedding,
        DROP COLUMN IF EXISTS embedded_at
    `);
    await queryRunner.query(`DROP TABLE IF EXISTS product_promotions`);
  }
}
