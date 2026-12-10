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
import {
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { Tenant, TenantStatus } from '../tenants/entities/tenant.entity';
import {
  Prospect,
  ProspectSource,
} from '../prospects/entities/prospect.entity';
import {
  Conversation,
  ConversationChannel,
  ConversationStatus,
} from '../conversations/entities/conversation.entity';
import { UpdateWidgetConfigDto } from './dto/update-widget-config.dto';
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
    @InjectRepository(Tenant)
    private readonly tenantRepo: Repository<Tenant>,
    @InjectRepository(Prospect)
    private readonly prospectRepo: Repository<Prospect>,
    @InjectRepository(Conversation)
    private readonly conversationRepo: Repository<Conversation>,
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
    origin?: string,
  ): Promise<WidgetInitResponse> {
    // ── Resolve tenant from API key ────────────────────────────────────────
    const tenantId = this.resolveApiKey(dto.apiKey);

    if (!tenantId) {
      throw new UnauthorizedException({
        message: 'Invalid API key',
        error: 'INVALID_API_KEY',
      });
    }

    // ── Load widget config for this tenant (created on first use) ──────────
    const tenant = await this.tenantRepo.findOne({ where: { id: tenantId } });
    if (!tenant || tenant.status !== TenantStatus.ACTIVE) {
      throw new UnauthorizedException({
        message: 'Invalid API key',
        error: 'INVALID_API_KEY',
      });
    }
    const config = await this.getOrCreateConfig(tenantId);

    if (!config.isActive) {
      throw new UnauthorizedException({
        message: 'Widget is not configured or inactive for this tenant',
        error: 'WIDGET_NOT_CONFIGURED',
      });
    }

    // ── The public key only works on the company's own websites ────────────
    if (!this.isAllowedSite(config.allowedDomains, origin ?? dto.url)) {
      throw new ForbiddenException({
        message: 'This website is not allowed to use this widget',
        error: 'WIDGET_DOMAIN_NOT_ALLOWED',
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
  // ─── Configuration (dashboard) ───────────────────────────────────────────

  /** Returns the tenant's widget config, creating a default one if needed. */
  async getOrCreateConfig(tenantId: string): Promise<WidgetConfig> {
    const existing = await this.widgetConfigRepo.findOne({
      where: { tenantId },
    });
    if (existing) return existing;

    const tenant = await this.tenantRepo.findOne({ where: { id: tenantId } });
    const created = this.widgetConfigRepo.create({
      tenantId,
      isActive: true,
      allowedDomains: [],
      branding: {
        companyName: tenant?.name,
        primaryColor:
          (tenant?.settings as { branding?: { primaryColor?: string } })
            ?.branding?.primaryColor ?? '#6366f1',
      },
      behavior: { position: 'bottom-right' },
      localisation: { language: tenant?.defaultLanguage ?? 'en' },
      knowledgeBaseIds: [],
      aiPersonaName: null,
      aiPersonaPrompt: null,
      businessHours: null,
      metadata: {},
    });
    return this.widgetConfigRepo.save(created);
  }

  /**
   * allowedDomains: ["atlas-solar.ma"] also allows www.atlas-solar.ma and
   * any sub-domain. An empty list allows every site.
   */
  private isAllowedSite(
    allowedDomains: string[] | null | undefined,
    siteUrl?: string,
  ): boolean {
    const domains = (allowedDomains ?? [])
      .map((d) =>
        d
          .trim()
          .toLowerCase()
          .replace(/^https?:\/\//, '')
          .replace(/[/:].*$/, ''),
      )
      .filter(Boolean);
    if (!domains.length) return true;
    let host: string;
    try {
      host = new URL(siteUrl ?? '').hostname.toLowerCase();
    } catch {
      return false;
    }
    return domains.some((d) => host === d || host.endsWith(`.${d}`));
  }

  async updateConfig(
    tenantId: string,
    dto: UpdateWidgetConfigDto,
  ): Promise<WidgetConfig> {
    const config = await this.getOrCreateConfig(tenantId);
    if (dto.isActive !== undefined) config.isActive = dto.isActive;
    if (dto.allowedDomains) config.allowedDomains = dto.allowedDomains;
    if (dto.branding) config.branding = { ...config.branding, ...dto.branding };
    if (dto.behavior) config.behavior = { ...config.behavior, ...dto.behavior };
    if (dto.localisation) {
      config.localisation = { ...config.localisation, ...dto.localisation };
    }
    if (dto.aiPersonaName !== undefined)
      config.aiPersonaName = dto.aiPersonaName;
    if (dto.aiPersonaPrompt !== undefined) {
      config.aiPersonaPrompt = dto.aiPersonaPrompt;
    }
    return this.widgetConfigRepo.save(config);
  }

  // ─── Visitor conversation ────────────────────────────────────────────────

  /**
   * Starts a chat for the visitor identified by a widget JWT.
   * Every conversation belongs to a prospect: an anonymous "website visitor"
   * prospect is created on first contact (reused on later visits) and is
   * enriched as the conversation reveals who the visitor is.
   */
  async createConversation(
    widgetJwt: string | undefined,
  ): Promise<{ conversationId: string; prospectId: string }> {
    const payload = this.verifyWidgetJwt(widgetJwt);
    const { tenantId, visitorId } = payload;

    const config = await this.getOrCreateConfig(tenantId);
    if (!config.isActive) {
      throw new UnauthorizedException({
        message: 'Widget is not configured or inactive for this tenant',
        error: 'WIDGET_NOT_CONFIGURED',
      });
    }

    const visitor = await this.visitorRepo.findOne({
      where: { id: visitorId, tenantId },
    });

    let prospect = await this.prospectRepo
      .createQueryBuilder('p')
      .where('p.tenantId = :tenantId', { tenantId })
      .andWhere("p.metadata->>'visitorId' = :visitorId", { visitorId })
      .getOne();

    if (!prospect) {
      prospect = await this.prospectRepo.save(
        this.prospectRepo.create({
          tenantId,
          name: `Visiteur du site #${visitorId.slice(0, 6)}`,
          source: ProspectSource.WIDGET,
          metadata: {
            visitorId,
            landingPage: visitor?.landingPage ?? undefined,
            language: visitor?.language ?? undefined,
          },
        }),
      );
    }

    const conversation = await this.conversationRepo.save(
      this.conversationRepo.create({
        tenantId,
        prospectId: prospect.id,
        channel: ConversationChannel.WEB,
        status: ConversationStatus.ACTIVE,
        aiHandled: true,
        assignedToId: null,
        subject: null,
        metadata: {
          visitorId,
          ipAddress: visitor?.ipAddress ?? undefined,
          userAgent: visitor?.userAgent ?? undefined,
          referrerUrl: visitor?.referrerUrl ?? undefined,
        },
      }),
    );

    this.logger.log(
      `Widget conversation ${conversation.id} started (visitor ${visitorId}, tenant ${tenantId})`,
    );
    return { conversationId: conversation.id, prospectId: prospect.id };
  }

  private verifyWidgetJwt(token: string | undefined): {
    tenantId: string;
    visitorId: string;
  } {
    const secret =
      this.configService.get<string>('jwt.accessSecret') ??
      this.configService.get<string>('JWT_ACCESS_SECRET') ??
      '';
    try {
      const payload = this.jwtService.verify<{
        role?: string;
        tenantId?: string;
        visitorId?: string;
      }>(token ?? '', { secret });
      if (
        payload.role !== 'visitor' ||
        !payload.tenantId ||
        !payload.visitorId
      ) {
        throw new Error('not a widget token');
      }
      return { tenantId: payload.tenantId, visitorId: payload.visitorId };
    } catch {
      throw new UnauthorizedException({
        message: 'Invalid or expired widget token',
        error: 'INVALID_WIDGET_TOKEN',
      });
    }
  }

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
