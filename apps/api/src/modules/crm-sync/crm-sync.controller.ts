/**
 * CrmSyncController — REST endpoints for CRM sync management.
 *
 * Base: /api/v1/crm-sync
 *
 * Routes:
 *  GET  /crm-sync/connections                      — list tenant connections
 *  GET  /crm-sync/connect/:provider                — OAuth redirect (generates URL)
 *  GET  /crm-sync/callback/:provider               — OAuth callback handler
 *  DELETE /crm-sync/connections/:id                — disconnect / revoke
 *  POST /crm-sync/connections/:id/sync             — trigger manual sync
 *  GET  /crm-sync/connections/:id/logs             — sync log history
 *  PUT  /crm-sync/connections/:id/field-mappings   — update field mappings
 *  GET  /crm-sync/dlq                              — list DLQ jobs (admin)
 *  POST /crm-sync/dlq/:jobId/replay               — replay DLQ job (admin)
 */
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  Redirect,
  UseGuards,
  Res,
  BadRequestException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import {
  IsEnum,
  IsOptional,
  IsString,
  ValidateNested,
  IsArray,
} from 'class-validator';
import { Type } from 'class-transformer';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Public } from '../../common/decorators/public.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CrmSyncService } from './crm-sync.service';
import { CrmProvider } from './entities/crm-connection.entity';
import { FieldMappingDirection } from './entities/field-mapping.entity';
import { SyncEntityType, SyncDirection } from './entities/sync-log.entity';

interface RequestUser {
  id: string;
  tenantId: string;
}

class FieldMappingDto {
  @IsString() entityType!: string;
  @IsString() selligentField!: string;
  @IsString() crmField!: string;
  @IsOptional()
  @IsEnum(FieldMappingDirection)
  direction?: FieldMappingDirection;
  @IsOptional() @IsString() transformExpression?: string;
}

class UpdateFieldMappingsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FieldMappingDto)
  mappings!: FieldMappingDto[];
}

class TriggerSyncDto {
  @IsOptional() @IsEnum(SyncEntityType) entityType?: SyncEntityType;
  @IsOptional() @IsEnum(SyncDirection) direction?: SyncDirection;
}

@ApiTags('CRM Sync')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('crm-sync')
export class CrmSyncController {
  constructor(
    private readonly crmSyncService: CrmSyncService,
    private readonly configService: ConfigService,
  ) {}

  // ─── Connections ─────────────────────────────────────────────────────────

  @Get('connections')
  @ApiOperation({ summary: 'List all CRM connections for the tenant' })
  getConnections(@CurrentTenant() tenantId: string) {
    return this.crmSyncService.getConnections(tenantId);
  }

  /**
   * Returns the CRM consent-screen URL. The dashboard calls it with its JWT,
   * then sends the browser there (a plain link cannot carry the JWT).
   */
  @Get('connect/:provider/url')
  @Permissions('crm:manage')
  @ApiOperation({ summary: 'Get the OAuth consent URL of a CRM' })
  @ApiParam({ name: 'provider', enum: CrmProvider })
  async getOAuthUrl(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: RequestUser,
    @Param('provider') provider: CrmProvider,
  ) {
    this.assertProvider(provider);
    const prefix = provider.toUpperCase();
    const missing = ['CLIENT_ID', 'CLIENT_SECRET', 'REDIRECT_URI']
      .map((k) => `${prefix}_${k}`)
      .filter((k) => !this.configService.get<string>(k));
    if (missing.length > 0) {
      throw new BadRequestException({
        message: `${provider} is not configured on the server (missing ${missing.join(', ')})`,
        error: 'INTEGRATION_NOT_CONFIGURED',
      });
    }
    const url = await Promise.resolve(
      this.crmSyncService.generateAuthUrl(provider, tenantId, user.id),
    );
    return { url };
  }

  @Get('connect/:provider')
  @Permissions('crm:manage')
  @ApiOperation({ summary: 'Generate OAuth URL and redirect to CRM auth page' })
  @ApiParam({ name: 'provider', enum: CrmProvider })
  @Redirect()
  async initiateOAuth(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: RequestUser,
    @Param('provider') provider: CrmProvider,
  ) {
    this.assertProvider(provider);
    const url = await Promise.resolve(
      this.crmSyncService.generateAuthUrl(provider, tenantId, user.id),
    );
    return { url, statusCode: HttpStatus.FOUND };
  }

