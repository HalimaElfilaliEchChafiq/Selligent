/**
 * WebhookEndpointService — manages tenant webhook endpoint lifecycle.
 *
 * Security invariant:
 *  - Signing secrets are returned raw ONCE (at register + rotate-secret).
 *  - Only SHA-256(secret) is persisted. Secrets cannot be recovered.
 *  - Endpoints are soft-deleted (retained for delivery log FK integrity).
 */
import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';

import {
  WebhookEndpoint,
  WebhookStatus,
} from '../entities/webhook-endpoint.entity';
import { WebhookDelivery } from '../entities/webhook-delivery.entity';
import {
  RegisterWebhookDto,
  UpdateWebhookDto,
  WebhookEndpointResponseDto,
  WebhookRegistrationResponseDto,
  WebhookDeliveryListItemDto,
} from './dto/webhook-endpoint.dto';

@Injectable()
export class WebhookEndpointService {
  private readonly logger = new Logger(WebhookEndpointService.name);

  constructor(
    @InjectRepository(WebhookEndpoint)
    private readonly endpointRepo: Repository<WebhookEndpoint>,
    @InjectRepository(WebhookDelivery)
    private readonly deliveryRepo: Repository<WebhookDelivery>,
  ) {}

  // ─── Register ─────────────────────────────────────────────────────────────

  async register(
    tenantId: string,
    dto: RegisterWebhookDto,
  ): Promise<WebhookRegistrationResponseDto> {
    const rawSecret = `whsec_${uuidv4().replace(/-/g, '')}`;
    const secretHash = this.hash(rawSecret);

    const endpoint = this.endpointRepo.create({
      tenantId,
      url: dto.url,
      description: dto.description ?? null,
      signingSecretHash: secretHash,
      events: dto.events,
      headers: dto.headers ?? {},
      timeoutSeconds: dto.timeoutSeconds ?? 30,
      maxRetries: dto.maxRetries ?? 5,
      status: WebhookStatus.ACTIVE,
    });

    const saved = await this.endpointRepo.save(endpoint);
    this.logger.log(
      `Webhook endpoint registered: ${saved.id} (tenant: ${tenantId})`,
    );

    return { ...this.toResponseDto(saved), signingSecret: rawSecret };
  }

  // ─── List ─────────────────────────────────────────────────────────────────

  async list(tenantId: string): Promise<WebhookEndpointResponseDto[]> {
    const endpoints = await this.endpointRepo.find({
      where: { tenantId },
      order: { createdAt: 'DESC' },
    });
    return endpoints.map((endpoint) => this.toResponseDto(endpoint));
  }

  // ─── Get one ──────────────────────────────────────────────────────────────

  async getOne(
    tenantId: string,
    id: string,
  ): Promise<WebhookEndpointResponseDto> {
    const endpoint = await this.findByIdAndTenant(tenantId, id);
    return this.toResponseDto(endpoint);
  }

  // ─── Update ───────────────────────────────────────────────────────────────

  async update(
    tenantId: string,
    id: string,
    dto: UpdateWebhookDto,
  ): Promise<WebhookEndpointResponseDto> {
    const endpoint = await this.findByIdAndTenant(tenantId, id);

    if (dto.url !== undefined) endpoint.url = dto.url;
    if (dto.description !== undefined) endpoint.description = dto.description;
    if (dto.events !== undefined) endpoint.events = dto.events;
    if (dto.headers !== undefined) endpoint.headers = dto.headers;
    if (dto.timeoutSeconds !== undefined)
      endpoint.timeoutSeconds = dto.timeoutSeconds;
    if (dto.maxRetries !== undefined) endpoint.maxRetries = dto.maxRetries;
    if (dto.status !== undefined) {
      endpoint.status =
        dto.status === 'active' ? WebhookStatus.ACTIVE : WebhookStatus.INACTIVE;
    }

    const saved = await this.endpointRepo.save(endpoint);
    return this.toResponseDto(saved);
  }

  // ─── Delete (soft) ────────────────────────────────────────────────────────

  async delete(tenantId: string, id: string): Promise<void> {
    const endpoint = await this.findByIdAndTenant(tenantId, id);
    await this.endpointRepo.softDelete(endpoint.id);
    this.logger.log(`Webhook endpoint deleted: ${id} (tenant: ${tenantId})`);
  }

  // ─── Rotate secret ────────────────────────────────────────────────────────

  async rotateSecret(
    tenantId: string,
    id: string,
  ): Promise<{ signingSecret: string }> {
    const endpoint = await this.findByIdAndTenant(tenantId, id);

    const rawSecret = `whsec_${uuidv4().replace(/-/g, '')}`;
    endpoint.signingSecretHash = this.hash(rawSecret);
    await this.endpointRepo.save(endpoint);

    this.logger.log(`Webhook secret rotated: ${id} (tenant: ${tenantId})`);
    return { signingSecret: rawSecret };
  }

  // ─── Delivery log ─────────────────────────────────────────────────────────

  async getDeliveries(
    tenantId: string,
    endpointId: string,
    page = 1,
    pageSize = 20,
  ): Promise<{ data: WebhookDeliveryListItemDto[]; total: number }> {
    await this.findByIdAndTenant(tenantId, endpointId); // auth check

    const [deliveries, total] = await this.deliveryRepo.findAndCount({
      where: { tenantId, endpointId },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });

    return {
      total,
      data: deliveries.map((d) => ({
        id: d.id,
        eventType: d.eventType,
        status: d.status,
        attemptNumber: d.attemptNumber,
        responseStatusCode: d.responseStatusCode,
        responseTimeMs: d.responseTimeMs,
        errorMessage: d.errorMessage,
        deliveredAt: d.deliveredAt,
        createdAt: d.createdAt,
      })),
    };
  }

  /** Public helper for the controller's test endpoint — returns the full entity */
  async findById(tenantId: string, id: string): Promise<WebhookEndpoint> {
    return this.findByIdAndTenant(tenantId, id);
  }

  // ─── Internal helper: find endpoint with tenant auth check ────────────────

  async findActiveEndpointsForEvent(
    tenantId: string,
    eventType: string,
  ): Promise<WebhookEndpoint[]> {
    const all = await this.endpointRepo.find({
      where: { tenantId, status: WebhookStatus.ACTIVE },
    });
    return all.filter(
      (ep) => ep.events.includes(eventType) || ep.events.includes('*'),
    );
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────

  private async findByIdAndTenant(
    tenantId: string,
    id: string,
  ): Promise<WebhookEndpoint> {
    const ep = await this.endpointRepo.findOne({ where: { id, tenantId } });
    if (!ep) throw new NotFoundException(`Webhook endpoint ${id} not found`);
    return ep;
  }

  private hash(value: string): string {
    return crypto.createHash('sha256').update(value).digest('hex');
  }

  private toResponseDto(ep: WebhookEndpoint): WebhookEndpointResponseDto {
    return {
      id: ep.id,
      url: ep.url,
      description: ep.description,
      status: ep.status,
      events: ep.events,
      timeoutSeconds: ep.timeoutSeconds,
      maxRetries: ep.maxRetries,
      successCount: ep.successCount,
      failureCount: ep.failureCount,
      lastTriggeredAt: ep.lastTriggeredAt,
      lastErrorAt: ep.lastErrorAt,
      createdAt: ep.createdAt,
      updatedAt: ep.updatedAt,
    };
  }
}
