/**
 * CalendarController — REST endpoints for calendar & appointment management.
 *
 * Base: /api/v1/calendar
 *
 * OAuth:
 *  GET  /calendar/connect/google          — redirect to Google OAuth
 *  GET  /calendar/connect/google/callback — handle Google code exchange
 *  GET  /calendar/connect/outlook         — redirect to Outlook OAuth
 *  GET  /calendar/connect/outlook/callback— handle Outlook code exchange
 *  DELETE /calendar/connections/:provider — disconnect a calendar
 *  GET  /calendar/connections             — list active connections
 *
 * Availability:
 *  GET  /calendar/availability            — available time slots
 *
 * Appointments:
 *  POST   /calendar/appointments          — create
 *  GET    /calendar/appointments          — list with filters
 *  GET    /calendar/appointments/:id      — get one
 *  POST   /calendar/appointments/:id/reschedule — reschedule
 *  POST   /calendar/appointments/:id/cancel     — cancel
 *  POST   /calendar/appointments/:id/complete   — mark completed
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
  Query,
  Redirect,
  Res,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { Response } from 'express';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Public } from '../../common/decorators/public.decorator';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AppointmentsService } from './appointments.service';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import {
  RescheduleAppointmentDto,
  CancelAppointmentDto,
} from './dto/update-appointment.dto';
import {
  ListAppointmentsQueryDto,
  AvailabilityQueryDto,
} from './dto/list-appointments-query.dto';
import { CalendarProvider } from './entities/calendar-connection.entity';

interface RequestUser {
  id: string;
  tenantId: string;
}

@ApiTags('Calendar')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('calendar')
export class CalendarController {
  constructor(private readonly appointmentsService: AppointmentsService) {}

  private get webUrl(): string {
    return process.env['WEB_URL'] ?? 'http://localhost:3000';
  }

  /** Consent URL for the dashboard (called with the JWT, then navigated to). */
  @Get('connect/:provider/url')
  @ApiOperation({ summary: 'Get the OAuth consent URL of a calendar' })
  async getConnectUrl(
    @CurrentUser() user: RequestUser,
    @CurrentTenant() tenantId: string,
    @Param('provider') provider: string,
  ): Promise<{ url: string }> {
    const prefix = provider === 'google' ? 'GOOGLE' : 'MICROSOFT';
    const missing = ['CLIENT_ID', 'CLIENT_SECRET', 'REDIRECT_URI']
      .map((k) => `${prefix}_${k}`)
      .filter((k) => !process.env[k]);
    if (
      missing.length > 0 &&
      (provider === 'google' || provider === 'outlook')
    ) {
      throw new BadRequestException({
        message: `${provider} calendar is not configured on the server (missing ${missing.join(', ')})`,
        error: 'INTEGRATION_NOT_CONFIGURED',
      });
    }
    if (provider === 'google') {
      return {
        url: this.appointmentsService.getGoogleAuthUrl(user.id, tenantId),
      };
    }
    if (provider === 'outlook') {
      return {
        url: await this.appointmentsService.getOutlookAuthUrl(
          user.id,
          tenantId,
        ),
      };
    }
    throw new BadRequestException(`Unsupported calendar provider: ${provider}`);
  }

  // ─── OAuth: connect ────────────────────────────────────────────────────────

  @Get('connect/google')
  @ApiOperation({ summary: 'Redirect to Google OAuth consent screen' })
  connectGoogle(
    @CurrentUser() user: RequestUser,
    @CurrentTenant() tenantId: string,
    @Res() res: Response,
  ): void {
    const url = this.appointmentsService.getGoogleAuthUrl(user.id, tenantId);
    res.redirect(url);
  }

  @Get('connect/google/callback')
  @Public()
  @ApiOperation({
    summary: 'Handle Google OAuth callback and store connection',
  })
  async googleCallback(
    @Query('code') code: string,
    @Query('state') state: string,
    @Res() res: Response,
  ): Promise<void> {
    try {
      await this.appointmentsService.handleGoogleCallback(code, state);
      res.redirect(`${this.webUrl}/integrations?connected=google`);
    } catch (err) {
      const reason = encodeURIComponent((err as Error).message.slice(0, 120));
      res.redirect(`${this.webUrl}/integrations?error=google&reason=${reason}`);
    }
  }

  @Get('connect/outlook')
  @ApiOperation({ summary: 'Redirect to Microsoft OAuth consent screen' })
  async connectOutlook(
    @CurrentUser() user: RequestUser,
    @CurrentTenant() tenantId: string,
    @Res() res: Response,
  ): Promise<void> {
    const url = await this.appointmentsService.getOutlookAuthUrl(
      user.id,
      tenantId,
    );
    res.redirect(url);
  }

  @Get('connect/outlook/callback')
  @Public()
  @ApiOperation({
    summary: 'Handle Outlook OAuth callback and store connection',
  })
  async outlookCallback(
    @Query('code') code: string,
    @Query('state') state: string,
    @Res() res: Response,
  ): Promise<void> {
    try {
      await this.appointmentsService.handleOutlookCallback(code, state);
      res.redirect(`${this.webUrl}/integrations?connected=outlook`);
    } catch (err) {
      const reason = encodeURIComponent((err as Error).message.slice(0, 120));
      res.redirect(
        `${this.webUrl}/integrations?error=outlook&reason=${reason}`,
      );
    }
  }

  @Get('connections')
  @ApiOperation({
    summary: 'List active calendar connections for the current user',
  })
  getConnections(
    @CurrentUser() user: RequestUser,
    @CurrentTenant() tenantId: string,
  ) {
    return this.appointmentsService.getConnections(user.id, tenantId);
  }

  @Delete('connections/:provider')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Disconnect a calendar provider' })
  @ApiParam({ name: 'provider', enum: CalendarProvider })
  disconnectCalendar(
    @CurrentUser() user: RequestUser,
    @CurrentTenant() tenantId: string,
    @Param('provider') provider: CalendarProvider,
  ) {
    return this.appointmentsService.disconnectCalendar(
      user.id,
      tenantId,
      provider,
    );
  }

  // ─── Availability ──────────────────────────────────────────────────────────

  @Get('availability')
  @ApiOperation({
    summary:
      'Get available time slots for a given date (checks external calendars + DB)',
  })
  getAvailability(
    @CurrentTenant() tenantId: string,
    @Query() query: AvailabilityQueryDto,
  ) {
    return this.appointmentsService.getAvailableSlots(tenantId, query);
  }

  // ─── Appointments CRUD ─────────────────────────────────────────────────────

  @Post('appointments')
  @ApiOperation({
    summary: 'Create an appointment and sync to external calendars',
  })
  createAppointment(
    @CurrentTenant() tenantId: string,
    @Body() dto: CreateAppointmentDto,
  ) {
    return this.appointmentsService.create(tenantId, dto);
  }

  @Get('appointments')
  @ApiOperation({ summary: 'List appointments with filters and pagination' })
  findAll(
    @CurrentTenant() tenantId: string,
    @Query() query: ListAppointmentsQueryDto,
  ) {
    return this.appointmentsService.findAll(tenantId, query);
  }

  @Get('appointments/:id')
  @ApiOperation({ summary: 'Get a single appointment' })
  findOne(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.appointmentsService.findOne(tenantId, id);
  }

  @Post('appointments/:id/reschedule')
  @ApiOperation({
    summary: 'Reschedule an appointment (syncs external calendar)',
  })
  reschedule(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RescheduleAppointmentDto,
  ) {
    return this.appointmentsService.reschedule(tenantId, id, dto);
  }

  @Post('appointments/:id/cancel')
  @ApiOperation({
    summary: 'Cancel an appointment (removes from external calendar)',
  })
  cancel(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelAppointmentDto,
  ) {
    return this.appointmentsService.cancel(tenantId, id, dto);
  }

  @Post('appointments/:id/complete')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mark appointment as completed' })
  complete(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.appointmentsService.complete(tenantId, id);
  }
}
