/**
 * WidgetService — handles widget initialization and visitor management.
 *
 * API key resolution:
 *  The WidgetConfig entity has no apiKey column. We resolve the tenant by
 *  looking up WidgetConfig where tenantId matches the key prefix, or by
 *  accepting a pre-configured WIDGET_API_KEY env var format: "pk_<tenantId>".
 *
 *  Format: apiKey = "pk_<tenantId>" — simple prefix-based resolution.
 *  Full per-tenant API key management is a future enhancement.
 *
 * Widget JWT payload:
 *  { sub: "visitor_<visitorId>", tenantId, role: "visitor",
 *    permissions: ["widget:chat"], visitorId }
 *  TTL: 24 hours
 */
import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';
import { randomUUID } from 'crypto';

import { WidgetConfig } from './entities/widget-config.entity';
import { Visitor } from './entities/visitor.entity';
import { WidgetInitDto, WidgetInitResponse } from './dto/widget-init.dto';

const WIDGET_JWT_TTL = 60 * 60 * 24; // 24 hours in seconds

@Injectable()
export class WidgetService {
  private readonly logger = new Logger(WidgetService.name);

  constructor(
    @InjectRepository(WidgetConfig)
    private readonly widgetConfigRepo: Repository<WidgetConfig>,
    @InjectRepository(Visitor)
    private readonly visitorRepo: Repository<Visitor>,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Initialize the widget for a visitor.
   * Validates the API key, creates or updates the visitor record,
   * issues a widget JWT, and returns tenant config for the UI.
   */
  async init(
    dto: WidgetInitDto,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<WidgetInitResponse> {
    // ── Resolve tenant from API key ────────────────────────────────────────
    const tenantId = this.resolveApiKey(dto.apiKey);

    if (!tenantId) {
      throw new UnauthorizedException({
        message: 'Invalid API key',
        error: 'INVALID_API_KEY',
      });
    }

    // ── Load widget config for this tenant ─────────────────────────────────
    const config = await this.widgetConfigRepo.findOne({
      where: { tenantId, isActive: true },
    });

    if (!config) {
      throw new UnauthorizedException({
        message: 'Widget is not configured or inactive for this tenant',
        error: 'WIDGET_NOT_CONFIGURED',
      });
    }

    // ── Create or update visitor record ────────────────────────────────────
    const visitorId = dto.visitorId ?? randomUUID();
    let visitor = dto.visitorId
      ? await this.visitorRepo.findOne({
          where: { id: visitorId, tenantId },
        })
      : null;

    if (!visitor) {
      visitor = this.visitorRepo.create({
        id: visitorId,
        tenantId,
        ipAddress: ipAddress ?? null,
        userAgent: userAgent ?? null,
        language: dto.language ?? null,
        referrerUrl: dto.referrer ?? null,
        landingPage: dto.url ?? null,
        lastSeenAt: new Date(),
        visitCount: 1,
      });
    } else {
      visitor.lastSeenAt = new Date();
      visitor.visitCount = (visitor.visitCount ?? 0) + 1;
      if (dto.url) visitor.landingPage = dto.url;
    }

    await this.visitorRepo.save(visitor);

    this.logger.log(
      `Widget init: visitor ${visitor.id} (tenant ${tenantId}, visit #${visitor.visitCount})`,
    );

    // ── Issue widget JWT ───────────────────────────────────────────────────
    const secret =
      this.configService.get<string>('jwt.accessSecret') ??
      this.configService.get<string>('JWT_ACCESS_SECRET') ??
      '';

    const widgetJwt = this.jwtService.sign(
      {
        sub: `visitor_${visitor.id}`,
        tenantId,
        role: 'visitor',
        permissions: ['widget:chat'],
        visitorId: visitor.id,
      },
      { secret, expiresIn: WIDGET_JWT_TTL },
    );

    // ── Build config response ──────────────────────────────────────────────
    const { branding, localisation, behavior } = config;

    return {
      widgetJwt,
      visitorId: visitor.id,
      config: {
        greeting:
          localisation.greetingMessage ??
          `👋 Hi there! How can we help you today?`,
        agentName: config.aiPersonaName ?? 'Selligent AI',
        primaryColor: branding.primaryColor ?? '#6366f1',
        position: behavior.position ?? 'bottom-right',
        logoUrl: branding.logoUrl ?? null,
        avatarUrl: branding.avatarUrl ?? null,
        inputPlaceholder: localisation.inputPlaceholder ?? 'Type your message…',
        theme: 'auto',
      },
    };
  }

  /**
   * Resolve tenant ID from API key.
   * Format: "pk_<tenantUuid>" — extracts the UUID part after "pk_".
   *
   * Future: look up from a dedicated ApiKey table for full multi-key support.
   */
  private resolveApiKey(apiKey: string): string | null {
    if (!apiKey || !apiKey.startsWith('pk_')) return null;
    const tenantId = apiKey.slice(3); // strip "pk_" prefix
    // Basic UUID v4 format check
    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(tenantId)) return null;
    return tenantId;
  }
}
