/**
 * HubSpotConnector — HubSpot CRM integration.
 *
 * Uses @hubspot/api-client SDK.
 *
 * Features:
 *  - OAuth 2.0 auth code flow (connect/disconnect)
 *  - Bidirectional contact sync
 *  - Deal (opportunity) sync
 *  - Engagement (activity) sync
 *  - Rate limiting: 100 req / 10s (private app) — handled by SDK + retry
 *  - Token auto-refresh
 *
 * Env vars required:
 *   HUBSPOT_CLIENT_ID, HUBSPOT_CLIENT_SECRET, HUBSPOT_REDIRECT_URI
 */
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client as HubSpotClient } from '@hubspot/api-client';
import type {
  CrmConnector,
  NormalizedContact,
  NormalizedOpportunity,
  NormalizedActivity,
  OAuthTokens,
  SyncResult,
} from './crm-connector.interface';
import { DataNormalizer } from '../normalizer/data-normalizer';

const HUBSPOT_SCOPES = [
  'crm.objects.contacts.read',
  'crm.objects.contacts.write',
  'crm.objects.deals.read',
  'crm.objects.deals.write',
  'crm.objects.companies.read',
  'engagements',
  'oauth',
];

@Injectable()
export class HubSpotConnector implements CrmConnector {
  readonly provider = 'hubspot';
  private readonly logger = new Logger(HubSpotConnector.name);

  constructor(private readonly configService: ConfigService) {}

  // ─── OAuth ────────────────────────────────────────────────────────────────

  generateAuthUrl(state: string): string {
    const client = this.createClient();
    return client.oauth.getAuthorizationUrl(
      this.configService.get<string>('HUBSPOT_CLIENT_ID') ?? '',
      this.configService.get<string>('HUBSPOT_REDIRECT_URI') ?? '',
      HUBSPOT_SCOPES.join(' '),
      undefined,
      state,
    );
  }

