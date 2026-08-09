/**
 * CrmConnector — common interface all CRM provider connectors must implement.
 *
 * Implements PROJECT_GUIDE Section 10.2 connector abstraction.
 *
 * Each connector handles:
 *  - OAuth flow (auth URL generation, token exchange, refresh)
 *  - Bidirectional contact/lead/opportunity/activity sync
 *  - Rate-limit aware request execution
 *  - Normalizing external data → Selligent canonical format
 */

export interface NormalizedContact {
  externalId: string;
  email: string | null;
  firstName: string;
  lastName: string;
  company: string | null;
  phone: string | null; // E.164
  title: string | null;
  website: string | null;
  city: string | null;
  country: string | null;
  updatedAt: Date; // ISO 8601 UTC — used for last-write-wins
  rawData: Record<string, unknown>;
}

export interface NormalizedOpportunity {
  externalId: string;
  name: string;
  value: number;
  probability: number; // 0-100
  stage: string;
  currency: string;
  expectedCloseDate: Date | null;
  contactExternalId: string | null;
  updatedAt: Date;
  rawData: Record<string, unknown>;
}

export interface NormalizedActivity {
  externalId: string;
  type: 'call' | 'email' | 'meeting' | 'note' | 'task';
  subject: string;
  body: string | null;
  contactExternalId: string | null;
  occurredAt: Date;
  rawData: Record<string, unknown>;
}

export interface OAuthTokens {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: Date | null;
  externalAccountId: string | null;
  instanceUrl: string | null;
  scopes: string[];
}

export interface SyncResult {
  created: number;
  updated: number;
  failed: number;
  errors: Array<{ externalId: string; message: string }>;
}

/**
 * Main connector interface. Every CRM provider implements this.
 */
export interface CrmConnector {
  readonly provider: string;

  // ── OAuth ──────────────────────────────────────────────────────────────────
  generateAuthUrl(state: string): string | Promise<string>;
  exchangeCode(code: string, state: string): Promise<OAuthTokens>;
  refreshAccessToken(refreshToken: string): Promise<OAuthTokens>;

  // ── Contacts (Prospects) ───────────────────────────────────────────────────
  fetchContacts(params: {
    accessToken: string;
    instanceUrl?: string;
    since?: Date;
    limit?: number;
    offset?: number;
  }): Promise<NormalizedContact[]>;

  createContact(params: {
    accessToken: string;
    instanceUrl?: string;
    contact: Omit<NormalizedContact, 'externalId' | 'rawData' | 'updatedAt'>;
  }): Promise<string>; // returns external ID

  updateContact(params: {
    accessToken: string;
    instanceUrl?: string;
    externalId: string;
    contact: Partial<Omit<NormalizedContact, 'externalId' | 'rawData'>>;
  }): Promise<void>;

  // ── Opportunities / Deals ──────────────────────────────────────────────────
  fetchOpportunities(params: {
    accessToken: string;
    instanceUrl?: string;
    since?: Date;
  }): Promise<NormalizedOpportunity[]>;

  createOpportunity(params: {
    accessToken: string;
    instanceUrl?: string;
    opportunity: Omit<
      NormalizedOpportunity,
      'externalId' | 'rawData' | 'updatedAt'
    >;
  }): Promise<string>;

  // ── Activities ─────────────────────────────────────────────────────────────
  fetchActivities(params: {
    accessToken: string;
    instanceUrl?: string;
    since?: Date;
  }): Promise<NormalizedActivity[]>;

  createActivity(params: {
    accessToken: string;
    instanceUrl?: string;
    activity: Omit<NormalizedActivity, 'externalId' | 'rawData'>;
  }): Promise<string>;
}
