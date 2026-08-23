# Selligent API Reference

## Overview

The Selligent REST API is a NestJS-based backend serving the dashboard frontend, embeddable widget, and machine-to-machine integrations. It is versioned at `/api/v1`.

Interactive documentation (Swagger UI) is available at: **`http://localhost:3001/api/docs`**

---

## Base URLs

| Environment       | API Base URL                              |
| ----------------- | ----------------------------------------- |
| Local development | `http://localhost:3001/api/v1`            |
| Staging           | `https://api-staging.selligent.io/api/v1` |
| Production        | `https://api.selligent.io/api/v1`         |

---

## Authentication

All endpoints require a valid JWT access token unless marked **[Public]**.

### Access Token

Pass in the `Authorization` header:

```
Authorization: Bearer <accessToken>
```

Access tokens expire in **15 minutes**. Refresh using the refresh endpoint.

### Refresh Token

The refresh token is stored as an `HttpOnly; Secure; SameSite=Strict` cookie named `refreshToken`. It expires in **7 days**.

### API Key (Machine-to-Machine)

Pass in the `x-api-key` header:

```
x-api-key: sk_live_<key>
```

API keys are tenant-scoped. Create and manage them at `POST /api-keys`.

---

## JWT Token Flow

```
POST /auth/register  → { accessToken, user }  + Set-Cookie: refreshToken
POST /auth/login     → { accessToken, user }  + Set-Cookie: refreshToken
POST /auth/refresh   → { accessToken }        + Set-Cookie: refreshToken (rotated)
POST /auth/logout    → 204                    + Clears refreshToken cookie
GET  /auth/me        → { user profile }
```

---

## Tenant Context

Every authenticated request is automatically scoped to the tenant derived from the JWT. Requests can never access another tenant's data — enforcement happens in every service layer.

The tenant is resolved from `tenantId` in the JWT payload. The `@CurrentTenant()` decorator provides it to controller handlers.

---

## RBAC — Roles and Permissions

Roles (highest to lowest):

| Role         | Description                                           |
| ------------ | ----------------------------------------------------- |
| `saas_admin` | Platform super-admin (full access to admin endpoints) |
| `owner`      | Tenant owner (full tenant access)                     |
| `admin`      | Tenant admin (most operations)                        |
| `commercial` | Sales rep (prospects, opportunities, quotes)          |
| `viewer`     | Read-only access                                      |

Permission strings used in `@Permissions()` decorator:

```
user:read, user:write, user:invite, user:manage
prospect:read, prospect:write, prospect:manage
opportunity:read, opportunity:write, opportunity:manage
document:write, document:delete, knowledge_base:read
conversation:read, conversation:write
quote:read, quote:write, quote:manage
calendar:read, calendar:write
analytics:read
billing:manage
admin:access
gdpr:export, gdpr:erase
```

---

## Pagination

All list endpoints support cursor-less offset pagination via query parameters:

| Parameter | Default | Description               |
| --------- | ------- | ------------------------- |
| `page`    | `1`     | Page number (1-indexed)   |
| `limit`   | `20`    | Items per page (max: 100) |

Response shape for paginated endpoints:

```json
{
  "success": true,
  "data": [...],
  "meta": {
    "total": 150,
    "page": 1,
    "limit": 20,
    "totalPages": 8
  }
}
```

---

## Standard Response Format

**Success:**

```json
{
  "success": true,
  "data": { ... }
}
```

**Error:**

```json
{
  "success": false,
  "error": {
    "statusCode": 400,
    "message": "Validation failed",
    "errors": ["email must be an email"],
    "timestamp": "2026-08-23T00:00:00.000Z",
    "correlationId": "uuid"
  }
}
```

---

## Common HTTP Status Codes

| Code  | Meaning                                 |
| ----- | --------------------------------------- |
| `200` | OK                                      |
| `201` | Created                                 |
| `204` | No Content (delete/logout)              |
| `400` | Bad Request — validation failed         |
| `401` | Unauthorized — missing or expired JWT   |
| `403` | Forbidden — insufficient permissions    |
| `404` | Not Found                               |
| `409` | Conflict — duplicate resource           |
| `422` | Unprocessable Entity                    |
| `429` | Too Many Requests — rate limit exceeded |
| `500` | Internal Server Error                   |

---

## Auth Endpoints

