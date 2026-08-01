/**
 * Throttle guard.
 * Extends the default ThrottlerGuard to apply rate limiting globally.
 * Configured via ThrottlerModule in AppModule.
 */
import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

@Injectable()
export class CustomThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Record<string, unknown>): Promise<string> {
    // Use the real IP (considering X-Forwarded-For in production behind a proxy)
    const ip =
      (req.headers as Record<string, string>)['x-forwarded-for']?.split(
        ',',
      )[0] ?? (req.ip as string);
    return ip;
  }
}
