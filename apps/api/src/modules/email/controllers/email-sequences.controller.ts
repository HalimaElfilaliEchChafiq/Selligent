/**
 * EmailSequencesController — REST API for email sequence management.
 */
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
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { EmailSequenceService } from '../email-sequence.service';
import { CreateEmailSequenceDto } from '../dto/create-email-sequence.dto';
import { UpdateEmailSequenceDto } from '../dto/update-email-sequence.dto';
import { ListEmailSequencesQueryDto } from '../dto/list-email-sequences-query.dto';
import { EnrollProspectDto } from '../dto/enroll-prospect.dto';
import { Permissions } from '../../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { CurrentTenant } from '../../../common/decorators/current-tenant.decorator';

@ApiTags('Email Sequences')
@Controller('email/sequences')
@ApiBearerAuth('accessToken')
export class EmailSequencesController {
  constructor(private readonly sequenceService: EmailSequenceService) {}

  @Post()
  @Permissions('notification:manage')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create email sequence' })
  @ApiResponse({ status: 201, description: 'Sequence created' })
  async create(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: { id: string },
    @Body() dto: CreateEmailSequenceDto,
  ) {
    return this.sequenceService.create(tenantId, user.id, dto);
  }

  @Get()
  @Permissions('notification:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'List email sequences' })
  @ApiResponse({ status: 200, description: 'Paginated sequence list' })
  async findAll(
    @CurrentTenant() tenantId: string,
    @Query() query: ListEmailSequencesQueryDto,
  ) {
    return this.sequenceService.findAll(tenantId, query);
  }

  @Get(':id')
  @Permissions('notification:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get email sequence by ID' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Sequence returned' })
  @ApiResponse({ status: 404, description: 'Sequence not found' })
  async findById(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.sequenceService.findById(tenantId, id);
  }

  @Patch(':id')
  @Permissions('notification:manage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update email sequence' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Sequence updated' })
  async update(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEmailSequenceDto,
  ) {
    return this.sequenceService.update(tenantId, id, dto);
  }

  @Delete(':id')
  @Permissions('notification:manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete email sequence' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 204, description: 'Sequence deleted' })
  async delete(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.sequenceService.delete(tenantId, id);
  }

  @Post(':id/activate')
  @Permissions('notification:manage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Activate email sequence' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Sequence activated' })
  async activate(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.sequenceService.activate(tenantId, id);
  }

  @Post(':id/pause')
  @Permissions('notification:manage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Pause email sequence' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Sequence paused' })
  async pause(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.sequenceService.pause(tenantId, id);
  }

  @Post(':id/enroll')
  @Permissions('notification:manage')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Enroll prospect in sequence' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 201, description: 'Prospect enrolled' })
  async enrollProspect(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EnrollProspectDto,
  ) {
    return this.sequenceService.enrollProspect(tenantId, id, dto.prospectId);
  }

  @Post(':id/unenroll/:prospectId')
  @Permissions('notification:manage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Unenroll prospect from sequence' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiParam({ name: 'prospectId', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Prospect unenrolled' })
  async unenrollProspect(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('prospectId', ParseUUIDPipe) prospectId: string,
  ) {
    await this.sequenceService.unenrollProspect(
      tenantId,
      id,
      prospectId,
      'manual',
    );
    return { message: 'Prospect unenrolled successfully' };
  }

  @Get(':id/enrollments')
  @Permissions('notification:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'List sequence enrollments' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Enrollments list' })
  async getEnrollments(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.sequenceService.getEnrollments(tenantId, id);
  }

  @Get(':id/stats')
  @Permissions('notification:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get sequence statistics' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Sequence stats' })
  async getStats(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.sequenceService.getStats(tenantId, id);
  }
}
