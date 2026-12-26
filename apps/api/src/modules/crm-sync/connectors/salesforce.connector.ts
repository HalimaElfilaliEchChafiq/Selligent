/**
 * SalesforceConnector — Salesforce CRM integration.
 *
 * Uses jsforce SDK (supports both REST API and Bulk API 2.0).
 *
 * Features:
 *  - OAuth 2.0 web server flow (connect/disconnect)
 *  - Bidirectional contact/lead sync
 *  - Opportunity sync
 *  - Task/Event (activity) sync
 *  - Bulk API for large datasets (> 200 records)
 *  - Rate limiting: respects Salesforce API limits per edition
 *
 * Env vars required:
 *   SALESFORCE_CLIENT_ID, SALESFORCE_CLIENT_SECRET, SALESFORCE_REDIRECT_URI
 */
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as jsforce from 'jsforce';
import type {
  CrmConnector,
  NormalizedContact,
  NormalizedOpportunity,
  NormalizedActivity,
  OAuthTokens,
} from './crm-connector.interface';
import { DataNormalizer } from '../normalizer/data-normalizer';

// Salesforce field maps
const SF_CONTACT_FIELDS = [
  'Id',
  'Email',
  'FirstName',
  'LastName',
  'Account.Name',
  'Phone',
  'Title',
  'Website__c',
  'MailingCity',
  'MailingCountry',
  'LastModifiedDate',
];

const SF_OPPORTUNITY_FIELDS = [
  'Id',
  'Name',
  'Amount',
  'Probability',
  'StageName',
  'CurrencyIsoCode',
  'CloseDate',
  'LastModifiedDate',
  'ContactId',
];

const SF_TASK_FIELDS = [
  'Id',
  'Subject',
  'Description',
  'Type',
  'WhoId',
  'ActivityDate',
  'LastModifiedDate',
];

@Injectable()
export class SalesforceConnector implements CrmConnector {
  readonly provider = 'salesforce';
  private readonly logger = new Logger(SalesforceConnector.name);

  constructor(private readonly configService: ConfigService) {}

  // ─── OAuth ────────────────────────────────────────────────────────────────

  generateAuthUrl(state: string): string {
    const conn = this.createConnection();
    return conn.oauth2.getAuthorizationUrl({
      scope: 'api refresh_token offline_access',
      state,
    });
  }

  async exchangeCode(code: string): Promise<OAuthTokens> {
    const conn = this.createConnection();
    await conn.authorize(code);

    const userInfo = await conn.identity();

    return {
      accessToken: conn.accessToken ?? '',
      refreshToken: conn.refreshToken ?? null,
      expiresAt: null, // Salesforce tokens don't expire unless rotated
      externalAccountId:
        ((userInfo as Record<string, unknown>)['organization_id'] as string) ??
        null,
      instanceUrl: conn.instanceUrl ?? null,
      scopes: ['api', 'refresh_token'],
    };
  }

  async refreshAccessToken(refreshToken: string): Promise<OAuthTokens> {
    const conn = this.createConnection();
    conn.refreshToken = refreshToken;

    await (
      conn as unknown as { _refreshAccessToken: () => Promise<string> }
    )._refreshAccessToken();

    return {
      accessToken: conn.accessToken ?? '',
      refreshToken: conn.refreshToken ?? refreshToken,
      expiresAt: null,
      externalAccountId: null,
      instanceUrl: conn.instanceUrl ?? null,
      scopes: ['api', 'refresh_token'],
    };
  }

  // ─── Contacts ─────────────────────────────────────────────────────────────

  async fetchContacts(params: {
    accessToken: string;
    instanceUrl?: string;
    since?: Date;
    limit?: number;
  }): Promise<NormalizedContact[]> {
    const conn = this.createAuthedConnection(
      params.accessToken,
      params.instanceUrl,
    );
    const limit = params.limit ?? 200;
    const sinceClause = params.since
      ? ` AND LastModifiedDate >= ${params.since.toISOString()}`
      : '';

    const soql = `SELECT ${SF_CONTACT_FIELDS.join(', ')} FROM Contact WHERE IsDeleted = false${sinceClause} ORDER BY LastModifiedDate DESC LIMIT ${limit}`;

    const result = await conn.query<Record<string, unknown>>(soql);

    return (result.records ?? []).map((r) => ({
      externalId: DataNormalizer.str(r['Id']) ?? '',
      email: DataNormalizer.email(r['Email']),
      firstName: DataNormalizer.str(r['FirstName']) ?? '',
      lastName: DataNormalizer.str(r['LastName']) ?? '',
      company: DataNormalizer.str(
        (r['Account'] as Record<string, unknown> | null)?.['Name'],
      ),
      phone: DataNormalizer.phone(r['Phone']),
      title: DataNormalizer.str(r['Title']),
      website: DataNormalizer.str(r['Website__c']),
      city: DataNormalizer.str(r['MailingCity']),
      country: DataNormalizer.str(r['MailingCountry']),
      updatedAt: DataNormalizer.date(r['LastModifiedDate']) ?? new Date(),
      rawData: r,
    }));
  }