**Base:** `/api/v1/auth`  
**Rate limit:** 20 requests / 60 seconds

| Method | Route            | Auth   | Description                         |
| ------ | ---------------- | ------ | ----------------------------------- |
| POST   | `/auth/register` | Public | Register company + first admin user |
| POST   | `/auth/login`    | Public | Login, returns access token         |
| POST   | `/auth/refresh`  | Cookie | Rotate refresh token                |
| POST   | `/auth/logout`   | JWT    | Revoke all sessions                 |
| GET    | `/auth/me`       | JWT    | Current user profile                |

---

## Users

**Base:** `/api/v1/users`

| Method | Route                      | Permission    | Description                        |
| ------ | -------------------------- | ------------- | ---------------------------------- |
| GET    | `/users`                   | `user:read`   | List users (paginated, filterable) |
| GET    | `/users/:id`               | `user:read`   | Get user by UUID                   |
| POST   | `/users/invite`            | `user:invite` | Invite team member by email        |
| POST   | `/users/accept-invitation` | Public        | Accept invite, set password        |
| PATCH  | `/users/:id`               | `user:write`  | Update profile                     |
| PATCH  | `/users/:id/role`          | `user:manage` | Change role                        |
| DELETE | `/users/:id`               | `user:manage` | Deactivate (soft-delete)           |

---

## Tenants

**Base:** `/api/v1/tenants`

| Method | Route                       | Permission | Description                      |
| ------ | --------------------------- | ---------- | -------------------------------- |
| GET    | `/tenants/current`          | JWT        | Get current tenant profile       |
| PATCH  | `/tenants/current`          | JWT        | Update name/domain/logo/timezone |
| PATCH  | `/tenants/current/settings` | JWT        | Partial update of JSONB settings |
| GET    | `/tenants/current/usage`    | JWT        | Usage metrics vs. plan limits    |

---

## Prospects (CRM)

**Base:** `/api/v1/prospects`

| Method | Route                      | Permission        | Description                                  |
| ------ | -------------------------- | ----------------- | -------------------------------------------- |
| GET    | `/prospects`               | `prospect:read`   | List with pagination, filters, search, sort  |
| GET    | `/prospects/export`        | `prospect:read`   | Export to CSV (streaming)                    |
| POST   | `/prospects/import`        | `prospect:manage` | Bulk import from CSV (`multipart/form-data`) |
| GET    | `/prospects/:id`           | `prospect:read`   | Get prospect with timeline, conversations    |
| POST   | `/prospects`               | `prospect:write`  | Create (auto language detection + AI score)  |
| PATCH  | `/prospects/:id`           | `prospect:write`  | Update prospect fields                       |
| PATCH  | `/prospects/:id/assign`    | `prospect:manage` | Assign to a commercial user                  |
| POST   | `/prospects/:id/notes`     | `prospect:write`  | Add note                                     |
| POST   | `/prospects/:id/merge`     | `prospect:manage` | Merge duplicate records                      |
| DELETE | `/prospects/:id`           | `prospect:manage` | Soft delete                                  |
| DELETE | `/prospects/:id/anonymize` | `prospect:manage` | GDPR anonymisation                           |

**Filters (GET /prospects):** `status`, `source`, `assignedTo`, `search`, `dateFrom`, `dateTo`, `minScore`, `maxScore`, `page`, `limit`, `sortBy`, `sortOrder`

---

## Opportunities & Pipeline

**Base:** `/api/v1/crm`

### Pipeline

| Method | Route                          | Permission           | Description                                  |
| ------ | ------------------------------ | -------------------- | -------------------------------------------- |
| GET    | `/crm/pipeline`                | `opportunity:read`   | Get pipeline with all stages + opportunities |
| POST   | `/crm/pipeline/stages`         | `opportunity:manage` | Create stage                                 |
| PATCH  | `/crm/pipeline/stages/:id`     | `opportunity:manage` | Update stage                                 |
| DELETE | `/crm/pipeline/stages/:id`     | `opportunity:manage` | Delete stage                                 |
| PATCH  | `/crm/pipeline/stages/reorder` | `opportunity:manage` | Reorder stages                               |

### Opportunities

