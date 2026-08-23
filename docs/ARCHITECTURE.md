# Selligent Architecture Guide

## Overview

Selligent is a **modular monolith** — a single deployable NestJS application with well-separated feature modules, backed by PostgreSQL (+ pgvector), Redis, and S3-compatible object storage.

The architecture avoids microservice complexity while maintaining module-level separation of concerns that could be extracted into separate services in the future.

---

## System Architecture Diagram

```mermaid
graph TB
    Browser["Browser / Widget JS"]
    NextJS["Next.js App Router\n:3000"]
    NestJS["NestJS API\n:3001"]
    WS["WebSocket Gateway\nsocket.io"]
    PG["PostgreSQL 16\n+ pgvector\n:5432"]
    Redis["Redis\n:6379"]
    BullMQ["BullMQ\nQueues"]
    S3["S3 / MinIO\nFile Storage"]
    OpenAI["OpenAI API\nGPT-4o + Embeddings"]
    Anthropic["Anthropic API\nClaude"]
    SMTP["SMTP Server\nMailpit / SendGrid"]
    Stripe["Stripe"]
    HubSpot["HubSpot / Salesforce\nCRM OAuth"]
    Calendar["Google / Outlook\nCalendar OAuth"]

    Browser --> NextJS
    Browser --> WS
    NextJS --> NestJS
    WS --> NestJS
    NestJS --> PG
    NestJS --> Redis
    NestJS --> S3
    NestJS --> OpenAI
    NestJS --> Anthropic
    NestJS --> SMTP
    NestJS --> Stripe
    NestJS --> HubSpot
    NestJS --> Calendar
    Redis --> BullMQ
    BullMQ --> NestJS
```

---

## Repository Structure (Monorepo)

```
selligent/
├── apps/
│   ├── api/         NestJS backend (this document focuses here)
│   └── web/         Next.js 15 App Router frontend
├── packages/
│   ├── shared/      Shared TypeScript types and utilities
│   └── widget/      Embeddable chat widget (vanilla JS/TS bundle)
└── infrastructure/
    ├── docker/      Dockerfiles for API and web
    ├── kubernetes/  K8s manifests + Kustomize overlays
    └── scripts/     backup-db.sh, restore-db.sh
```

---

## NestJS Backend — Module Map

```
AppModule (root)
├── ConfigModule          — env vars + Joi validation
├── TypeOrmModule         — PostgreSQL connection + entity registration
├── BullModule            — Redis + BullMQ queue registration
├── ClsModule             — Continuation-Local Storage (tenant context)
├── WinstonModule         — Structured logging
├── ThrottlerModule       — Rate limiting (category-aware)
├── EventEmitterModule    — Domain events
├── ScheduleModule        — Cron jobs (@Cron)
│
├── AuthModule            — JWT auth, refresh tokens, sessions
├── UsersModule           — User CRUD, invitations
├── TenantsModule         — Tenant management, settings, usage
│
├── ProspectsModule       — CRM prospects (main entity)
├── CrmModule             — Pipeline, Opportunities, Tasks, Activities
├── CrmSyncModule         — HubSpot/Salesforce OAuth + bidirectional sync
│
├── ConversationsModule   — Chat history + WebSocket Gateway
├── AiModule              — AI orchestration, RAG, tool execution
├── KnowledgeBaseModule   — Document upload, processing, vector search
│
├── QuotesModule          — Quote generation + PDF + e-sign
├── CalendarModule        — Google/Outlook OAuth + appointments
├── ProductsModule        — Product/service catalog
│
├── EmailModule           — Templates, sequences, tracking, compliance
├── ChannelsModule        — WhatsApp, Voice channels
├── NotificationsModule   — In-app notifications
├── WebhooksModule        — Outbound webhooks + API keys
│
├── AnalyticsModule       — Dashboard metrics, events, export
├── PaymentsModule        — Stripe billing
│
├── HealthModule          — /health/live + /health/ready
├── MetricsModule         — GET /metrics (Prometheus)
├── GdprModule            — Export, erasure, retention
│
├── AdminModule           — SaaS super-admin endpoints
├── StorageModule         — S3/MinIO client
└── JobsModule            — BullMQ queue name constants
```

