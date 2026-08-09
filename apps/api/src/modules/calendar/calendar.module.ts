/**
 * CalendarModule — appointment management with Google & Outlook integration.
 *
 * Features:
 *  - Appointment CRUD + conflict detection
 *  - Google Calendar OAuth (connect/sync via googleapis)
 *  - Microsoft Outlook OAuth (connect/sync via MSAL + Graph API)
 *  - Bidirectional event sync (create/update/delete)
 *  - Availability checking across external + internal calendars
 *  - Round-robin organizer assignment
 *  - Cron-based reminder emails (24h + 1h before)
 *  - AES-256-GCM token encryption at rest
 *  - AI bookFromContext() tool for conversation-driven booking
 *
 * Requires env vars:
 *  GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI
 *  MICROSOFT_CLIENT_ID, MICROSOFT_CLIENT_SECRET, MICROSOFT_TENANT_ID, MICROSOFT_REDIRECT_URI
 *  CALENDAR_ENCRYPTION_KEY  (32-byte hex — run: openssl rand -hex 32)
 *
 * Exports:
 *  - AppointmentsService  (for AI module)
 */
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';

import { Appointment } from './entities/appointment.entity';
import { CalendarConnection } from './entities/calendar-connection.entity';
import { User } from '../users/entities/user.entity';

import { AppointmentsService } from './appointments.service';
import { GoogleCalendarService } from './google-calendar.service';
import { OutlookCalendarService } from './outlook-calendar.service';

import { CalendarController } from './calendar.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([Appointment, CalendarConnection, User]),
    ScheduleModule.forRoot(),
  ],
  controllers: [CalendarController],
  providers: [
    AppointmentsService,
    GoogleCalendarService,
    OutlookCalendarService,
  ],
  exports: [AppointmentsService],
})
export class CalendarModule {}
