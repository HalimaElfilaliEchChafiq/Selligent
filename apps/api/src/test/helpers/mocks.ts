/**
 * Mock providers for external services.
 * Use these in Test.createTestingModule() to avoid real API calls.
 */

// ─── OpenAI mock ──────────────────────────────────────────────────────────────

export const mockOpenAiProvider = {
  chat: {
    completions: {
      create: jest.fn().mockResolvedValue({
        id: 'chatcmpl-test',
        choices: [
          {
            message: { role: 'assistant', content: 'Mocked AI response' },
            finish_reason: 'stop',
          },
        ],
        usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 },
      }),
    },
  },
  embeddings: {
    create: jest.fn().mockResolvedValue({
      data: [{ embedding: new Array(1536).fill(0.1) }],
      usage: { prompt_tokens: 5, total_tokens: 5 },
    }),
  },
};

// ─── Stripe mock ──────────────────────────────────────────────────────────────

export const mockStripeProvider = {
  customers: {
    create: jest.fn().mockResolvedValue({ id: 'cus_test123' }),
    retrieve: jest
      .fn()
      .mockResolvedValue({ id: 'cus_test123', email: 'test@example.com' }),
  },
  subscriptions: {
    create: jest
      .fn()
      .mockResolvedValue({ id: 'sub_test123', status: 'active' }),
    retrieve: jest
      .fn()
      .mockResolvedValue({ id: 'sub_test123', status: 'active' }),
    update: jest
      .fn()
      .mockResolvedValue({ id: 'sub_test123', status: 'active' }),
    cancel: jest
      .fn()
      .mockResolvedValue({ id: 'sub_test123', status: 'canceled' }),
  },
  paymentMethods: {
    attach: jest.fn().mockResolvedValue({ id: 'pm_test123' }),
    list: jest.fn().mockResolvedValue({ data: [] }),
  },
  webhooks: {
    constructEvent: jest.fn(),
  },
};

// ─── HubSpot connector mock ───────────────────────────────────────────────────

export const mockHubSpotConnector = {
  generateAuthUrl: jest
    .fn()
    .mockReturnValue('https://hubspot.com/oauth/authorize?state=abc'),
  exchangeCode: jest.fn().mockResolvedValue({
    accessToken: 'hs-access-token',
    refreshToken: 'hs-refresh-token',
    expiresAt: new Date(Date.now() + 3600 * 1000),
    externalAccountId: 'hs-account-123',
    instanceUrl: null,
    scopes: ['crm.objects.contacts.read'],
  }),
  refreshAccessToken: jest.fn().mockResolvedValue({
    accessToken: 'hs-new-access-token',
    refreshToken: 'hs-new-refresh-token',
    expiresAt: new Date(Date.now() + 3600 * 1000),
  }),
  fetchContacts: jest.fn().mockResolvedValue([]),
  pushContact: jest.fn().mockResolvedValue({ id: 'hs-contact-1' }),
  fetchOpportunities: jest.fn().mockResolvedValue([]),
  pushOpportunity: jest.fn().mockResolvedValue({ id: 'hs-deal-1' }),
};

// ─── Salesforce connector mock ────────────────────────────────────────────────

export const mockSalesforceConnector = {
  generateAuthUrl: jest
    .fn()
    .mockReturnValue('https://login.salesforce.com/oauth/authorize?state=abc'),
  exchangeCode: jest.fn().mockResolvedValue({
    accessToken: 'sf-access-token',
    refreshToken: 'sf-refresh-token',
    expiresAt: new Date(Date.now() + 3600 * 1000),
    externalAccountId: 'sf-account-123',
    instanceUrl: 'https://myorg.salesforce.com',
    scopes: ['api', 'refresh_token'],
  }),
  refreshAccessToken: jest.fn().mockResolvedValue({
    accessToken: 'sf-new-access-token',
    expiresAt: new Date(Date.now() + 3600 * 1000),
  }),
  fetchContacts: jest.fn().mockResolvedValue([]),
  pushContact: jest.fn().mockResolvedValue({ id: 'sf-contact-1' }),
  fetchOpportunities: jest.fn().mockResolvedValue([]),
  pushOpportunity: jest.fn().mockResolvedValue({ id: 'sf-opp-1' }),
};

// ─── S3 mock ──────────────────────────────────────────────────────────────────

export const mockS3Client = {
  send: jest.fn().mockResolvedValue({ ETag: '"abc123"' }),
  getSignedUrl: jest
    .fn()
    .mockResolvedValue('https://s3.example.com/signed-url'),
};

// ─── BullMQ Queue mock ────────────────────────────────────────────────────────

export function makeMockQueue() {
  return {
    add: jest.fn().mockResolvedValue({ id: 'job-1' }),
    getJob: jest.fn().mockResolvedValue(null),
    getJobs: jest.fn().mockResolvedValue([]),
    pause: jest.fn().mockResolvedValue(undefined),
    resume: jest.fn().mockResolvedValue(undefined),
    count: jest.fn().mockResolvedValue(0),
  };
}

// ─── EventBus mock ────────────────────────────────────────────────────────────

export const mockEventBus = {
  emit: jest.fn(),
  on: jest.fn(),
  off: jest.fn(),
};

// ─── ConfigService mock ───────────────────────────────────────────────────────

export function makeMockConfigService(overrides: Record<string, unknown> = {}) {
  const defaults: Record<string, unknown> = {
    'jwt.accessSecret': 'test-access-secret',
    'jwt.refreshSecret': 'test-refresh-secret',
    'jwt.refreshExpiration': '7d',
    CRM_ENCRYPTION_KEY: 'a'.repeat(64),
    OPENAI_API_KEY: 'sk-test',
    STRIPE_SECRET_KEY: 'sk_test_stripe',
    ...overrides,
  };
  return {
    get: jest.fn((key: string) => defaults[key]),
    getOrThrow: jest.fn((key: string) => {
      if (defaults[key] === undefined)
        throw new Error(`Missing config: ${key}`);
      return defaults[key];
    }),
  };
}
