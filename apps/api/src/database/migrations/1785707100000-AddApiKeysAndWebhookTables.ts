import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration: AddApiKeysAndWebhookTables
 *
 * Creates:
 *  1. api_keys — tenant-scoped API keys (SHA-256 hashed)
 *  2. webhook_endpoints — registered webhook URLs per tenant
 *  3. webhook_deliveries — immutable delivery attempt log
 *
 * Design notes:
 *  - api_keys.key_hash has a unique index for O(1) lookup by hash
 *  - webhook_deliveries is append-only (no deleted_at, no updated_at)
 *  - All tables have CASCADE DELETE on tenant_id foreign key
 *  - webhook_endpoints.events stored as jsonb array for flexible event subscription
 */
export class AddApiKeysAndWebhookTables1785707100000 implements MigrationInterface {
  name = 'AddApiKeysAndWebhookTables1785707100000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ── 1. api_keys ──────────────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "api_keys" (
        "id"                    uuid                     NOT NULL DEFAULT uuid_generate_v4(),
        "tenant_id"             uuid                     NOT NULL,
        "name"                  varchar(255)             NOT NULL,
        "key_prefix"            varchar(16)              NOT NULL,
        "key_hash"              varchar(64)              NOT NULL,
        "scopes"                jsonb                    NOT NULL DEFAULT '[]',
        "is_active"             boolean                  NOT NULL DEFAULT true,
        "expires_at"            TIMESTAMP WITH TIME ZONE,
        "last_used_at"          TIMESTAMP WITH TIME ZONE,
        "rate_limit_per_minute" integer,
        "request_count"         bigint                   NOT NULL DEFAULT 0,
        "description"           varchar(500),
        "created_at"            TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at"            TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deleted_at"            TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_api_keys" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "idx_api_keys_key_hash"
        ON "api_keys" ("key_hash")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_api_keys_tenant_id"
        ON "api_keys" ("tenant_id")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_api_keys_is_active"
        ON "api_keys" ("is_active")
    `);
    await queryRunner.query(`
      ALTER TABLE "api_keys"
        ADD CONSTRAINT "FK_api_keys_tenant_id"
        FOREIGN KEY ("tenant_id")
        REFERENCES "tenants" ("id")
        ON DELETE CASCADE
    `);

    // ── 2. webhook_endpoints ─────────────────────────────────────────────────
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'webhook_endpoints_status_enum') THEN
          CREATE TYPE webhook_endpoints_status_enum AS ENUM ('active', 'inactive', 'failing');
        END IF;
      END $$
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "webhook_endpoints" (
        "id"                  uuid                              NOT NULL DEFAULT uuid_generate_v4(),
        "tenant_id"           uuid                              NOT NULL,
        "url"                 text                              NOT NULL,
        "description"         varchar(500),
        "status"              webhook_endpoints_status_enum     NOT NULL DEFAULT 'active',
        "signing_secret_hash" varchar(255)                      NOT NULL,
        "events"              jsonb                             NOT NULL DEFAULT '[]',
        "headers"             jsonb                             NOT NULL DEFAULT '{}',
        "timeout_seconds"     integer                           NOT NULL DEFAULT 30,
        "max_retries"         integer                           NOT NULL DEFAULT 5,
        "retry_delay_seconds" integer                           NOT NULL DEFAULT 60,
        "success_count"       integer                           NOT NULL DEFAULT 0,
        "failure_count"       integer                           NOT NULL DEFAULT 0,
        "last_triggered_at"   TIMESTAMP WITH TIME ZONE,
        "last_error_at"       TIMESTAMP WITH TIME ZONE,
        "metadata"            jsonb                             NOT NULL DEFAULT '{}',
        "created_at"          TIMESTAMP WITH TIME ZONE          NOT NULL DEFAULT now(),
        "updated_at"          TIMESTAMP WITH TIME ZONE          NOT NULL DEFAULT now(),
        "deleted_at"          TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_webhook_endpoints" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_webhook_endpoints_tenant_id"
        ON "webhook_endpoints" ("tenant_id")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_webhook_endpoints_status"
        ON "webhook_endpoints" ("status")
    `);
    await queryRunner.query(`
      ALTER TABLE "webhook_endpoints"
        ADD CONSTRAINT "FK_webhook_endpoints_tenant_id"
        FOREIGN KEY ("tenant_id")
        REFERENCES "tenants" ("id")
        ON DELETE CASCADE
    `);

    // ── 3. webhook_deliveries ────────────────────────────────────────────────
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'webhook_deliveries_status_enum') THEN
          CREATE TYPE webhook_deliveries_status_enum AS ENUM ('pending', 'success', 'failed', 'retrying');
        END IF;
      END $$
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "webhook_deliveries" (
        "id"                   uuid                              NOT NULL DEFAULT uuid_generate_v4(),
        "tenant_id"            uuid                              NOT NULL,
        "endpoint_id"          uuid                              NOT NULL,
        "event_type"           varchar(100)                      NOT NULL,
        "event_id"             uuid,
        "status"               webhook_deliveries_status_enum    NOT NULL DEFAULT 'pending',
        "attempt_number"       integer                           NOT NULL DEFAULT 1,
        "request_payload"      jsonb                             NOT NULL,
        "request_headers"      jsonb                             NOT NULL DEFAULT '{}',
        "response_status_code" integer,
        "response_body"        text,
        "response_time_ms"     integer,
        "error_message"        text,
        "next_retry_at"        TIMESTAMP WITH TIME ZONE,
        "delivered_at"         TIMESTAMP WITH TIME ZONE,
        "created_at"           TIMESTAMP WITH TIME ZONE          NOT NULL DEFAULT now(),
        CONSTRAINT "PK_webhook_deliveries" PRIMARY KEY ("id"),
        CONSTRAINT "FK_webhook_deliveries_endpoint_id"
          FOREIGN KEY ("endpoint_id")
          REFERENCES "webhook_endpoints" ("id")
          ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_webhook_deliveries_tenant_id"
        ON "webhook_deliveries" ("tenant_id")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_webhook_deliveries_endpoint_id"
        ON "webhook_deliveries" ("endpoint_id")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_webhook_deliveries_status"
        ON "webhook_deliveries" ("status")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_webhook_deliveries_event_type"
        ON "webhook_deliveries" ("event_type")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_webhook_deliveries_created_at"
        ON "webhook_deliveries" ("created_at")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "webhook_deliveries"`);
    await queryRunner.query(
      `DROP TYPE IF EXISTS webhook_deliveries_status_enum`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "webhook_endpoints"`);
    await queryRunner.query(
      `DROP TYPE IF EXISTS webhook_endpoints_status_enum`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "api_keys"`);
  }
}
