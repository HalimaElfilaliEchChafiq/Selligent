import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1785706309898 implements MigrationInterface {
  name = 'InitialSchema1785706309898';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."plans_tier_enum" AS ENUM('starter', 'professional', 'business', 'enterprise')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."plans_status_enum" AS ENUM('active', 'deprecated', 'hidden')`,
    );
    await queryRunner.query(
      `CREATE TABLE "plans" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying(100) NOT NULL, "slug" character varying(50) NOT NULL, "description" text, "tier" "public"."plans_tier_enum" NOT NULL, "status" "public"."plans_status_enum" NOT NULL DEFAULT 'active', "price_monthly" numeric(15,2) NOT NULL DEFAULT '0', "price_yearly" numeric(15,2) NOT NULL DEFAULT '0', "currency" character varying(3) NOT NULL DEFAULT 'USD', "stripe_price_id_monthly" character varying(255), "stripe_price_id_yearly" character varying(255), "limits" jsonb NOT NULL DEFAULT '{}', "features" jsonb NOT NULL DEFAULT '{}', "is_publicly_visible" boolean NOT NULL DEFAULT true, "sort_order" integer NOT NULL DEFAULT '0', "trial_days" integer NOT NULL DEFAULT '14', "metadata" jsonb NOT NULL DEFAULT '{}', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_e7b71bb444e74ee067df057397e" UNIQUE ("slug"), CONSTRAINT "PK_3720521a81c7c24fe9b7202ba61" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "idx_plans_slug" ON "plans" ("slug") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_plans_status" ON "plans" ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_plans_tier" ON "plans" ("tier") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."tenants_status_enum" AS ENUM('active', 'suspended', 'deleted')`,
    );
    await queryRunner.query(
      `CREATE TABLE "tenants" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying(255) NOT NULL, "slug" character varying(100) NOT NULL, "domain" character varying(255), "logo_url" text, "plan_id" uuid, "status" "public"."tenants_status_enum" NOT NULL DEFAULT 'active', "settings" jsonb NOT NULL DEFAULT '{}', "timezone" character varying(50) NOT NULL DEFAULT 'UTC', "default_language" character varying(10) NOT NULL DEFAULT 'en', "default_currency" character varying(3) NOT NULL DEFAULT 'USD', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "UQ_2310ecc5cb8be427097154b18fc" UNIQUE ("slug"), CONSTRAINT "UQ_da4054294eaae43ec7f85b6a3a1" UNIQUE ("domain"), CONSTRAINT "PK_53be67a04681c66b87ee27c9321" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_tenants_plan_id" ON "tenants" ("plan_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_tenants_status" ON "tenants" ("status") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "idx_tenants_domain" ON "tenants" ("domain") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "idx_tenants_slug" ON "tenants" ("slug") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."users_role_enum" AS ENUM('saas_admin', 'company_admin', 'commercial')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."users_status_enum" AS ENUM('active', 'invited', 'deactivated')`,
    );
    await queryRunner.query(
      `CREATE TABLE "users" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "email" character varying(255) NOT NULL, "password_hash" character varying(255), "first_name" character varying(100) NOT NULL, "last_name" character varying(100) NOT NULL, "role" "public"."users_role_enum" NOT NULL, "avatar_url" text, "phone" character varying(20), "mfa_enabled" boolean NOT NULL DEFAULT false, "mfa_secret" character varying(255), "status" "public"."users_status_enum" NOT NULL DEFAULT 'active', "last_login_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "uq_users_tenant_email" UNIQUE ("tenant_id", "email"), CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_109638590074998bb72a2f2cf0" ON "users" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_users_email" ON "users" ("email") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."api_keys_status_enum" AS ENUM('active', 'revoked', 'expired')`,
    );
    await queryRunner.query(
      `CREATE TABLE "api_keys" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "created_by_id" uuid, "name" character varying(255) NOT NULL, "description" text, "key_prefix" character varying(10) NOT NULL, "key_hash" character varying(255) NOT NULL, "status" "public"."api_keys_status_enum" NOT NULL DEFAULT 'active', "scopes" jsonb NOT NULL DEFAULT '[]', "expires_at" TIMESTAMP WITH TIME ZONE, "last_used_at" TIMESTAMP WITH TIME ZONE, "last_used_ip" character varying(45), "usage_count" integer NOT NULL DEFAULT '0', "allowed_ips" jsonb NOT NULL DEFAULT '[]', "revoked_at" TIMESTAMP WITH TIME ZONE, "revoked_by_id" uuid, "metadata" jsonb NOT NULL DEFAULT '{}', CONSTRAINT "PK_5c8a79801b44bd27b79228e1dad" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_3ac18429c8d27858d79432e0dd" ON "api_keys" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_api_keys_created_by_id" ON "api_keys" ("created_by_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "idx_api_keys_key_hash_unique" ON "api_keys" ("key_hash") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_api_keys_status" ON "api_keys" ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_api_keys_key_hash" ON "api_keys" ("key_hash") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_api_keys_tenant_id" ON "api_keys" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."analytics_events_type_enum" AS ENUM('prospect.created', 'prospect.qualified', 'prospect.converted', 'prospect.lost', 'conversation.started', 'conversation.closed', 'conversation.transferred', 'message.sent', 'quote.created', 'quote.sent', 'quote.accepted', 'quote.rejected', 'opportunity.created', 'opportunity.won', 'opportunity.lost', 'opportunity.stage_changed', 'widget.opened', 'widget.closed', 'email.sent', 'email.opened', 'email.clicked', 'appointment.booked', 'appointment.completed', 'appointment.cancelled', 'user.login', 'user.invited')`,
    );
    await queryRunner.query(
      `CREATE TABLE "analytics_events" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "user_id" uuid, "type" "public"."analytics_events_type_enum" NOT NULL, "resource_type" character varying(100), "resource_id" uuid, "properties" jsonb NOT NULL DEFAULT '{}', "ip_address" character varying(45), "session_id" character varying(255), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_5d643d67a09b55653e98616f421" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_analytics_events_tenant_id_fk" ON "analytics_events" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_analytics_events_user_id_fk" ON "analytics_events" ("user_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_analytics_events_tenant_type_at" ON "analytics_events" ("tenant_id", "type", "created_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_analytics_events_created_at" ON "analytics_events" ("created_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_analytics_events_resource_id" ON "analytics_events" ("resource_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_analytics_events_user_id" ON "analytics_events" ("user_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_analytics_events_type" ON "analytics_events" ("type") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_analytics_events_tenant_id" ON "analytics_events" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."metric_snapshots_granularity_enum" AS ENUM('hour', 'day', 'week', 'month')`,
    );
    await queryRunner.query(
      `CREATE TABLE "metric_snapshots" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "metric_name" character varying(100) NOT NULL, "granularity" "public"."metric_snapshots_granularity_enum" NOT NULL, "period_start" TIMESTAMP WITH TIME ZONE NOT NULL, "period_end" TIMESTAMP WITH TIME ZONE NOT NULL, "value" numeric(20,4) NOT NULL, "count" integer NOT NULL DEFAULT '0', "dimensions" jsonb NOT NULL DEFAULT '{}', "metadata" jsonb NOT NULL DEFAULT '{}', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "uq_metric_snapshots_tenant_metric_period" UNIQUE ("tenant_id", "metric_name", "granularity", "period_start"), CONSTRAINT "PK_e7df991ed7476a98b561fc45083" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_metric_snapshots_tenant_id_fk" ON "metric_snapshots" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_metric_snapshots_tenant_name_period" ON "metric_snapshots" ("tenant_id", "metric_name", "period_start") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_metric_snapshots_period_start" ON "metric_snapshots" ("period_start") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_metric_snapshots_metric_name" ON "metric_snapshots" ("metric_name") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_metric_snapshots_tenant_id" ON "metric_snapshots" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "refresh_tokens" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "user_id" uuid NOT NULL, "token_hash" character varying(255) NOT NULL, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "is_revoked" boolean NOT NULL DEFAULT false, "ip_address" character varying(45), "user_agent" text, CONSTRAINT "PK_7d8bee0204106019488c4c50ffa" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_5a8595644958acb2c80e175778" ON "refresh_tokens" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_refresh_tokens_user_id" ON "refresh_tokens" ("user_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_refresh_tokens_token_hash" ON "refresh_tokens" ("token_hash") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."prospects_source_enum" AS ENUM('widget', 'whatsapp', 'email', 'phone', 'manual', 'api', 'facebook', 'instagram', 'telegram')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."prospects_status_enum" AS ENUM('new', 'contacted', 'qualified', 'converted', 'lost')`,
    );
    await queryRunner.query(
      `CREATE TABLE "prospects" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "name" character varying(255) NOT NULL, "company" character varying(255), "email" character varying(255), "phone" character varying(20), "country" character varying(100), "city" character varying(100), "language" character varying(10), "source" "public"."prospects_source_enum" NOT NULL DEFAULT 'manual', "ai_score" numeric(5,2), "status" "public"."prospects_status_enum" NOT NULL DEFAULT 'new', "assigned_to_id" uuid, "metadata" jsonb NOT NULL DEFAULT '{}', "linkedin_url" text, "website" character varying(255), "job_title" character varying(255), "industry" character varying(100), "company_size" character varying(50), "annual_revenue" numeric(15,2), "last_contacted_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_9fc60d8f29db14b861e3c96568e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_460d2cd2a6ad38a5b604bfecb0" ON "prospects" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_prospects_assigned_to_id" ON "prospects" ("assigned_to_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_prospects_email" ON "prospects" ("email") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_prospects_tenant_assigned" ON "prospects" ("tenant_id", "assigned_to_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_prospects_tenant_status" ON "prospects" ("tenant_id", "status") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."appointments_type_enum" AS ENUM('demo', 'call', 'meeting', 'follow_up', 'onboarding', 'other')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."appointments_status_enum" AS ENUM('scheduled', 'confirmed', 'completed', 'cancelled', 'no_show', 'rescheduled')`,
    );
    await queryRunner.query(
      `CREATE TABLE "appointments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "prospect_id" uuid, "organizer_id" uuid NOT NULL, "type" "public"."appointments_type_enum" NOT NULL DEFAULT 'meeting', "title" character varying(500) NOT NULL, "description" text, "status" "public"."appointments_status_enum" NOT NULL DEFAULT 'scheduled', "start_time" TIMESTAMP WITH TIME ZONE NOT NULL, "end_time" TIMESTAMP WITH TIME ZONE NOT NULL, "timezone" character varying(50) NOT NULL DEFAULT 'UTC', "location" character varying(500), "meeting_url" text, "external_event_id" character varying(500), "calendar_provider" character varying(50), "reminder_sent" boolean NOT NULL DEFAULT false, "cancelled_at" TIMESTAMP WITH TIME ZONE, "cancellation_reason" text, "metadata" jsonb NOT NULL DEFAULT '{}', CONSTRAINT "PK_4a437a9a27e948726b8bb3e36ad" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_75b2a97fbf18573d71d1056113" ON "appointments" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_appointments_prospect_id_fk" ON "appointments" ("prospect_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_appointments_organizer_id_fk" ON "appointments" ("organizer_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_appointments_external_event_id" ON "appointments" ("external_event_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_appointments_start_time" ON "appointments" ("start_time") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_appointments_status" ON "appointments" ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_appointments_organizer_id" ON "appointments" ("organizer_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_appointments_prospect_id" ON "appointments" ("prospect_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_appointments_tenant_id" ON "appointments" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."calendar_connections_provider_enum" AS ENUM('google', 'outlook', 'apple', 'caldav')`,
    );
    await queryRunner.query(
      `CREATE TABLE "calendar_connections" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "user_id" uuid NOT NULL, "provider" "public"."calendar_connections_provider_enum" NOT NULL, "external_user_id" character varying(500), "email" character varying(255), "access_token_encrypted" text NOT NULL, "refresh_token_encrypted" text, "token_expires_at" TIMESTAMP WITH TIME ZONE, "scopes" text array NOT NULL DEFAULT '{}', "is_active" boolean NOT NULL DEFAULT true, "last_synced_at" TIMESTAMP WITH TIME ZONE, "metadata" jsonb NOT NULL DEFAULT '{}', CONSTRAINT "PK_c2f78ae03c2e2a9389f6d8ddc64" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_a99a469fe3525df7f43f0ff71c" ON "calendar_connections" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_calendar_connections_user_id_fk" ON "calendar_connections" ("user_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_calendar_connections_tenant_id" ON "calendar_connections" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_calendar_connections_user_id" ON "calendar_connections" ("user_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."conversations_channel_enum" AS ENUM('web', 'whatsapp', 'facebook', 'instagram', 'telegram', 'email', 'sms', 'voice')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."conversations_status_enum" AS ENUM('active', 'closed', 'transferred')`,
    );
    await queryRunner.query(
      `CREATE TABLE "conversations" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "prospect_id" uuid NOT NULL, "assigned_to_id" uuid, "channel" "public"."conversations_channel_enum" NOT NULL, "status" "public"."conversations_status_enum" NOT NULL DEFAULT 'active', "subject" character varying(500), "ai_handled" boolean NOT NULL DEFAULT true, "sentiment_score" numeric(5,2), "summary" text, "metadata" jsonb NOT NULL DEFAULT '{}', "closed_at" TIMESTAMP WITH TIME ZONE, "first_response_at" TIMESTAMP WITH TIME ZONE, "external_id" character varying(255), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_ee34f4f7ced4ec8681f26bf04ef" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_conversations_tenant_id_fk" ON "conversations" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_conversations_prospect_id_fk" ON "conversations" ("prospect_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_conversations_assigned_to_id_fk" ON "conversations" ("assigned_to_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_conversations_channel" ON "conversations" ("channel") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_conversations_status" ON "conversations" ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_conversations_assigned_to_id" ON "conversations" ("assigned_to_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_conversations_prospect_id" ON "conversations" ("prospect_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_conversations_tenant_id" ON "conversations" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."messages_role_enum" AS ENUM('user', 'assistant', 'system')`,
    );
    await queryRunner.query(
      `CREATE TABLE "messages" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "conversation_id" uuid NOT NULL, "role" "public"."messages_role_enum" NOT NULL, "content" text NOT NULL, "metadata" jsonb NOT NULL DEFAULT '{}', "is_hidden" boolean NOT NULL DEFAULT false, "parent_message_id" uuid, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_18325f38ae6de43878487eff986" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_messages_tenant_id_fk" ON "messages" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_messages_conversation_id_fk" ON "messages" ("conversation_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_messages_parent_message_id" ON "messages" ("parent_message_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_messages_created_at" ON "messages" ("created_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_messages_tenant_id" ON "messages" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_messages_conversation_id" ON "messages" ("conversation_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."activities_type_enum" AS ENUM('call', 'email', 'meeting', 'demo', 'follow_up', 'note', 'task', 'whatsapp')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."activities_outcome_enum" AS ENUM('positive', 'neutral', 'negative', 'no_answer', 'scheduled')`,
    );
    await queryRunner.query(
      `CREATE TABLE "activities" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "prospect_id" uuid, "user_id" uuid, "type" "public"."activities_type_enum" NOT NULL, "title" character varying(500) NOT NULL, "description" text, "outcome" "public"."activities_outcome_enum", "duration_minutes" integer, "occurred_at" TIMESTAMP WITH TIME ZONE NOT NULL, "metadata" jsonb NOT NULL DEFAULT '{}', CONSTRAINT "PK_7f4004429f731ffb9c88eb486a8" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_d93b88829c6e18be67ebf2e7f1" ON "activities" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_activities_prospect_id_fk" ON "activities" ("prospect_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_activities_user_id_fk" ON "activities" ("user_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_activities_occurred_at" ON "activities" ("occurred_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_activities_type" ON "activities" ("type") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_activities_user_id" ON "activities" ("user_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_activities_prospect_id" ON "activities" ("prospect_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_activities_tenant_id" ON "activities" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "pipeline_stages" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "name" character varying(100) NOT NULL, "position" integer NOT NULL, "color" character varying(7), "probability" numeric(5,2) NOT NULL DEFAULT '0', "is_won" boolean NOT NULL DEFAULT false, "is_lost" boolean NOT NULL DEFAULT false, "is_active" boolean NOT NULL DEFAULT true, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_92e43270eace072ad5182fc08e2" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_pipeline_stages_tenant_id_fk" ON "pipeline_stages" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_pipeline_stages_tenant_order" ON "pipeline_stages" ("tenant_id", "position") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_pipeline_stages_tenant_id" ON "pipeline_stages" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."opportunities_status_enum" AS ENUM('open', 'won', 'lost', 'on_hold')`,
    );
    await queryRunner.query(
      `CREATE TABLE "opportunities" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "prospect_id" uuid NOT NULL, "stage_id" uuid NOT NULL, "assigned_to_id" uuid, "title" character varying(500) NOT NULL, "value" numeric(15,2), "currency" character varying(3) NOT NULL DEFAULT 'USD', "status" "public"."opportunities_status_enum" NOT NULL DEFAULT 'open', "close_date" date, "probability" numeric(5,2), "description" text, "lost_reason" text, "won_at" TIMESTAMP WITH TIME ZONE, "lost_at" TIMESTAMP WITH TIME ZONE, "metadata" jsonb NOT NULL DEFAULT '{}', CONSTRAINT "PK_4bd9cd12ddc0ff48a5a97ddebce" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_0ccc831eff052c43db30941793" ON "opportunities" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_opportunities_prospect_id_fk" ON "opportunities" ("prospect_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_opportunities_stage_id_fk" ON "opportunities" ("stage_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_opportunities_assigned_to_id_fk" ON "opportunities" ("assigned_to_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_opportunities_close_date" ON "opportunities" ("close_date") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_opportunities_assigned_to_id" ON "opportunities" ("assigned_to_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_opportunities_stage_id" ON "opportunities" ("stage_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_opportunities_prospect_id" ON "opportunities" ("prospect_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_opportunities_tenant_status" ON "opportunities" ("tenant_id", "status") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."tasks_status_enum" AS ENUM('todo', 'in_progress', 'done', 'cancelled')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."tasks_priority_enum" AS ENUM('low', 'medium', 'high', 'urgent')`,
    );
    await queryRunner.query(
      `CREATE TABLE "tasks" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "prospect_id" uuid, "assigned_to_id" uuid, "created_by_id" uuid, "title" character varying(500) NOT NULL, "description" text, "status" "public"."tasks_status_enum" NOT NULL DEFAULT 'todo', "priority" "public"."tasks_priority_enum" NOT NULL DEFAULT 'medium', "due_date" TIMESTAMP WITH TIME ZONE, "completed_at" TIMESTAMP WITH TIME ZONE, "metadata" jsonb NOT NULL DEFAULT '{}', CONSTRAINT "PK_8d12ff38fcc62aaba2cab748772" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_93edccfc42408754c4b5957105" ON "tasks" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_tasks_prospect_id_fk" ON "tasks" ("prospect_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_tasks_assigned_to_id_fk" ON "tasks" ("assigned_to_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_tasks_created_by_id" ON "tasks" ("created_by_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_tasks_due_date" ON "tasks" ("due_date") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_tasks_status" ON "tasks" ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_tasks_prospect_id" ON "tasks" ("prospect_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_tasks_assigned_to_id" ON "tasks" ("assigned_to_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_tasks_tenant_id" ON "tasks" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."crm_connections_provider_enum" AS ENUM('hubspot', 'salesforce', 'zoho', 'dynamics365', 'pipedrive', 'odoo')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."crm_connections_status_enum" AS ENUM('active', 'inactive', 'error', 'pending')`,
    );
    await queryRunner.query(
      `CREATE TABLE "crm_connections" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "connected_by_id" uuid, "provider" "public"."crm_connections_provider_enum" NOT NULL, "instance_url" text, "external_account_id" character varying(500), "access_token_encrypted" text, "refresh_token_encrypted" text, "token_expires_at" TIMESTAMP WITH TIME ZONE, "scopes" text array NOT NULL DEFAULT '{}', "status" "public"."crm_connections_status_enum" NOT NULL DEFAULT 'pending', "last_sync_at" TIMESTAMP WITH TIME ZONE, "sync_enabled" boolean NOT NULL DEFAULT true, "error_message" text, "metadata" jsonb NOT NULL DEFAULT '{}', CONSTRAINT "PK_63458281f57429f79a2a49c20e7" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_50d80b7f3f65ddba11d5e769ff" ON "crm_connections" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_crm_connections_connected_by_id" ON "crm_connections" ("connected_by_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_crm_connections_status" ON "crm_connections" ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_crm_connections_provider" ON "crm_connections" ("provider") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_crm_connections_tenant_id" ON "crm_connections" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."field_mappings_provider_enum" AS ENUM('hubspot', 'salesforce', 'zoho', 'dynamics365', 'pipedrive', 'odoo')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."field_mappings_entity_type_enum" AS ENUM('prospect', 'contact', 'deal', 'opportunity', 'activity', 'company')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."field_mappings_direction_enum" AS ENUM('to_crm', 'from_crm', 'bidirectional')`,
    );
    await queryRunner.query(
      `CREATE TABLE "field_mappings" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "connection_id" uuid NOT NULL, "provider" "public"."field_mappings_provider_enum" NOT NULL, "entity_type" "public"."field_mappings_entity_type_enum" NOT NULL, "selligent_field" character varying(255) NOT NULL, "crm_field" character varying(255) NOT NULL, "direction" "public"."field_mappings_direction_enum" NOT NULL DEFAULT 'bidirectional', "is_required" boolean NOT NULL DEFAULT false, "is_active" boolean NOT NULL DEFAULT true, "transform_expression" text, "default_value" jsonb, "metadata" jsonb NOT NULL DEFAULT '{}', CONSTRAINT "PK_0a8b5aee97dcbb141f26bfead15" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_358ac569e737c5b54f785827f9" ON "field_mappings" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_field_mappings_connection_id_fk" ON "field_mappings" ("connection_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_field_mappings_entity_type" ON "field_mappings" ("entity_type") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_field_mappings_connection_id" ON "field_mappings" ("connection_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_field_mappings_tenant_id" ON "field_mappings" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."sync_logs_direction_enum" AS ENUM('inbound', 'outbound', 'bidirectional')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."sync_logs_entity_type_enum" AS ENUM('prospect', 'contact', 'deal', 'opportunity', 'activity', 'company')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."sync_logs_status_enum" AS ENUM('pending', 'in_progress', 'completed', 'failed', 'partial')`,
    );
    await queryRunner.query(
      `CREATE TABLE "sync_logs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "connection_id" uuid NOT NULL, "direction" "public"."sync_logs_direction_enum" NOT NULL, "entity_type" "public"."sync_logs_entity_type_enum" NOT NULL, "status" "public"."sync_logs_status_enum" NOT NULL DEFAULT 'pending', "records_processed" integer NOT NULL DEFAULT '0', "records_created" integer NOT NULL DEFAULT '0', "records_updated" integer NOT NULL DEFAULT '0', "records_failed" integer NOT NULL DEFAULT '0', "started_at" TIMESTAMP WITH TIME ZONE, "completed_at" TIMESTAMP WITH TIME ZONE, "error_message" text, "error_details" jsonb, "metadata" jsonb NOT NULL DEFAULT '{}', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_f441fe15484e077c80ddec89336" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_sync_logs_tenant_id_fk" ON "sync_logs" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_sync_logs_connection_id_fk" ON "sync_logs" ("connection_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_sync_logs_created_at" ON "sync_logs" ("created_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_sync_logs_status" ON "sync_logs" ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_sync_logs_connection_id" ON "sync_logs" ("connection_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_sync_logs_tenant_id" ON "sync_logs" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."email_events_type_enum" AS ENUM('sent', 'delivered', 'opened', 'clicked', 'bounced', 'complained', 'unsubscribed', 'failed')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."email_events_bounce_type_enum" AS ENUM('hard', 'soft')`,
    );
    await queryRunner.query(
      `CREATE TABLE "email_events" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "prospect_id" uuid, "template_id" uuid, "sequence_id" uuid, "recipient_email" character varying(255) NOT NULL, "type" "public"."email_events_type_enum" NOT NULL, "message_id" character varying(500), "subject" character varying(500), "ip_address" character varying(45), "user_agent" text, "clicked_url" text, "bounce_type" "public"."email_events_bounce_type_enum", "bounce_reason" text, "provider" character varying(50), "metadata" jsonb NOT NULL DEFAULT '{}', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_2ab38c98c3ca9385eff428134c2" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_email_events_tenant_id_fk" ON "email_events" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_email_events_prospect_id_fk" ON "email_events" ("prospect_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_email_events_template_id_fk" ON "email_events" ("template_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_email_events_sequence_id" ON "email_events" ("sequence_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_email_events_message_id" ON "email_events" ("message_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_email_events_created_at" ON "email_events" ("created_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_email_events_type" ON "email_events" ("type") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_email_events_template_id" ON "email_events" ("template_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_email_events_prospect_id" ON "email_events" ("prospect_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_email_events_tenant_id" ON "email_events" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."email_sequences_status_enum" AS ENUM('draft', 'active', 'paused', 'archived')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."email_sequences_trigger_enum" AS ENUM('prospect_created', 'prospect_qualified', 'quote_sent', 'quote_viewed', 'manual', 'appointment_booked', 'appointment_reminder')`,
    );
    await queryRunner.query(
      `CREATE TABLE "email_sequences" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "name" character varying(255) NOT NULL, "description" text, "status" "public"."email_sequences_status_enum" NOT NULL DEFAULT 'draft', "trigger" "public"."email_sequences_trigger_enum" NOT NULL DEFAULT 'manual', "steps" jsonb NOT NULL DEFAULT '[]', "exit_conditions" jsonb NOT NULL DEFAULT '[]', "total_enrolled" integer NOT NULL DEFAULT '0', "total_completed" integer NOT NULL DEFAULT '0', "metadata" jsonb NOT NULL DEFAULT '{}', "created_by_id" uuid, CONSTRAINT "PK_1b9f8d52dfc8e4e1cb2c72bd6fd" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_40c0e54ddf35c5b5fe1dcd7aa8" ON "email_sequences" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_email_sequences_created_by_id" ON "email_sequences" ("created_by_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_email_sequences_trigger" ON "email_sequences" ("trigger") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_email_sequences_status" ON "email_sequences" ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_email_sequences_tenant_id" ON "email_sequences" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."email_templates_type_enum" AS ENUM('transactional', 'marketing', 'ai_generated', 'sequence')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."email_templates_status_enum" AS ENUM('draft', 'active', 'archived')`,
    );
    await queryRunner.query(
      `CREATE TABLE "email_templates" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "name" character varying(255) NOT NULL, "subject" character varying(500) NOT NULL, "preview_text" character varying(255), "type" "public"."email_templates_type_enum" NOT NULL DEFAULT 'transactional', "status" "public"."email_templates_status_enum" NOT NULL DEFAULT 'draft', "html_content" text NOT NULL, "text_content" text, "variables" jsonb NOT NULL DEFAULT '[]', "language" character varying(10) NOT NULL DEFAULT 'en', "tags" jsonb NOT NULL DEFAULT '[]', "metadata" jsonb NOT NULL DEFAULT '{}', "created_by_id" uuid, CONSTRAINT "PK_06c564c515d8cdb40b6f3bfbbb4" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_2982dc30aa931f4db2ff53c648" ON "email_templates" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_email_templates_created_by_id" ON "email_templates" ("created_by_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_email_templates_status" ON "email_templates" ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_email_templates_type" ON "email_templates" ("type") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_email_templates_tenant_id" ON "email_templates" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."documents_type_enum" AS ENUM('pdf', 'docx', 'txt', 'html', 'markdown', 'url', 'faq')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."documents_status_enum" AS ENUM('pending', 'processing', 'ready', 'failed')`,
    );
    await queryRunner.query(
      `CREATE TABLE "documents" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "name" character varying(500) NOT NULL, "type" "public"."documents_type_enum" NOT NULL, "status" "public"."documents_status_enum" NOT NULL DEFAULT 'pending', "file_url" text, "file_size_bytes" bigint, "mime_type" character varying(100), "content" text, "chunk_count" integer NOT NULL DEFAULT '0', "metadata" jsonb NOT NULL DEFAULT '{}', "source_url" text, "processed_at" TIMESTAMP WITH TIME ZONE, "uploaded_by_id" uuid, CONSTRAINT "PK_ac51aa5181ee2036f5ca482857c" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_5109a94ccfd3f39bf4a7a1e1fa" ON "documents" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_documents_uploaded_by_id" ON "documents" ("uploaded_by_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_documents_type" ON "documents" ("type") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_documents_tenant_status" ON "documents" ("tenant_id", "status") `,
    );
    await queryRunner.query(
      `CREATE TABLE "document_chunks" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "document_id" uuid NOT NULL, "content" text NOT NULL, "embedding" vector(1536) NOT NULL, "chunk_index" integer NOT NULL, "token_count" integer, "metadata" jsonb NOT NULL DEFAULT '{}', "start_char" integer, "end_char" integer, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_7f9060084e9b872dbb567193978" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_document_chunks_tenant_id_fk" ON "document_chunks" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_document_chunks_document_id_fk" ON "document_chunks" ("document_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_document_chunks_tenant_id" ON "document_chunks" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_document_chunks_document_id" ON "document_chunks" ("document_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."notifications_type_enum" AS ENUM('new_prospect', 'conversation_assigned', 'task_due', 'appointment_reminder', 'quote_accepted', 'quote_rejected', 'opportunity_won', 'opportunity_lost', 'system_alert', 'mention')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."notifications_channel_enum" AS ENUM('email', 'sms', 'whatsapp', 'push', 'in_app')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."notifications_status_enum" AS ENUM('pending', 'sent', 'delivered', 'read', 'failed')`,
    );
    await queryRunner.query(
      `CREATE TABLE "notifications" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "user_id" uuid NOT NULL, "type" "public"."notifications_type_enum" NOT NULL, "channel" "public"."notifications_channel_enum" NOT NULL DEFAULT 'in_app', "status" "public"."notifications_status_enum" NOT NULL DEFAULT 'pending', "title" character varying(500) NOT NULL, "body" text NOT NULL, "action_url" text, "resource_type" character varying(100), "resource_id" uuid, "read_at" TIMESTAMP WITH TIME ZONE, "sent_at" TIMESTAMP WITH TIME ZONE, "delivered_at" TIMESTAMP WITH TIME ZONE, "error_message" text, "metadata" jsonb NOT NULL DEFAULT '{}', CONSTRAINT "PK_6a72c3c0f683f6462415e653c3a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_d93ddd7e1b890535ecafbb334e" ON "notifications" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_notifications_user_id_fk" ON "notifications" ("user_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_notifications_created_at" ON "notifications" ("created_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_notifications_type" ON "notifications" ("type") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_notifications_status" ON "notifications" ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_notifications_tenant_id" ON "notifications" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_notifications_user_id" ON "notifications" ("user_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."notification_preferences_type_enum" AS ENUM('new_prospect', 'conversation_assigned', 'task_due', 'appointment_reminder', 'quote_accepted', 'quote_rejected', 'opportunity_won', 'opportunity_lost', 'system_alert', 'mention')`,
    );
    await queryRunner.query(
      `CREATE TABLE "notification_preferences" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "user_id" uuid NOT NULL, "type" "public"."notification_preferences_type_enum" NOT NULL, "channels" jsonb NOT NULL DEFAULT '{}', "is_enabled" boolean NOT NULL DEFAULT true, "quiet_hours_start" character varying(5), "quiet_hours_end" character varying(5), "timezone" character varying(50), CONSTRAINT "uq_notification_prefs_user_type" UNIQUE ("user_id", "type"), CONSTRAINT "PK_e94e2b543f2f218ee68e4f4fad2" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_e907e614e2cc6216ac076eb75e" ON "notification_preferences" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_notification_preferences_user_id_fk" ON "notification_preferences" ("user_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_notification_preferences_tenant_id" ON "notification_preferences" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_notification_preferences_user_id" ON "notification_preferences" ("user_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."coupons_discount_type_enum" AS ENUM('percent', 'fixed')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."coupons_status_enum" AS ENUM('active', 'inactive', 'expired')`,
    );
    await queryRunner.query(
      `CREATE TABLE "coupons" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "code" character varying(100) NOT NULL, "description" text, "discount_type" "public"."coupons_discount_type_enum" NOT NULL DEFAULT 'percent', "discount_value" numeric(15,2) NOT NULL, "status" "public"."coupons_status_enum" NOT NULL DEFAULT 'active', "max_redemptions" integer, "times_redeemed" integer NOT NULL DEFAULT '0', "valid_from" TIMESTAMP WITH TIME ZONE, "valid_until" TIMESTAMP WITH TIME ZONE, "applicable_plan_ids" jsonb NOT NULL DEFAULT '[]', "stripe_coupon_id" character varying(255), "metadata" jsonb NOT NULL DEFAULT '{}', CONSTRAINT "PK_d7ea8864a0150183770f3e9a8cb" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_169338eead44e81c390fbc6462" ON "coupons" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "idx_coupons_code_unique" ON "coupons" ("code") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_coupons_code" ON "coupons" ("code") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_coupons_tenant_id" ON "coupons" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."subscriptions_status_enum" AS ENUM('trialing', 'active', 'past_due', 'cancelled', 'unpaid', 'paused')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."subscriptions_billing_interval_enum" AS ENUM('monthly', 'yearly')`,
    );
    await queryRunner.query(
      `CREATE TABLE "subscriptions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "plan_id" uuid NOT NULL, "status" "public"."subscriptions_status_enum" NOT NULL DEFAULT 'trialing', "billing_interval" "public"."subscriptions_billing_interval_enum" NOT NULL DEFAULT 'monthly', "amount" numeric(15,2) NOT NULL, "currency" character varying(3) NOT NULL DEFAULT 'USD', "trial_ends_at" TIMESTAMP WITH TIME ZONE, "current_period_start" TIMESTAMP WITH TIME ZONE, "current_period_end" TIMESTAMP WITH TIME ZONE, "cancelled_at" TIMESTAMP WITH TIME ZONE, "cancel_at_period_end" boolean NOT NULL DEFAULT false, "stripe_subscription_id" character varying(255), "stripe_customer_id" character varying(255), "coupon_id" uuid, "metadata" jsonb NOT NULL DEFAULT '{}', CONSTRAINT "PK_a87248d73155605cf782be9ee5e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_f6ac03431c311ccb8bbd7d3af1" ON "subscriptions" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_subscriptions_plan_id_fk" ON "subscriptions" ("plan_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_subscriptions_stripe_id" ON "subscriptions" ("stripe_subscription_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_subscriptions_coupon_id" ON "subscriptions" ("coupon_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_subscriptions_plan_id" ON "subscriptions" ("plan_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_subscriptions_status" ON "subscriptions" ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_subscriptions_tenant_id" ON "subscriptions" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."invoices_status_enum" AS ENUM('draft', 'open', 'paid', 'void', 'uncollectible')`,
    );
    await queryRunner.query(
      `CREATE TABLE "invoices" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "subscription_id" uuid, "invoice_number" character varying(50) NOT NULL, "status" "public"."invoices_status_enum" NOT NULL DEFAULT 'draft', "amount_due" numeric(15,2) NOT NULL, "amount_paid" numeric(15,2) NOT NULL DEFAULT '0', "currency" character varying(3) NOT NULL DEFAULT 'USD', "period_start" TIMESTAMP WITH TIME ZONE, "period_end" TIMESTAMP WITH TIME ZONE, "due_date" TIMESTAMP WITH TIME ZONE, "paid_at" TIMESTAMP WITH TIME ZONE, "pdf_url" text, "stripe_invoice_id" character varying(255), "line_items" jsonb NOT NULL DEFAULT '[]', "metadata" jsonb NOT NULL DEFAULT '{}', CONSTRAINT "PK_668cef7c22a427fd822cc1be3ce" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_440f531f452dcc4389d201b9d4" ON "invoices" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_invoices_subscription_id_fk" ON "invoices" ("subscription_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_invoices_invoice_number" ON "invoices" ("invoice_number") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_invoices_stripe_id" ON "invoices" ("stripe_invoice_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_invoices_due_date" ON "invoices" ("due_date") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_invoices_status" ON "invoices" ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_invoices_subscription_id" ON "invoices" ("subscription_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_invoices_tenant_id" ON "invoices" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "categories" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "name" character varying(255) NOT NULL, "slug" character varying(255), "description" text, "parent_id" uuid, "position" integer NOT NULL DEFAULT '0', "is_active" boolean NOT NULL DEFAULT true, "metadata" jsonb NOT NULL DEFAULT '{}', CONSTRAINT "PK_24dbc6126a28ff948da33e97d3b" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_5d4fe23b360b1b9e16a3f41727" ON "categories" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_categories_parent_id_fk" ON "categories" ("parent_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_categories_parent_id" ON "categories" ("parent_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_categories_tenant_id" ON "categories" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."products_type_enum" AS ENUM('product', 'service')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."products_pricing_model_enum" AS ENUM('fixed', 'per_unit', 'tiered', 'recurring')`,
    );
    await queryRunner.query(
      `CREATE TABLE "products" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "category_id" uuid, "name" character varying(500) NOT NULL, "description" text, "short_description" character varying(500), "type" "public"."products_type_enum" NOT NULL DEFAULT 'product', "pricing_model" "public"."products_pricing_model_enum" NOT NULL DEFAULT 'fixed', "unit_price" numeric(15,2) NOT NULL, "currency" character varying(3) NOT NULL DEFAULT 'USD', "tax_rate" numeric(5,2) NOT NULL DEFAULT '0', "unit_of_measure" character varying(50), "image_url" text, "tiers" jsonb, "metadata" jsonb NOT NULL DEFAULT '{}', "is_active" boolean NOT NULL DEFAULT true, "sort_order" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_0806c755e0aca124e67c0cf6d7d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_9c365ebf78f0e8a6d9e4827ea7" ON "products" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_products_category_id_fk" ON "products" ("category_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_products_type" ON "products" ("type") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_products_category_id" ON "products" ("category_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_products_tenant_status" ON "products" ("tenant_id", "is_active") `,
    );
    await queryRunner.query(
      `CREATE TABLE "prospect_notes" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "prospect_id" uuid NOT NULL, "content" text NOT NULL, "created_by_id" uuid NOT NULL, CONSTRAINT "PK_0efcb7c72cadab0de5edca6f6ad" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_8e45e6ca9946d0a1f78e045fb2" ON "prospect_notes" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_prospect_notes_prospect_id_fk" ON "prospect_notes" ("prospect_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_prospect_notes_created_by_fk" ON "prospect_notes" ("created_by_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_prospect_notes_created_by" ON "prospect_notes" ("created_by_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_prospect_notes_prospect_id" ON "prospect_notes" ("prospect_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."quotes_status_enum" AS ENUM('draft', 'sent', 'viewed', 'accepted', 'rejected', 'expired')`,
    );
    await queryRunner.query(
      `CREATE TABLE "quotes" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "prospect_id" uuid NOT NULL, "created_by_id" uuid, "quote_number" character varying(50) NOT NULL, "status" "public"."quotes_status_enum" NOT NULL DEFAULT 'draft', "title" character varying(500) NOT NULL, "subtotal" numeric(15,2) NOT NULL DEFAULT '0', "discount_amount" numeric(15,2) NOT NULL DEFAULT '0', "discount_percent" numeric(5,2) NOT NULL DEFAULT '0', "tax_amount" numeric(15,2) NOT NULL DEFAULT '0', "total_amount" numeric(15,2) NOT NULL DEFAULT '0', "currency" character varying(3) NOT NULL DEFAULT 'USD', "valid_until" date, "sent_at" TIMESTAMP WITH TIME ZONE, "viewed_at" TIMESTAMP WITH TIME ZONE, "accepted_at" TIMESTAMP WITH TIME ZONE, "rejected_at" TIMESTAMP WITH TIME ZONE, "rejection_reason" text, "public_token" character varying(255), "metadata" jsonb NOT NULL DEFAULT '{}', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_99a0e8bcbcd8719d3a41f23c263" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_quotes_tenant_id_fk" ON "quotes" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_quotes_prospect_id_fk" ON "quotes" ("prospect_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_quotes_created_by_id_fk" ON "quotes" ("created_by_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_quotes_quote_number" ON "quotes" ("quote_number") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "idx_quotes_public_token" ON "quotes" ("public_token") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_quotes_created_by_id" ON "quotes" ("created_by_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_quotes_status" ON "quotes" ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_quotes_prospect_id" ON "quotes" ("prospect_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_quotes_tenant_id" ON "quotes" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "quote_line_items" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "quote_id" uuid NOT NULL, "product_id" uuid, "position" integer NOT NULL DEFAULT '0', "description" character varying(1000) NOT NULL, "quantity" numeric(15,4) NOT NULL, "unit_price" numeric(15,2) NOT NULL, "discount_percent" numeric(5,2) NOT NULL DEFAULT '0', "discount_amount" numeric(15,2) NOT NULL DEFAULT '0', "tax_rate" numeric(5,2) NOT NULL DEFAULT '0', "tax_amount" numeric(15,2) NOT NULL DEFAULT '0', "line_total" numeric(15,2) NOT NULL, "unit_of_measure" character varying(50), "metadata" jsonb NOT NULL DEFAULT '{}', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_cf621b9092037d36e5c7e13a668" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_quote_line_items_tenant_id" ON "quote_line_items" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_quote_line_items_quote_id_fk" ON "quote_line_items" ("quote_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_quote_line_items_product_id_fk" ON "quote_line_items" ("product_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_quote_line_items_product_id" ON "quote_line_items" ("product_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_quote_line_items_quote_id" ON "quote_line_items" ("quote_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."webhook_endpoints_status_enum" AS ENUM('active', 'inactive', 'failing')`,
    );
    await queryRunner.query(
      `CREATE TABLE "webhook_endpoints" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "url" text NOT NULL, "description" character varying(500), "status" "public"."webhook_endpoints_status_enum" NOT NULL DEFAULT 'active', "signing_secret_hash" character varying(255) NOT NULL, "events" jsonb NOT NULL DEFAULT '[]', "headers" jsonb NOT NULL DEFAULT '{}', "timeout_seconds" integer NOT NULL DEFAULT '30', "max_retries" integer NOT NULL DEFAULT '3', "retry_delay_seconds" integer NOT NULL DEFAULT '60', "success_count" integer NOT NULL DEFAULT '0', "failure_count" integer NOT NULL DEFAULT '0', "last_triggered_at" TIMESTAMP WITH TIME ZONE, "last_error_at" TIMESTAMP WITH TIME ZONE, "metadata" jsonb NOT NULL DEFAULT '{}', CONSTRAINT "PK_054c4cfb95223732f5939d2d546" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_54847f2dacee9618585993f147" ON "webhook_endpoints" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_webhook_endpoints_status" ON "webhook_endpoints" ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_webhook_endpoints_tenant_id" ON "webhook_endpoints" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."webhook_deliveries_status_enum" AS ENUM('pending', 'success', 'failed', 'retrying')`,
    );
    await queryRunner.query(
      `CREATE TABLE "webhook_deliveries" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "endpoint_id" uuid NOT NULL, "event_type" character varying(100) NOT NULL, "event_id" uuid, "status" "public"."webhook_deliveries_status_enum" NOT NULL DEFAULT 'pending', "attempt_number" integer NOT NULL DEFAULT '1', "request_payload" jsonb NOT NULL, "request_headers" jsonb NOT NULL DEFAULT '{}', "response_status_code" integer, "response_body" text, "response_time_ms" integer, "error_message" text, "next_retry_at" TIMESTAMP WITH TIME ZONE, "delivered_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_535dd409947fb6d8fc6dfc0112a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_webhook_deliveries_tenant_id_fk" ON "webhook_deliveries" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_webhook_deliveries_endpoint_id_fk" ON "webhook_deliveries" ("endpoint_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_webhook_deliveries_event_id" ON "webhook_deliveries" ("event_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_webhook_deliveries_created_at" ON "webhook_deliveries" ("created_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_webhook_deliveries_event_type" ON "webhook_deliveries" ("event_type") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_webhook_deliveries_status" ON "webhook_deliveries" ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_webhook_deliveries_endpoint_id" ON "webhook_deliveries" ("endpoint_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_webhook_deliveries_tenant_id" ON "webhook_deliveries" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "visitors" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "fingerprint" character varying(255), "prospect_id" uuid, "session_id" character varying(255), "ip_address" character varying(45), "user_agent" text, "country" character varying(100), "city" character varying(100), "language" character varying(10), "referrer_url" text, "landing_page" text, "utm_source" character varying(255), "utm_medium" character varying(255), "utm_campaign" character varying(255), "visit_count" integer NOT NULL DEFAULT '1', "last_seen_at" TIMESTAMP WITH TIME ZONE NOT NULL, "metadata" jsonb NOT NULL DEFAULT '{}', CONSTRAINT "PK_d0fd6e34a516c2bb3bbec71abde" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_420c269d0cea337d6c1dafd524" ON "visitors" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_visitors_prospect_id_fk" ON "visitors" ("prospect_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_visitors_session_id" ON "visitors" ("session_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_visitors_last_seen_at" ON "visitors" ("last_seen_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_visitors_prospect_id" ON "visitors" ("prospect_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_visitors_fingerprint" ON "visitors" ("fingerprint") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_visitors_tenant_id" ON "visitors" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "widget_configs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "is_active" boolean NOT NULL DEFAULT true, "allowed_domains" jsonb NOT NULL DEFAULT '[]', "branding" jsonb NOT NULL DEFAULT '{}', "behavior" jsonb NOT NULL DEFAULT '{}', "localisation" jsonb NOT NULL DEFAULT '{}', "knowledge_base_ids" jsonb NOT NULL DEFAULT '[]', "ai_persona_name" character varying(100), "ai_persona_prompt" text, "business_hours" jsonb, "metadata" jsonb NOT NULL DEFAULT '{}', CONSTRAINT "uq_widget_configs_tenant_id" UNIQUE ("tenant_id"), CONSTRAINT "PK_954cff3fc6c58071a2b75e3da39" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_006c1f99dc48e82b1b1dad1a2d" ON "widget_configs" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_widget_configs_tenant_id" ON "widget_configs" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "audit_logs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenant_id" uuid, "user_id" uuid, "action" character varying(100) NOT NULL, "resource_type" character varying(100) NOT NULL, "resource_id" uuid, "old_values" jsonb, "new_values" jsonb, "ip_address" inet, "user_agent" text, "request_id" character varying(255), "metadata" jsonb NOT NULL DEFAULT '{}', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_1bb179d048bbc581caa3b013439" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_audit_logs_tenant_id_fk" ON "audit_logs" ("tenant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_audit_logs_user_id_fk" ON "audit_logs" ("user_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_audit_logs_request_id" ON "audit_logs" ("request_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_audit_logs_tenant_resource" ON "audit_logs" ("tenant_id", "resource_type", "resource_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_audit_logs_created_at" ON "audit_logs" ("created_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_audit_logs_action" ON "audit_logs" ("action") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_audit_logs_resource" ON "audit_logs" ("resource_type", "resource_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_audit_logs_user_id" ON "audit_logs" ("user_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_audit_logs_tenant_id" ON "audit_logs" ("tenant_id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD CONSTRAINT "FK_109638590074998bb72a2f2cf08" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "api_keys" ADD CONSTRAINT "FK_3afd227c6cb003779abe2a88b4e" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "refresh_tokens" ADD CONSTRAINT "FK_3ddc983c5f7bcf132fd8732c3f4" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "prospects" ADD CONSTRAINT "FK_460d2cd2a6ad38a5b604bfecb03" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "prospects" ADD CONSTRAINT "FK_292d1e200c8faca9bb1cb952fa0" FOREIGN KEY ("assigned_to_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "appointments" ADD CONSTRAINT "FK_6fd608d3e279a5b5057892aa5bf" FOREIGN KEY ("prospect_id") REFERENCES "prospects"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "appointments" ADD CONSTRAINT "FK_9b0813c54a2e077ae07353cc8a8" FOREIGN KEY ("organizer_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "calendar_connections" ADD CONSTRAINT "FK_f50ba81b8bc18cd53c456c1b30f" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "conversations" ADD CONSTRAINT "FK_f1e0400a87d70685a97d5a473cd" FOREIGN KEY ("prospect_id") REFERENCES "prospects"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "conversations" ADD CONSTRAINT "FK_8d391ccf22a481f01b06fc0fb87" FOREIGN KEY ("assigned_to_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "messages" ADD CONSTRAINT "FK_3bc55a7c3f9ed54b520bb5cfe23" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "activities" ADD CONSTRAINT "FK_f525ec45ab7f31182f600d7e6b3" FOREIGN KEY ("prospect_id") REFERENCES "prospects"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "activities" ADD CONSTRAINT "FK_b82f1d8368dd5305ae7e7e664c2" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "opportunities" ADD CONSTRAINT "FK_ec3463101021406f99e342b3cf0" FOREIGN KEY ("prospect_id") REFERENCES "prospects"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "opportunities" ADD CONSTRAINT "FK_6b809748751441914b5a7068cc5" FOREIGN KEY ("stage_id") REFERENCES "pipeline_stages"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "opportunities" ADD CONSTRAINT "FK_bb1ea74f9bac708e32f8dbfcb39" FOREIGN KEY ("assigned_to_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tasks" ADD CONSTRAINT "FK_e8209364aa92005f48c20d801e6" FOREIGN KEY ("prospect_id") REFERENCES "prospects"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tasks" ADD CONSTRAINT "FK_9430f12c5a1604833f64595a57f" FOREIGN KEY ("assigned_to_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tasks" ADD CONSTRAINT "FK_0804c9432857e4d333583f5afe1" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "crm_connections" ADD CONSTRAINT "FK_7c3f296c9243b3f662348024744" FOREIGN KEY ("connected_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "field_mappings" ADD CONSTRAINT "FK_3ddfe8c89077e4aa541a5a94645" FOREIGN KEY ("connection_id") REFERENCES "crm_connections"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sync_logs" ADD CONSTRAINT "FK_536afb6801ba084b7dfe7a7ae08" FOREIGN KEY ("connection_id") REFERENCES "crm_connections"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "document_chunks" ADD CONSTRAINT "FK_b371ff8bc1e4f65fc3d01420be5" FOREIGN KEY ("document_id") REFERENCES "documents"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "notifications" ADD CONSTRAINT "FK_9a8a82462cab47c73d25f49261f" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "notification_preferences" ADD CONSTRAINT "FK_64c90edc7310c6be7c10c96f675" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "subscriptions" ADD CONSTRAINT "FK_f6ac03431c311ccb8bbd7d3af18" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoices" ADD CONSTRAINT "FK_440f531f452dcc4389d201b9d4b" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoices" ADD CONSTRAINT "FK_5152c0aa0f851d9b95972b442e0" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "categories" ADD CONSTRAINT "FK_88cea2dc9c31951d06437879b40" FOREIGN KEY ("parent_id") REFERENCES "categories"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" ADD CONSTRAINT "FK_9a5f6868c96e0069e699f33e124" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "prospect_notes" ADD CONSTRAINT "FK_42d59693f4358f71f8d936747bd" FOREIGN KEY ("prospect_id") REFERENCES "prospects"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "prospect_notes" ADD CONSTRAINT "FK_40fc337c23cd8dd056d530778f0" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "quotes" ADD CONSTRAINT "FK_02a16379c882451a827b1c48566" FOREIGN KEY ("prospect_id") REFERENCES "prospects"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "quotes" ADD CONSTRAINT "FK_a3157228a807d95fbe8ac041712" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "quote_line_items" ADD CONSTRAINT "FK_5d17fe21be606eb310e3a5668d4" FOREIGN KEY ("quote_id") REFERENCES "quotes"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "quote_line_items" ADD CONSTRAINT "FK_27cb6e324e729fc8d590081a275" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "webhook_deliveries" ADD CONSTRAINT "FK_0b882c26a9b91c26e6e86b4867c" FOREIGN KEY ("endpoint_id") REFERENCES "webhook_endpoints"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "visitors" ADD CONSTRAINT "FK_40d1e21632b929c7a61cf048193" FOREIGN KEY ("prospect_id") REFERENCES "prospects"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "visitors" DROP CONSTRAINT "FK_40d1e21632b929c7a61cf048193"`,
    );
    await queryRunner.query(
      `ALTER TABLE "webhook_deliveries" DROP CONSTRAINT "FK_0b882c26a9b91c26e6e86b4867c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "quote_line_items" DROP CONSTRAINT "FK_27cb6e324e729fc8d590081a275"`,
    );
    await queryRunner.query(
      `ALTER TABLE "quote_line_items" DROP CONSTRAINT "FK_5d17fe21be606eb310e3a5668d4"`,
    );
    await queryRunner.query(
      `ALTER TABLE "quotes" DROP CONSTRAINT "FK_a3157228a807d95fbe8ac041712"`,
    );
    await queryRunner.query(
      `ALTER TABLE "quotes" DROP CONSTRAINT "FK_02a16379c882451a827b1c48566"`,
    );
    await queryRunner.query(
      `ALTER TABLE "prospect_notes" DROP CONSTRAINT "FK_40fc337c23cd8dd056d530778f0"`,
    );
    await queryRunner.query(
      `ALTER TABLE "prospect_notes" DROP CONSTRAINT "FK_42d59693f4358f71f8d936747bd"`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" DROP CONSTRAINT "FK_9a5f6868c96e0069e699f33e124"`,
    );
    await queryRunner.query(
      `ALTER TABLE "categories" DROP CONSTRAINT "FK_88cea2dc9c31951d06437879b40"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoices" DROP CONSTRAINT "FK_5152c0aa0f851d9b95972b442e0"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoices" DROP CONSTRAINT "FK_440f531f452dcc4389d201b9d4b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "subscriptions" DROP CONSTRAINT "FK_f6ac03431c311ccb8bbd7d3af18"`,
    );
    await queryRunner.query(
      `ALTER TABLE "notification_preferences" DROP CONSTRAINT "FK_64c90edc7310c6be7c10c96f675"`,
    );
    await queryRunner.query(
      `ALTER TABLE "notifications" DROP CONSTRAINT "FK_9a8a82462cab47c73d25f49261f"`,
    );
    await queryRunner.query(
      `ALTER TABLE "document_chunks" DROP CONSTRAINT "FK_b371ff8bc1e4f65fc3d01420be5"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sync_logs" DROP CONSTRAINT "FK_536afb6801ba084b7dfe7a7ae08"`,
    );
    await queryRunner.query(
      `ALTER TABLE "field_mappings" DROP CONSTRAINT "FK_3ddfe8c89077e4aa541a5a94645"`,
    );
    await queryRunner.query(
      `ALTER TABLE "crm_connections" DROP CONSTRAINT "FK_7c3f296c9243b3f662348024744"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tasks" DROP CONSTRAINT "FK_0804c9432857e4d333583f5afe1"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tasks" DROP CONSTRAINT "FK_9430f12c5a1604833f64595a57f"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tasks" DROP CONSTRAINT "FK_e8209364aa92005f48c20d801e6"`,
    );
    await queryRunner.query(
      `ALTER TABLE "opportunities" DROP CONSTRAINT "FK_bb1ea74f9bac708e32f8dbfcb39"`,
    );
    await queryRunner.query(
      `ALTER TABLE "opportunities" DROP CONSTRAINT "FK_6b809748751441914b5a7068cc5"`,
    );
    await queryRunner.query(
      `ALTER TABLE "opportunities" DROP CONSTRAINT "FK_ec3463101021406f99e342b3cf0"`,
    );
    await queryRunner.query(
      `ALTER TABLE "activities" DROP CONSTRAINT "FK_b82f1d8368dd5305ae7e7e664c2"`,
    );
    await queryRunner.query(
      `ALTER TABLE "activities" DROP CONSTRAINT "FK_f525ec45ab7f31182f600d7e6b3"`,
    );
    await queryRunner.query(
      `ALTER TABLE "messages" DROP CONSTRAINT "FK_3bc55a7c3f9ed54b520bb5cfe23"`,
    );
    await queryRunner.query(
      `ALTER TABLE "conversations" DROP CONSTRAINT "FK_8d391ccf22a481f01b06fc0fb87"`,
    );
    await queryRunner.query(
      `ALTER TABLE "conversations" DROP CONSTRAINT "FK_f1e0400a87d70685a97d5a473cd"`,
    );
    await queryRunner.query(
      `ALTER TABLE "calendar_connections" DROP CONSTRAINT "FK_f50ba81b8bc18cd53c456c1b30f"`,
    );
    await queryRunner.query(
      `ALTER TABLE "appointments" DROP CONSTRAINT "FK_9b0813c54a2e077ae07353cc8a8"`,
    );
    await queryRunner.query(
      `ALTER TABLE "appointments" DROP CONSTRAINT "FK_6fd608d3e279a5b5057892aa5bf"`,
    );
    await queryRunner.query(
      `ALTER TABLE "prospects" DROP CONSTRAINT "FK_292d1e200c8faca9bb1cb952fa0"`,
    );
    await queryRunner.query(
      `ALTER TABLE "prospects" DROP CONSTRAINT "FK_460d2cd2a6ad38a5b604bfecb03"`,
    );
    await queryRunner.query(
      `ALTER TABLE "refresh_tokens" DROP CONSTRAINT "FK_3ddc983c5f7bcf132fd8732c3f4"`,
    );
    await queryRunner.query(
      `ALTER TABLE "api_keys" DROP CONSTRAINT "FK_3afd227c6cb003779abe2a88b4e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" DROP CONSTRAINT "FK_109638590074998bb72a2f2cf08"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_audit_logs_tenant_id"`);
    await queryRunner.query(`DROP INDEX "public"."idx_audit_logs_user_id"`);
    await queryRunner.query(`DROP INDEX "public"."idx_audit_logs_resource"`);
    await queryRunner.query(`DROP INDEX "public"."idx_audit_logs_action"`);
    await queryRunner.query(`DROP INDEX "public"."idx_audit_logs_created_at"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_audit_logs_tenant_resource"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_audit_logs_request_id"`);
    await queryRunner.query(`DROP INDEX "public"."idx_audit_logs_user_id_fk"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_audit_logs_tenant_id_fk"`,
    );
    await queryRunner.query(`DROP TABLE "audit_logs"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_widget_configs_tenant_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_006c1f99dc48e82b1b1dad1a2d"`,
    );
    await queryRunner.query(`DROP TABLE "widget_configs"`);
    await queryRunner.query(`DROP INDEX "public"."idx_visitors_tenant_id"`);
    await queryRunner.query(`DROP INDEX "public"."idx_visitors_fingerprint"`);
    await queryRunner.query(`DROP INDEX "public"."idx_visitors_prospect_id"`);
    await queryRunner.query(`DROP INDEX "public"."idx_visitors_last_seen_at"`);
    await queryRunner.query(`DROP INDEX "public"."idx_visitors_session_id"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_visitors_prospect_id_fk"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_420c269d0cea337d6c1dafd524"`,
    );
    await queryRunner.query(`DROP TABLE "visitors"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_webhook_deliveries_tenant_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_webhook_deliveries_endpoint_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_webhook_deliveries_status"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_webhook_deliveries_event_type"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_webhook_deliveries_created_at"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_webhook_deliveries_event_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_webhook_deliveries_endpoint_id_fk"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_webhook_deliveries_tenant_id_fk"`,
    );
    await queryRunner.query(`DROP TABLE "webhook_deliveries"`);
    await queryRunner.query(
      `DROP TYPE "public"."webhook_deliveries_status_enum"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_webhook_endpoints_tenant_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_webhook_endpoints_status"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_54847f2dacee9618585993f147"`,
    );
    await queryRunner.query(`DROP TABLE "webhook_endpoints"`);
    await queryRunner.query(
      `DROP TYPE "public"."webhook_endpoints_status_enum"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_quote_line_items_quote_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_quote_line_items_product_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_quote_line_items_product_id_fk"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_quote_line_items_quote_id_fk"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_quote_line_items_tenant_id"`,
    );
    await queryRunner.query(`DROP TABLE "quote_line_items"`);
    await queryRunner.query(`DROP INDEX "public"."idx_quotes_tenant_id"`);
    await queryRunner.query(`DROP INDEX "public"."idx_quotes_prospect_id"`);
    await queryRunner.query(`DROP INDEX "public"."idx_quotes_status"`);
    await queryRunner.query(`DROP INDEX "public"."idx_quotes_created_by_id"`);
    await queryRunner.query(`DROP INDEX "public"."idx_quotes_public_token"`);
    await queryRunner.query(`DROP INDEX "public"."idx_quotes_quote_number"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_quotes_created_by_id_fk"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_quotes_prospect_id_fk"`);
    await queryRunner.query(`DROP INDEX "public"."idx_quotes_tenant_id_fk"`);
    await queryRunner.query(`DROP TABLE "quotes"`);
    await queryRunner.query(`DROP TYPE "public"."quotes_status_enum"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_prospect_notes_prospect_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_prospect_notes_created_by"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_prospect_notes_created_by_fk"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_prospect_notes_prospect_id_fk"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_8e45e6ca9946d0a1f78e045fb2"`,
    );
    await queryRunner.query(`DROP TABLE "prospect_notes"`);
    await queryRunner.query(`DROP INDEX "public"."idx_products_tenant_status"`);
    await queryRunner.query(`DROP INDEX "public"."idx_products_category_id"`);
    await queryRunner.query(`DROP INDEX "public"."idx_products_type"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_products_category_id_fk"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_9c365ebf78f0e8a6d9e4827ea7"`,
    );
    await queryRunner.query(`DROP TABLE "products"`);
    await queryRunner.query(`DROP TYPE "public"."products_pricing_model_enum"`);
    await queryRunner.query(`DROP TYPE "public"."products_type_enum"`);
    await queryRunner.query(`DROP INDEX "public"."idx_categories_tenant_id"`);
    await queryRunner.query(`DROP INDEX "public"."idx_categories_parent_id"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_categories_parent_id_fk"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_5d4fe23b360b1b9e16a3f41727"`,
    );
    await queryRunner.query(`DROP TABLE "categories"`);
    await queryRunner.query(`DROP INDEX "public"."idx_invoices_tenant_id"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_invoices_subscription_id"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_invoices_status"`);
    await queryRunner.query(`DROP INDEX "public"."idx_invoices_due_date"`);
    await queryRunner.query(`DROP INDEX "public"."idx_invoices_stripe_id"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_invoices_invoice_number"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_invoices_subscription_id_fk"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_440f531f452dcc4389d201b9d4"`,
    );
    await queryRunner.query(`DROP TABLE "invoices"`);
    await queryRunner.query(`DROP TYPE "public"."invoices_status_enum"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_subscriptions_tenant_id"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_subscriptions_status"`);
    await queryRunner.query(`DROP INDEX "public"."idx_subscriptions_plan_id"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_subscriptions_coupon_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_subscriptions_stripe_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_subscriptions_plan_id_fk"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_f6ac03431c311ccb8bbd7d3af1"`,
    );
    await queryRunner.query(`DROP TABLE "subscriptions"`);
    await queryRunner.query(
      `DROP TYPE "public"."subscriptions_billing_interval_enum"`,
    );
    await queryRunner.query(`DROP TYPE "public"."subscriptions_status_enum"`);
    await queryRunner.query(`DROP INDEX "public"."idx_coupons_tenant_id"`);
    await queryRunner.query(`DROP INDEX "public"."idx_coupons_code"`);
    await queryRunner.query(`DROP INDEX "public"."idx_coupons_code_unique"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_169338eead44e81c390fbc6462"`,
    );
    await queryRunner.query(`DROP TABLE "coupons"`);
    await queryRunner.query(`DROP TYPE "public"."coupons_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."coupons_discount_type_enum"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_notification_preferences_user_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_notification_preferences_tenant_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_notification_preferences_user_id_fk"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_e907e614e2cc6216ac076eb75e"`,
    );
    await queryRunner.query(`DROP TABLE "notification_preferences"`);
    await queryRunner.query(
      `DROP TYPE "public"."notification_preferences_type_enum"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_notifications_user_id"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_notifications_tenant_id"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_notifications_status"`);
    await queryRunner.query(`DROP INDEX "public"."idx_notifications_type"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_notifications_created_at"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_notifications_user_id_fk"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_d93ddd7e1b890535ecafbb334e"`,
    );
    await queryRunner.query(`DROP TABLE "notifications"`);
    await queryRunner.query(`DROP TYPE "public"."notifications_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."notifications_channel_enum"`);
    await queryRunner.query(`DROP TYPE "public"."notifications_type_enum"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_document_chunks_document_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_document_chunks_tenant_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_document_chunks_document_id_fk"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_document_chunks_tenant_id_fk"`,
    );
    await queryRunner.query(`DROP TABLE "document_chunks"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_documents_tenant_status"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_documents_type"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_documents_uploaded_by_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_5109a94ccfd3f39bf4a7a1e1fa"`,
    );
    await queryRunner.query(`DROP TABLE "documents"`);
    await queryRunner.query(`DROP TYPE "public"."documents_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."documents_type_enum"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_email_templates_tenant_id"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_email_templates_type"`);
    await queryRunner.query(`DROP INDEX "public"."idx_email_templates_status"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_email_templates_created_by_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_2982dc30aa931f4db2ff53c648"`,
    );
    await queryRunner.query(`DROP TABLE "email_templates"`);
    await queryRunner.query(`DROP TYPE "public"."email_templates_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."email_templates_type_enum"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_email_sequences_tenant_id"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_email_sequences_status"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_email_sequences_trigger"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_email_sequences_created_by_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_40c0e54ddf35c5b5fe1dcd7aa8"`,
    );
    await queryRunner.query(`DROP TABLE "email_sequences"`);
    await queryRunner.query(
      `DROP TYPE "public"."email_sequences_trigger_enum"`,
    );
    await queryRunner.query(`DROP TYPE "public"."email_sequences_status_enum"`);
    await queryRunner.query(`DROP INDEX "public"."idx_email_events_tenant_id"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_email_events_prospect_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_email_events_template_id"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_email_events_type"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_email_events_created_at"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_email_events_message_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_email_events_sequence_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_email_events_template_id_fk"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_email_events_prospect_id_fk"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_email_events_tenant_id_fk"`,
    );
    await queryRunner.query(`DROP TABLE "email_events"`);
    await queryRunner.query(
      `DROP TYPE "public"."email_events_bounce_type_enum"`,
    );
    await queryRunner.query(`DROP TYPE "public"."email_events_type_enum"`);
    await queryRunner.query(`DROP INDEX "public"."idx_sync_logs_tenant_id"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_sync_logs_connection_id"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_sync_logs_status"`);
    await queryRunner.query(`DROP INDEX "public"."idx_sync_logs_created_at"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_sync_logs_connection_id_fk"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_sync_logs_tenant_id_fk"`);
    await queryRunner.query(`DROP TABLE "sync_logs"`);
    await queryRunner.query(`DROP TYPE "public"."sync_logs_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."sync_logs_entity_type_enum"`);
    await queryRunner.query(`DROP TYPE "public"."sync_logs_direction_enum"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_field_mappings_tenant_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_field_mappings_connection_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_field_mappings_entity_type"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_field_mappings_connection_id_fk"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_358ac569e737c5b54f785827f9"`,
    );
    await queryRunner.query(`DROP TABLE "field_mappings"`);
    await queryRunner.query(
      `DROP TYPE "public"."field_mappings_direction_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE "public"."field_mappings_entity_type_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE "public"."field_mappings_provider_enum"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_crm_connections_tenant_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_crm_connections_provider"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_crm_connections_status"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_crm_connections_connected_by_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_50d80b7f3f65ddba11d5e769ff"`,
    );
    await queryRunner.query(`DROP TABLE "crm_connections"`);
    await queryRunner.query(`DROP TYPE "public"."crm_connections_status_enum"`);
    await queryRunner.query(
      `DROP TYPE "public"."crm_connections_provider_enum"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_tasks_tenant_id"`);
    await queryRunner.query(`DROP INDEX "public"."idx_tasks_assigned_to_id"`);
    await queryRunner.query(`DROP INDEX "public"."idx_tasks_prospect_id"`);
    await queryRunner.query(`DROP INDEX "public"."idx_tasks_status"`);
    await queryRunner.query(`DROP INDEX "public"."idx_tasks_due_date"`);
    await queryRunner.query(`DROP INDEX "public"."idx_tasks_created_by_id"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_tasks_assigned_to_id_fk"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_tasks_prospect_id_fk"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_93edccfc42408754c4b5957105"`,
    );
    await queryRunner.query(`DROP TABLE "tasks"`);
    await queryRunner.query(`DROP TYPE "public"."tasks_priority_enum"`);
    await queryRunner.query(`DROP TYPE "public"."tasks_status_enum"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_opportunities_tenant_status"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_opportunities_prospect_id"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_opportunities_stage_id"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_opportunities_assigned_to_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_opportunities_close_date"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_opportunities_assigned_to_id_fk"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_opportunities_stage_id_fk"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_opportunities_prospect_id_fk"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_0ccc831eff052c43db30941793"`,
    );
    await queryRunner.query(`DROP TABLE "opportunities"`);
    await queryRunner.query(`DROP TYPE "public"."opportunities_status_enum"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_pipeline_stages_tenant_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_pipeline_stages_tenant_order"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_pipeline_stages_tenant_id_fk"`,
    );
    await queryRunner.query(`DROP TABLE "pipeline_stages"`);
    await queryRunner.query(`DROP INDEX "public"."idx_activities_tenant_id"`);
    await queryRunner.query(`DROP INDEX "public"."idx_activities_prospect_id"`);
    await queryRunner.query(`DROP INDEX "public"."idx_activities_user_id"`);
    await queryRunner.query(`DROP INDEX "public"."idx_activities_type"`);
    await queryRunner.query(`DROP INDEX "public"."idx_activities_occurred_at"`);
    await queryRunner.query(`DROP INDEX "public"."idx_activities_user_id_fk"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_activities_prospect_id_fk"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_d93b88829c6e18be67ebf2e7f1"`,
    );
    await queryRunner.query(`DROP TABLE "activities"`);
    await queryRunner.query(`DROP TYPE "public"."activities_outcome_enum"`);
    await queryRunner.query(`DROP TYPE "public"."activities_type_enum"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_messages_conversation_id"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_messages_tenant_id"`);
    await queryRunner.query(`DROP INDEX "public"."idx_messages_created_at"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_messages_parent_message_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_messages_conversation_id_fk"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_messages_tenant_id_fk"`);
    await queryRunner.query(`DROP TABLE "messages"`);
    await queryRunner.query(`DROP TYPE "public"."messages_role_enum"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_conversations_tenant_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_conversations_prospect_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_conversations_assigned_to_id"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_conversations_status"`);
    await queryRunner.query(`DROP INDEX "public"."idx_conversations_channel"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_conversations_assigned_to_id_fk"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_conversations_prospect_id_fk"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_conversations_tenant_id_fk"`,
    );
    await queryRunner.query(`DROP TABLE "conversations"`);
    await queryRunner.query(`DROP TYPE "public"."conversations_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."conversations_channel_enum"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_calendar_connections_user_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_calendar_connections_tenant_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_calendar_connections_user_id_fk"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_a99a469fe3525df7f43f0ff71c"`,
    );
    await queryRunner.query(`DROP TABLE "calendar_connections"`);
    await queryRunner.query(
      `DROP TYPE "public"."calendar_connections_provider_enum"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_appointments_tenant_id"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_appointments_prospect_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_appointments_organizer_id"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_appointments_status"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_appointments_start_time"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_appointments_external_event_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_appointments_organizer_id_fk"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_appointments_prospect_id_fk"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_75b2a97fbf18573d71d1056113"`,
    );
    await queryRunner.query(`DROP TABLE "appointments"`);
    await queryRunner.query(`DROP TYPE "public"."appointments_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."appointments_type_enum"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_prospects_tenant_status"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_prospects_tenant_assigned"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_prospects_email"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_prospects_assigned_to_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_460d2cd2a6ad38a5b604bfecb0"`,
    );
    await queryRunner.query(`DROP TABLE "prospects"`);
    await queryRunner.query(`DROP TYPE "public"."prospects_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."prospects_source_enum"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_refresh_tokens_token_hash"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_refresh_tokens_user_id"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_5a8595644958acb2c80e175778"`,
    );
    await queryRunner.query(`DROP TABLE "refresh_tokens"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_metric_snapshots_tenant_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_metric_snapshots_metric_name"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_metric_snapshots_period_start"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_metric_snapshots_tenant_name_period"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_metric_snapshots_tenant_id_fk"`,
    );
    await queryRunner.query(`DROP TABLE "metric_snapshots"`);
    await queryRunner.query(
      `DROP TYPE "public"."metric_snapshots_granularity_enum"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_analytics_events_tenant_id"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_analytics_events_type"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_analytics_events_user_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_analytics_events_resource_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_analytics_events_created_at"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_analytics_events_tenant_type_at"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_analytics_events_user_id_fk"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_analytics_events_tenant_id_fk"`,
    );
    await queryRunner.query(`DROP TABLE "analytics_events"`);
    await queryRunner.query(`DROP TYPE "public"."analytics_events_type_enum"`);
    await queryRunner.query(`DROP INDEX "public"."idx_api_keys_tenant_id"`);
    await queryRunner.query(`DROP INDEX "public"."idx_api_keys_key_hash"`);
    await queryRunner.query(`DROP INDEX "public"."idx_api_keys_status"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_api_keys_key_hash_unique"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_api_keys_created_by_id"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_3ac18429c8d27858d79432e0dd"`,
    );
    await queryRunner.query(`DROP TABLE "api_keys"`);
    await queryRunner.query(`DROP TYPE "public"."api_keys_status_enum"`);
    await queryRunner.query(`DROP INDEX "public"."idx_users_email"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_109638590074998bb72a2f2cf0"`,
    );
    await queryRunner.query(`DROP TABLE "users"`);
    await queryRunner.query(`DROP TYPE "public"."users_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."users_role_enum"`);
    await queryRunner.query(`DROP INDEX "public"."idx_tenants_slug"`);
    await queryRunner.query(`DROP INDEX "public"."idx_tenants_domain"`);
    await queryRunner.query(`DROP INDEX "public"."idx_tenants_status"`);
    await queryRunner.query(`DROP INDEX "public"."idx_tenants_plan_id"`);
    await queryRunner.query(`DROP TABLE "tenants"`);
    await queryRunner.query(`DROP TYPE "public"."tenants_status_enum"`);
    await queryRunner.query(`DROP INDEX "public"."idx_plans_tier"`);
    await queryRunner.query(`DROP INDEX "public"."idx_plans_status"`);
    await queryRunner.query(`DROP INDEX "public"."idx_plans_slug"`);
    await queryRunner.query(`DROP TABLE "plans"`);
    await queryRunner.query(`DROP TYPE "public"."plans_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."plans_tier_enum"`);
  }
}