---

## Database Schema (Key Tables)

```
tenants ─────────────────────────── (multi-tenancy root)
├── users ──────────────────────────── (belongs_to tenant)
├── prospects ──────────────────────── (belongs_to tenant, assigned_to user)
│   ├── conversations ──────────────── (belongs_to prospect)
│   │   └── messages ───────────────── (belongs_to conversation)
│   ├── opportunities ──────────────── (belongs_to prospect)
│   ├── prospect_notes ─────────────── (belongs_to prospect)
│   └── activities ─────────────────── (belongs_to prospect)
├── documents ──────────────────────── (knowledge base, belongs_to tenant)
│   └── document_chunks ─────────────── (pgvector embeddings)
├── pipeline_stages ────────────────── (belongs_to tenant)
├── quotes ─────────────────────────── (belongs_to tenant, prospect)
├── appointments ───────────────────── (belongs_to tenant, prospect)
├── api_keys ───────────────────────── (belongs_to tenant)
├── webhook_endpoints ──────────────── (belongs_to tenant)
└── widget_configs ─────────────────── (belongs_to tenant)
```

---

## Tenant Isolation

Tenant isolation is **double-enforced**:

1. **Middleware layer:** `TenantResolverMiddleware` resolves the tenant from the JWT and stores it in `ClsService` (Continuation-Local Storage) — available throughout the entire request lifecycle without prop-drilling.

2. **Service layer:** Every service method accepts `tenantId` as an argument and includes `WHERE tenant_id = $1` in all queries. Cross-tenant access throws `ForbiddenException`.

```typescript
// Example: all prospect queries include tenant scope
this.prospectRepo.find({ where: { tenantId } });
```

---

## Authentication Flow

```
Client                    NestJS
  │                          │
  ├─ POST /auth/login ───────►│
  │  { email, password }     │  bcrypt verify
  │                          │  sign accessToken (15m)
  │                          │  sign refreshToken (7d)
  │◄── { accessToken } ──────┤
  │    Set-Cookie: refreshToken (HttpOnly)
  │                          │
  ├─ GET /api/* ─────────────►│  JwtAuthGuard
  │  Authorization: Bearer   │  verify accessToken
  │                          │  attach user + tenant to request
  │◄── response ─────────────┤
  │                          │
  ├─ POST /auth/refresh ──────►│  reads refreshToken cookie
  │  (cookie sent by browser)│  verify + rotate
  │◄── { newAccessToken } ───┤
  │    Set-Cookie: new refreshToken
```

---

## Authorization / RBAC

```
Request arrives
    │
    ▼
JwtAuthGuard (global)
    │  validates JWT, loads user + tenant
    ▼
PermissionsGuard (global)
    │  reads @Permissions() decorator from route handler
    │  checks user.role.permissions includes required permission
    ▼
Route handler
```

Permissions are stored as a JSON array on the user's role. The `PermissionsGuard` checks using array intersection.

---

## RAG Document Pipeline

```
POST /knowledge-base/documents (multipart file)
    │
    ▼
FileValidationService
    │  extension allowlist, MIME, magic bytes, EICAR check
    ▼
StorageService → S3/MinIO
    │  generates safe random key (no user-controlled path)
    ▼
Document record (status: pending)
    │
    ▼
BullMQ: document-processing queue
    │
    ▼  (async worker)
DocumentProcessor
    ├── PDF → pdfjs / pdf-parse
    ├── DOCX → mammoth
    ├── CSV/XLSX → sheet parsing
    └── Scrape URL → Cheerio
    │
    ▼
Text chunking (overlap sliding window)
    │
    ▼
EmbeddingService → OpenAI text-embedding-3-small
    │  1536-dimensional vectors
    ▼
VectorStoreService → pgvector (cosine similarity index)
    │  INSERT INTO document_chunks (embedding vector(1536), ...)
    ▼
Document record (status: ready)
```

---

## AI Response Pipeline

