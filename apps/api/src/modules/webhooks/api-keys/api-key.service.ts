/**
 * ApiKeyService — manages tenant API key lifecycle.
 *
 * Security invariant:
 *  - Raw key is ONLY accessible inside `create()` and is NEVER persisted.
 *  - Only `SHA-256(rawKey)` is stored in the database.
 *  - `validateKey()` is the single authoritative lookup path.
 */
import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';

import { ApiKey } from '../entities/api-key.entity';
import {
  CreateApiKeyDto,
  CreateApiKeyResponseDto,
  ApiKeyListItemDto,
} from './dto/api-key.dto';

@Injectable()
export class ApiKeyService {
  private readonly logger = new Logger(ApiKeyService.name);

  constructor(
    @InjectRepository(ApiKey)
    private readonly apiKeyRepo: Repository<ApiKey>,
  ) {}

  // ─── Create ───────────────────────────────────────────────────────────────

  async create(
    tenantId: string,
    dto: CreateApiKeyDto,
  ): Promise<CreateApiKeyResponseDto> {
    // Generate the raw key: sk_live_{32 random hex bytes}
    const rawKey = `sk_live_${uuidv4().replace(/-/g, '')}${crypto.randomBytes(8).toString('hex')}`;
    const keyHash = this.hash(rawKey);
    const keyPrefix = rawKey.slice(0, 14); // "sk_live_" (8) + 6 chars

    const entity = this.apiKeyRepo.create({
      tenantId,
      name: dto.name,
      keyPrefix,
      keyHash,
      scopes: dto.scopes ?? ['read:prospects'],
      description: dto.description ?? null,
      expiresAt: dto.expiresAt ?? null,
      rateLimitPerMinute: dto.rateLimitPerMinute ?? null,
      isActive: true,
    });

    const saved = await this.apiKeyRepo.save(entity);

    this.logger.log(`API key created: ${saved.id} (tenant: ${tenantId})`);

    return {
      id: saved.id,
      name: saved.name,
      rawKey, // shown ONCE only
      keyPrefix: saved.keyPrefix,
      scopes: saved.scopes,
      createdAt: saved.createdAt,
      expiresAt: saved.expiresAt,
    };
  }

  // ─── List ─────────────────────────────────────────────────────────────────

  async list(tenantId: string): Promise<ApiKeyListItemDto[]> {
    const keys = await this.apiKeyRepo.find({
      where: { tenantId },
      order: { createdAt: 'DESC' },
      withDeleted: false,
    });

    return keys.map(this.toListItem);
  }

  // ─── Revoke ───────────────────────────────────────────────────────────────

  async revoke(
    tenantId: string,
    keyId: string,
  ): Promise<{ id: string; status: string }> {
    const key = await this.findByIdAndTenant(tenantId, keyId);

    key.isActive = false;
    await this.apiKeyRepo.save(key);

    this.logger.log(`API key revoked: ${keyId} (tenant: ${tenantId})`);
    return { id: keyId, status: 'revoked' };
  }

  // ─── Validate (used by ApiKeyGuard) ──────────────────────────────────────

  async validateKey(rawKey: string): Promise<ApiKey | null> {
    if (!rawKey || !rawKey.startsWith('sk_live_')) return null;

    const keyHash = this.hash(rawKey);

    const key = await this.apiKeyRepo.findOne({
      where: { keyHash, isActive: true },
    });

    if (!key) return null;

    // Check expiry
    if (key.expiresAt && key.expiresAt < new Date()) {
      this.logger.warn(`Expired API key used: ${key.id}`);
      return null;
    }

    // Async update usage stats (fire-and-forget, non-blocking)
    void this.apiKeyRepo.update(key.id, {
      lastUsedAt: new Date(),
      requestCount: () => '"request_count" + 1',
    });

    return key;
  }

  // ─── Delete (soft) ────────────────────────────────────────────────────────

  async delete(tenantId: string, keyId: string): Promise<void> {
    const key = await this.findByIdAndTenant(tenantId, keyId);
    await this.apiKeyRepo.softDelete(key.id);
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────

  private async findByIdAndTenant(
    tenantId: string,
    keyId: string,
  ): Promise<ApiKey> {
    const key = await this.apiKeyRepo.findOne({
      where: { id: keyId, tenantId },
    });
    if (!key) {
      throw new NotFoundException(`API key ${keyId} not found`);
    }
    return key;
  }

  private hash(rawKey: string): string {
    return crypto.createHash('sha256').update(rawKey).digest('hex');
  }

  private toListItem(key: ApiKey): ApiKeyListItemDto {
    return {
      id: key.id,
      name: key.name,
      keyPrefix: key.keyPrefix,
      scopes: key.scopes,
      isActive: key.isActive,
      expiresAt: key.expiresAt,
      lastUsedAt: key.lastUsedAt,
      requestCount: key.requestCount,
      description: key.description,
      createdAt: key.createdAt,
    };
  }
}
