/**
 * EmailComplianceController — unsubscribe, consent, and domain verification endpoints.
 */
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Response } from 'express';

import { EmailComplianceService } from '../email-compliance.service';
import { DomainCheckDto } from '../dto/domain-check.dto';
import { Permissions } from '../../../common/decorators/permissions.decorator';
import { CurrentTenant } from '../../../common/decorators/current-tenant.decorator';
import { Public } from '../../../common/decorators/public.decorator';

@ApiTags('Email Compliance')
@Controller('email')
export class EmailComplianceController {
  constructor(private readonly complianceService: EmailComplianceService) {}

  @Get('unsubscribe/:token')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Process one-click unsubscribe',
    description:
      'Public endpoint accessed from the unsubscribe link in emails.',
  })
  @ApiParam({ name: 'token', type: 'string' })
  async unsubscribe(
    @Param('token') token: string,
    @Res() res: Response,
  ): Promise<void> {
    try {
      const result = await this.complianceService.processUnsubscribe(token);

      // Return a simple confirmation page
      const html = `
        <!DOCTYPE html>
        <html lang="en">
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Unsubscribed</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; display: flex; justify-content: center; align-items: center; min-height: 100vh; margin: 0; background: #f3f4f6; }
            .card { background: white; padding: 48px; border-radius: 12px; box-shadow: 0 4px 6px rgba(0,0,0,0.1); text-align: center; max-width: 480px; }
            h1 { color: #1f2937; margin-bottom: 16px; }
            p { color: #6b7280; line-height: 1.6; }
            .check { font-size: 48px; margin-bottom: 16px; }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="check">✓</div>
            <h1>You've been unsubscribed</h1>
            <p>${result.email} has been removed from our mailing list. You will no longer receive marketing emails from us.</p>
          </div>
        </body>
        </html>
      `;

      res.set('Content-Type', 'text/html');
      res.send(html);
    } catch {
      res.status(400).send(`
        <!DOCTYPE html>
        <html><head><title>Error</title></head>
        <body style="font-family:sans-serif;text-align:center;padding:48px">
          <h1>Invalid or expired link</h1>
          <p>This unsubscribe link is no longer valid.</p>
        </body></html>
      `);
    }
  }

  @Post('domain-check')
  @Permissions('settings:manage')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('accessToken')
  @ApiOperation({
    summary: 'Check domain SPF/DKIM/DMARC setup',
    description:
      'Performs DNS lookups to verify email authentication records and provides setup guidance.',
  })
  @ApiResponse({
    status: 200,
    description: 'Domain check results with guidance',
  })
  async checkDomain(@Body() dto: DomainCheckDto) {
    return this.complianceService.checkDomainSetup(dto.domain);
  }

  @Get('consent/:prospectId')
  @Permissions('notification:read')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('accessToken')
  @ApiOperation({ summary: 'Get consent history for a prospect' })
  @ApiParam({ name: 'prospectId', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Consent audit trail' })
  async getConsentHistory(
    @CurrentTenant() tenantId: string,
    @Param('prospectId', ParseUUIDPipe) prospectId: string,
  ) {
    return this.complianceService.getConsentHistory(tenantId, prospectId);
  }
}
