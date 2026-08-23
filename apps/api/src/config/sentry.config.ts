/**
 * Sentry initialisation — call this BEFORE NestFactory.create() so that
 * all unhandled exceptions and async context is captured correctly.
 *
 * Guards against missing DSN in local development: if SENTRY_DSN is absent
 * or empty the SDK is initialised in a no-op mode (enabled: false).
 */
import * as Sentry from '@sentry/node';
import { nodeProfilingIntegration } from '@sentry/profiling-node';

export function initSentry(): void {
  const dsn = process.env.SENTRY_DSN;
  const env = process.env.NODE_ENV ?? 'development';

  if (!dsn) {
    console.info('[Sentry] SENTRY_DSN not set — error tracking disabled');
    return;
  }

  Sentry.init({
    dsn,
    environment: env,
    enabled: Boolean(dsn),

    // ── Performance / profiling ───────────────────────────────────────────
    tracesSampleRate: env === 'production' ? 0.1 : 1.0,
    profilesSampleRate: env === 'production' ? 0.1 : 1.0,

    integrations: [
      // Captures unhandled promise rejections and Node.js errors
      nodeProfilingIntegration(),
    ],

    // ── Privacy — strip sensitive data before sending ─────────────────────
    beforeSend(event) {
      // Remove any Authorization headers captured in breadcrumbs/requests
      if (event.request?.headers) {
        delete event.request.headers['authorization'];
        delete event.request.headers['x-api-key'];
        delete event.request.headers['cookie'];
      }
      // Never send request bodies (may contain PII)
      if (event.request) {
        delete event.request.data;
      }
      return event;
    },

    ignoreErrors: [
      // Expected client errors — not bugs
      'UnauthorizedException',
      'ForbiddenException',
      'NotFoundException',
      'BadRequestException',
      'ThrottlerException',
    ],
  });
}
