# Selligent Observability Guide

## Overview

This document describes the monitoring, logging, and tracing infrastructure for the Selligent API.

---

## Health Endpoints

The NestJS API exposes two public health endpoints. They bypass the global JWT guard (`@Public()`) and the `/api/v1` prefix.

| Endpoint  | Route               | Purpose                                               |
| --------- | ------------------- | ----------------------------------------------------- |
| Liveness  | `GET /health/live`  | Returns 200 if the Node.js process is alive           |
| Readiness | `GET /health/ready` | Checks PostgreSQL connectivity via `@nestjs/terminus` |

Kubernetes probes are configured in `infrastructure/kubernetes/base/api-deployment.yml` to poll these endpoints.

---

## Prometheus Metrics

**Endpoint:** `GET /metrics`  
**Format:** Prometheus text exposition format (v0.0.4)

> ⚠️ **Restrict this endpoint to internal network access only.** Configure Nginx or your Kubernetes NetworkPolicy to block external access to `/metrics`.

### Metrics Exposed

| Metric                         | Type      | Labels                      | Description                                                   |
| ------------------------------ | --------- | --------------------------- | ------------------------------------------------------------- |
| `http_requests_total`          | Counter   | `method`, `route`, `status` | Total HTTP requests by method, route pattern, and status code |
| `http_request_duration_ms`     | Histogram | `method`, `route`, `status` | Request latency in milliseconds                               |
| `active_websocket_connections` | Gauge     | —                           | Currently active socket.io connections                        |
| `bull_queue_waiting`           | Gauge     | `queue`                     | Jobs waiting in BullMQ queue                                  |
| `bull_queue_active`            | Gauge     | `queue`                     | Jobs currently being processed                                |
| `bull_queue_failed`            | Gauge     | `queue`                     | Failed jobs in BullMQ queue                                   |
| Node.js defaults               | Various   | —                           | GC, heap, event loop lag (from `prom-client`)                 |

### Label Safety

Route labels use **NestJS route patterns** (e.g. `/api/v1/prospects/:id`), never raw request paths. The `MetricsService.normaliseRoute()` method strips UUIDs and numeric IDs to prevent:

- High cardinality from unique prospect/conversation IDs
- PII leakage (emails, names that might appear in URLs)

---

## Sentry Error Tracking

**Package:** `@sentry/node` + `@sentry/profiling-node`  
**Configuration:** `apps/api/src/config/sentry.config.ts`

### Environment Variables

| Variable     | Required | Description                                                              |
| ------------ | -------- | ------------------------------------------------------------------------ |
| `SENTRY_DSN` | Optional | Sentry project DSN. Omit or leave blank to disable tracking in local dev |

### Behaviour

- Sentry is initialised **before** `NestFactory.create()` so bootstrap errors are captured
- If `SENTRY_DSN` is absent, Sentry runs in no-op mode — local development is unaffected
- **Privacy filters applied before upload:**
  - `Authorization` header stripped
  - `x-api-key` header stripped
  - `cookie` header stripped
  - Request body (`event.request.data`) removed — may contain PII
- **Ignored error classes** (client errors, not bugs):
  - `UnauthorizedException`, `ForbiddenException`, `NotFoundException`, `BadRequestException`, `ThrottlerException`
- Trace sample rate: 10% in production, 100% in development

### Setup

1. Create a project at [sentry.io](https://sentry.io)
2. Add `SENTRY_DSN=https://...@sentry.io/...` to your environment
3. Errors will appear in the Sentry dashboard automatically

---

## Structured Logging (Winston)

**Package:** `nest-winston` + `winston`  
**Configuration:** `apps/api/src/main.ts` (bootstrap)

### Format

| Environment   | Format                                                                   |
| ------------- | ------------------------------------------------------------------------ |
| `development` | Coloured human-readable (timestamp + level + message + metadata)         |
| `production`  | Structured JSON (`winston.format.json()`) — suitable for log aggregators |

### Correlation IDs

Every HTTP request gets a unique correlation ID via `CorrelationIdMiddleware`:

- Generated as `crypto.randomUUID()` if not provided by upstream
- Set on `request.correlationId` and the `X-Correlation-Id` response header
- Included in all log output for request tracing

### What is NOT logged

- Passwords or JWT tokens
- `Authorization` header values
- Request bodies (may contain PII)
- S3 secret keys or OpenAI API keys

---

## OpenTelemetry Tracing

**Status:** Ready for integration — environment variables accepted.

| Variable                      | Default         | Description                                                 |
| ----------------------------- | --------------- | ----------------------------------------------------------- |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | —               | OTLP collector endpoint (e.g. `http://otel-collector:4317`) |
| `OTEL_SERVICE_NAME`           | `selligent-api` | Service name shown in traces                                |

To enable full tracing: install `@opentelemetry/sdk-node` and import the auto-instrumentation before `NestFactory.create()`.

---

## Queues (BullMQ)

Queue names are defined in `apps/api/src/jobs/jobs.module.ts`:

| Queue                 | Purpose                                     |
| --------------------- | ------------------------------------------- |
| `email`               | Transactional email sending                 |
| `ai-processing`       | Async AI completions                        |
| `crm-sync`            | CRM data synchronisation                    |
| `document-processing` | Knowledge base document parsing + embedding |
| `notifications`       | Push/in-app notifications                   |
| `analytics`           | Analytics event batching                    |
| `webhooks`            | Outbound webhook delivery                   |

Queue depth metrics are exposed via `bull_queue_waiting`, `bull_queue_active`, and `bull_queue_failed`.

---

## New Environment Variables

| Variable                      | Required | Description                                       |
| ----------------------------- | -------- | ------------------------------------------------- |
| `SENTRY_DSN`                  | No       | Sentry DSN — error tracking disabled if absent    |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | No       | OpenTelemetry collector endpoint                  |
| `OTEL_SERVICE_NAME`           | No       | Service name in traces (default: `selligent-api`) |
| `WIDGET_ALLOWED_ORIGINS`      | No       | Comma-separated list of allowed widget origins    |
