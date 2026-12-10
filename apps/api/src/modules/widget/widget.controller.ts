/**
 * WidgetController — public endpoints for the embeddable chat widget.
 * All routes are @Public() — no JWT required (widget handles its own auth).
 */
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Ip,
  Patch,
  Post,
  Headers,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { UpdateWidgetConfigDto } from './dto/update-widget-config.dto';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';

import { WidgetService } from './widget.service';
import { WidgetInitDto } from './dto/widget-init.dto';
import { Public } from '../../common/decorators/public.decorator';
import { Throttle } from '@nestjs/throttler';

@ApiTags('Widget')
@Controller('widget')
@Throttle({ widget: { limit: 60, ttl: 60_000 } })
export class WidgetController {
  constructor(private readonly widgetService: WidgetService) {}

  /**
   * Initialize the widget for a visitor.
   * Called when the widget script loads on a customer's website.
   * Returns a widget JWT and tenant configuration.
   */
  @Post('init')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Initialize widget session',
    description:
      'Validates the API key, creates or retrieves a visitor record, ' +
      'and returns a widget JWT + tenant branding config.',
  })
  @ApiResponse({ status: 200, description: 'Widget initialized successfully' })
  @ApiResponse({ status: 401, description: 'Invalid API key' })
  async init(
    @Body() dto: WidgetInitDto,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string,
    @Headers('origin') origin?: string,
  ) {
    return this.widgetService.init(dto, ip, userAgent, origin);
  }

  // ─── Visitor conversation ────────────────────────────────────────────────

  @Post('conversation')
  @Public() // authenticated by the widget JWT, not a user session
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Start a widget conversation',
    description:
      'Requires the widget JWT returned by /widget/init (Authorization: Bearer). ' +
      'Creates an anonymous website-visitor prospect on first contact.',
  })
  async createConversation(@Headers('authorization') authorization?: string) {
    const token = authorization?.replace(/^Bearer\s+/i, '');
    return this.widgetService.createConversation(token);
  }

  // ─── Configuration (dashboard) ───────────────────────────────────────────

  @Get('config')
  @ApiBearerAuth('accessToken')
  @Permissions('widget:manage')
  @ApiOperation({
    summary: "Get the tenant's widget configuration",
    description:
      'Created with defaults on first access. The embed key is "pk_<tenantId>".',
  })
  async getConfig(@CurrentTenant() tenantId: string) {
    const config = await this.widgetService.getOrCreateConfig(tenantId);
    return { ...config, apiKey: `pk_${tenantId}` };
  }

  @Patch('config')
  @ApiBearerAuth('accessToken')
  @Permissions('widget:manage')
  @ApiOperation({ summary: "Update the tenant's widget configuration" })
  async updateConfig(
    @CurrentTenant() tenantId: string,
    @Body() dto: UpdateWidgetConfigDto,
  ) {
    const config = await this.widgetService.updateConfig(tenantId, dto);
    return { ...config, apiKey: `pk_${tenantId}` };
  }
}
