/**
 * OutlookCalendarService — Microsoft Outlook Calendar integration.
 *
 * Uses Microsoft Graph API via @microsoft/microsoft-graph-client.
 * Auth is handled via @azure/msal-node (confidential client, auth code flow).
 *
 * Handles:
 *  - OAuth2 flow: generateAuthUrl → handleCallback → token storage
 *  - Auto-refresh of expired access tokens using MSAL
 *  - Create / update / delete calendar events via Graph API
 *  - Free/busy queries via Graph calendarView
 */
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ConfidentialClientApplication,
  AuthorizationCodeRequest,
  Configuration,
} from '@azure/msal-node';
import { Client } from '@microsoft/microsoft-graph-client';
import { CalendarConnection } from './entities/calendar-connection.entity';
import { TokenEncryptionUtil } from './token-encryption.util';
import type { CalendarEvent, BusyInterval } from './google-calendar.service';

@Injectable()
export class OutlookCalendarService {
  private readonly logger = new Logger(OutlookCalendarService.name);

  constructor(private readonly configService: ConfigService) {}

  // ─── MSAL client factory ──────────────────────────────────────────────────

  private createMsalClient(): ConfidentialClientApplication {
    const config: Configuration = {
      auth: {
        clientId: this.configService.get<string>('MICROSOFT_CLIENT_ID') ?? '',
        clientSecret:
          this.configService.get<string>('MICROSOFT_CLIENT_SECRET') ?? '',
        authority: `https://login.microsoftonline.com/${this.configService.get<string>('MICROSOFT_TENANT_ID', 'common')}`,
      },
    };
    return new ConfidentialClientApplication(config);
  }

  private readonly SCOPES = [
    'Calendars.ReadWrite',
    'User.Read',
    'offline_access',
  ];

  // ─── OAuth flow ───────────────────────────────────────────────────────────

  async generateAuthUrl(state: string): Promise<string> {
    const msalClient = this.createMsalClient();
    const redirectUri =
      this.configService.get<string>('MICROSOFT_REDIRECT_URI') ?? '';

    return msalClient.getAuthCodeUrl({
      scopes: this.SCOPES,
      redirectUri,
      state,
    });
  }

  async handleCallback(code: string): Promise<{
    accessToken: string;
    refreshToken: string | null;
    expiresAt: Date | null;
    email: string | null;
    externalUserId: string | null;
  }> {
    const msalClient = this.createMsalClient();
    const redirectUri =
      this.configService.get<string>('MICROSOFT_REDIRECT_URI') ?? '';

    const request: AuthorizationCodeRequest = {
      code,
      scopes: this.SCOPES,
      redirectUri,
    };

    const response = await msalClient.acquireTokenByCode(request);

    const email = response.account?.username ?? null;
    const externalUserId = response.account?.homeAccountId ?? null;
    const expiresAt = response.expiresOn ?? null;

    return {
      accessToken: response.accessToken,
      refreshToken: null, // MSAL manages refresh internally via token cache
      expiresAt,
      email,
      externalUserId,
    };
  }

  // ─── Graph client factory ─────────────────────────────────────────────────

  private getGraphClient(accessToken: string): Client {
    return Client.init({
      authProvider: (done) => done(null, accessToken),
    });
  }

  async getValidAccessToken(
    connection: CalendarConnection,
    encKey: string,
  ): Promise<{ accessToken: string; newExpiresAt?: Date }> {
    const accessToken = TokenEncryptionUtil.decrypt(
      connection.accessTokenEncrypted,
      encKey,
    );

    const isExpired =
      !connection.tokenExpiresAt ||
      connection.tokenExpiresAt.getTime() - Date.now() < 60_000;

    if (!isExpired) {
      return { accessToken };
    }

    // Re-acquire using silent flow via MSAL
    try {
      const msalClient = this.createMsalClient();
      const account = connection.externalUserId
        ? {
            homeAccountId: connection.externalUserId,
            environment: 'login.microsoftonline.com',
            tenantId: 'common',
          }
        : null;

      if (account) {
        const result = await msalClient.acquireTokenSilent({
          scopes: this.SCOPES,
          account: account as import('@azure/msal-node').AccountInfo,
        });
        return {
          accessToken: result?.accessToken ?? accessToken,
          newExpiresAt: result?.expiresOn ?? undefined,
        };
      }
    } catch {
      this.logger.warn(
        `Silent token refresh failed for connection ${connection.id}`,
      );
    }

    return { accessToken };
  }

  // ─── Calendar event operations ────────────────────────────────────────────

  async createEvent(
    accessToken: string,
    event: CalendarEvent,
  ): Promise<string | null> {
    const client = this.getGraphClient(accessToken);

    const body = {
      subject: event.title,
      body: { contentType: 'text', content: event.description ?? '' },
      start: { dateTime: event.startTime.toISOString(), timeZone: 'UTC' },
      end: { dateTime: event.endTime.toISOString(), timeZone: 'UTC' },
      location: event.location ? { displayName: event.location } : undefined,
      attendees: event.attendeeEmail
        ? [{ emailAddress: { address: event.attendeeEmail }, type: 'required' }]
        : undefined,
    };

    const result = (await client.api('/me/events').post(body)) as {
      id?: string;
    };
    return result.id ?? null;
  }

  async updateEvent(
    accessToken: string,
    eventId: string,
    event: Partial<CalendarEvent>,
  ): Promise<void> {
    const client = this.getGraphClient(accessToken);
    const patch: Record<string, unknown> = {};
    if (event.title) patch['subject'] = event.title;
    if (event.startTime)
      patch['start'] = {
        dateTime: event.startTime.toISOString(),
        timeZone: 'UTC',
      };
    if (event.endTime)
      patch['end'] = { dateTime: event.endTime.toISOString(), timeZone: 'UTC' };
    if (event.location !== undefined)
      patch['location'] = { displayName: event.location };

    await client.api(`/me/events/${eventId}`).patch(patch);
  }

  async deleteEvent(accessToken: string, eventId: string): Promise<void> {
    const client = this.getGraphClient(accessToken);
    await client.api(`/me/events/${eventId}`).delete();
  }

  async getBusyIntervals(
    accessToken: string,
    from: Date,
    to: Date,
  ): Promise<BusyInterval[]> {
    const client = this.getGraphClient(accessToken);

    const result: unknown = await client
      .api('/me/calendarView')
      .query({
        startDateTime: from.toISOString(),
        endDateTime: to.toISOString(),
        $select: 'start,end,showAs',
        $top: 100,
      })
      .get();

    const events =
      (
        result as {
          value?: Array<{
            start: { dateTime: string };
            end: { dateTime: string };
            showAs?: string;
          }>;
        }
      ).value ?? [];

    return events
      .filter((e) => e.showAs !== 'free' && e.showAs !== 'tentative')
      .map((e) => ({
        start: new Date(e.start.dateTime),
        end: new Date(e.end.dateTime),
      }));
  }
}
