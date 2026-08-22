/**
 * EmailWebhooksController — public endpoints for ESP bounce/complaint webhooks.
 */
import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { EmailBounceService } from '../email-bounce.service';
import {
  BounceWebhookDto,
  ComplaintWebhookDto,
} from '../dto/bounce-webhook.dto';
import { Public } from '../../../common/decorators/public.decorator';

@ApiTags('Email Webhooks')
@Controller('email/webhooks')
export class EmailWebhooksController {
  constructor(private readonly bounceService: EmailBounceService) {}

  @Post('bounce')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Process bounce webhook from ESP',
    description:
      'Accepts bounce notifications from SES, SendGrid, Mailgun, etc.',
  })
  async handleBounce(@Body() dto: BounceWebhookDto) {
    await this.bounceService.processBounce(dto);
    return { received: true };
  }

  @Post('complaint')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Process complaint/spam-report webhook from ESP',
    description:
      'Accepts complaint notifications. Auto-unsubscribes the complainant.',
  })
  async handleComplaint(@Body() dto: ComplaintWebhookDto) {
    await this.bounceService.processComplaint(dto);
    return { received: true };
  }
}
