import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { PipelineStagesService } from './pipeline-stages.service';
import { PipelineAnalyticsService } from './pipeline-analytics.service';
import { CreatePipelineStageDto } from './dto/create-pipeline-stage.dto';
import { UpdatePipelineStageDto } from './dto/update-pipeline-stage.dto';

import { Permissions } from '../../common/decorators/permissions.decorator';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';

@ApiTags('Pipeline')
@Controller('pipeline')
@ApiBearerAuth('accessToken')
export class PipelineController {
  constructor(
    private readonly pipelineStagesService: PipelineStagesService,
    private readonly pipelineAnalyticsService: PipelineAnalyticsService,
  ) {}

  @Get('stages')
  @Permissions('pipeline:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get all pipeline stages' })
  @ApiResponse({ status: 200, description: 'List of pipeline stages' })
  async findAllStages(@CurrentTenant() tenantId: string) {
    return this.pipelineStagesService.findAll(tenantId);
  }

  @Post('stages')
  @Permissions('pipeline:manage')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create new pipeline stage' })
  @ApiResponse({ status: 201, description: 'Pipeline stage created' })
  async createStage(
    @CurrentTenant() tenantId: string,
    @Body() dto: CreatePipelineStageDto,
  ) {
    return this.pipelineStagesService.create(tenantId, dto);
  }

  @Patch('stages/:id')
  @Permissions('pipeline:manage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update pipeline stage' })
  @ApiResponse({ status: 200, description: 'Pipeline stage updated' })
  async updateStage(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentTenant() tenantId: string,
    @Body() dto: UpdatePipelineStageDto,
  ) {
    return this.pipelineStagesService.update(id, tenantId, dto);
  }

  @Delete('stages/:id')
  @Permissions('pipeline:manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete pipeline stage' })
  @ApiResponse({ status: 204, description: 'Pipeline stage deleted' })
  async removeStage(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentTenant() tenantId: string,
  ) {
    await this.pipelineStagesService.remove(id, tenantId);
  }

  @Post('stages/seed-defaults')
  @Permissions('pipeline:manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Seed default pipeline stages',
    description:
      'Creates the default 6 pipeline stages (Lead → Qualified → Proposal → ' +
      'Negotiation → Won → Lost) for the current tenant. ' +
      'No-op if stages already exist.',
  })
  @ApiResponse({
    status: 204,
    description: 'Default stages seeded (or already present)',
  })
  async seedDefaults(@CurrentTenant() tenantId: string) {
    await this.pipelineStagesService.seedDefaultStages(tenantId);
  }

  @Get('analytics')
  @Permissions('pipeline:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get pipeline analytics metrics' })
  @ApiResponse({ status: 200, description: 'Analytics metrics returned' })
  async getAnalytics(@CurrentTenant() tenantId: string) {
    return this.pipelineAnalyticsService.getAnalytics(tenantId);
  }
}