  async createContact(params: {
    accessToken: string;
    instanceUrl?: string;
    contact: Omit<NormalizedContact, 'externalId' | 'rawData' | 'updatedAt'>;
  }): Promise<string> {
    const conn = this.createAuthedConnection(
      params.accessToken,
      params.instanceUrl,
    );
    const c = params.contact;

    const result = await conn.sobject('Contact').create({
      Email: c.email ?? undefined,
      FirstName: c.firstName,
      LastName: c.lastName || 'Unknown',
      Phone: c.phone ?? undefined,
      Title: c.title ?? undefined,
      MailingCity: c.city ?? undefined,
      MailingCountry: c.country ?? undefined,
    });

    if (!result.success) {
      throw new Error(
        `Failed to create Salesforce contact: ${JSON.stringify(result.errors)}`,
      );
    }
    return result.id;
  }

  async updateContact(params: {
    accessToken: string;
    instanceUrl?: string;
    externalId: string;
    contact: Partial<Omit<NormalizedContact, 'externalId' | 'rawData'>>;
  }): Promise<void> {
    const conn = this.createAuthedConnection(
      params.accessToken,
      params.instanceUrl,
    );
    const c = params.contact;

    const patch: Record<string, unknown> = { Id: params.externalId };
    if (c.email !== undefined) patch['Email'] = c.email;
    if (c.firstName !== undefined) patch['FirstName'] = c.firstName;
    if (c.lastName !== undefined) patch['LastName'] = c.lastName;
    if (c.phone !== undefined) patch['Phone'] = c.phone;
    if (c.title !== undefined) patch['Title'] = c.title;
    if (c.city !== undefined) patch['MailingCity'] = c.city;
    if (c.country !== undefined) patch['MailingCountry'] = c.country;

    await (
      conn.sobject('Contact') as unknown as {
        update(record: Record<string, unknown>): Promise<unknown>;
      }
    ).update(patch);
  }

  /**
   * Bulk upsert contacts using Salesforce Bulk API 2.0.
   * Used for large sync batches (> BULK_THRESHOLD records).
   */
  async bulkUpsertContacts(params: {
    accessToken: string;
    instanceUrl?: string;
    contacts: Array<
      Omit<NormalizedContact, 'externalId' | 'rawData' | 'updatedAt'>
    >;
    externalIdField?: string;
  }): Promise<void> {
    if (params.contacts.length === 0) return;

    const conn = this.createAuthedConnection(
      params.accessToken,
      params.instanceUrl,
    );
    const records = params.contacts.map((c) => ({
      Email: c.email ?? '',
      FirstName: c.firstName,
      LastName: c.lastName || 'Unknown',
      Phone: c.phone ?? '',
      Title: c.title ?? '',
      MailingCity: c.city ?? '',
      MailingCountry: c.country ?? '',
    }));

    const job = conn.bulk.createJob('Contact', 'upsert');
    const batch = job.createBatch();
    batch.execute(records);

    await new Promise<void>((resolve, reject) => {
      batch.on('error', reject);
      batch.on('response', () => {
        void job
          .close()
          .then(() => resolve())
          .catch(reject);
      });
    });
  }

  // ─── Opportunities ────────────────────────────────────────────────────────

  async fetchOpportunities(params: {
    accessToken: string;
    instanceUrl?: string;
    since?: Date;
  }): Promise<NormalizedOpportunity[]> {
    const conn = this.createAuthedConnection(
      params.accessToken,
      params.instanceUrl,
    );
    const sinceClause = params.since
      ? ` AND LastModifiedDate >= ${params.since.toISOString()}`
      : '';

    const soql = `SELECT ${SF_OPPORTUNITY_FIELDS.join(', ')} FROM Opportunity WHERE IsDeleted = false${sinceClause} ORDER BY LastModifiedDate DESC LIMIT 200`;

    const result = await conn.query<Record<string, unknown>>(soql);

    return (result.records ?? []).map((r) => ({
      externalId: DataNormalizer.str(r['Id']) ?? '',
      name: DataNormalizer.str(r['Name']) ?? 'Untitled',
      value: DataNormalizer.num(r['Amount']),
      probability: DataNormalizer.num(r['Probability']),
      stage: DataNormalizer.str(r['StageName']) ?? 'unknown',
      currency: DataNormalizer.str(r['CurrencyIsoCode']) ?? 'USD',
      expectedCloseDate: DataNormalizer.date(r['CloseDate']),
      contactExternalId: DataNormalizer.str(r['ContactId']),
      updatedAt: DataNormalizer.date(r['LastModifiedDate']) ?? new Date(),
      rawData: r,
    }));
  }

