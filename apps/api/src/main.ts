/**
 * Bootstrap entry point for the Selligent API.
 * Configures global middleware, pipes, interceptors, filters, and Swagger documentation.
 */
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
  // --- Winston logger ---
  const logger = WinstonModule.createLogger({
    transports: [
      new winston.transports.Console({
        format: winston.format.combine(
          winston.format.timestamp(),
          winston.format.colorize(),
          winston.format.printf(({ timestamp, level, message, ...meta }) => {
            const metaStr = Object.keys(meta).length
              ? ` ${JSON.stringify(meta)}`
              : '';
            return `[${timestamp}] ${level}: ${message}${metaStr}`;
          }),
        ),
      }),
    ],
  });

  const app = await NestFactory.create(AppModule, { logger, rawBody: true });

  // --- Security & compression middleware ---
  app.use(helmet());
  app.use(compression());
  app.use(cookieParser());

  // --- CORS ---
  app.enableCors({
    origin: process.env.WEB_URL || 'http://localhost:3000',
    credentials: true,
  });

  // --- Global prefix (exclude health probes and swagger from /api/v1 prefix) ---
  app.setGlobalPrefix('api/v1', {
    exclude: ['health/live', 'health/ready'],
  });

  // --- Global pipes ---
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  // --- Global interceptors ---
  const reflector = app.get(Reflector);
  app.useGlobalInterceptors(
    new LoggingInterceptor(),
    new TransformInterceptor(reflector),
    new TimeoutInterceptor(),
  );

  // --- Global exception filters (most specific last — runs in reverse) ---
  app.useGlobalFilters(new AllExceptionsFilter(), new HttpExceptionFilter());

  // --- Swagger ---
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
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document, {
    swaggerOptions: { persistAuthorization: true },
  });

  // --- Start ---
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
