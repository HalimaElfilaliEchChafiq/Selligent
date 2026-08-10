/**
 * ApiKeyController — tenant API key management endpoints.
 * Base: /api/v1/api-keys
 *
 * All routes require JWT authentication and are scoped to the authenticated tenant.
 * Rate limited to 30 req/min on create to prevent key flooding.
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
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { CurrentTenant } from '../../../common/decorators/current-tenant.decorator';
import { ApiKeyService } from './api-key.service';
import {
  CreateApiKeyDto,
  CreateApiKeyResponseDto,
  ApiKeyListItemDto,
  RevokeApiKeyResponseDto,
} from './dto/api-key.dto';

@ApiTags('API Keys')
@ApiBearerAuth('accessToken')
@UseGuards(JwtAuthGuard)
@Controller('api-keys')
export class ApiKeyController {
  constructor(private readonly apiKeyService: ApiKeyService) {}

  /**
   * Create a new API key.
   * The raw key is returned ONCE in the response — it cannot be recovered.
   * Instruct users to store it immediately in a secrets manager.
   */
  @Post()
  @Throttle({
    short: { limit: 5, ttl: 60000 },
    medium: { limit: 30, ttl: 3600000 },
  })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Create API key',
    description:
      'Generates a new API key. **The raw key is returned only once** — it cannot be retrieved again. ' +
      'Store it immediately in your secrets manager.',
  })
  @ApiResponse({
    status: 201,
    description: 'Key created. Raw key included in response (shown once only).',
    type: CreateApiKeyResponseDto,
  })
  async create(
    @CurrentTenant() tenantId: string,
    @Body() dto: CreateApiKeyDto,
  ): Promise<CreateApiKeyResponseDto> {
    return this.apiKeyService.create(tenantId, dto);
  }

  /**
   * List all API keys for the authenticated tenant.
   * Key hashes and raw keys are never returned — only the prefix for identification.
   */
  @Get()
  @ApiOperation({
    summary: 'List API keys',
    description:
      'Returns all API keys for the tenant. Raw key values are never returned — only the prefix.',
  })
  @ApiResponse({ status: 200, type: [ApiKeyListItemDto] })
  async list(@CurrentTenant() tenantId: string): Promise<ApiKeyListItemDto[]> {
    return this.apiKeyService.list(tenantId);
  }

  /**
   * Revoke an API key (sets isActive = false).
   * Any subsequent requests using this key will receive 401.
   * The key record is retained for audit purposes (use DELETE to purge).
   */
  @Post(':id/revoke')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Revoke API key',
    description:
      'Deactivates the key immediately. Requests using it will receive 401. ' +
      'The key record is retained for audit purposes.',
  })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, type: RevokeApiKeyResponseDto })
  async revoke(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) keyId: string,
  ): Promise<RevokeApiKeyResponseDto> {
    return this.apiKeyService.revoke(tenantId, keyId);
  }

  /**
   * Permanently delete an API key and its record.
   */
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete API key (permanent)' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 204 })
  async delete(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) keyId: string,
  ): Promise<void> {
    await this.apiKeyService.delete(tenantId, keyId);
  }
}
