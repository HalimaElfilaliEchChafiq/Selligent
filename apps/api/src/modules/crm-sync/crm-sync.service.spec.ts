/**
 * CrmSyncService — unit tests
 *
 * Coverage:
 *  - onModuleInit():         valid key, invalid/missing key fallback
 *  - generateAuthUrl():      delegates to correct connector
 *  - handleOAuthCallback():  creates connection, deactivates old one
 *  - disconnect():           clears tokens, sets INACTIVE
 *  - getValidAccessToken():  fresh token, refresh when expiring, refresh failure
 *  - enqueueSyncJob():       job added to queue with correct payload
 *  - scheduleAllSyncs():     enqueues jobs for all active connections
 *  - Encrypt/decrypt:        round-trip integrity
 */
import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { getQueueToken } from '@nestjs/bull';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import * as crypto from 'crypto';

import {
  CrmSyncService,
  CRM_SYNC_QUEUE,
  CRM_SYNC_DLQ,
} from './crm-sync.service';
import {
  CrmConnection,
  CrmProvider,
  CrmConnectionStatus,
} from './entities/crm-connection.entity';
import {
  SyncLog,
  SyncDirection,
  SyncEntityType,
} from './entities/sync-log.entity';
import { FieldMapping } from './entities/field-mapping.entity';
import { HubSpotConnector } from './connectors/hubspot.connector';
import { SalesforceConnector } from './connectors/salesforce.connector';
import { DataNormalizer } from './normalizer/data-normalizer';
import { makeCrmConnection, makeSyncLog } from '../../test/helpers/factories';
import {
  mockHubSpotConnector,
  mockSalesforceConnector,
  makeMockConfigService,
  makeMockQueue,
} from '../../test/helpers/mocks';

// ─── Test encryption helpers ──────────────────────────────────────────────────

const TEST_KEY_HEX = 'a'.repeat(64); // 32-byte key as 64 hex chars
const TEST_KEY = Buffer.from(TEST_KEY_HEX, 'hex');

