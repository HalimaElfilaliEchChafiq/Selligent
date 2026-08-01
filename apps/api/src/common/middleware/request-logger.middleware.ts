/**
 * Request logger middleware.
 * Logs each incoming request's method, URL, and client IP address.
 */
import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';

@Injectable()
export class RequestLoggerMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  use(req: Request, _res: Response, next: NextFunction): void {
    const { method, url, ip } = req;
    const userAgent = req.headers['user-agent'] ?? '';

    this.logger.log(`→ ${method} ${url} — IP: ${ip} — UA: ${userAgent}`);
    next();
  }
}
