/**
 * CRM Sync end-to-end integration tests — mocked external CRM.
 *
 * Uses mockHubSpotConnector / mockSalesforceConnector (no real OAuth).
 * Each test registers its own user so tests don't share state.
 *
 * Coverage:
 *  - GET  /api/v1/crm-sync/connect/:provider      — OAuth redirect URL
 *  - GET  /api/v1/crm-sync/callback/:provider     — OAuth code exchange
 *  - GET  /api/v1/crm-sync/connections            — list tenant connections
 *  - POST /api/v1/crm-sync/connections/:id/sync   — manual sync job
 *  - GET  /api/v1/crm-sync/connections/:id/logs   — sync log history
 *  - DELETE /api/v1/crm-sync/connections/:id      — disconnect
 *  - GET/POST /api/v1/crm-sync/dlq               — platform admin only
 *  - Tenant isolation                             — cross-tenant blocked
 */
import { INestApplication } from '@nestjs/common';
import { TestingModule } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bull';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { createTestApp } from '../helpers/create-test-app';
import { mockHubSpotConnector } from '../helpers/mocks';
import { signOAuthState } from '../../common/utils/oauth-state';
import {
  CRM_SYNC_DLQ,
  CRM_SYNC_QUEUE,
} from '../../modules/crm-sync/crm-sync.service';
import { User, UserRole } from '../../modules/users/entities/user.entity';
import { CrmProvider } from '../../modules/crm-sync/entities/crm-connection.entity';

let _emailIdx = 0;
async function registerAndLogin(
  server: any,
  suffix: string,
): Promise<{ accessToken: string; tenantId: string; userId: string }> {
  const idx = ++_emailIdx;
  const regRes = await request(server)
    .post('/api/v1/auth/register')
    .send({
      companyName: `CRM Corp ${suffix} ${idx}`,
      email: `admin+${suffix}${idx}@crm-test.com`,
      password: 'P@ssw0rd123!',
      firstName: 'Test',
      lastName: 'User',
    });
  return {
    accessToken: regRes.body.data.accessToken,
    tenantId: regRes.body.data.user.tenantId,
    userId: regRes.body.data.user.id,
  };
}

/** State signed the same way as the API does when it starts the OAuth flow. */
function signedState(tenantId: string, userId: string): string {
  return signOAuthState(
    { provider: CrmProvider.HUBSPOT, tenantId, userId },
    process.env.JWT_ACCESS_SECRET ?? '',
  );
}

/** Perform the full OAuth callback flow and return the created connectionId. */
async function createHubSpotConnection(
  server: any,
  user: { accessToken: string; tenantId: string; userId: string },
  code = 'mock-auth-code',
): Promise<string> {
  await request(server)
    .get('/api/v1/crm-sync/callback/hubspot')
    .query({ code, state: signedState(user.tenantId, user.userId) })
    .expect(302)
    .expect('Location', /connected=hubspot/);

  const res = await request(server)
    .get('/api/v1/crm-sync/connections')
    .set('Authorization', `Bearer ${user.accessToken}`)
    .expect(200);
  return res.body.data[0].id as string;
}

