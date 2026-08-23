/**
 * WidgetController — public endpoints for the embeddable chat widget.
 * All routes are @Public() — no JWT required (widget handles its own auth).
 */
import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Ip,
  Post,
  Headers,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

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
  ) {
    return this.widgetService.init(dto, ip, userAgent);
  }
}
