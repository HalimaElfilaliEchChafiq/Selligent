/**
 * WebhookEndpointController — webhook endpoint management endpoints.
 * Base: /api/v1/webhooks/endpoints
 *
 * All routes require JWT authentication and are scoped to the authenticated tenant.
 */
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { CurrentTenant } from '../../../common/decorators/current-tenant.decorator';
import { WebhookEndpointService } from './webhook-endpoint.service';
import { WebhookDispatchService } from '../webhook-dispatch/webhook-dispatch.service';
import {
  RegisterWebhookDto,
  UpdateWebhookDto,
  WebhookEndpointResponseDto,
  WebhookRegistrationResponseDto,
  WebhookDeliveryListItemDto,
} from './dto/webhook-endpoint.dto';

@ApiTags('Webhooks')
@ApiBearerAuth('accessToken')
@UseGuards(JwtAuthGuard)
@Controller('webhooks/endpoints')
export class WebhookEndpointController {
  constructor(
    private readonly endpointService: WebhookEndpointService,
    private readonly dispatchService: WebhookDispatchService,
  ) {}

  /**
   * Register a new webhook endpoint.
   * The HMAC signing secret is returned ONCE — store it immediately.
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Register webhook endpoint',
    description:
      'Registers a new URL to receive webhook events. ' +
      '**The signing secret is returned only once** — store it in your secrets manager. ' +
      'Use it to verify the `X-Selligent-Signature` header on incoming requests.',
  })
  @ApiResponse({
    status: 201,
    description:
      'Endpoint registered. Signing secret included (shown once only).',
    type: WebhookRegistrationResponseDto,
  })
  async register(
    @CurrentTenant() tenantId: string,
    @Body() dto: RegisterWebhookDto,
  ): Promise<WebhookRegistrationResponseDto> {
    return this.endpointService.register(tenantId, dto);
  }

  /** List all webhook endpoints for the tenant */
  @Get()
  @ApiOperation({ summary: 'List webhook endpoints' })
  @ApiResponse({ status: 200, type: [WebhookEndpointResponseDto] })
  async list(
    @CurrentTenant() tenantId: string,
  ): Promise<WebhookEndpointResponseDto[]> {
    return this.endpointService.list(tenantId);
  }

  /** Get a single webhook endpoint by ID */
  @Get(':id')
  @ApiOperation({ summary: 'Get webhook endpoint' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, type: WebhookEndpointResponseDto })
  async getOne(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<WebhookEndpointResponseDto> {
    return this.endpointService.getOne(tenantId, id);
  }

  /** Update a webhook endpoint (URL, events, headers, status) */
  @Patch(':id')
  @ApiOperation({ summary: 'Update webhook endpoint' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, type: WebhookEndpointResponseDto })
  async update(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWebhookDto,
  ): Promise<WebhookEndpointResponseDto> {
    return this.endpointService.update(tenantId, id, dto);
  }

  /** Soft-delete a webhook endpoint */
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete webhook endpoint' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 204 })
  async delete(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.endpointService.delete(tenantId, id);
  }

  /**
   * Rotate the HMAC signing secret.
   * The new secret is returned ONCE — the old secret is immediately invalidated.
   */
  @Post(':id/rotate-secret')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Rotate signing secret',
    description:
      'Generates a new HMAC signing secret for the endpoint. ' +
      'The new secret is returned once only. The old secret is immediately invalidated.',
  })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({
    status: 200,
    schema: {
      properties: {
        signingSecret: {
          type: 'string',
          example: 'whsec_a1b2c3d4...',
          description: 'New signing secret — shown once only',
        },
      },
    },
  })
  async rotateSecret(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ signingSecret: string }> {
    return this.endpointService.rotateSecret(tenantId, id);
  }

  /** Get paginated delivery log for a webhook endpoint */
  @Get(':id/deliveries')
  @ApiOperation({
    summary: 'List webhook deliveries',
    description:
      'Returns a paginated log of all delivery attempts for this endpoint, ' +
      'including response status, timing, and error details.',
  })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'pageSize', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async getDeliveries(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('page', new ParseIntPipe({ optional: true })) page = 1,
    @Query('pageSize', new ParseIntPipe({ optional: true })) pageSize = 20,
  ): Promise<{ data: WebhookDeliveryListItemDto[]; total: number }> {
    return this.endpointService.getDeliveries(tenantId, id, page, pageSize);
  }

  /**
   * Send a test ping to the endpoint to verify it's reachable.
   * Returns the delivery ID — check the delivery log for the result.
   */
  @Post(':id/test')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Send test ping',
    description:
      'Sends a test `ping` event to the endpoint URL. ' +
      'Use the returned `deliveryId` to check the delivery log for the result.',
  })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({
    status: 200,
    schema: {
      properties: {
        deliveryId: { type: 'string', format: 'uuid' },
        message: { type: 'string', example: 'Test ping queued' },
      },
    },
  })
  async testEndpoint(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ deliveryId: string; message: string }> {
    const endpoint = await this.endpointService.getOne(tenantId, id);
    const fullEntity = await this.endpointService.findById(tenantId, id);
    const deliveryId = await this.dispatchService.dispatchTestPing(
      tenantId,
      id,
      endpoint.url,
      fullEntity.signingSecretHash,
      fullEntity.headers,
      endpoint.timeoutSeconds,
    );
    return {
      deliveryId,
      message: 'Test ping queued — check deliveries for result',
    };
  }
}