```
Client sends message (WebSocket or HTTP)
    │
    ▼
PromptSanitisationService
    │  strip control chars, block injection patterns, enforce length
    ▼
ModerationService
    │  OpenAI moderation API check
    ▼
MemoryService
    │  load last N conversation turns (sliding window)
    ▼
RetrievalService (RAG)
    │  embed query → pgvector cosine search → top-K chunks
    ▼
PromptService
    │  system prompt + KB chunks (XML-delimited) + history
    ▼
ModelRouterService
    │  route to OpenAI/Anthropic/Mistral based on tenant settings
    ▼
AsyncGenerator (streaming)
    │  stream chunks back to client via SSE or WebSocket
    ▼
ToolExecutorService
    │  parse tool calls (create_quote, book_appointment, etc.)
    ▼
ScoringService
    │  update BANT qualification score
    ▼
MemoryService
    │  persist user + assistant messages
    │  summarize if window exceeded
    ▼
Response complete
```

---

## Widget Architecture

```
Customer website
    │
    ├── <script src="https://widget.selligent.io/widget.js"
    │          data-key="wk_live_...">
    │
    ▼
Widget JS bundle (packages/widget)
    │
    ├── POST /api/v1/widget/init
    │       { widgetKey }
    │       ← { widgetToken, tenantConfig }
    │
    ├── socket.io connect (with widgetToken)
    │
    └── Real-time chat messages ↔ NestJS ConversationsGateway
```

Widget authentication uses a short-lived widget JWT (not the dashboard JWT). The widget key (`x-widget-key`) identifies the tenant.

---

## Queue Architecture (BullMQ)

| Queue name            | Producer             | Consumer              | Purpose                       |
| --------------------- | -------------------- | --------------------- | ----------------------------- |
| `document-processing` | KnowledgeBaseService | DocumentProcessor     | Parse, chunk, embed documents |
| `email`               | EmailService         | EmailProcessor        | Send transactional emails     |
| `ai-processing`       | AiService            | AiProcessor           | Async AI completions          |
| `crm-sync`            | CrmSyncService       | CrmSyncProcessor      | HubSpot/Salesforce sync       |
| `crm-sync:dlq`        | CrmSyncProcessor     | (manual replay)       | Failed sync retry queue       |
| `notifications`       | Various              | NotificationProcessor | In-app notifications          |
| `analytics`           | AnalyticsService     | AnalyticsProcessor    | Event batching                |
| `webhooks`            | WebhooksService      | WebhookProcessor      | Outbound webhook delivery     |

---

## File Storage

Files are stored in S3/MinIO with **safe random storage keys** — the original filename is never used as the key:

```
Key format: documents/<uuid>/<random-hex>.<ext>
```

The `StorageService` wraps the AWS SDK v3 client and is configured via `s3.config.ts`.

---

## Monitoring Architecture

```
Prometheus ──► GET /metrics ──► NestJS MetricsService
                                    │
                                    ├── http_requests_total
                                    ├── http_request_duration_ms
                                    ├── active_websocket_connections
                                    ├── bull_queue_waiting/active/failed
                                    └── Node.js defaults (heap, GC, event loop)

Sentry ◄──── AllExceptionsFilter ──── Unhandled exceptions
              (strips auth headers/PII before sending)

Grafana ──► Prometheus ──► /metrics

Kubernetes Probes:
  livenessProbe  → GET /health/live
  readinessProbe → GET /health/ready
```

---

## Deployment Architecture (Production)

```
Internet
    │
    ▼
Cloudflare (DNS + DDoS + CDN)
    │
    ▼
Nginx (reverse proxy / TLS termination)
    ├── /           → Next.js pod
    └── /api        → NestJS API pods (2+ replicas)
              │
              ├── PostgreSQL (managed RDS / CloudSQL)
              ├── Redis (managed ElastiCache / Redis Cloud)
              └── S3 (AWS S3 / MinIO)

Kubernetes:
  namespace: selligent-production / selligent-staging
  Kustomize overlays per environment
  GHCR image registry
  Horizontal Pod Autoscaler on API deployment
```

See [`docs/DEPLOYMENT.md`](DEPLOYMENT.md) for full deployment instructions.
