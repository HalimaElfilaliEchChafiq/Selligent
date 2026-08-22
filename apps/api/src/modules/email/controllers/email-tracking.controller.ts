/**
 * EmailTrackingController — public endpoints for open/click tracking.
 * No JWT required — these are accessed from email clients.
 */
import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';

import { EmailTrackingService } from '../email-tracking.service';
import { Public } from '../../../common/decorators/public.decorator';

@ApiTags('Email Tracking')
@Controller('email/track')
export class EmailTrackingController {
  constructor(private readonly trackingService: EmailTrackingService) {}

  @Get('open/:trackingId')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Tracking pixel — records open event and returns 1×1 GIF',
  })
  @ApiParam({ name: 'trackingId', type: 'string' })
  async trackOpen(
    @Param('trackingId') trackingId: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    // Record the open event asynchronously (don't block the pixel response)
    void this.trackingService.recordOpen(
      trackingId,
      req.ip,
      req.headers['user-agent'] as string | undefined,
    );

    // Return the 1×1 transparent GIF
    const pixel = this.trackingService.getPixelBuffer();
    res.set({
      'Content-Type': 'image/gif',
      'Content-Length': pixel.length.toString(),
      'Cache-Control': 'no-store, no-cache, must-revalidate, private',
    });
    res.end(pixel);
  }

  @Get('click/:trackingId')
  @Public()
  @HttpCode(HttpStatus.MOVED_PERMANENTLY)
  @ApiOperation({
    summary: 'Click redirect — records click event and redirects to URL',
  })
  @ApiParam({ name: 'trackingId', type: 'string' })
  async trackClick(
    @Param('trackingId') trackingId: string,
    @Query('url') url: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const decodedUrl = decodeURIComponent(url || '');
    const safeUrl = decodedUrl || 'https://selligent.local';

    // Record the click event asynchronously
    void this.trackingService.recordClick(
      trackingId,
      safeUrl,
      req.ip,
      req.headers['user-agent'] as string | undefined,
    );

    // Redirect to the original URL
    res.redirect(301, safeUrl);
  }
}