| Method | Route                         | Permission           | Description                  |
| ------ | ----------------------------- | -------------------- | ---------------------------- |
| GET    | `/crm/opportunities`          | `opportunity:read`   | List (paginated, filterable) |
| POST   | `/crm/opportunities`          | `opportunity:write`  | Create opportunity           |
| GET    | `/crm/opportunities/:id`      | `opportunity:read`   | Get opportunity detail       |
| PATCH  | `/crm/opportunities/:id`      | `opportunity:write`  | Update                       |
| DELETE | `/crm/opportunities/:id`      | `opportunity:manage` | Delete                       |
| POST   | `/crm/opportunities/:id/move` | `opportunity:write`  | Move to different stage      |

### Tasks

| Method | Route            | Description                                 |
| ------ | ---------------- | ------------------------------------------- |
| GET    | `/crm/tasks`     | List tasks (filterable by status, assignee) |
| POST   | `/crm/tasks`     | Create task                                 |
| PATCH  | `/crm/tasks/:id` | Update task                                 |
| DELETE | `/crm/tasks/:id` | Delete task                                 |

### Activities

| Method | Route             | Description                             |
| ------ | ----------------- | --------------------------------------- |
| GET    | `/crm/activities` | Activity log for a prospect/opportunity |
| POST   | `/crm/activities` | Log activity                            |

---

## Conversations (AI Chat)

**Base:** `/api/v1/conversations`

Real-time messaging uses **WebSocket** (socket.io). These REST endpoints provide historical access.

| Method | Route                         | Permission           | Description                    |
| ------ | ----------------------------- | -------------------- | ------------------------------ |
| GET    | `/conversations`              | `conversation:read`  | List conversations (paginated) |
| POST   | `/conversations`              | `conversation:write` | Create conversation            |
| GET    | `/conversations/:id`          | `conversation:read`  | Get conversation with messages |
| GET    | `/conversations/:id/messages` | `conversation:read`  | Get paginated messages         |
| PATCH  | `/conversations/:id`          | `conversation:write` | Update (status, summary)       |

**WebSocket events (socket.io):**

- `send_message` → streams AI response chunks
- `typing_start` / `typing_stop`
- `conversation_updated`

---

## Knowledge Base

**Base:** `/api/v1/knowledge-base`  
**Rate limit (upload):** 10 requests / 60 seconds

| Method | Route                              | Permission            | Description                                    |
| ------ | ---------------------------------- | --------------------- | ---------------------------------------------- |
| POST   | `/knowledge-base/documents`        | `document:write`      | Upload file (`multipart/form-data`, max 50 MB) |
| POST   | `/knowledge-base/documents/scrape` | `document:write`      | Scrape URL and process as document             |
| GET    | `/knowledge-base/documents`        | `knowledge_base:read` | List documents (paginated)                     |
| GET    | `/knowledge-base/documents/:id`    | `knowledge_base:read` | Get document + processing status               |
| DELETE | `/knowledge-base/documents/:id`    | `document:delete`     | Delete document + S3 file + vector chunks      |
| POST   | `/knowledge-base/search`           | `knowledge_base:read` | Semantic search (pgvector cosine)              |

**Supported file types:** PDF, DOCX, DOC, XLSX, XLS, CSV, TXT, MD (max 50 MB)

Processing is async — poll `GET /documents/:id` for `status: ready`.

---

## Quotes

**Base:** `/api/v1/quotes`

| Method | Route                      | Auth       | Description                          |
| ------ | -------------------------- | ---------- | ------------------------------------ |
| GET    | `/quotes`                  | JWT        | List quotes (paginated + filtered)   |
| POST   | `/quotes`                  | JWT        | Create quote with line items         |
| GET    | `/quotes/:id`              | JWT        | Get quote with line items            |
| PATCH  | `/quotes/:id`              | JWT        | Update draft quote                   |
| DELETE | `/quotes/:id`              | JWT        | Soft delete                          |
| POST   | `/quotes/:id/send`         | JWT        | Send quote + email PDF to prospect   |
| POST   | `/quotes/:id/accept`       | JWT        | Mark accepted                        |
| POST   | `/quotes/:id/reject`       | JWT        | Mark rejected (body: `{ reason }`)   |
| GET    | `/quotes/:id/pdf`          | JWT        | Download PDF                         |
| POST   | `/quotes/:id/resend-email` | JWT        | Resend email with PDF                |
| GET    | `/quotes/public/:token`    | **Public** | Prospect view link (marks as viewed) |

---

## Calendar & Appointments

**Base:** `/api/v1/calendar`

