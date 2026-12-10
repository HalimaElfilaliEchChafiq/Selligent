/**
 * ConversationsController — REST endpoints for non-real-time conversation operations.
 * Route prefix: /api/v1/conversations
 *
 * Real-time messaging is handled by ConversationsGateway (WebSocket).
 * These endpoints provide historical access and lifecycle management.
 */
import {
  Body,
  Controller,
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

import { ConversationsService } from './conversations.service';
import { ConversationsGateway } from './conversations.gateway';
import { AgentReplyDto } from './dto/send-message.dto';
import { CreateConversationDto } from './dto/create-conversation.dto';
import {
  ListConversationsDto,
  GetMessagesDto,
} from './dto/list-conversations.dto';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { User } from '../users/entities/user.entity';

@ApiTags('Conversations')
@Controller('conversations')
@ApiBearerAuth('accessToken')
export class ConversationsController {
  constructor(
    private readonly conversationsService: ConversationsService,
    private readonly gateway: ConversationsGateway,
  ) {}

  // ─── Create ────────────────────────────────────────────────────────────────

  @Post()
  @Permissions('conversation:write')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new conversation for a prospect' })
  @ApiResponse({ status: 201, description: 'Conversation created' })
  async create(
    @Body() dto: CreateConversationDto,
    @CurrentUser() user: User,
    @CurrentTenant() tenantId: string,
  ) {
    return this.conversationsService.create(tenantId, dto, user.id);
  }

  // ─── List ──────────────────────────────────────────────────────────────────

  @Get()
  @Permissions('conversation:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'List conversations',
    description:
      'Returns paginated conversations. Filter by status, channel, or assigned agent.',
  })
  async findAll(
    @CurrentTenant() tenantId: string,
    @Query() query: ListConversationsDto,
  ) {
    return this.conversationsService.findAll(tenantId, query);
  }

  // ─── Get one ───────────────────────────────────────────────────────────────

  @Get(':id')
  @Permissions('conversation:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get conversation details' })
  @ApiParam({ name: 'id', description: 'Conversation UUID' })
  @ApiResponse({ status: 200, description: 'Conversation found' })
  @ApiResponse({ status: 404, description: 'Conversation not found' })
  async findById(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentTenant() tenantId: string,
  ) {
    return this.conversationsService.findById(id, tenantId);
  }

  // ─── Message history ───────────────────────────────────────────────────────

  @Get(':id/messages')
  @Permissions('conversation:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get paginated message history',
    description:
      'Returns messages in chronological order (oldest first). Use for loading history.',
  })
  @ApiParam({ name: 'id', description: 'Conversation UUID' })
  async getMessages(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentTenant() tenantId: string,
    @Query() query: GetMessagesDto,
  ) {
    return this.conversationsService.getMessages(id, tenantId, query);
  }

  // ─── Human takeover ────────────────────────────────────────────────────────

  @Post(':id/messages')
  @Permissions('conversation:write')
  @ApiOperation({
    summary: 'Reply as a team member (human takeover)',
    description:
      'Saves the reply, pushes it live to the visitor and stops the AI ' +
      'from answering until the conversation is handed back.',
  })
  @ApiParam({ name: 'id', description: 'Conversation UUID' })
  async reply(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: User,
    @Body() dto: AgentReplyDto,
  ) {
    const message = await this.conversationsService.addAgentReply(
      id,
      tenantId,
      user,
      dto.content,
    );
    this.gateway.pushAgentMessage(id, message);
    return message;
  }

  @Patch(':id/resume-ai')
  @Permissions('conversation:transfer')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Hand the conversation back to the AI agent' })
  @ApiParam({ name: 'id', description: 'Conversation UUID' })
  async resumeAi(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentTenant() tenantId: string,
  ) {
    return this.conversationsService.resumeAi(id, tenantId);
  }

  // ─── Close ─────────────────────────────────────────────────────────────────

  @Patch(':id/close')
  @Permissions('conversation:close')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Close a conversation',
    description: 'Sets status to CLOSED and records closedAt timestamp.',
  })
  @ApiParam({ name: 'id', description: 'Conversation UUID' })
  @ApiResponse({ status: 200, description: 'Conversation closed' })
  async close(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentTenant() tenantId: string,
  ) {
    return this.conversationsService.close(id, tenantId);
  }

  // ─── Transfer ──────────────────────────────────────────────────────────────

  @Patch(':id/transfer')
  @Permissions('conversation:transfer')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Transfer conversation to a human agent',
    description:
      'Sets aiHandled=false, status=TRANSFERRED, and assigns to specified agent.',
  })
  @ApiParam({ name: 'id', description: 'Conversation UUID' })
  async transfer(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentTenant() tenantId: string,
    @Body('assignedToId', ParseUUIDPipe) assignedToId: string,
  ) {
    return this.conversationsService.transfer(id, tenantId, assignedToId);
  }
}