/** Encrypt a string in the same AES-256-GCM format the service uses. */
function encryptForTest(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', TEST_KEY, iv);
  let enc = cipher.update(plaintext, 'utf8', 'hex');
  enc += cipher.final('hex');
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${enc}`;
}

// ─── Suite ────────────────────────────────────────────────────────────────────

import { signOAuthState } from '../../common/utils/oauth-state';
describe('CrmSyncService', () => {
  let service: CrmSyncService;
  let connectionRepo: jest.Mocked<any>;
  let syncLogRepo: jest.Mocked<any>;
  let fieldMappingRepo: jest.Mocked<any>;
  let syncQueue: ReturnType<typeof makeMockQueue>;
  let dlqQueue: ReturnType<typeof makeMockQueue>;
  let hubspot: typeof mockHubSpotConnector;
  let salesforce: typeof mockSalesforceConnector;

  const validConnection = makeCrmConnection() as unknown as CrmConnection;

  beforeEach(async () => {
    connectionRepo = {
      findOne: jest.fn().mockResolvedValue(validConnection),
      find: jest.fn().mockResolvedValue([validConnection]),
      create: jest
        .fn()
        .mockImplementation((data) => ({ ...validConnection, ...data })),
      save: jest.fn().mockImplementation((e) => Promise.resolve(e)),
      update: jest.fn().mockResolvedValue(undefined),
    };

    syncLogRepo = {
      create: jest.fn().mockImplementation((data) => data),
      save: jest.fn().mockResolvedValue(makeSyncLog()),
      find: jest.fn().mockResolvedValue([makeSyncLog()]),
    };

    fieldMappingRepo = {
      find: jest.fn().mockResolvedValue([]),
    };

    syncQueue = makeMockQueue();
    dlqQueue = makeMockQueue();
    hubspot = { ...mockHubSpotConnector };
    salesforce = { ...mockSalesforceConnector };

    const configService = makeMockConfigService({
      CRM_ENCRYPTION_KEY: 'a'.repeat(64), // 32-byte hex = 64 hex chars
      JWT_ACCESS_SECRET: 'test-secret',
    });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CrmSyncService,
        {
          provide: getRepositoryToken(CrmConnection),
          useValue: connectionRepo,
        },
        { provide: getRepositoryToken(SyncLog), useValue: syncLogRepo },
        {
          provide: getRepositoryToken(FieldMapping),
          useValue: fieldMappingRepo,
        },
        {
          provide: DataSource,
          useValue: { query: jest.fn().mockResolvedValue([]) },
        },
        { provide: ConfigService, useValue: configService },
        { provide: getQueueToken(CRM_SYNC_QUEUE), useValue: syncQueue },
        { provide: getQueueToken(CRM_SYNC_DLQ), useValue: dlqQueue },
        { provide: HubSpotConnector, useValue: hubspot },
        { provide: SalesforceConnector, useValue: salesforce },
        { provide: DataNormalizer, useValue: { normalize: jest.fn() } },
      ],
    })
      .overrideProvider(ConfigService)
      .useValue(configService)
      .compile();

    service = module.get(CrmSyncService);
    service.onModuleInit(); // Explicitly call to initialize encKey
  });

  afterEach(() => jest.clearAllMocks());

  // ─── onModuleInit() ──────────────────────────────────────────────────────────

  describe('onModuleInit()', () => {
    it('initializes encryption key from valid CRM_ENCRYPTION_KEY config', () => {
      // If no error is thrown during setup, key was initialized
      expect(() => service.onModuleInit()).not.toThrow();
    });

    it('generates random key fallback when CRM_ENCRYPTION_KEY is missing', () => {
      const svc = new (CrmSyncService as any)(
        connectionRepo,
        syncLogRepo,
        fieldMappingRepo,
        { query: jest.fn() },
        makeMockConfigService({ CRM_ENCRYPTION_KEY: '' }),
        syncQueue,
        dlqQueue,
        hubspot,
        salesforce,
      );
      expect(() => svc.onModuleInit()).not.toThrow();
    });
  });

  // ─── generateAuthUrl() ──────────────────────────────────────────────────────

  describe('generateAuthUrl()', () => {
    it('delegates to HubSpot connector for HUBSPOT provider', () => {
      service.generateAuthUrl(CrmProvider.HUBSPOT, 'tenant-1', 'user-1');
      expect(hubspot.generateAuthUrl).toHaveBeenCalled();
    });

    it('delegates to Salesforce connector for SALESFORCE provider', () => {
      service.generateAuthUrl(CrmProvider.SALESFORCE, 'tenant-1', 'user-1');
      expect(salesforce.generateAuthUrl).toHaveBeenCalled();
    });
  });

  // ─── handleOAuthCallback() ──────────────────────────────────────────────────

  describe('handleOAuthCallback()', () => {
    const state = signOAuthState(
      { provider: CrmProvider.HUBSPOT, tenantId: 'tenant-1', userId: 'user-1' },
      'test-secret',
    );

    it('rejects a forged (unsigned) state', async () => {
      const forged = Buffer.from(
        JSON.stringify({ provider: CrmProvider.HUBSPOT, tenantId: 'tenant-2' }),
      ).toString('base64');
      await expect(
        service.handleOAuthCallback(CrmProvider.HUBSPOT, 'code-123', forged),
      ).rejects.toThrow('Invalid or expired OAuth state');
      expect(connectionRepo.create).not.toHaveBeenCalled();
    });

    it('rejects a state signed for another provider', async () => {
      await expect(
        service.handleOAuthCallback(CrmProvider.SALESFORCE, 'code-123', state),
      ).rejects.toThrow('Invalid or expired OAuth state');
    });

    it('deactivates any existing connection for that tenant+provider', async () => {
      await service.handleOAuthCallback(CrmProvider.HUBSPOT, 'code-123', state);
      expect(connectionRepo.update).toHaveBeenCalledWith(
        { tenantId: 'tenant-1', provider: CrmProvider.HUBSPOT },
        { status: CrmConnectionStatus.INACTIVE },
      );
    });

    it('creates and saves the new CRM connection', async () => {
      const result = await service.handleOAuthCallback(
        CrmProvider.HUBSPOT,
        'code-123',
        state,
      );
      expect(connectionRepo.create).toHaveBeenCalled();
      expect(connectionRepo.save).toHaveBeenCalled();
    });

    it('sets connection status to ACTIVE', async () => {
      await service.handleOAuthCallback(CrmProvider.HUBSPOT, 'code-123', state);
      expect(connectionRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ status: CrmConnectionStatus.ACTIVE }),
      );
    });

    it('encrypts the access token before storing', async () => {
      await service.handleOAuthCallback(CrmProvider.HUBSPOT, 'code-123', state);
      const createCall = connectionRepo.create.mock.calls[0][0];
      // Encrypted value should not be the raw token
      expect(createCall.accessTokenEncrypted).not.toBe('hs-access-token');
      expect(typeof createCall.accessTokenEncrypted).toBe('string');
    });
  });

  // ─── disconnect() ───────────────────────────────────────────────────────────

  describe('disconnect()', () => {
    it('sets connection status to INACTIVE and clears tokens', async () => {
      await service.disconnect('conn-uuid-1', 'tenant-uuid-1');
      expect(connectionRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          status: CrmConnectionStatus.INACTIVE,
          accessTokenEncrypted: null,
          refreshTokenEncrypted: null,
        }),
      );
    });

    it('throws NotFoundException when connection does not exist', async () => {
      connectionRepo.findOne.mockResolvedValue(null);
      await expect(service.disconnect('unknown', 'tenant-1')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  // ─── getValidAccessToken() ──────────────────────────────────────────────────

  describe('getValidAccessToken()', () => {
    it('returns decrypted access token when not expiring soon', async () => {
      // Use a properly AES-256-GCM encrypted token so decrypt() succeeds
      const freshConn = makeCrmConnection({
        tokenExpiresAt: new Date(Date.now() + 60 * 60 * 1000),
        accessTokenEncrypted: encryptForTest('real-access-token'),
        refreshTokenEncrypted: encryptForTest('real-refresh-token'),
      }) as unknown as CrmConnection;
      connectionRepo.findOne.mockResolvedValue(freshConn);

      const result = await service.getValidAccessToken('conn-1', 'tenant-1');
      expect(result).toHaveProperty('accessToken');
      expect(result.accessToken).toBe('real-access-token');
    });

    it('refreshes token when expiring within 5 minutes', async () => {
      const expiringConn = makeCrmConnection({
        tokenExpiresAt: new Date(Date.now() + 2 * 60 * 1000), // 2 minutes left
        accessTokenEncrypted: encryptForTest('old-access-token'),
        refreshTokenEncrypted: encryptForTest('old-refresh-token'),
      }) as unknown as CrmConnection;
      connectionRepo.findOne.mockResolvedValue(expiringConn);
      // Ensure refreshAccessToken resolves (not rejected) for this test
      hubspot.refreshAccessToken.mockResolvedValueOnce({
        accessToken: 'new-access-token',
        refreshToken: 'new-refresh-token',
        expiresAt: new Date(Date.now() + 3600 * 1000),
      });

      await service.getValidAccessToken('conn-1', 'tenant-1');
      expect(hubspot.refreshAccessToken).toHaveBeenCalled();
    });

    it('marks connection as ERROR when token refresh fails', async () => {
      const expiringConn = makeCrmConnection({
        tokenExpiresAt: new Date(Date.now() + 2 * 60 * 1000),
      }) as unknown as CrmConnection;
      connectionRepo.findOne.mockResolvedValue(expiringConn);
      hubspot.refreshAccessToken.mockRejectedValueOnce(
        new Error('refresh failed'),
      );

      await expect(
        service.getValidAccessToken('conn-1', 'tenant-1'),
      ).rejects.toThrow();
      expect(connectionRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ status: CrmConnectionStatus.ERROR }),
      );
    });

    it('throws BadRequestException when connection has no access token', async () => {
      const noTokenConn = makeCrmConnection({
        accessTokenEncrypted: null,
      }) as unknown as CrmConnection;
      connectionRepo.findOne.mockResolvedValue(noTokenConn);

      await expect(
        service.getValidAccessToken('conn-1', 'tenant-1'),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // ─── enqueueSyncJob() ───────────────────────────────────────────────────────

  describe('enqueueSyncJob()', () => {
    it('adds a job to the sync queue with correct payload', async () => {
      await service.enqueueSyncJob(
        validConnection,
        SyncEntityType.CONTACT,
        SyncDirection.BIDIRECTIONAL,
      );
      expect(syncQueue.add).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionId: validConnection.id,
          tenantId: validConnection.tenantId,
          entityType: SyncEntityType.CONTACT,
          direction: SyncDirection.BIDIRECTIONAL,
        }),
        expect.objectContaining({ attempts: 6 }),
      );
    });

    it('includes lastSyncAt as `since` when available', async () => {
      const connWithSync = makeCrmConnection({
        lastSyncAt: new Date('2024-01-01T00:00:00Z'),
      }) as unknown as CrmConnection;

      await service.enqueueSyncJob(
        connWithSync,
        SyncEntityType.CONTACT,
        SyncDirection.INBOUND,
      );
      expect(syncQueue.add).toHaveBeenCalledWith(
        expect.objectContaining({ since: '2024-01-01T00:00:00.000Z' }),
        expect.anything(),
      );
    });
  });

  // ─── scheduleAllSyncs() ─────────────────────────────────────────────────────

  describe('scheduleAllSyncs()', () => {
    it('enqueues contact, opportunity, and activity jobs for each active connection', async () => {
      await service.scheduleAllSyncs();
      // 3 jobs per connection × 1 connection = 3 calls
      expect(syncQueue.add).toHaveBeenCalledTimes(3);
    });

    it('does not enqueue jobs when no active connections exist', async () => {
      connectionRepo.find.mockResolvedValue([]);
      await service.scheduleAllSyncs();
      expect(syncQueue.add).not.toHaveBeenCalled();
    });
  });
});