| Method | Route                                   | Auth | Description                      |
| ------ | --------------------------------------- | ---- | -------------------------------- |
| GET    | `/calendar/connect/google`              | JWT  | Redirect to Google OAuth         |
| GET    | `/calendar/connect/google/callback`     | JWT  | Google OAuth callback            |
| GET    | `/calendar/connect/outlook`             | JWT  | Redirect to Outlook OAuth        |
| GET    | `/calendar/connect/outlook/callback`    | JWT  | Outlook OAuth callback           |
| GET    | `/calendar/connections`                 | JWT  | List active calendar connections |
| DELETE | `/calendar/connections/:provider`       | JWT  | Disconnect calendar              |
| GET    | `/calendar/availability`                | JWT  | Get available time slots         |
| POST   | `/calendar/appointments`                | JWT  | Create appointment               |
| GET    | `/calendar/appointments`                | JWT  | List appointments                |
| GET    | `/calendar/appointments/:id`            | JWT  | Get appointment detail           |
| POST   | `/calendar/appointments/:id/reschedule` | JWT  | Reschedule                       |
| POST   | `/calendar/appointments/:id/cancel`     | JWT  | Cancel                           |
| POST   | `/calendar/appointments/:id/complete`   | JWT  | Mark completed                   |

---

## Analytics

**Base:** `/api/v1/analytics`

| Method | Route                              | Permission       | Description                           |
| ------ | ---------------------------------- | ---------------- | ------------------------------------- |
| POST   | `/analytics/events/:type`          | JWT              | Ingest a tracking event               |
| GET    | `/analytics/dashboard`             | `analytics:read` | Full dashboard metrics (Redis-cached) |
| GET    | `/analytics/dashboard/global`      | `admin:access`   | Cross-tenant SaaS admin dashboard     |
| GET    | `/analytics/metrics/:name/history` | `analytics:read` | Time-series snapshot history          |
| GET    | `/analytics/export`                | `analytics:read` | Export analytics (json/csv/pdf)       |

---

## Payments (Stripe)

**Base:** `/api/v1/payments`

| Method | Route                               | Auth              | Description                            |
| ------ | ----------------------------------- | ----------------- | -------------------------------------- |
| POST   | `/payments/checkout`                | JWT               | Create Stripe Checkout session         |
| POST   | `/payments/portal`                  | JWT               | Create Billing Portal session          |
| GET    | `/payments/subscription`            | JWT               | Current subscription + plan            |
| POST   | `/payments/subscription/cancel`     | JWT               | Cancel at period end                   |
| POST   | `/payments/subscription/reactivate` | JWT               | Reactivate pending-cancel subscription |
| POST   | `/payments/subscription/change`     | JWT               | Upgrade / downgrade plan               |
| POST   | `/payments/subscription/coupon`     | JWT               | Apply promotion code                   |
| GET    | `/payments/invoices`                | JWT               | Invoice history (paginated)            |
| GET    | `/payments/usage`                   | JWT               | Usage vs. plan limits                  |
| POST   | `/payments/webhook`                 | **Public (HMAC)** | Stripe webhook receiver                |

---

## CRM Sync

**Base:** `/api/v1/crm-sync`

| Method | Route                                      | Auth           | Description                             |
| ------ | ------------------------------------------ | -------------- | --------------------------------------- |
| GET    | `/crm-sync/connections`                    | JWT            | List CRM connections                    |
| GET    | `/crm-sync/connect/:provider`              | JWT            | Generate OAuth URL (hubspot/salesforce) |
| GET    | `/crm-sync/callback/:provider`             | JWT            | OAuth callback handler                  |
| DELETE | `/crm-sync/connections/:id`                | JWT            | Disconnect and revoke                   |
| POST   | `/crm-sync/connections/:id/sync`           | JWT            | Trigger manual sync                     |
| GET    | `/crm-sync/connections/:id/logs`           | JWT            | Sync log history                        |
| PUT    | `/crm-sync/connections/:id/field-mappings` | JWT            | Update field mappings                   |
| GET    | `/crm-sync/dlq`                            | `admin:access` | List failed sync jobs (DLQ)             |
| POST   | `/crm-sync/dlq/:jobId/replay`              | `admin:access` | Replay DLQ job                          |

---

## Email

**Base:** `/api/v1/email`

