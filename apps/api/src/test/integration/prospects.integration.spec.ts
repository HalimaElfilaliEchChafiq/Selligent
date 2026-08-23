/**
 * Prospects CRUD + tenant isolation integration tests.
 *
 * Coverage:
 *  - POST   /api/v1/prospects        — create, AI score, duplicate detection
 *  - GET    /api/v1/prospects        — paginated list, search, filters
 *  - GET    /api/v1/prospects/:id    — detail with timeline
 *  - PATCH  /api/v1/prospects/:id    — update fields + BANT recalculation
 *  - POST   /api/v1/prospects/:id/notes — add note
 *  - DELETE /api/v1/prospects/:id    — soft delete
 *  - TENANT ISOLATION                — tenant B cannot read tenant A's prospects
 */
import { INestApplication } from '@nestjs/common';
import { TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { createTestApp } from '../helpers/create-test-app';

// ─── Test helpers ─────────────────────────────────────────────────────────────

async function registerAndLogin(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  server: any,
  overrides: { companyName: string; email: string },
): Promise<{ accessToken: string; tenantId: string; userId: string }> {
  const regRes = await request(server)
    .post('/api/v1/auth/register')
    .send({
      ...overrides,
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

describe('Prospects Integration', () => {
  let app: INestApplication;
  let module: TestingModule;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let server: any;

  // Tenant A credentials
  let tokenA: string;
  let tenantAId: string;

  // Tenant B credentials (isolation tests)
  let tokenB: string;

  // Created prospect IDs
  let prospectId: string;
  let prospectId2: string;

  beforeAll(async () => {
    ({ app, module } = await createTestApp());
    server = app.getHttpServer();

    // Register two tenants
    ({ accessToken: tokenA, tenantId: tenantAId } = await registerAndLogin(
      server,
      {
        companyName: 'Prospect Test Corp',
        email: 'admin@prospect-test.com',
      },
    ));
    ({ accessToken: tokenB } = await registerAndLogin(server, {
      companyName: 'Other Tenant Corp',
      email: 'admin@other-tenant.com',
    }));
  });

  afterAll(async () => {
    await app.close();
  });

  // ─── Create ────────────────────────────────────────────────────────────────

  describe('POST /api/v1/prospects', () => {
    it('creates a prospect and returns 201 with AI score', async () => {
      const res = await request(server)
        .post('/api/v1/prospects')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          name: 'Bob Johnson',
          email: 'bob@example.com',
          phone: '+1234567890',
          company: 'Example Ltd',
          country: 'France',
          source: 'manual',
        })
        .expect(201);

      expect(res.body.data.prospect).toHaveProperty('id');
      expect(res.body.data.prospect.email).toBe('bob@example.com');
      expect(res.body.data.prospect.language).toBe('fr'); // Auto-detected from France
      expect(typeof res.body.data.prospect.aiScore).toBe('number');
      expect(res.body.data).toHaveProperty('duplicates');
      prospectId = res.body.data.prospect.id;
    });

    it('auto-detects language from country', async () => {
      const res = await request(server)
        .post('/api/v1/prospects')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          name: 'Maria Garcia',
          email: 'maria@example.es',
          country: 'Spain',
          source: 'manual',
        })
        .expect(201);

      expect(res.body.data.prospect.language).toBe('es');
      prospectId2 = res.body.data.prospect.id;
    });

    it('calculates higher AI score when full BANT is provided', async () => {
      const res = await request(server)
        .post('/api/v1/prospects')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          name: 'High Score Lead',
          email: 'highscore@example.com',
          source: 'manual',
          budgetConfirmed: true,
          isDecisionMaker: true,
          hasExpressedNeed: true,
          timelineWithin3Months: true,
        })
        .expect(201);

      // Full BANT = 100 base score
      expect(res.body.data.prospect.aiScore).toBeGreaterThanOrEqual(100);
    });

    it('normalizes email to lowercase', async () => {
      const res = await request(server)
        .post('/api/v1/prospects')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          name: 'Case Test',
          email: 'Case@TEST.COM',
          source: 'manual',
        })
        .expect(201);

      expect(res.body.data.prospect.email).toBe('case@test.com');
    });

    it('returns 400 when name is missing', async () => {
      await request(server)
        .post('/api/v1/prospects')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ email: 'noname@example.com', source: 'manual' })
        .expect(400);
    });

    it('returns 401 when unauthenticated', async () => {
      await request(server)
        .post('/api/v1/prospects')
        .send({ name: 'Test', source: 'manual' })
        .expect(401);
    });
  });

  // ─── List ──────────────────────────────────────────────────────────────────

  describe('GET /api/v1/prospects', () => {
    it('returns paginated list scoped to tenant', async () => {
      const res = await request(server)
        .get('/api/v1/prospects')
        .set('Authorization', `Bearer ${tokenA}`)
        .expect(200);

      expect(res.body.data.items.length).toBeGreaterThanOrEqual(1);
      expect(res.body.data).toHaveProperty('total');
      expect(res.body.data).toHaveProperty('page');
      // All items must belong to tenant A
      for (const p of res.body.data.items) {
        expect(p.tenantId).toBe(tenantAId);
      }
    });

    it('filters by email search term', async () => {
      const res = await request(server)
        .get('/api/v1/prospects?search=bob%40example')
        .set('Authorization', `Bearer ${tokenA}`)
        .expect(200);

      expect(res.body.data.items.length).toBeGreaterThanOrEqual(1);
      expect(res.body.data.items[0].email).toContain('bob@example');
    });

    it('filters by aiScoreMin', async () => {
      const res = await request(server)
        .get('/api/v1/prospects?aiScoreMin=90')
        .set('Authorization', `Bearer ${tokenA}`)
        .expect(200);

      for (const p of res.body.data.items) {
        // aiScore is returned as a NUMERIC string from Postgres — cast to Number
        expect(Number(p.aiScore)).toBeGreaterThanOrEqual(90);
      }
    });

    it('respects pageSize pagination', async () => {
      const res = await request(server)
        .get('/api/v1/prospects?page=1&pageSize=2')
        .set('Authorization', `Bearer ${tokenA}`)
        .expect(200);

      expect(res.body.data.items.length).toBeLessThanOrEqual(2);
      expect(res.body.data.pageSize).toBe(2);
    });
  });

  // ─── Get by ID ─────────────────────────────────────────────────────────────

  describe('GET /api/v1/prospects/:id', () => {
    it('returns prospect with timeline', async () => {
      const res = await request(server)
        .get(`/api/v1/prospects/${prospectId}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .expect(200);

      expect(res.body.data.prospect.id).toBe(prospectId);
      expect(res.body.data).toHaveProperty('timeline');
      expect(Array.isArray(res.body.data.timeline)).toBe(true);
    });

    it('returns 404 for unknown prospect', async () => {
      await request(server)
        .get('/api/v1/prospects/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${tokenA}`)
        .expect(404);
    });
  });

  // ─── Update ────────────────────────────────────────────────────────────────

  describe('PATCH /api/v1/prospects/:id', () => {
    it('updates prospect fields and recalculates BANT score', async () => {
      const res = await request(server)
        .patch(`/api/v1/prospects/${prospectId}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ budgetConfirmed: true, isDecisionMaker: true })
        .expect(200);

      // Score should increase with BANT flags set
      // aiScore is NUMERIC in Postgres and returned as a string — cast to Number
      expect(Number(res.body.data.aiScore)).toBeGreaterThan(0);
    });

    it('updates simple string fields', async () => {
      const res = await request(server)
        .patch(`/api/v1/prospects/${prospectId}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ name: 'Bob Johnson Updated' })
        .expect(200);

      expect(res.body.data.name).toBe('Bob Johnson Updated');
    });

    it('returns 404 when updating non-existent prospect', async () => {
      await request(server)
        .patch('/api/v1/prospects/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ name: 'Ghost' })
        .expect(404);
    });
  });

  // ─── Add note ──────────────────────────────────────────────────────────────

  describe('POST /api/v1/prospects/:id/notes', () => {
    it('creates a note and returns it', async () => {
      const res = await request(server)
        .post(`/api/v1/prospects/${prospectId}/notes`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ content: 'This is an integration test note.' })
        .expect(201);

      expect(res.body.data).toHaveProperty('id');
      expect(res.body.data.content).toBe('This is an integration test note.');
    });

    it('returns 400 when content is empty', async () => {
      await request(server)
        .post(`/api/v1/prospects/${prospectId}/notes`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ content: '' })
        .expect(400);
    });
  });

  // ─── Tenant Isolation ──────────────────────────────────────────────────────

  describe('Tenant Isolation', () => {
    it('tenant B cannot read tenant A prospects from list', async () => {
      const res = await request(server)
        .get('/api/v1/prospects')
        .set('Authorization', `Bearer ${tokenB}`)
        .expect(200);

      // Tenant B has no prospects — none of tenant A's should appear
      for (const p of res.body.data.items) {
        expect(p.tenantId).not.toBe(tenantAId);
      }
    });

    it('tenant B cannot GET tenant A prospect by ID', async () => {
      await request(server)
        .get(`/api/v1/prospects/${prospectId}`)
        .set('Authorization', `Bearer ${tokenB}`)
        .expect(404);
    });

    it('tenant B cannot update tenant A prospect', async () => {
      await request(server)
        .patch(`/api/v1/prospects/${prospectId}`)
        .set('Authorization', `Bearer ${tokenB}`)
        .send({ name: 'Cross-tenant attack' })
        .expect(404);
    });

    it('tenant B cannot delete tenant A prospect', async () => {
      // Service scopes delete by tenantId — cross-tenant attempt yields 404
      await request(server)
        .delete(`/api/v1/prospects/${prospectId}`)
        .set('Authorization', `Bearer ${tokenB}`)
        .expect(404);
    });
  });

  // ─── Soft Delete ───────────────────────────────────────────────────────────

  describe('DELETE /api/v1/prospects/:id', () => {
    it('soft-deletes prospect — no longer visible in list', async () => {
      await request(server)
        .delete(`/api/v1/prospects/${prospectId2}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .expect(204); // NO_CONTENT

      // Should no longer appear in list
      const listRes = await request(server)
        .get('/api/v1/prospects')
        .set('Authorization', `Bearer ${tokenA}`)
        .expect(200);

      const ids = listRes.body.data.items.map((p: { id: string }) => p.id);
      expect(ids).not.toContain(prospectId2);
    });
  });
});