  async exchangeCode(code: string): Promise<OAuthTokens> {
    const client = this.createClient();
    const tokens = await client.oauth.tokensApi.create(
      'authorization_code',
      code,
      this.configService.get<string>('HUBSPOT_REDIRECT_URI'),
      this.configService.get<string>('HUBSPOT_CLIENT_ID'),
      this.configService.get<string>('HUBSPOT_CLIENT_SECRET'),
    );

    // Fetch the connected account portal ID
    const infoClient = this.createClient(tokens.accessToken);
    let externalAccountId: string | null = null;
    try {
      const info = await infoClient.oauth.accessTokensApi.get(
        tokens.accessToken,
      );
      externalAccountId = String(info.hubId);
    } catch {
      /* non-critical */
    }

    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken ?? null,
      expiresAt: tokens.expiresIn
        ? new Date(Date.now() + tokens.expiresIn * 1000)
        : null,
      externalAccountId,
      instanceUrl: null,
      scopes: HUBSPOT_SCOPES,
    };
  }

  async refreshAccessToken(refreshToken: string): Promise<OAuthTokens> {
    const client = this.createClient();
    const tokens = await client.oauth.tokensApi.create(
      'refresh_token',
      undefined,
      this.configService.get<string>('HUBSPOT_REDIRECT_URI'),
      this.configService.get<string>('HUBSPOT_CLIENT_ID'),
      this.configService.get<string>('HUBSPOT_CLIENT_SECRET'),
      refreshToken,
    );

    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken ?? refreshToken,
      expiresAt: tokens.expiresIn
        ? new Date(Date.now() + tokens.expiresIn * 1000)
        : null,
      externalAccountId: null,
      instanceUrl: null,
      scopes: HUBSPOT_SCOPES,
    };
  }

  // ─── Contacts ─────────────────────────────────────────────────────────────

  async fetchContacts(params: {
    accessToken: string;
    since?: Date;
    limit?: number;
    offset?: number;
  }): Promise<NormalizedContact[]> {
    const client = this.createClient(params.accessToken);
    const properties = [
      'email',
      'firstname',
      'lastname',
      'company',
      'phone',
      'jobtitle',
      'website',
      'city',
      'country',
      'hs_lastmodifieddate',
    ];

    const response = await client.crm.contacts.basicApi.getPage(
      params.limit ?? 100,
      undefined,
      properties,
    );

    return (response.results ?? [])
      .filter((c) => {
        if (!params.since) return true;
        const modified = DataNormalizer.date(c.properties?.hs_lastmodifieddate);
        return modified ? modified >= params.since : true;
      })
      .map((c) => {
        const p = c.properties ?? {};
        return {
          externalId: c.id,
          email: DataNormalizer.email(p['email']),
          firstName: DataNormalizer.str(p['firstname']) ?? '',
          lastName: DataNormalizer.str(p['lastname']) ?? '',
          company: DataNormalizer.str(p['company']),
          phone: DataNormalizer.phone(p['phone']),
          title: DataNormalizer.str(p['jobtitle']),
          website: DataNormalizer.str(p['website']),
          city: DataNormalizer.str(p['city']),
          country: DataNormalizer.str(p['country']),
          updatedAt:
            DataNormalizer.date(p['hs_lastmodifieddate']) ?? new Date(),
          rawData: p as Record<string, unknown>,
        };
      });
  }

  async createContact(params: {
    accessToken: string;
    contact: Omit<NormalizedContact, 'externalId' | 'rawData' | 'updatedAt'>;
  }): Promise<string> {
    const client = this.createClient(params.accessToken);
    const { contact: c } = params;

    const result = await client.crm.contacts.basicApi.create({
      properties: {
        email: c.email ?? '',
        firstname: c.firstName,
        lastname: c.lastName,
        company: c.company ?? '',
        phone: c.phone ?? '',
        jobtitle: c.title ?? '',
        website: c.website ?? '',
        city: c.city ?? '',
        country: c.country ?? '',
      },
    });

    return result.id;
  }

  async updateContact(params: {
    accessToken: string;
    externalId: string;
    contact: Partial<Omit<NormalizedContact, 'externalId' | 'rawData'>>;
  }): Promise<void> {
    const client = this.createClient(params.accessToken);
    const { contact: c } = params;

    const properties: Record<string, string> = {};
    if (c.email) properties['email'] = c.email;
    if (c.firstName) properties['firstname'] = c.firstName;
    if (c.lastName) properties['lastname'] = c.lastName;
    if (c.company !== undefined) properties['company'] = c.company ?? '';
    if (c.phone !== undefined) properties['phone'] = c.phone ?? '';
    if (c.title !== undefined) properties['jobtitle'] = c.title ?? '';

    await client.crm.contacts.basicApi.update(params.externalId, {
      properties,
    });
  }

  // ─── Opportunities (HubSpot Deals) ────────────────────────────────────────

  async fetchOpportunities(params: {
    accessToken: string;
    since?: Date;
  }): Promise<NormalizedOpportunity[]> {
    const client = this.createClient(params.accessToken);
    const properties = [
      'dealname',
      'amount',
      'probability',
      'dealstage',
      'currency',
      'closedate',
      'hs_lastmodifieddate',
      'hubspot_owner_id',
    ];

    const response = await client.crm.deals.basicApi.getPage(
      100,
      undefined,
      properties,
    );

    return (response.results ?? [])
      .filter((d) => {
        if (!params.since) return true;
        const modified = DataNormalizer.date(d.properties?.hs_lastmodifieddate);
        return modified ? modified >= params.since : true;
      })
      .map((d) => {
        const p = d.properties ?? {};
        return {
          externalId: d.id,
          name: DataNormalizer.str(p['dealname']) ?? 'Untitled Deal',
          value: DataNormalizer.num(p['amount']),
          probability: DataNormalizer.num(p['probability']),
          stage: DataNormalizer.str(p['dealstage']) ?? 'unknown',
          currency: DataNormalizer.str(p['currency']) ?? 'USD',
          expectedCloseDate: DataNormalizer.date(p['closedate']),
          contactExternalId: null,
          updatedAt:
            DataNormalizer.date(p['hs_lastmodifieddate']) ?? new Date(),
          rawData: p as Record<string, unknown>,
        };
      });
  }

  async createOpportunity(params: {
    accessToken: string;
    opportunity: Omit<
      NormalizedOpportunity,
      'externalId' | 'rawData' | 'updatedAt'
    >;
  }): Promise<string> {
    const client = this.createClient(params.accessToken);
    const { opportunity: o } = params;

    const result = await client.crm.deals.basicApi.create({
      properties: {
        dealname: o.name,
        amount: String(o.value),
        probability: String(o.probability),
        dealstage: o.stage,
        closedate: o.expectedCloseDate?.toISOString() ?? '',
        currency: o.currency,
      },
    });

    return result.id;
  }

  // ─── Activities (HubSpot Engagements via v3 API) ──────────────────────────

  async fetchActivities(params: {
    accessToken: string;
    since?: Date;
  }): Promise<NormalizedActivity[]> {
    const client = this.createClient(params.accessToken);

    const activities: NormalizedActivity[] = [];

    // Fetch calls
    try {
      const calls = await client.crm.objects.calls.basicApi.getPage(
        50,
        undefined,
        ['hs_call_title', 'hs_call_body', 'hs_call_direction', 'hs_timestamp'],
      );
      for (const call of calls.results ?? []) {
        const p = call.properties ?? {};
        activities.push({
          externalId: `call_${call.id}`,
          type: 'call',
          subject: DataNormalizer.str(p['hs_call_title']) ?? 'Call',
          body: DataNormalizer.str(p['hs_call_body']),
          contactExternalId: null,
          occurredAt: DataNormalizer.date(p['hs_timestamp']) ?? new Date(),
          rawData: p as Record<string, unknown>,
        });
      }
    } catch (err) {
      this.logger.warn(`HubSpot activities fetch error: ${String(err)}`);
    }

    return activities;
  }

  async createActivity(params: {
    accessToken: string;
    activity: Omit<NormalizedActivity, 'externalId' | 'rawData'>;
  }): Promise<string> {
    const client = this.createClient(params.accessToken);
    const { activity: a } = params;

    let result: { id: string };
    if (a.type === 'call') {
      result = await client.crm.objects.calls.basicApi.create({
        properties: {
          hs_call_title: a.subject,
          hs_call_body: a.body ?? '',
          hs_timestamp: a.occurredAt.toISOString(),
        },
      });
    } else if (a.type === 'email') {
      result = await client.crm.objects.emails.basicApi.create({
        properties: {
          hs_email_subject: a.subject,
          hs_email_text: a.body ?? '',
          hs_timestamp: a.occurredAt.toISOString(),
        },
      });
    } else {
      result = await client.crm.objects.notes.basicApi.create({
        properties: {
          hs_note_body: `${a.subject}\n\n${a.body ?? ''}`,
          hs_timestamp: a.occurredAt.toISOString(),
        },
      });
    }

    return result.id;
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────

  private createClient(accessToken?: string): HubSpotClient {
    return new HubSpotClient({ accessToken });
  }
}
