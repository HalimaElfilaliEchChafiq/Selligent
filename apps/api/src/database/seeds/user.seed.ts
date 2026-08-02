/**
 * user.seed.ts
 * Seed development users into the `users` table.
 * Idempotent: checks existence by email before inserting.
 *
 * All passwords are hashed with bcrypt at cost factor 12.
 *
 * Note: users.tenant_id is NOT NULL (DB constraint). The SaaS platform admin
 * is therefore assigned to the hidden `selligent-system` tenant.
 */
import * as bcrypt from 'bcrypt';
import { DataSource } from 'typeorm';
import {
  User,
  UserRole,
  UserStatus,
} from '../../modules/users/entities/user.entity';
import type { Tenant } from '../../modules/tenants/entities/tenant.entity';

const BCRYPT_ROUNDS = 12;

interface UserSeedData {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  tenantSlug: string; // always required — maps to an entry in tenantMap
}

const userData: UserSeedData[] = [
  {
    email: 'admin@selligent.com',
    password: 'Admin123!',
    firstName: 'Selligent',
    lastName: 'Admin',
    role: UserRole.SAAS_ADMIN,
    tenantSlug: 'selligent-system',
  },
  {
    email: 'admin@acme.com',
    password: 'Admin123!',
    firstName: 'Jean',
    lastName: 'Dupont',
    role: UserRole.COMPANY_ADMIN,
    tenantSlug: 'acme',
  },
  {
    email: 'sales@acme.com',
    password: 'Sales123!',
    firstName: 'Marie',
    lastName: 'Martin',
    role: UserRole.COMMERCIAL,
    tenantSlug: 'acme',
  },
  {
    email: 'admin@techstart.com',
    password: 'Admin123!',
    firstName: 'Alice',
    lastName: 'Johnson',
    role: UserRole.COMPANY_ADMIN,
    tenantSlug: 'techstart',
  },
];

export async function seedUsers(
  dataSource: DataSource,
  tenantMap: Map<string, Tenant>,
): Promise<void> {
  const repo = dataSource.getRepository(User);

  console.log('  → Seeding users…');
  let created = 0;
  let skipped = 0;

  for (const data of userData) {
    const tenant = tenantMap.get(data.tenantSlug);
    if (!tenant) {
      throw new Error(
        `Tenant slug "${data.tenantSlug}" not found in tenantMap. Run tenant seed first.`,
      );
    }

    // Check existence by (tenant_id, email) — the unique constraint key
    const existing = await repo.findOne({
      where: { email: data.email, tenantId: tenant.id },
    });

    if (existing) {
      skipped++;
      continue;
    }

    const passwordHash = await bcrypt.hash(data.password, BCRYPT_ROUNDS);

    const user = repo.create({
      email: data.email,
      passwordHash,
      firstName: data.firstName,
      lastName: data.lastName,
      role: data.role,
      status: UserStatus.ACTIVE,
      tenantId: tenant.id,
      avatarUrl: null,
      phone: null,
      mfaEnabled: false,
      mfaSecret: null,
      lastLoginAt: null,
    });

    await repo.save(user);
    created++;
  }

  console.log(`     ✓ ${created} users created, ${skipped} already existed`);
}
