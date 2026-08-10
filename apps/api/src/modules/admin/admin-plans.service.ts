/**
 * AdminPlansService — plan and feature flag management for SaaS admin.
 */
import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { Plan, PlanStatus } from './entities/plan.entity';
import { Tenant } from '../tenants/entities/tenant.entity';
import { AuditLog } from '../../common/entities/audit-log.entity';
import {
  CreatePlanDto,
  UpdatePlanDto,
  UpdatePlanFeaturesDto,
  UpdatePlanLimitsDto,
} from './dto/admin-plan.dto';

@Injectable()
export class AdminPlansService {
  private readonly logger = new Logger(AdminPlansService.name);

  constructor(
    @InjectRepository(Plan)
    private readonly planRepo: Repository<Plan>,
    @InjectRepository(Tenant)
    private readonly tenantRepo: Repository<Tenant>,
    @InjectRepository(AuditLog)
    private readonly auditRepo: Repository<AuditLog>,
  ) {}

  async findAll(): Promise<Plan[]> {
    return this.planRepo.find({ order: { sortOrder: 'ASC', tier: 'ASC' } });
  }

  async findOne(planId: string): Promise<Plan> {
    const plan = await this.planRepo.findOne({ where: { id: planId } });
    if (!plan)
      throw new NotFoundException({
        message: `Plan ${planId} not found`,
        error: 'PLAN_NOT_FOUND',
      });
    return plan;
  }

  async create(dto: CreatePlanDto, adminUserId: string): Promise<Plan> {
    const existing = await this.planRepo.findOne({ where: { slug: dto.slug } });
    if (existing)
      throw new ConflictException({
        message: `Plan slug "${dto.slug}" already in use`,
        error: 'PLAN_SLUG_CONFLICT',
      });

    const plan = this.planRepo.create({
      name: dto.name,
      slug: dto.slug,
      description: dto.description ?? null,
      tier: dto.tier,
      priceMonthly: dto.priceMonthly ?? 0,
      priceYearly: dto.priceYearly ?? 0,
      currency: dto.currency ?? 'USD',
      stripePriceIdMonthly: dto.stripePriceIdMonthly ?? null,
      stripePriceIdYearly: dto.stripePriceIdYearly ?? null,
      limits: dto.limits ?? {},
      features: dto.features ?? {},
      trialDays: dto.trialDays ?? 14,
      isPubliclyVisible: dto.isPubliclyVisible ?? true,
      sortOrder: dto.sortOrder ?? 0,
      status: PlanStatus.ACTIVE,
      metadata: {},
    });

    const saved = await this.planRepo.save(plan);
    await this.audit(adminUserId, 'admin.plan.create', saved.id, undefined, {
      name: saved.name,
      slug: saved.slug,
      tier: saved.tier,
    });
    this.logger.log(`Admin created plan: ${saved.slug}`);
    return saved;
  }

  async update(
    planId: string,
    dto: UpdatePlanDto,
    adminUserId: string,
  ): Promise<Plan> {
    const plan = await this.findOne(planId);
    const oldValues = {
      name: plan.name,
      priceMonthly: plan.priceMonthly,
      features: plan.features,
      limits: plan.limits,
    };
    Object.assign(plan, dto);
    const saved = await this.planRepo.save(plan);
    await this.audit(
      adminUserId,
      'admin.plan.update',
      planId,
      oldValues,
      dto as Record<string, unknown>,
    );
    return saved;
  }

  async updateFeatures(
    planId: string,
    dto: UpdatePlanFeaturesDto,
    adminUserId: string,
  ): Promise<Plan> {
    const plan = await this.findOne(planId);
    const oldFeatures = { ...plan.features };
    // Deep-merge: existing keys not in dto are preserved
    plan.features = { ...plan.features, ...dto.features };
    const saved = await this.planRepo.save(plan);
    await this.audit(
      adminUserId,
      'admin.plan.features.update',
      planId,
      { features: oldFeatures },
      { features: saved.features },
    );
    this.logger.log(`Plan ${planId} features updated by admin ${adminUserId}`);
    return saved;
  }

  async updateLimits(
    planId: string,
    dto: UpdatePlanLimitsDto,
    adminUserId: string,
  ): Promise<Plan> {
    const plan = await this.findOne(planId);
    const oldLimits = { ...plan.limits };
    plan.limits = { ...plan.limits, ...dto.limits };
    const saved = await this.planRepo.save(plan);
    await this.audit(
      adminUserId,
      'admin.plan.limits.update',
      planId,
      { limits: oldLimits },
      { limits: saved.limits },
    );
    return saved;
  }

  async deprecate(planId: string, adminUserId: string): Promise<Plan> {
    const plan = await this.findOne(planId);
    const oldStatus = plan.status;
    plan.status = PlanStatus.DEPRECATED;
    const saved = await this.planRepo.save(plan);
    await this.audit(
      adminUserId,
      'admin.plan.deprecate',
      planId,
      { status: oldStatus },
      { status: PlanStatus.DEPRECATED },
    );
    this.logger.warn(
      `Plan ${planId} (${plan.slug}) deprecated by admin ${adminUserId}`,
    );
    return saved;
  }

  async getTenantsByPlan(
    planId: string,
  ): Promise<{ items: Tenant[]; total: number }> {
    await this.findOne(planId); // validate plan exists
    const [items, total] = await this.tenantRepo.findAndCount({
      where: { planId },
      order: { createdAt: 'DESC' },
    });
    return { items, total };
  }

  private async audit(
    userId: string,
    action: string,
    resourceId: string,
    oldValues?: Record<string, unknown>,
    newValues?: Record<string, unknown>,
  ) {
    try {
      await this.auditRepo.save(
        this.auditRepo.create({
          tenantId: null,
          userId,
          action,
          resourceType: 'plan',
          resourceId,
          oldValues,
          newValues,
          metadata: {},
        }),
      );
    } catch (err) {
      this.logger.error(`Audit log failed for ${action}: ${String(err)}`);
    }
  }
}
