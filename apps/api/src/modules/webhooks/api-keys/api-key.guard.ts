/**
 * ApiKeyGuard — alternative to JWT for machine-to-machine API access.
 *
 * Usage: Add @UseGuards(ApiKeyGuard) to any controller or route that should
 * accept x-api-key authentication in addition to (or instead of) JWT.
 *
 * On success:
 *   - Sets req.tenantId to the key owner's tenantId
 *   - Sets req.apiKey to the validated ApiKey entity
 *   - Skips JWT validation entirely
 *
 * The guard reads the key from:
 *   1. Header: x-api-key: sk_live_...
 *   2. Query param: ?api_key=sk_live_... (fallback, less secure)
 */
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';
import { ApiKeyService } from './api-key.service';
import type { ApiKey } from '../entities/api-key.entity';

interface ApiKeyRequest extends Request {
  tenantId?: string;
  apiKey?: ApiKey;
}

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(private readonly apiKeyService: ApiKeyService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<ApiKeyRequest>();

    // Extract key from header or query param
    const rawKey =
      (req.headers['x-api-key'] as string | undefined) ||
      (req.query['api_key'] as string | undefined);

    if (!rawKey) {
      throw new UnauthorizedException(
        'Missing API key. Provide it via the x-api-key header.',
      );
    }

    const apiKey = await this.apiKeyService.validateKey(rawKey);

    if (!apiKey) {
      throw new UnauthorizedException('Invalid, revoked, or expired API key.');
    }

    // Attach context so downstream controllers/services can read it
    req.tenantId = apiKey.tenantId;
    req.apiKey = apiKey;

    return true;
  }
}