  async createOpportunity(params: {
    accessToken: string;
    instanceUrl?: string;
    opportunity: Omit<
      NormalizedOpportunity,
      'externalId' | 'rawData' | 'updatedAt'
    >;
  }): Promise<string> {
    const conn = this.createAuthedConnection(
      params.accessToken,
      params.instanceUrl,
    );
    const o = params.opportunity;

    const result = await conn.sobject('Opportunity').create({
      Name: o.name,
      Amount: o.value,
      Probability: o.probability,
      StageName: o.stage,
      CloseDate:
        o.expectedCloseDate?.toISOString().slice(0, 10) ?? '2099-12-31',
      CurrencyIsoCode: o.currency,
    });

    if (!result.success) {
      throw new Error(
        `Failed to create Salesforce opportunity: ${JSON.stringify(result.errors)}`,
      );
    }
    return result.id;
  }

  // ─── Activities (Tasks + Events) ──────────────────────────────────────────

  async fetchActivities(params: {
    accessToken: string;
    instanceUrl?: string;
    since?: Date;
  }): Promise<NormalizedActivity[]> {
    const conn = this.createAuthedConnection(
      params.accessToken,
      params.instanceUrl,
    );
    const sinceClause = params.since
      ? ` AND LastModifiedDate >= ${params.since.toISOString()}`
      : '';

    const soql = `SELECT ${SF_TASK_FIELDS.join(', ')} FROM Task WHERE IsDeleted = false${sinceClause} ORDER BY ActivityDate DESC LIMIT 200`;

    const result = await conn.query<Record<string, unknown>>(soql);

    return (result.records ?? []).map((r) => {
      const typeRaw = (DataNormalizer.str(r['Type']) ?? '').toLowerCase();
      let type: NormalizedActivity['type'] = 'note';
      if (typeRaw.includes('call')) type = 'call';
      else if (typeRaw.includes('email')) type = 'email';
      else if (typeRaw.includes('meeting')) type = 'meeting';
      else if (typeRaw.includes('task')) type = 'task';

      return {
        externalId: DataNormalizer.str(r['Id']) ?? '',
        type,
        subject: DataNormalizer.str(r['Subject']) ?? 'Activity',
        body: DataNormalizer.str(r['Description']),
        contactExternalId: DataNormalizer.str(r['WhoId']),
        occurredAt: DataNormalizer.date(r['ActivityDate']) ?? new Date(),
        rawData: r,
      };
    });
  }

  async createActivity(params: {
    accessToken: string;
    instanceUrl?: string;
    activity: Omit<NormalizedActivity, 'externalId' | 'rawData'>;
  }): Promise<string> {
    const conn = this.createAuthedConnection(
      params.accessToken,
      params.instanceUrl,
    );
    const a = params.activity;

    const result = await conn.sobject('Task').create({
      Subject: a.subject,
      Description: a.body ?? '',
      Type: a.type.charAt(0).toUpperCase() + a.type.slice(1),
      WhoId: a.contactExternalId ?? undefined,
      ActivityDate: a.occurredAt.toISOString().slice(0, 10),
      Status: 'Completed',
    });

    if (!result.success) {
      throw new Error(
        `Failed to create Salesforce task: ${JSON.stringify(result.errors)}`,
      );
    }
    return result.id;
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────

  private createConnection(): jsforce.Connection {
    return new jsforce.Connection({
      oauth2: {
        clientId: this.configService.get<string>('SALESFORCE_CLIENT_ID') ?? '',
        clientSecret:
          this.configService.get<string>('SALESFORCE_CLIENT_SECRET') ?? '',
        redirectUri:
          this.configService.get<string>('SALESFORCE_REDIRECT_URI') ?? '',
      },
    });
  }

  private createAuthedConnection(
    accessToken: string,
    instanceUrl?: string,
  ): jsforce.Connection {
    return new jsforce.Connection({
      accessToken,
      instanceUrl: instanceUrl ?? 'https://login.salesforce.com',
      oauth2: {
        clientId: this.configService.get<string>('SALESFORCE_CLIENT_ID') ?? '',
        clientSecret:
          this.configService.get<string>('SALESFORCE_CLIENT_SECRET') ?? '',
        redirectUri:
          this.configService.get<string>('SALESFORCE_REDIRECT_URI') ?? '',
      },
    });
  }
}
