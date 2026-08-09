/**
 * PipelineAnalyticsService — computes pipeline KPIs for a tenant.
 *
 * Metrics returned:
 *  - totalOpenValue / weightedPipelineValue  (raw, in mixed currencies)
 *  - totalOpenValueBase / weightedPipelineValueBase  (converted to tenant's baseCurrency)
 *  - totalWonValue / totalWonValueBase  (aggregate of WON deal values)
 *  - winRate  (won / (won + lost) × 100)
 *  - avgCycleTimeDays  (mean days from creation to wonAt for WON deals)
 *  - openCount / wonCount / lostCount / totalOpportunities
 *  - stageBreakdown  (per-stage count + totalValue for OPEN opportunities)
 *  - monthlyTrend  (won value per month, last 12 months)
 *  - baseCurrency  (tenant's defaultCurrency)
 *
 * Multi-currency: opportunity values are converted to the tenant's defaultCurrency
 * using stored exchange rates (via CurrencyService). If no rate is found for a pair,
 * the raw value is used (1:1 fallback) and a warning is logged server-side.
 */
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Opportunity, OpportunityStatus } from './entities/opportunity.entity';
import { PipelineStage } from './entities/pipeline-stage.entity';
import { Tenant } from '../tenants/entities/tenant.entity';
import { CurrencyService } from './currency.service';

export interface OpenMetricsRaw {
  totalOpenValue: string | null;
  weightedPipelineValue: string | null;
}

export interface CycleTimeRaw {
  avgCycleTimeDays: string | null;
}

export interface StageBreakdownRaw {
  stageId: string;
  count: string;
  totalValue: string | null;
}

export interface MonthlyTrendRaw {
  month: string;
  value: string | null;
}

@Injectable()
export class PipelineAnalyticsService {
  constructor(
    @InjectRepository(Opportunity)
    private readonly opportunityRepository: Repository<Opportunity>,
    @InjectRepository(PipelineStage)
    private readonly pipelineStageRepository: Repository<PipelineStage>,
    @InjectRepository(Tenant)
    private readonly tenantRepository: Repository<Tenant>,
    private readonly currencyService: CurrencyService,
  ) {}