  /**
   * OAuth redirect target, opened by the browser coming back from the CRM:
   * no JWT here, the signed state identifies the tenant and the user.
   */
  @Get('callback/:provider')
  @Public()
  @ApiOperation({ summary: 'OAuth callback — exchange code for tokens' })
  @ApiParam({ name: 'provider', enum: CrmProvider })
  async oauthCallback(
    @Param('provider') provider: CrmProvider,
    @Query('code') code: string,
    @Query('state') state: string,
    @Query('error') oauthError: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    const web =
      this.configService.get<string>('WEB_URL') ?? 'http://localhost:3000';
    try {
      this.assertProvider(provider);
      if (oauthError || !code) throw new Error(oauthError ?? 'missing code');
      await this.crmSyncService.handleOAuthCallback(provider, code, state);
      res.redirect(`${web}/integrations?connected=${provider}`);
    } catch (err) {
      const reason = encodeURIComponent((err as Error).message.slice(0, 120));
      res.redirect(`${web}/integrations?error=${provider}&reason=${reason}`);
    }
  }

  private assertProvider(provider: string): void {
    if (
      provider !== String(CrmProvider.HUBSPOT) &&
      provider !== String(CrmProvider.SALESFORCE)
    ) {
      throw new BadRequestException(`Unsupported CRM provider: ${provider}`);
    }
  }

  @Delete('connections/:id')
  @Permissions('crm:manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Disconnect a CRM provider and revoke tokens' })
  async disconnect(
    @CurrentTenant() tenantId: string,
    @Param('id') id: string,
  ): Promise<void> {
    await this.crmSyncService.disconnect(id, tenantId);
  }

  // ─── Manual sync trigger ─────────────────────────────────────────────────

  @Post('connections/:id/sync')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Trigger a manual sync for a connection' })
  async triggerSync(
    @CurrentTenant() tenantId: string,
    @Param('id') id: string,
    @Body() dto: TriggerSyncDto,
  ) {
    const conn = await this.crmSyncService.getConnectionOrThrow(id, tenantId);

    await this.crmSyncService.enqueueSyncJob(
      conn,
      dto.entityType ?? SyncEntityType.CONTACT,
      dto.direction ?? SyncDirection.BIDIRECTIONAL,
    );

    return { message: 'Sync job enqueued', connectionId: id };
  }

  // ─── Sync logs ───────────────────────────────────────────────────────────

  @Get('connections/:id/logs')
  @ApiOperation({ summary: 'Get sync log history for a connection' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getSyncLogs(
    @CurrentTenant() tenantId: string,
    @Param('id') id: string,
    @Query('limit') limit?: string,
  ) {
    await this.crmSyncService.getConnectionOrThrow(id, tenantId);
    return this.crmSyncService.getSyncLogs(
      tenantId,
      id,
      limit ? parseInt(limit, 10) : 50,
    );
  }

  // ─── Field mappings ──────────────────────────────────────────────────────

  @Put('connections/:id/field-mappings')
  @Permissions('crm:manage')
  @ApiOperation({ summary: 'Update field mappings for a connection' })
  updateFieldMappings(
    @CurrentTenant() tenantId: string,
    @Param('id') id: string,
    @Body() dto: UpdateFieldMappingsDto,
  ) {
    return this.crmSyncService.updateFieldMappings(id, tenantId, dto.mappings);
  }

  // ─── DLQ management ─────────────────────────────────────────────────────
  // The queue is shared by all tenants, so only platform admins may use it.

  @Get('dlq')
  @Permissions('admin:access')
  @ApiOperation({
    summary: 'List permanently failed jobs in the dead letter queue',
  })
  getDlqJobs() {
    return this.crmSyncService.getDlqJobs();
  }

  @Post('dlq/:jobId/replay')
  @Permissions('admin:access')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Replay a failed DLQ job' })
  replayDlqJob(@Param('jobId') jobId: string) {
    return this.crmSyncService.replayDlqJob(jobId);
  }
}
