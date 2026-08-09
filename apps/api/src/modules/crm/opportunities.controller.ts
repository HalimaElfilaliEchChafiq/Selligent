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
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { OpportunitiesService } from './opportunities.service';
import { CreateOpportunityDto } from './dto/create-opportunity.dto';
import { UpdateOpportunityDto } from './dto/update-opportunity.dto';
import { ListOpportunitiesQueryDto } from './dto/list-opportunities-query.dto';
import { MoveStageDto } from './dto/move-stage.dto';

import { Permissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { User } from '../users/entities/user.entity';

@ApiTags('Opportunities')
@Controller('opportunities')
@ApiBearerAuth('accessToken')
export class OpportunitiesController {
  constructor(private readonly opportunitiesService: OpportunitiesService) {}

  @Get()
  @Permissions('opportunity:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'List opportunities' })
  @ApiResponse({
    status: 200,
    description: 'Paginated opportunity list returned',
  })
  async findAll(
    @CurrentTenant() tenantId: string,
    @Query() query: ListOpportunitiesQueryDto,
  ) {
    return this.opportunitiesService.findAll(tenantId, query);
  }

  @Get(':id')
  @Permissions('opportunity:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get opportunity by ID' })
  @ApiResponse({ status: 200, description: 'Opportunity found' })
  @ApiResponse({ status: 404, description: 'Opportunity not found' })
  async findById(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentTenant() tenantId: string,
  ) {
    return this.opportunitiesService.findById(id, tenantId);
  }

  @Post()
  @Permissions('opportunity:write')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create new opportunity' })
  @ApiResponse({ status: 201, description: 'Opportunity created' })
  async create(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: User,
    @Body() dto: CreateOpportunityDto,
  ) {
    return this.opportunitiesService.create(tenantId, user.id, dto);
  }

  @Patch(':id')
  @Permissions('opportunity:write')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update opportunity' })
  @ApiResponse({ status: 200, description: 'Opportunity updated' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: User,
    @Body() dto: UpdateOpportunityDto,
  ) {
    return this.opportunitiesService.update(id, tenantId, user.id, dto);
  }

  @Patch(':id/stage')
  @Permissions('opportunity:write')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Move opportunity to a new stage' })
  @ApiResponse({ status: 200, description: 'Opportunity stage updated' })
  async moveStage(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: User,
    @Body() dto: MoveStageDto,
  ) {
    return this.opportunitiesService.moveStage(
      id,
      tenantId,
      user.id,
      dto.stageId,
    );
  }

  @Delete(':id')
  @Permissions('opportunity:manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete opportunity' })
  @ApiResponse({ status: 204, description: 'Opportunity deleted' })
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentTenant() tenantId: string,
  ) {
    await this.opportunitiesService.remove(id, tenantId);
  }
}
