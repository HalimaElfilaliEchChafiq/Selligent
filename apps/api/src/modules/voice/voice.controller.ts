/**
 * VoiceController — REST + webhook endpoints for Voice AI.
 *
 * Routes:
 *  POST /voice/calls                — Initiate outbound call
 *  GET  /voice/calls                — List call history
 *  GET  /voice/calls/:id            — Get call details
 *  POST /voice/calls/:id/hang-up    — End active call
 *  GET  /voice/calls/:id/recording  — Get recording download URL
 *  GET  /voice/status               — Pipeline availability check
 *  GET  /voice/voices               — List available TTS voices
 *  POST /voice/webhook/status       — Twilio call status webhook (public)
 *  POST /voice/webhook/recording    — Twilio recording webhook (public)
 *  POST /voice/webhook/call-flow    — Twilio call flow TwiML (public)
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
  Query,
  Req,
  Headers,
  RawBodyRequest,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Request } from 'express';

import { Public } from '../../common/decorators/public.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { VoiceService } from './voice.service';
import { VoicePipelineService } from './voice-pipeline.service';
import { TwilioTelephonyProvider } from './providers/twilio-telephony.provider';
import { InitiateCallDto, ListCallsQueryDto } from './dto/voice.dto';

@ApiTags('Voice AI')
@Controller('voice')
export class VoiceController {
  constructor(
    private readonly voiceService: VoiceService,
    private readonly pipeline: VoicePipelineService,
    private readonly telephony: TwilioTelephonyProvider,
  ) {}

  // ─── Authenticated Endpoints ───────────────────────────────────────────────

  @Post('calls')
  @ApiBearerAuth('accessToken')
  @Permissions('voice:manage')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Initiate an outbound voice call',
    description:
      'Starts an AI-powered outbound call via Twilio. Requires voiceAi plan feature.',
  })
  @ApiResponse({ status: 201, description: 'Call initiated' })
  @ApiResponse({
    status: 400,
    description: 'Twilio not configured or invalid request',
  })
  async initiateCall(
    @CurrentTenant() tenantId: string,
    @Body() dto: InitiateCallDto,
  ) {
    return this.voiceService.initiateCall(tenantId, dto);
  }

  @Get('calls')
  @ApiBearerAuth('accessToken')
  @Permissions('voice:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'List call history (paginated)' })
  @ApiResponse({ status: 200, description: 'Call list returned' })
  async listCalls(
    @CurrentTenant() tenantId: string,
    @Query() query: ListCallsQueryDto,
  ) {
    return this.voiceService.listCalls(tenantId, query);
  }

  @Get('calls/:id')
  @ApiBearerAuth('accessToken')
  @Permissions('voice:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get call recording details' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Call details returned' })
  async getCall(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.voiceService.getCall(tenantId, id);
  }

  @Post('calls/:callId/hang-up')
  @ApiBearerAuth('accessToken')
  @Permissions('voice:manage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'End an active call' })
  @ApiParam({ name: 'callId', type: 'string' })
  @ApiResponse({ status: 200, description: 'Call ended' })
  async hangUp(
    @CurrentTenant() tenantId: string,
    @Param('callId') callId: string,
  ) {
    await this.voiceService.hangUp(tenantId, callId);
    return { hungUp: true };
  }

  @Get('calls/:id/recording')
  @ApiBearerAuth('accessToken')
  @Permissions('voice:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get pre-signed URL for call recording download' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Recording URL returned' })
  async getRecordingUrl(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.voiceService.getRecordingUrl(tenantId, id);
  }

  @Get('status')
  @ApiBearerAuth('accessToken')
  @Permissions('voice:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Check voice pipeline availability',
    description: 'Returns status of STT, TTS, and telephony providers.',
  })
  @ApiResponse({ status: 200, description: 'Pipeline status returned' })
  async getStatus() {
    const availability = await this.pipeline.checkAvailability();
    return {
      phase: 'Phase 2 — Post-MVP',
      providers: {
        telephony: { provider: 'twilio', configured: true },
        stt: { provider: 'whisper', available: availability.stt },
        tts: { provider: 'elevenlabs', available: availability.tts },
      },
      pipeline: { ready: availability.overall },
    };
  }

  @Get('voices')
  @ApiBearerAuth('accessToken')
  @Permissions('voice:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'List available TTS voices' })
  @ApiResponse({ status: 200, description: 'Voice list returned' })
  async listVoices() {
    return this.pipeline.listVoices();
  }

  // ─── Twilio Webhooks (Public) ──────────────────────────────────────────────

  @Post('webhook/status')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Twilio call status callback webhook' })
  async handleStatusWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers() headers: Record<string, string>,
    @Body() body: Record<string, unknown>,
  ) {
    const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(body));
    this.telephony.verifyWebhook(rawBody, headers);

    await this.voiceService.processWebhookEvent(body);
    return { received: true };
  }

  @Post('webhook/recording')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Twilio recording status callback webhook' })
  async handleRecordingWebhook(@Body() body: Record<string, unknown>) {
    await this.voiceService.processWebhookEvent(body);
    return { received: true };
  }

  @Post('webhook/call-flow')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Twilio call flow — returns TwiML instructions',
    description:
      'Called by Twilio when a call connects. Returns TwiML with greeting and media stream.',
  })
  async handleCallFlow(@Body() _body: Record<string, unknown>) {
    const twiml = this.telephony.generateCallInstructions({
      greeting:
        'Hello! You are speaking with the Selligent AI sales assistant. How can I help you today?',
      record: true,
      recordingStatusCallback: '/api/v1/voice/webhook/recording',
    });

    // Return TwiML as XML
    return twiml;
  }
}
