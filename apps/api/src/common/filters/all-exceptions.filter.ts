/**
 * All-exceptions filter.
 * Catches all unhandled exceptions (non-HttpException), logs the full stack trace,
 * and returns a sanitized 500 error to avoid leaking implementation details.
 */
import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<Request & { correlationId?: string }>();
    const response = ctx.getResponse<Response>();

    const status = HttpStatus.INTERNAL_SERVER_ERROR;

    this.logger.error(
      `Unhandled exception: ${request.method} ${request.url}`,
      exception instanceof Error ? exception.stack : String(exception),
    );

    response.status(status).json({
      success: false,
      error: {
        statusCode: status,
        message: 'An unexpected error occurred. Please try again later.',
        error: 'Internal Server Error',
        correlationId: request.correlationId,
        timestamp: new Date().toISOString(),
        path: request.url,
      },
    });
  }
}