| Module     | Routes                                 |
| ---------- | -------------------------------------- |
| Templates  | CRUD for email templates               |
| Sequences  | Create/manage automated drip campaigns |
| Compliance | Unsubscribe handling                   |
| Tracking   | Open/click tracking events             |
| Webhooks   | SMTP provider webhook receiver         |

---

## Notifications

**Base:** `/api/v1/notifications`

| Method | Route                     | Auth | Description                    |
| ------ | ------------------------- | ---- | ------------------------------ |
| GET    | `/notifications`          | JWT  | List notifications (paginated) |
| PATCH  | `/notifications/:id/read` | JWT  | Mark as read                   |
| PATCH  | `/notifications/read-all` | JWT  | Mark all as read               |

---

## Products & Catalog

**Base:** `/api/v1/products` and `/api/v1/categories`

| Module     | Routes                           |
| ---------- | -------------------------------- |
| Products   | CRUD for product/service catalog |
| Categories | CRUD for product categories      |

---

## Widget

**Base:** `/api/v1/widget`  
**Rate limit:** 60 requests / 60 seconds

| Method | Route          | Auth       | Description                                    |
| ------ | -------------- | ---------- | ---------------------------------------------- |
| POST   | `/widget/init` | **Public** | Initialize widget, returns widget JWT + config |

Real-time widget chat uses WebSocket (socket.io).

---

## API Keys

**Base:** `/api/v1/api-keys`

| Method | Route           | Auth | Description    |
| ------ | --------------- | ---- | -------------- |
| POST   | `/api-keys`     | JWT  | Create API key |
| GET    | `/api-keys`     | JWT  | List API keys  |
| DELETE | `/api-keys/:id` | JWT  | Revoke API key |

---

## Webhooks

**Base:** `/api/v1/webhooks`

| Method | Route                           | Auth | Description                 |
| ------ | ------------------------------- | ---- | --------------------------- |
| POST   | `/webhooks`                     | JWT  | Register a webhook endpoint |
| GET    | `/webhooks`                     | JWT  | List webhook endpoints      |
| PATCH  | `/webhooks/:id`                 | JWT  | Update endpoint             |
| DELETE | `/webhooks/:id`                 | JWT  | Delete endpoint             |
| GET    | `/webhook-deliveries`           | JWT  | Delivery logs (paginated)   |
| POST   | `/webhook-deliveries/:id/retry` | JWT  | Retry a failed delivery     |

---

## Admin (SaaS Super-Admin)

**Base:** `/api/v1/admin`  
**Required role:** `saas_admin`

| Module  | Routes                                       |
| ------- | -------------------------------------------- |
| Tenants | List/get/suspend/delete tenants, impersonate |
| Plans   | CRUD for SaaS subscription plans             |
| Stats   | Platform-wide stats and health               |

---

## Health Endpoints

> These endpoints bypass the `/api/v1` prefix and JWT guard.

| Method | Route           | Auth       | Description                                |
| ------ | --------------- | ---------- | ------------------------------------------ |
| GET    | `/health/live`  | **Public** | Liveness — returns 200 if process is alive |
| GET    | `/health/ready` | **Public** | Readiness — checks PostgreSQL connectivity |

---

## Metrics

| Method | Route      | Auth       | Description                    |
| ------ | ---------- | ---------- | ------------------------------ |
| GET    | `/metrics` | **Public** | Prometheus text format metrics |

> ⚠️ Restrict `/metrics` to internal network access only (configure Nginx/NetworkPolicy).

---

## GDPR Endpoints

**Base:** `/api/v1/gdpr`

| Method | Route             | Permission    | Description                                 |
| ------ | ----------------- | ------------- | ------------------------------------------- |
| GET    | `/gdpr/export`    | `gdpr:export` | Export tenant prospect data (JSON download) |
| DELETE | `/gdpr/erase/:id` | `gdpr:erase`  | Anonymise prospect PII (Art.17)             |

---

## File Uploads

Endpoints accepting file uploads use `multipart/form-data`:

| Endpoint                         | Field name | Max size | Allowed types                 |
| -------------------------------- | ---------- | -------- | ----------------------------- |
| `POST /knowledge-base/documents` | `file`     | 50 MB    | PDF, DOCX, XLSX, CSV, TXT, MD |
| `POST /prospects/import`         | `file`     | —        | CSV                           |

Rate limit on upload endpoint: **10 requests / 60 seconds**
