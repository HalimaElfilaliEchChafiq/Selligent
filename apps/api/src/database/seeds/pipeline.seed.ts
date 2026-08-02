/**
 * pipeline.seed.ts
 * Seed default pipeline stages for each business tenant.
 * Idempotent: checks for existing stages by (tenant_id, name) before inserting.
 *
 * The system tenant ("selligent-system") is intentionally excluded — it is not
 * a real business tenant and does not need a CRM pipeline.
 */
import { DataSource } from 'typeorm';
import { PipelineStage } from '../../modules/crm/entities/pipeline-stage.entity';
import type { Tenant } from '../../modules/tenants/entities/tenant.entity';

interface StageDef {
  name: string;
  position: number;
  color: string;
  probability: number;
  isWon: boolean;
  isLost: boolean;
}

const defaultStages: StageDef[] = [
  {
    name: 'Qualification',
    position: 1,
    color: '#3B82F6',
    probability: 20,
    isWon: false,
    isLost: false,
  },
  {
    name: 'Proposal',
    position: 2,
    color: '#F59E0B',
    probability: 40,
    isWon: false,
    isLost: false,
  },
  {
    name: 'Negotiation',
    position: 3,
    color: '#8B5CF6',
    probability: 70,
    isWon: false,
    isLost: false,
  },
  {
    name: 'Closed Won',
    position: 4,
    color: '#10B981',
    probability: 100,
    isWon: true,
    isLost: false,
  },
  {
    name: 'Closed Lost',
    position: 5,
    color: '#EF4444',
    probability: 0,
    isWon: false,
    isLost: true,
  },
];

/** Tenant slugs that should receive pipeline stages */
const BUSINESS_TENANT_SLUGS = ['acme', 'techstart'];

export async function seedPipelines(
  dataSource: DataSource,
  tenantMap: Map<string, Tenant>,
): Promise<void> {
  const repo = dataSource.getRepository(PipelineStage);

  console.log('  → Seeding pipeline stages…');
  let created = 0;
  let skipped = 0;

  for (const slug of BUSINESS_TENANT_SLUGS) {
    const tenant = tenantMap.get(slug);
    if (!tenant) {
      console.warn(
        `     ⚠ Tenant "${slug}" not found — skipping pipeline stages`,
      );
      continue;
    }

    for (const stage of defaultStages) {
      const existing = await repo.findOne({
        where: { tenantId: tenant.id, name: stage.name },
      });

      if (existing) {
        skipped++;
        continue;
      }

      const entity = repo.create({
        tenantId: tenant.id,
        name: stage.name,
        position: stage.position,
        color: stage.color,
        probability: stage.probability,
        isWon: stage.isWon,
        isLost: stage.isLost,
        isActive: true,
      });

      await repo.save(entity);
      created++;
    }
  }

  console.log(
    `     ✓ ${created} pipeline stages created, ${skipped} already existed`,
  );
}