  async getAnalytics(tenantId: string) {
    // ── Determine tenant's base currency ────────────────────────────────────
    const tenant = await this.tenantRepository.findOne({
      where: { id: tenantId },
      select: ['id', 'defaultCurrency'],
    });
    const baseCurrency = tenant?.defaultCurrency ?? 'USD';

    // ── 1. Opportunity counts by status ─────────────────────────────────────
    const [openCount, wonCount, lostCount] = await Promise.all([
      this.opportunityRepository.count({
        where: { tenantId, status: OpportunityStatus.OPEN },
      }),
      this.opportunityRepository.count({
        where: { tenantId, status: OpportunityStatus.WON },
      }),
      this.opportunityRepository.count({
        where: { tenantId, status: OpportunityStatus.LOST },
      }),
    ]);
    const totalOpportunities = openCount + wonCount + lostCount;

    // ── 2. Fetch open opportunities for multi-currency value aggregation ─────
    const openOpportunities = await this.opportunityRepository.find({
      where: { tenantId, status: OpportunityStatus.OPEN },
      select: ['id', 'value', 'currency', 'probability'],
    });

    // Convert each open opportunity's value to base currency
    const openItems = openOpportunities
      .filter((o) => o.value !== null && o.value !== undefined)
      .map((o) => ({
        amount: Number(o.value),
        currency: o.currency ?? baseCurrency,
        probability: Number(o.probability ?? 0),
      }));

    let totalOpenValue = 0;
    let weightedPipelineValue = 0;
    let totalOpenValueBase = 0;
    let weightedPipelineValueBase = 0;

    if (openItems.length > 0) {
      // Convert all amounts in one batch (parallel rate lookups, one per unique currency)
      const convertedAmounts = await this.currencyService.convertBatch(
        openItems.map((i) => ({ amount: i.amount, currency: i.currency })),
        baseCurrency,
        tenantId,
      );

      for (let i = 0; i < openItems.length; i++) {
        const raw = openItems[i].amount;
        const probability = openItems[i].probability;
        const converted = convertedAmounts[i];

        totalOpenValue += raw;
        weightedPipelineValue += raw * (probability / 100);
        totalOpenValueBase += converted;
        weightedPipelineValueBase += converted * (probability / 100);
      }
    }

    // ── 3. Win Rate (won / (won + lost)) ────────────────────────────────────
    const closedCount = wonCount + lostCount;
    const winRate = closedCount > 0 ? (wonCount / closedCount) * 100 : 0;

    // ── 4. Average Cycle Time (days) for WON opportunities ──────────────────
    const cycleTimeData = await this.opportunityRepository
      .createQueryBuilder('opportunity')
      .select(
        'AVG(EXTRACT(EPOCH FROM (opportunity.wonAt - opportunity.createdAt))) / 86400',
        'avgCycleTimeDays',
      )
      .where('opportunity.tenantId = :tenantId', { tenantId })
      .andWhere('opportunity.status = :status', {
        status: OpportunityStatus.WON,
      })
      .andWhere('opportunity.wonAt IS NOT NULL')
      .getRawOne<CycleTimeRaw>();

    const avgCycleTimeDays = parseFloat(cycleTimeData?.avgCycleTimeDays ?? '0');

    // ── 5. Total Won Value (raw + base currency) ─────────────────────────────
    const wonOpportunities = await this.opportunityRepository.find({
      where: { tenantId, status: OpportunityStatus.WON },
      select: ['value', 'currency'],
    });

    const wonItems = wonOpportunities
      .filter((o) => o.value !== null && o.value !== undefined)
      .map((o) => ({
        amount: Number(o.value),
        currency: o.currency ?? baseCurrency,
      }));

    const totalWonValue = wonItems.reduce((sum, { amount }) => sum + amount, 0);

    let totalWonValueBase = 0;
    if (wonItems.length > 0) {
      const convertedWon = await this.currencyService.convertBatch(
        wonItems,
        baseCurrency,
        tenantId,
      );
      totalWonValueBase = convertedWon.reduce((sum, v) => sum + v, 0);
    }

    // ── 6. Stage Breakdown (per-stage count + totalValue for OPEN opps) ──────
    const stageBreakdownRaw = await this.opportunityRepository
      .createQueryBuilder('opportunity')
      .select('opportunity.stageId', 'stageId')
      .addSelect('COUNT(opportunity.id)', 'count')
      .addSelect('SUM(opportunity.value)', 'totalValue')
      .where('opportunity.tenantId = :tenantId', { tenantId })
      .andWhere('opportunity.status = :status', {
        status: OpportunityStatus.OPEN,
      })
      .groupBy('opportunity.stageId')
      .getRawMany<StageBreakdownRaw>();

    const allStages = await this.pipelineStageRepository.find({
      where: { tenantId },
      order: { position: 'ASC' },
    });

    const stageBreakdown = allStages.map((stage) => {
      const data = stageBreakdownRaw.find((s) => s.stageId === stage.id);
      return {
        stageId: stage.id,
        name: stage.name,
        position: stage.position,
        color: stage.color,
        isWon: stage.isWon,
        isLost: stage.isLost,
        count: parseInt(data?.count ?? '0', 10),
        totalValue: parseFloat(data?.totalValue ?? '0'),
      };
    });

    // ── 7. Monthly Trend (Won value per month, last 12 months) ───────────────
    const monthlyTrend = await this.opportunityRepository
      .createQueryBuilder('opportunity')
      .select(
        "TO_CHAR(DATE_TRUNC('month', opportunity.wonAt), 'YYYY-MM')",
        'month',
      )
      .addSelect('SUM(opportunity.value)', 'value')
      .where('opportunity.tenantId = :tenantId', { tenantId })
      .andWhere('opportunity.status = :status', {
        status: OpportunityStatus.WON,
      })
      .andWhere(
        "opportunity.wonAt >= DATE_TRUNC('month', CURRENT_DATE) - INTERVAL '11 months'",
      )
      .groupBy("DATE_TRUNC('month', opportunity.wonAt)")
      .orderBy("DATE_TRUNC('month', opportunity.wonAt)", 'ASC')
      .getRawMany<MonthlyTrendRaw>();

    return {
      baseCurrency,
      // Counts
      totalOpportunities,
      openCount,
      wonCount,
      lostCount,
      // Open pipeline values (raw, may be mixed currencies)
      totalOpenValue: Math.round(totalOpenValue * 100) / 100,
      weightedPipelineValue: Math.round(weightedPipelineValue * 100) / 100,
      // Open pipeline values converted to base currency
      totalOpenValueBase: Math.round(totalOpenValueBase * 100) / 100,
      weightedPipelineValueBase:
        Math.round(weightedPipelineValueBase * 100) / 100,
      // Won deal totals
      totalWonValue: Math.round(totalWonValue * 100) / 100,
      totalWonValueBase: Math.round(totalWonValueBase * 100) / 100,
      // Rates & timing
      winRate: Math.round(winRate * 100) / 100,
      avgCycleTimeDays: Math.round(avgCycleTimeDays * 10) / 10,
      // Breakdown
      stageBreakdown,
      monthlyTrend,
    };
  }
}