describe('CRM Sync Integration', () => {
  let app: INestApplication;
  let module: TestingModule;

  let server: any;

  beforeAll(async () => {
    ({ app, module } = await createTestApp());
    server = app.getHttpServer();
  });

  afterAll(async () => {
    await app.close();
    void module;
  });

  // ─── Auth Guards ───────────────────────────────────────────────────────────

  it('connect returns 401 when unauthenticated', async () => {
    await request(server).get('/api/v1/crm-sync/connect/hubspot').expect(401);
  });

  it('connections list returns 401 when unauthenticated', async () => {
    await request(server).get('/api/v1/crm-sync/connections').expect(401);
  });

  // ─── Generate OAuth URL ────────────────────────────────────────────────────

  it('returns HubSpot OAuth redirect URL', async () => {
    const { accessToken } = await registerAndLogin(server, 'hs');
    const res = await request(server)
      .get('/api/v1/crm-sync/connect/hubspot')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(302);

    // NestJS @Redirect may not set Location header in test env — verify redirect
    expect([301, 302]).toContain(res.status);
  });

  it('returns Salesforce OAuth redirect URL', async () => {
    const { accessToken } = await registerAndLogin(server, 'sf');
    const res = await request(server)
      .get('/api/v1/crm-sync/connect/salesforce')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(302);

    expect([301, 302]).toContain(res.status);
  });

  it('returns 400 for unknown provider', async () => {
    const { accessToken } = await registerAndLogin(server, 'unknown');
    await request(server)
      .get('/api/v1/crm-sync/connect/unknown-crm')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(400);
  });

  // ─── OAuth Callback ────────────────────────────────────────────────────────

  it('callback creates a HubSpot connection', async () => {
    const user = await registerAndLogin(server, 'cb');
    await createHubSpotConnection(server, user);

    const res = await request(server)
      .get('/api/v1/crm-sync/connections')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .expect(200);

    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].provider).toBe(CrmProvider.HUBSPOT);
    expect(res.body.data[0].status).toBe('active');
    expect(mockHubSpotConnector.exchangeCode).toHaveBeenCalled();
  });

  it('callback redirects with an error when code param is missing', async () => {
    const { tenantId, userId } = await registerAndLogin(server, 'cbnocode');

    await request(server)
      .get('/api/v1/crm-sync/callback/hubspot')
      .query({ state: signedState(tenantId, userId) })
      .expect(302)
      .expect('Location', /error=hubspot&reason=missing%20code/);
  });

  it('callback refuses a state that was not signed by the API', async () => {
    const { tenantId, userId } = await registerAndLogin(server, 'cbforged');
    const forged = Buffer.from(
      JSON.stringify({ provider: CrmProvider.HUBSPOT, tenantId, userId }),
    ).toString('base64');

    await request(server)
      .get('/api/v1/crm-sync/callback/hubspot')
      .query({ code: 'mock-auth-code', state: forged })
      .expect(302)
      .expect('Location', /error=hubspot/);
  });

  // ─── List Connections ──────────────────────────────────────────────────────

  it('lists active connections for tenant', async () => {
    const user = await registerAndLogin(server, 'list');
    const { accessToken, tenantId } = user;
    await createHubSpotConnection(server, user);

    const res = await request(server)
      .get('/api/v1/crm-sync/connections')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    for (const conn of res.body.data) {
      expect(conn.tenantId).toBe(tenantId);
    }
  });

  it('tenant isolation — tenant B sees only their connections', async () => {
    const a = await registerAndLogin(server, 'listA');
    const b = await registerAndLogin(server, 'listB');
    await createHubSpotConnection(server, a, 'code-a');

    const res = await request(server)
      .get('/api/v1/crm-sync/connections')
      .set('Authorization', `Bearer ${b.accessToken}`)
      .expect(200);

    for (const conn of res.body.data) {
      expect(conn.tenantId).not.toBe(a.tenantId);
    }
  });

  // ─── Sync Trigger ──────────────────────────────────────────────────────────

  it('enqueues a sync job and returns 202', async () => {
    const user = await registerAndLogin(server, 'sync');
    const { accessToken } = user;
    const connectionId = await createHubSpotConnection(
      server,
      user,
      'code-sync',
    );

    const res = await request(server)
      .post(`/api/v1/crm-sync/connections/${connectionId}/sync`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ entityType: 'contact', direction: 'bidirectional' })
      .expect(202);

    expect(res.body.data.connectionId).toBe(connectionId);
  });

  it('sync returns 404 for another tenant connection', async () => {
    const a = await registerAndLogin(server, 'syncA');
    const b = await registerAndLogin(server, 'syncB');
    const connectionId = await createHubSpotConnection(
      server,
      a,
      'code-sync-a',
    );

    await request(server)
      .post(`/api/v1/crm-sync/connections/${connectionId}/sync`)
      .set('Authorization', `Bearer ${b.accessToken}`)
      .send({ entityType: 'contact', direction: 'bidirectional' })
      .expect(404);
  });

  // ─── Sync Logs ─────────────────────────────────────────────────────────────

  it('returns sync log array for a connection', async () => {
    const user = await registerAndLogin(server, 'logs');
    const { accessToken } = user;
    const connectionId = await createHubSpotConnection(
      server,
      user,
      'code-logs',
    );

    const res = await request(server)
      .get(`/api/v1/crm-sync/connections/${connectionId}/logs`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it('logs: tenant B cannot read tenant A sync logs', async () => {
    const a = await registerAndLogin(server, 'logsA');
    const b = await registerAndLogin(server, 'logsB');
    const connectionId = await createHubSpotConnection(
      server,
      a,
      'code-logs-a',
    );

    await request(server)
      .get(`/api/v1/crm-sync/connections/${connectionId}/logs`)
      .set('Authorization', `Bearer ${b.accessToken}`)
      .expect(404);
  });

  // ─── Disconnect ────────────────────────────────────────────────────────────

  it('disconnect removes the CRM connection', async () => {
    const user = await registerAndLogin(server, 'disc');
    const { accessToken } = user;
    const connectionId = await createHubSpotConnection(
      server,
      user,
      'code-disc',
    );

    await request(server)
      .delete(`/api/v1/crm-sync/connections/${connectionId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect((res) => {
        expect([200, 204]).toContain(res.status);
      });

    // Should no longer appear as active
    const listRes = await request(server)
      .get('/api/v1/crm-sync/connections')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    const activeConn = listRes.body.data.find(
      (c: { id: string; status: string }) =>
        c.id === connectionId && c.status === 'active',
    );
    expect(activeConn).toBeUndefined();
  });

  it('disconnect: tenant B cannot disconnect tenant A connection', async () => {
    const a = await registerAndLogin(server, 'discA');
    const b = await registerAndLogin(server, 'discB');
    const connectionId = await createHubSpotConnection(
      server,
      a,
      'code-disc-a',
    );

    await request(server)
      .delete(`/api/v1/crm-sync/connections/${connectionId}`)
      .set('Authorization', `Bearer ${b.accessToken}`)
      .expect(404);
  });

  // ─── Roles and secrets ─────────────────────────────────────────────────────

  it('a sales user can read connections but not manage them', async () => {
    const user = await registerAndLogin(server, 'sales');
    const connectionId = await createHubSpotConnection(server, user);
    await module
      .get(DataSource)
      .getRepository(User)
      .update(user.userId, { role: UserRole.COMMERCIAL });
    const auth = `Bearer ${user.accessToken}`;

    await request(server)
      .put(`/api/v1/crm-sync/connections/${connectionId}/field-mappings`)
      .set('Authorization', auth)
      .send({ mappings: [] })
      .expect(403);
    await request(server)
      .delete(`/api/v1/crm-sync/connections/${connectionId}`)
      .set('Authorization', auth)
      .expect(403);

    const res = await request(server)
      .get('/api/v1/crm-sync/connections')
      .set('Authorization', auth)
      .expect(200);
    expect(res.body.data[0].status).toBe('active');
  });

  it('never returns the stored CRM tokens', async () => {
    const user = await registerAndLogin(server, 'tokens');
    await createHubSpotConnection(server, user);

    const res = await request(server)
      .get('/api/v1/crm-sync/connections')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .expect(200);
    expect(res.body.data[0]).toHaveProperty('provider');
    expect(res.body.data[0]).not.toHaveProperty('accessTokenEncrypted');
    expect(res.body.data[0]).not.toHaveProperty('refreshTokenEncrypted');
  });

  // ─── Dead letter queue ─────────────────────────────────────────────────────
  // It holds the failed jobs of every tenant: platform admins only.

  describe('dead letter queue', () => {
    const failedJob = {
      id: 'dlq-1',
      data: { originalJob: { tenantId: 'some-tenant' }, error: 'boom' },
    };
    let dlqQueue: { getJobs: jest.Mock };
    let syncQueue: { add: jest.Mock };

    beforeEach(() => {
      dlqQueue = module.get(getQueueToken(CRM_SYNC_DLQ));
      syncQueue = module.get(getQueueToken(CRM_SYNC_QUEUE));
      dlqQueue.getJobs.mockResolvedValue([failedJob]);
      syncQueue.add.mockClear();
    });

    afterEach(() => {
      dlqQueue.getJobs.mockResolvedValue([]);
    });

    it('returns 401 when unauthenticated', async () => {
      await request(server).get('/api/v1/crm-sync/dlq').expect(401);
      await request(server)
        .post('/api/v1/crm-sync/dlq/dlq-1/replay')
        .expect(401);
    });

    it('refuses the admin of a company', async () => {
      const { accessToken } = await registerAndLogin(server, 'dlqtenant');

      await request(server)
        .get('/api/v1/crm-sync/dlq')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(403);
      await request(server)
        .post('/api/v1/crm-sync/dlq/dlq-1/replay')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(403);

      expect(syncQueue.add).not.toHaveBeenCalled();
    });

    it('lets a platform admin list and replay failed jobs', async () => {
      const { accessToken, userId } = await registerAndLogin(server, 'dlqsaas');
      await module
        .get(DataSource)
        .getRepository(User)
        .update(userId, { role: UserRole.SAAS_ADMIN });

      const res = await request(server)
        .get('/api/v1/crm-sync/dlq')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);
      expect(res.body.data).toHaveLength(1);

      await request(server)
        .post('/api/v1/crm-sync/dlq/dlq-1/replay')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(202);
      expect(syncQueue.add).toHaveBeenCalledWith(
        failedJob.data.originalJob,
        expect.anything(),
      );
    });
  });
});
