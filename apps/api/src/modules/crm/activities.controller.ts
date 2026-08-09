import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { ActivitiesService } from './activities.service';
import { CreateActivityDto } from './dto/create-activity.dto';
import { ListActivitiesQueryDto } from './dto/list-activities-query.dto';

import { Permissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { User } from '../users/entities/user.entity';

@ApiTags('Activities')
@Controller('activities')
@ApiBearerAuth('accessToken')
export class ActivitiesController {
  constructor(private readonly activitiesService: ActivitiesService) {}

  @Get()
  @Permissions('activity:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'List activities' })
  @ApiResponse({ status: 200, description: 'Paginated activity list returned' })
  async findAll(
    @CurrentTenant() tenantId: string,
    @Query() query: ListActivitiesQueryDto,
  ) {
    return this.activitiesService.findAll(tenantId, query);
  }

  @Post()
  @Permissions('activity:write')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create new activity' })
  @ApiResponse({ status: 201, description: 'Activity created' })
  async create(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: User,
    @Body() dto: CreateActivityDto,
  ) {
    return this.activitiesService.create(tenantId, user.id, dto);
  }
}
