/**
 * Transform interceptor.
 * Wraps all successful responses in a standardized envelope:
 * { success: true, data: <original response>, meta: { timestamp } }
 */
import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { map, Observable } from 'rxjs';

/** Fields that must never leave the API, whatever entity they sit on. */
const SENSITIVE_KEYS = new Set([
  'passwordHash',
  'mfaSecret',
  // OAuth tokens of the CRM and calendar connections
  'accessTokenEncrypted',
  'refreshTokenEncrypted',
]);

/**
 * Returns a copy of `value` without any SENSITIVE_KEYS, at any depth.
 * Only plain objects and arrays are walked: Dates, Buffers, streams and
 * other class instances that are not entities pass through untouched.
 */
export function stripSensitiveFields(
  value: unknown,
  seen = new WeakMap<object, unknown>(),
): unknown {
  if (value === null || typeof value !== 'object') return value;
  if (seen.has(value)) return seen.get(value);

  if (Array.isArray(value)) {
    const out: unknown[] = [];
    seen.set(value, out);
    for (const item of value) out.push(stripSensitiveFields(item, seen));
    return out;
  }

  const proto = Object.getPrototypeOf(value) as object | null;
  const isPlainOrEntity =
    proto === Object.prototype ||
    proto === null ||
    // TypeORM entities are class instances whose own keys are column values
    (proto.constructor !== Object &&
      !(value instanceof Date) &&
      !Buffer.isBuffer(value) &&
      typeof (value as { pipe?: unknown }).pipe !== 'function' &&
      typeof (value as { getStream?: unknown }).getStream !== 'function');
  if (!isPlainOrEntity) return value;

  const out: Record<string, unknown> = {};
  seen.set(value, out);
  for (const [key, v] of Object.entries(value)) {
    if (SENSITIVE_KEYS.has(key)) continue;
    out[key] = stripSensitiveFields(v, seen);
  }
  return out;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  meta: {
    timestamp: string;
    correlationId?: string;
  };
}

@Injectable()
export class TransformInterceptor<T> implements NestInterceptor<
  T,
  ApiResponse<T>
> {
  constructor(private readonly reflector: Reflector) {}

  intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Observable<ApiResponse<T>> {
    const request = context
      .switchToHttp()
      .getRequest<{ correlationId?: string }>();

    return next.handle().pipe(
      map((data: unknown) => {
        // Files (PDF, CSV, exports) must reach the client untouched
        if (data instanceof StreamableFile || Buffer.isBuffer(data)) {
          return data as unknown as ApiResponse<T>;
        }
        return {
          success: true,
          data: stripSensitiveFields(data) as T,
          meta: {
            timestamp: new Date().toISOString(),
            correlationId: request.correlationId,
          },
        };
      }),
    );
  }
}
