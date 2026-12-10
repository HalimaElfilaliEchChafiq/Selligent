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

import { TasksService } from './tasks.service';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { ListTasksQueryDto } from './dto/list-tasks-query.dto';

import { Permissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { User } from '../users/entities/user.entity';

@ApiTags('Tasks')
@Controller('tasks')
@ApiBearerAuth('accessToken')
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  @Get()
  @Permissions('task:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'List tasks' })
  @ApiResponse({ status: 200, description: 'Paginated task list returned' })
  async findAll(
    @CurrentTenant() tenantId: string,
    @Query() query: ListTasksQueryDto,
  ) {
    return this.tasksService.findAll(tenantId, query);
  }

  @Get(':id')
  @Permissions('task:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get task by ID' })
  @ApiResponse({ status: 200, description: 'Task found' })
  @ApiResponse({ status: 404, description: 'Task not found' })
  async findById(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentTenant() tenantId: string,
  ) {
    return this.tasksService.findById(id, tenantId);
  }

  @Post()
  @Permissions('task:write')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create new task' })
  @ApiResponse({ status: 201, description: 'Task created' })
  async create(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: User,
    @Body() dto: CreateTaskDto,
  ) {
    return this.tasksService.create(tenantId, user.id, dto);
  }

  @Patch(':id')
  @Permissions('task:write')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update task' })
  @ApiResponse({ status: 200, description: 'Task updated' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentTenant() tenantId: string,
    @Body() dto: UpdateTaskDto,
  ) {
    return this.tasksService.update(id, tenantId, dto);
  }

  @Delete(':id')
  @Permissions('task:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete task' })
  @ApiResponse({ status: 204, description: 'Task deleted' })
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentTenant() tenantId: string,
  ) {
    await this.tasksService.remove(id, tenantId);
  }
}
