/**
 * EmailTemplatesController — REST API for email template management.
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

import { EmailTemplateService } from '../email-template.service';
import { CreateEmailTemplateDto } from '../dto/create-email-template.dto';
import { UpdateEmailTemplateDto } from '../dto/update-email-template.dto';
import { ListEmailTemplatesQueryDto } from '../dto/list-email-templates-query.dto';
import { PreviewTemplateDto } from '../dto/preview-template.dto';
import { TestSendTemplateDto } from '../dto/test-send-template.dto';
import { Permissions } from '../../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { CurrentTenant } from '../../../common/decorators/current-tenant.decorator';

@ApiTags('Email Templates')
@Controller('email/templates')
@ApiBearerAuth('accessToken')
export class EmailTemplatesController {
  constructor(private readonly templateService: EmailTemplateService) {}

  @Post()
  @Permissions('notification:manage')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create email template' })
  @ApiResponse({ status: 201, description: 'Template created' })
  async create(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: { id: string },
    @Body() dto: CreateEmailTemplateDto,
  ) {
    return this.templateService.create(tenantId, user.id, dto);
  }

  @Get()
  @Permissions('notification:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'List email templates' })
  @ApiResponse({ status: 200, description: 'Paginated template list' })
  async findAll(
    @CurrentTenant() tenantId: string,
    @Query() query: ListEmailTemplatesQueryDto,
  ) {
    return this.templateService.findAll(tenantId, query);
  }

  @Get(':id')
  @Permissions('notification:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get email template by ID' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Template returned' })
  @ApiResponse({ status: 404, description: 'Template not found' })
  async findById(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.templateService.findById(tenantId, id);
  }

  @Patch(':id')
  @Permissions('notification:manage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update email template' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Template updated' })
  async update(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEmailTemplateDto,
  ) {
    return this.templateService.update(tenantId, id, dto);
  }

  @Delete(':id')
  @Permissions('notification:manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete email template' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 204, description: 'Template deleted' })
  async delete(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.templateService.delete(tenantId, id);
  }

  @Post(':id/preview')
  @Permissions('notification:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Preview rendered email template' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Rendered HTML, text, and subject' })
  async preview(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PreviewTemplateDto,
  ) {
    return this.templateService.preview(tenantId, id, dto.variables);
  }

  @Post(':id/test-send')
  @Permissions('notification:manage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send test email from template' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Test email sent' })
  async testSend(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TestSendTemplateDto,
  ) {
    await this.templateService.testSend(
      tenantId,
      id,
      dto.recipientEmail,
      dto.variables,
    );
    return { message: 'Test email sent successfully' };
  }

  @Post(':id/duplicate')
  @Permissions('notification:manage')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Duplicate email template' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 201, description: 'Template duplicated' })
  async duplicate(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.templateService.duplicate(tenantId, id);
  }
}
