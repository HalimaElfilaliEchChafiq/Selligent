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
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CrmSyncService, SyncJobPayload } from './crm-sync.service';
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
  constructor(private readonly crmSyncService: CrmSyncService) {}

  // ─── Connections ─────────────────────────────────────────────────────────

  @Get('connections')
  @ApiOperation({ summary: 'List all CRM connections for the tenant' })
  getConnections(@CurrentTenant() tenantId: string) {
    return this.crmSyncService.getConnections(tenantId);
  }

  @Get('connect/:provider')
  @ApiOperation({ summary: 'Generate OAuth URL and redirect to CRM auth page' })
  @ApiParam({ name: 'provider', enum: CrmProvider })
  @Redirect()
  async initiateOAuth(
    @CurrentTenant() tenantId: string,
    @Param('provider') provider: CrmProvider,
  ) {
    const url = await Promise.resolve(
      this.crmSyncService.generateAuthUrl(provider, tenantId),
    );
    return { url, statusCode: HttpStatus.FOUND };
  }

  @Get('callback/:provider')
  @ApiOperation({ summary: 'OAuth callback — exchange code for tokens' })
  @ApiParam({ name: 'provider', enum: CrmProvider })
  async oauthCallback(
    @Param('provider') provider: CrmProvider,
    @Query('code') code: string,
    @Query('state') state: string,
    @CurrentUser() user: RequestUser,
    @CurrentTenant() tenantId: string,
  ) {
    const connection = await this.crmSyncService.handleOAuthCallback(
      provider,
      code,
      state,
      user.id,
    );
    return { message: 'Connected successfully', connectionId: connection.id };
  }

  @Delete('connections/:id')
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
    const connections = await this.crmSyncService.getConnections(tenantId);
    const conn = connections.find((c) => c.id === id);
    if (!conn) return { error: 'Connection not found' };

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
  getSyncLogs(
    @CurrentTenant() tenantId: string,
    @Param('id') id: string,
    @Query('limit') limit?: string,
  ) {
    return this.crmSyncService.getSyncLogs(
      tenantId,
      id,
      limit ? parseInt(limit, 10) : 50,
    );
  }

  // ─── Field mappings ──────────────────────────────────────────────────────

  @Put('connections/:id/field-mappings')
  @ApiOperation({ summary: 'Update field mappings for a connection' })
  updateFieldMappings(
    @CurrentTenant() tenantId: string,
    @Param('id') id: string,
    @Body() dto: UpdateFieldMappingsDto,
  ) {
    return this.crmSyncService.updateFieldMappings(id, tenantId, dto.mappings);
  }

  // ─── DLQ management ─────────────────────────────────────────────────────

  @Get('dlq')
  @ApiOperation({
    summary: 'List permanently failed jobs in the dead letter queue',
  })
  getDlqJobs() {
    return this.crmSyncService.getDlqJobs();
  }

  @Post('dlq/:jobId/replay')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Replay a failed DLQ job' })
  replayDlqJob(@Param('jobId') jobId: string) {
    return this.crmSyncService.replayDlqJob(jobId);
  }
}
