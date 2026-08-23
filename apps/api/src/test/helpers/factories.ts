/**
 * Test entity factories — create typed test objects without DB access.
 * All fields have sensible defaults; override selectively per test.
 */
import { UserRole, UserStatus } from '../../modules/users/entities/user.entity';
import { TenantStatus } from '../../modules/tenants/entities/tenant.entity';
import {
  ProspectStatus,
  ProspectSource,
} from '../../modules/prospects/entities/prospect.entity';
import {
  CrmConnectionStatus,
  CrmProvider,
} from '../../modules/crm-sync/entities/crm-connection.entity';
import {
  SyncStatus,
  SyncDirection,
  SyncEntityType,
} from '../../modules/crm-sync/entities/sync-log.entity';

// ─── User factory ─────────────────────────────────────────────────────────────

export function makeUser(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: 'user-uuid-1',
    tenantId: 'tenant-uuid-1',
    email: 'admin@acme.com',
    passwordHash:
      '$2b$12$KIXi5q5AUh8gY6z0kLNE0u5lqIQkxFxaVJhzCVH6ZRiYxlJ/R4aEe', // "password123"
    firstName: 'Alice',
    lastName: 'Smith',
    role: UserRole.COMPANY_ADMIN,
    status: UserStatus.ACTIVE,
    mfaEnabled: false,
    mfaSecret: null,
    failedLoginAttempts: 0,
    accountLockedUntil: null,
    lastLoginAt: null,
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-01'),
    deletedAt: null,
    ...overrides,
  };
}

// ─── Tenant factory ───────────────────────────────────────────────────────────

export function makeTenant(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: 'tenant-uuid-1',
    name: 'Acme Corp',
    slug: 'acme-corp',
    status: TenantStatus.ACTIVE,
    settings: {},
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-01'),
    deletedAt: null,
    ...overrides,
  };
}

// ─── RefreshToken factory ─────────────────────────────────────────────────────

export function makeRefreshToken(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: 'rt-uuid-1',
    userId: 'user-uuid-1',
    tenantId: 'tenant-uuid-1',
    tokenHash: 'a'.repeat(64),
    isRevoked: false,
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days from now
    ipAddress: '127.0.0.1',
    userAgent: 'jest-test',
    createdAt: new Date('2024-01-01'),
    user: makeUser(),
    ...overrides,
  };
}

// ─── Prospect factory ─────────────────────────────────────────────────────────

export function makeProspect(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: 'prospect-uuid-1',
    tenantId: 'tenant-uuid-1',
    name: 'Bob Johnson',
    email: 'bob@example.com',
    phone: '+1234567890',
    company: 'Example Ltd',
    title: 'CEO',
    country: 'United States',
    language: 'en',
    status: ProspectStatus.NEW,
    source: ProspectSource.MANUAL,
    aiScore: null,
    assignedToId: null,
    lastContactedAt: null,
    metadata: {},
    notes: [],
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-01'),
    deletedAt: null,
    ...overrides,
  };
}

// ─── CRM Connection factory ───────────────────────────────────────────────────

export function makeCrmConnection(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: 'conn-uuid-1',
    tenantId: 'tenant-uuid-1',
    provider: CrmProvider.HUBSPOT,
    status: CrmConnectionStatus.ACTIVE,
    connectedById: 'user-uuid-1',
    externalAccountId: 'hs-account-123',
    instanceUrl: null,
    scopes: ['crm.objects.contacts.read', 'crm.objects.contacts.write'],
    accessTokenEncrypted: 'encrypted-access-token',
    refreshTokenEncrypted: 'encrypted-refresh-token',
    tokenExpiresAt: new Date(Date.now() + 60 * 60 * 1000), // 1 hour from now
    syncEnabled: true,
    syncIntervalMinutes: 15,
    lastSyncAt: null,
    errorMessage: null,
    fieldMappings: [],
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-01'),
    deletedAt: null,
    ...overrides,
  };
}

// ─── SyncLog factory ──────────────────────────────────────────────────────────

export function makeSyncLog(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: 'synclog-uuid-1',
    tenantId: 'tenant-uuid-1',
    connectionId: 'conn-uuid-1',
    entityType: SyncEntityType.CONTACT,
    direction: SyncDirection.INBOUND,
    status: SyncStatus.COMPLETED,
    recordsProcessed: 10,
    recordsFailed: 0,
    errorDetails: null,
    startedAt: new Date('2024-01-01T00:00:00Z'),
    completedAt: new Date('2024-01-01T00:00:05Z'),
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-01'),
    ...overrides,
  };
}

// ─── Auth tokens factory ──────────────────────────────────────────────────────

export function makeAuthTokens() {
  return {
    accessToken: 'mock-access-token',
    refreshToken: 'mock-refresh-token',
    expiresIn: 900,
  };
}
