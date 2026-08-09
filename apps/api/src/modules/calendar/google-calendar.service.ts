/**
 * GoogleCalendarService — Google Calendar OAuth 2.0 integration.
 *
 * Handles:
 *  - OAuth2 flow: generateAuthUrl → handleCallback → token storage
 *  - Auto-refresh of expired access tokens
 *  - Create / update / delete calendar events
 *  - Fetch busy intervals for availability checking
 */
import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { google, Auth, calendar_v3 } from 'googleapis';
import {
  CalendarConnection,
  CalendarProvider,
} from './entities/calendar-connection.entity';
import { TokenEncryptionUtil } from './token-encryption.util';

export interface CalendarEvent {
  id?: string;
  title: string;
  description?: string;
  startTime: Date;
  endTime: Date;
  location?: string;
  meetingUrl?: string;
  attendeeEmail?: string;
}

export interface BusyInterval {
  start: Date;
  end: Date;
}

@Injectable()
export class GoogleCalendarService {
  private readonly logger = new Logger(GoogleCalendarService.name);

  constructor(private readonly configService: ConfigService) {}

  // ─── OAuth client factory ─────────────────────────────────────────────────

  private createOAuth2Client(credentials?: {
    accessToken: string;
    refreshToken?: string;
  }): Auth.OAuth2Client {
    const client = new google.auth.OAuth2(
      this.configService.get<string>('GOOGLE_CLIENT_ID'),
      this.configService.get<string>('GOOGLE_CLIENT_SECRET'),
      this.configService.get<string>('GOOGLE_REDIRECT_URI'),
    );
    if (credentials) {
      client.setCredentials({
        access_token: credentials.accessToken,
        refresh_token: credentials.refreshToken,
      });
    }
    return client;
  }

  // ─── OAuth flow ───────────────────────────────────────────────────────────

  generateAuthUrl(state: string): string {
    const client = this.createOAuth2Client();
    return client.generateAuthUrl({
      access_type: 'offline',
      prompt: 'consent',
      scope: [
        'https://www.googleapis.com/auth/calendar',
        'https://www.googleapis.com/auth/userinfo.email',
      ],
      state,
    });
  }

  /**
   * Exchange the authorization code for tokens.
   * Returns decrypted tokens + user email.
   */
  async handleCallback(code: string): Promise<{
    accessToken: string;
    refreshToken: string | null;
    expiresAt: Date | null;
    email: string | null;
    externalUserId: string | null;
  }> {
    const client = this.createOAuth2Client();
    const { tokens } = await client.getToken(code);

    client.setCredentials(tokens);
    const oauth2 = google.oauth2({ version: 'v2', auth: client });
    const { data: userInfo } = await oauth2.userinfo.get();

    return {
      accessToken: tokens.access_token ?? '',
      refreshToken: tokens.refresh_token ?? null,
      expiresAt: tokens.expiry_date ? new Date(tokens.expiry_date) : null,
      email: userInfo.email ?? null,
      externalUserId: userInfo.id ?? null,
    };
  }

  // ─── Token refresh ────────────────────────────────────────────────────────

  /**
   * Returns a fresh, valid OAuth2 client from a CalendarConnection.
   * Refreshes the access token automatically if expired.
   */
  async getValidClient(
    connection: CalendarConnection,
    encKey: string,
  ): Promise<{
    client: Auth.OAuth2Client;
    newAccessToken?: string;
    newExpiresAt?: Date;
  }> {
    const accessToken = TokenEncryptionUtil.decrypt(
      connection.accessTokenEncrypted,
      encKey,
    );
    const refreshToken = connection.refreshTokenEncrypted
      ? TokenEncryptionUtil.decrypt(connection.refreshTokenEncrypted, encKey)
      : undefined;

    const client = this.createOAuth2Client({ accessToken, refreshToken });

    const isExpired =
      !connection.tokenExpiresAt ||
      connection.tokenExpiresAt.getTime() - Date.now() < 60_000; // refresh 1min early

    if (isExpired && refreshToken) {
      const { credentials } = await client.refreshAccessToken();
      client.setCredentials(credentials);
      return {
        client,
        newAccessToken: credentials.access_token ?? undefined,
        newExpiresAt: credentials.expiry_date
          ? new Date(credentials.expiry_date)
          : undefined,
      };
    }

    return { client };
  }

  // ─── Calendar event operations ────────────────────────────────────────────

  async createEvent(
    client: Auth.OAuth2Client,
    event: CalendarEvent,
  ): Promise<string | null> {
    const cal = google.calendar({ version: 'v3', auth: client });

    const resource: calendar_v3.Schema$Event = {
      summary: event.title,
      description: event.description,
      location: event.location,
      start: { dateTime: event.startTime.toISOString(), timeZone: 'UTC' },
      end: { dateTime: event.endTime.toISOString(), timeZone: 'UTC' },
      attendees: event.attendeeEmail
        ? [{ email: event.attendeeEmail }]
        : undefined,
      conferenceData: event.meetingUrl
        ? undefined // meeting URL already set externally
        : undefined,
    };

    const { data } = await cal.events.insert({
      calendarId: 'primary',
      requestBody: resource,
      sendUpdates: 'all',
    });

    return data.id ?? null;
  }

  async updateEvent(
    client: Auth.OAuth2Client,
    eventId: string,
    event: Partial<CalendarEvent>,
  ): Promise<void> {
    const cal = google.calendar({ version: 'v3', auth: client });
    await cal.events.patch({
      calendarId: 'primary',
      eventId,
      requestBody: {
        ...(event.title && { summary: event.title }),
        ...(event.startTime && {
          start: { dateTime: event.startTime.toISOString() },
        }),
        ...(event.endTime && {
          end: { dateTime: event.endTime.toISOString() },
        }),
        ...(event.location !== undefined && { location: event.location }),
        ...(event.description !== undefined && {
          description: event.description,
        }),
      },
      sendUpdates: 'all',
    });
  }

  async deleteEvent(client: Auth.OAuth2Client, eventId: string): Promise<void> {
    const cal = google.calendar({ version: 'v3', auth: client });
    await cal.events.delete({
      calendarId: 'primary',
      eventId,
      sendUpdates: 'all',
    });
  }

  // ─── Free/busy query ──────────────────────────────────────────────────────

  async getBusyIntervals(
    client: Auth.OAuth2Client,
    from: Date,
    to: Date,
  ): Promise<BusyInterval[]> {
    const cal = google.calendar({ version: 'v3', auth: client });
    const { data } = await cal.freebusy.query({
      requestBody: {
        timeMin: from.toISOString(),
        timeMax: to.toISOString(),
        items: [{ id: 'primary' }],
      },
    });

    const busySlots = data.calendars?.['primary']?.busy ?? [];
    return busySlots.map((slot) => ({
      start: new Date(slot.start ?? ''),
      end: new Date(slot.end ?? ''),
    }));
  }
}
