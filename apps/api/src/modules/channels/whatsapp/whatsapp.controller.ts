/**
 * WhatsAppController — authenticated REST endpoints for WhatsApp Business API.
 *
 * Routes:
 *  POST /whatsapp/send                    — Send text/template/document/image
 *  GET  /whatsapp/templates               — List templates
 *  POST /whatsapp/templates               — Create template
 *  GET  /whatsapp/templates/:id           — Get template by ID
 *  PATCH /whatsapp/templates/:id          — Update template
 *  DELETE /whatsapp/templates/:id         — Delete template
 *  GET  /whatsapp/session/:phoneNumber    — Check 24h session window status
 *  POST /whatsapp/follow-up              — Schedule automated follow-up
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
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { WhatsAppService } from './whatsapp.service';
import { WhatsAppTemplateService } from './whatsapp-template.service';
import {
  SendWhatsAppMessageDto,
  CreateWhatsAppTemplateDto,
  ScheduleFollowUpDto,
  WhatsAppMessageType,
} from './dto/send-whatsapp-message.dto';
import { WhatsAppTemplateStatus } from './entities/whatsapp-template.entity';
import { Permissions } from '../../../common/decorators/permissions.decorator';
import { CurrentTenant } from '../../../common/decorators/current-tenant.decorator';

@ApiTags('WhatsApp')
@Controller('whatsapp')
@ApiBearerAuth('accessToken')
export class WhatsAppController {
  constructor(
    private readonly whatsappService: WhatsAppService,
    private readonly templateService: WhatsAppTemplateService,
  ) {}

  // ─── Send Messages ─────────────────────────────────────────────────────────

  @Post('send')
  @Permissions('notification:manage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Send a WhatsApp message',
    description:
      'Send text (requires 24h session), template, document, or image messages.',
  })
  @ApiResponse({ status: 200, description: 'Message sent successfully' })
  @ApiResponse({
    status: 400,
    description: 'Outside 24h window or invalid request',
  })
  async sendMessage(@Body() dto: SendWhatsAppMessageDto) {
    const type = dto.type ?? WhatsAppMessageType.TEXT;

    switch (type) {
      case WhatsAppMessageType.TEXT:
        return this.whatsappService.sendText(dto.phoneNumber, dto.text ?? '');

      case WhatsAppMessageType.TEMPLATE:
        return this.whatsappService.sendTemplate(
          dto.phoneNumber,
          dto.templateName ?? '',
          dto.templateLanguage ?? 'en_US',
          dto.templateVariables ?? [],
        );

      case WhatsAppMessageType.DOCUMENT:
        return this.whatsappService.sendDocument(
          dto.phoneNumber,
          dto.documentUrl ?? '',
          dto.documentFilename ?? 'document',
          dto.documentCaption,
        );

      case WhatsAppMessageType.IMAGE:
        return this.whatsappService.sendImage(
          dto.phoneNumber,
          dto.imageUrl ?? '',
          dto.imageCaption,
        );

      default:
        return this.whatsappService.sendText(dto.phoneNumber, dto.text ?? '');
    }
  }

  // ─── Session Status ────────────────────────────────────────────────────────

  @Get('session/:phoneNumber')
  @Permissions('notification:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Check 24h session window status',
    description:
      'Returns whether freeform messaging is allowed or a template is required.',
  })
  @ApiParam({ name: 'phoneNumber', type: 'string', example: '+1234567890' })
  @ApiResponse({ status: 200, description: 'Session status returned' })
  async getSessionStatus(@Param('phoneNumber') phoneNumber: string) {
    return this.whatsappService.getSessionStatus(phoneNumber);
  }

  // ─── Templates ─────────────────────────────────────────────────────────────

  @Get('templates')
  @Permissions('notification:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'List WhatsApp message templates' })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: WhatsAppTemplateStatus,
  })
  @ApiResponse({ status: 200, description: 'Template list returned' })
  async listTemplates(
    @CurrentTenant() tenantId: string,
    @Query('status') status?: WhatsAppTemplateStatus,
  ) {
    return this.templateService.findAll(tenantId, status);
  }

  @Post('templates')
  @Permissions('notification:manage')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Create WhatsApp message template',
    description:
      'Creates a local template record. Submit to Meta for approval before use.',
  })
  @ApiResponse({ status: 201, description: 'Template created' })
  async createTemplate(
    @CurrentTenant() tenantId: string,
    @Body() dto: CreateWhatsAppTemplateDto,
  ) {
    return this.templateService.create(tenantId, dto);
  }

  @Get('templates/:id')
  @Permissions('notification:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get WhatsApp template by ID' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Template returned' })
  async getTemplate(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.templateService.findById(tenantId, id);
  }

  @Patch('templates/:id')
  @Permissions('notification:manage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update WhatsApp template (draft/rejected only)' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Template updated' })
  async updateTemplate(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: Partial<CreateWhatsAppTemplateDto>,
  ) {
    return this.templateService.update(tenantId, id, dto);
  }

  @Delete('templates/:id')
  @Permissions('notification:manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete WhatsApp template' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 204, description: 'Template deleted' })
  async deleteTemplate(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.templateService.delete(tenantId, id);
  }

  @Post('templates/:id/submit')
  @Permissions('notification:manage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Mark template as submitted to Meta for review',
  })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({
    status: 200,
    description: 'Template marked as pending review',
  })
  async submitTemplate(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.templateService.markSubmitted(tenantId, id);
  }

  // ─── Follow-Ups ────────────────────────────────────────────────────────────

  @Post('follow-up')
  @Permissions('notification:manage')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: 'Schedule automated WhatsApp follow-up',
    description:
      'Schedules a template message to be sent after a delay. Always uses templates since follow-ups may be outside the 24h window.',
  })
  @ApiResponse({ status: 202, description: 'Follow-up scheduled' })
  async scheduleFollowUp(@Body() dto: ScheduleFollowUpDto) {
    const jobId = await this.whatsappService.scheduleFollowUp(
      dto.phoneNumber,
      dto.templateName,
      dto.templateLanguage ?? 'en_US',
      dto.templateVariables ?? [],
      dto.delayMinutes,
      dto.prospectId,
    );

    return {
      scheduled: true,
      jobId,
      deliverAt: new Date(
        Date.now() + dto.delayMinutes * 60 * 1000,
      ).toISOString(),
    };
  }
}
