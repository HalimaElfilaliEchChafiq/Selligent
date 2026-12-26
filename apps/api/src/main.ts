/**
 * Bootstrap entry point for the Selligent API.
 * Configures global middleware, pipes, interceptors, filters, and Swagger documentation.
 *
 * Sentry is initialised FIRST, before NestFactory.create(), so that all
 * unhandled exceptions during bootstrap are captured.
 */

// ── Sentry must be imported before everything else ──────────────────────────
import { initSentry } from './config/sentry.config';
initSentry();

import { NestFactory, Reflector } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { WinstonModule } from 'nest-winston';
import * as winston from 'winston';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';

import { AppModule } from './app.module';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { TimeoutInterceptor } from './common/interceptors/timeout.interceptor';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';

async function bootstrap() {
  const isProd = process.env.NODE_ENV === 'production';

  // ── Winston structured logger ──────────────────────────────────────────────
  const logger = WinstonModule.createLogger({
    transports: [
      new winston.transports.Console({
        format: isProd
          ? winston.format.combine(
              winston.format.timestamp(),
              winston.format.json(), // structured JSON in production
            )
          : winston.format.combine(
              winston.format.timestamp(),
              winston.format.colorize(),
              winston.format.printf(
                ({ timestamp, level, message, ...meta }) => {
                  const metaStr = Object.keys(meta).length
                    ? ` ${JSON.stringify(meta)}`
                    : '';
                  return `[${String(timestamp)}] ${level}: ${String(message)}${metaStr}`;
                },
              ),
            ),
      }),
    ],
  });

  const app = await NestFactory.create(AppModule, { logger, rawBody: true });

  // ── Helmet — security headers ──────────────────────────────────────────────
  // Preserve existing Helmet call; add explicit CSP for API responses.
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'none'"],
          scriptSrc: ["'none'"],
          styleSrc: ["'none'"],
          imgSrc: ["'none'"],
          connectSrc: ["'self'"],
          frameAncestors: ["'none'"],
          formAction: ["'none'"],
        },
      },
      crossOriginEmbedderPolicy: false, // not needed for API
      hsts: isProd
        ? { maxAge: 31536000, includeSubDomains: true, preload: true }
        : false,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    }),
  );

  app.use(compression());
  app.use(cookieParser());

  // ── CORS — dashboard + widget support ─────────────────────────────────────
  const webUrl = process.env.WEB_URL || 'http://localhost:3000';
  const widgetOrigins = (process.env.WIDGET_ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.enableCors({
    origin: (
      requestOrigin: string | undefined,
      callback: (
        err: Error | null,
        allow?: boolean | string | RegExp | (boolean | string | RegExp)[],
      ) => void,
    ) => {
      // Same-origin requests (no Origin header)
      if (!requestOrigin) return callback(null, true);

      // Allow the dashboard frontend explicitly
      if (requestOrigin === webUrl) return callback(null, true);

      // Sites allowed to embed the widget (comma-separated list, or "*")
      if (
        widgetOrigins.includes('*') ||
        widgetOrigins.includes(requestOrigin)
      ) {
        return callback(null, true);
      }

      // Development: allow localhost variants
      if (!isProd && /^https?:\/\/localhost(:\d+)?$/.test(requestOrigin)) {
        return callback(null, true);
      }

      // Not allowed: answer without CORS headers so the browser blocks the
      // call (throwing here turned every such request into a 500 error)
      callback(null, false);
    },
    credentials: true, // needed for cookie-based refresh token
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'x-api-key',
      'x-correlation-id',
      'x-widget-key',
    ],
    exposedHeaders: ['x-correlation-id'],
  });

  // ── Global prefix ──────────────────────────────────────────────────────────
  app.setGlobalPrefix('api/v1', {
    exclude: ['health/live', 'health/ready', 'metrics'],
  });

  // ── Global pipes ───────────────────────────────────────────────────────────
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // strip unknown fields
      forbidNonWhitelisted: true, // reject requests with unknown fields
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  // ── Global interceptors ────────────────────────────────────────────────────
  const reflector = app.get(Reflector);
  app.useGlobalInterceptors(
    new LoggingInterceptor(),
    new TransformInterceptor(reflector),
    new TimeoutInterceptor(),
  );

  // ── Global exception filters ───────────────────────────────────────────────
  app.useGlobalFilters(new AllExceptionsFilter(), new HttpExceptionFilter());

  // ── Swagger ────────────────────────────────────────────────────────────────
  const swaggerConfig = new DocumentBuilder()
    .setTitle('Selligent API')
    .setDescription('Multi-tenant AI Sales Agent SaaS — REST API')
    .setVersion('1.0')
    .addBearerAuth(
      { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      'accessToken',
    )
    .addCookieAuth('refreshToken')
    .addApiKey(
      {
        type: 'apiKey',
        in: 'header',
        name: 'x-api-key',
        description:
          'API key for machine-to-machine access (format: sk_live_...)',
      },
      'apiKey',
    )
    .addTag('Health', 'Service health checks')
    .addTag('Auth', 'Authentication & authorization')
    .addTag('Tenants', 'Tenant management')
    .addTag('Users', 'User management')
    .addTag('API Keys', 'Manage tenant API keys for programmatic access')
    .addTag('Webhooks', 'Webhook endpoint registration and management')
    .addTag('Webhook Deliveries', 'Delivery logs and retry status')
    .addTag('GDPR', 'Data export and erasure endpoints')
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document, {
    swaggerOptions: { persistAuthorization: true },
  });

  // ── Start ──────────────────────────────────────────────────────────────────
  const port = process.env.PORT || 3001;
  await app.listen(port);
  logger.log(
    `🚀 Selligent API running on http://localhost:${port}`,
    'Bootstrap',
  );
  logger.log(
    `📚 Swagger docs at http://localhost:${port}/api/docs`,
    'Bootstrap',
  );
}

bootstrap();
