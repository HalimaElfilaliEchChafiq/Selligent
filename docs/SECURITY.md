# Selligent Security Guide

## Authentication Model

Selligent uses **stateless JWT authentication** for the dashboard API and a separate **widget JWT** for the embedded chat widget.

| Context            | Mechanism                                  | Notes                                       |
| ------------------ | ------------------------------------------ | ------------------------------------------- |
| Dashboard          | `Authorization: Bearer <accessToken>`      | 15-minute expiry, rotated via refresh token |
| Refresh token      | `HttpOnly, Secure, SameSite=Strict` cookie | 7-day expiry                                |
| Widget             | `x-widget-key` + short-lived widget JWT    | Issued by `POST /api/v1/widget/init`        |
| Machine-to-machine | `x-api-key: sk_live_...`                   | Tenant API key, scoped permissions          |

### CSRF

Because the primary auth mechanism is `Authorization: Bearer` JWT (not cookie-based session), the API is **not vulnerable to classic CSRF**. The only cookie used is the `HttpOnly refreshToken` — the refresh endpoint requires both the cookie AND a valid body, preventing cross-site refresh attacks.

No additional CSRF tokens are needed for the API. The Next.js frontend uses `credentials: 'include'` only for the refresh endpoint.

---

## CORS

**Configuration:** `apps/api/src/main.ts`

| Origin                   | Behaviour                                                              |
| ------------------------ | ---------------------------------------------------------------------- |
| `WEB_URL` (dashboard)    | Allowed, `credentials: true`                                           |
| `WIDGET_ALLOWED_ORIGINS` | Configurable list; allowed, credentials NOT required (widget uses JWT) |
| Localhost in development | Allowed (`NODE_ENV !== 'production'`)                                  |
| All others               | Rejected                                                               |

**No wildcard + credentials combination** — this is explicitly blocked by the CORS implementation.

```
Environment variables:
  WEB_URL                  — exact dashboard origin
  WIDGET_ALLOWED_ORIGINS   — comma-separated customer website origins
```

---

## Rate Limiting

**Package:** `@nestjs/throttler` with `CustomThrottlerGuard`  
**Configuration:** `apps/api/src/app.module.ts`

| Category  | Limit   | Window | Endpoints                                        |
| --------- | ------- | ------ | ------------------------------------------------ |
| `auth`    | 20 req  | 60s    | `/auth/login`, `/auth/register`, `/auth/refresh` |
| `ai`      | 30 req  | 60s    | `/conversations/*`, AI endpoints                 |
| `widget`  | 60 req  | 60s    | `/widget/*` public endpoints                     |
| `upload`  | 10 req  | 60s    | `/knowledge-base/documents` (upload)             |
| `default` | 200 req | 60s    | All other API endpoints                          |

Rate limiting is by client IP (real IP via `X-Forwarded-For` when behind a proxy).  
HTTP 429 is returned with a `Retry-After` header when exceeded.

---

## Input Validation

**Package:** `class-validator` + `class-transformer`  
**Configuration:** `ValidationPipe` in `main.ts`

- `whitelist: true` — unknown properties are silently stripped
- `forbidNonWhitelisted: true` — requests with unknown properties are rejected with HTTP 400
- `transform: true` — DTOs are automatically transformed and type-coerced

All controllers use typed DTOs. Query parameters, body fields, and UUIDs are validated by type.

---

## Security Headers (Helmet)

**Package:** `helmet@8`  
**Configuration:** `main.ts` (Helmet call with explicit options)

| Header                      | Value                                                                  |
| --------------------------- | ---------------------------------------------------------------------- |
| `Content-Security-Policy`   | `default-src 'none'` for API responses — no scripts, styles, or frames |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains; preload` (production only)       |
| `X-Frame-Options`           | `DENY` (via `frameAncestors 'none'`)                                   |
| `X-Content-Type-Options`    | `nosniff`                                                              |
| `Referrer-Policy`           | `strict-origin-when-cross-origin`                                      |
| `X-XSS-Protection`          | `0` (modern browsers use CSP instead)                                  |
| `Permissions-Policy`        | Default Helmet values                                                  |

**Next.js frontend CSP** (configured in `apps/web/next.config.ts`) is separate and allows scripts/styles needed for the dashboard UI and embedded widget.

---

## File Upload Security

**Service:** `apps/api/src/common/services/file-validation.service.ts`  
**Applied in:** `KnowledgeBaseController` upload endpoint

Multi-layer validation:

1. **Extension allowlist** — only `.pdf`, `.docx`, `.doc`, `.xlsx`, `.xls`, `.csv`, `.txt`, `.md`
2. **Client MIME validation** — must match the expected MIME for the extension
3. **Magic-byte detection** — inspects file header bytes to catch MIME spoofing
4. **Size limit** — 50 MB maximum (enforced by Multer + service)
5. **Virus scan integration point** — EICAR test file is detected; real AV (e.g. ClamAV) can be wired at `FileValidationService.checkForVirus()`
6. **Safe storage key** — storage keys are `documents/<uuid>/<random-hex>.<ext>` — no user-controlled path components, preventing path traversal

**Never trust the client-provided MIME type alone** — magic-byte inspection is always performed.

---

## AI Prompt Injection Defenses

**Service:** `apps/api/src/modules/ai/services/prompt-sanitisation.service.ts`

Selligent contains AI (OpenAI/Anthropic) + a knowledge base (RAG). Prompt injection is a real threat vector.

### Defenses Implemented (defence-in-depth)

| Defense                         | Implementation                                                                                                 |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Input length limit              | 4,000 characters max; `BadRequestException` if exceeded                                                        |
| Control character stripping     | Null bytes and C0 control chars removed                                                                        |
| Unicode normalisation           | `NFKC` normalisation prevents look-alike character tricks                                                      |
| Injection pattern blocking      | Regex blocklist for `ignore previous instructions`, `you are now`, `disregard`, etc.                           |
| KB chunk XML wrapping           | Retrieved document content is wrapped in `<kb_chunk>` XML tags with a sentinel comment                         |
| Prompt structure                | System prompt and KB context are structurally separated — the model is instructed KB content is reference-only |
| XML tag stripping in KB content | `<tag>` patterns are stripped from document content before injection                                           |

> ⚠️ **Prompt injection cannot be fully eliminated.** These controls significantly raise the bar but a determined attacker with carefully crafted document content may still influence model outputs. Monitor AI responses and flag anomalous outputs.

### What is NOT defended

- Indirect injection via document content that subtly influences tone/advice without triggering blocklists — this requires semantic anomaly detection
- Attacks via very long documents that overflow the context window — handled by chunking limits in `RetrievalService`

---

## Secrets Management

| Secret                     | Storage                                   |
| -------------------------- | ----------------------------------------- |
| JWT access/refresh secrets | Environment variable — never in code      |
| Database password          | Environment variable / Kubernetes Secret  |
| OpenAI API key             | Environment variable                      |
| Stripe secret key          | Environment variable                      |
| Sentry DSN                 | Environment variable                      |
| S3/MinIO credentials       | Environment variable                      |
| CRM OAuth secrets          | Database (encrypted via `ENCRYPTION_KEY`) |

The `ENCRYPTION_KEY` environment variable (min 32 chars) is used for symmetric encryption of CRM OAuth tokens stored in the database.
