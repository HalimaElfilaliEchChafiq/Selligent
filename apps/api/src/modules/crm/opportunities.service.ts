import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Opportunity, OpportunityStatus } from './entities/opportunity.entity';
import { PipelineStage } from './entities/pipeline-stage.entity';
import { CreateOpportunityDto } from './dto/create-opportunity.dto';
import { UpdateOpportunityDto } from './dto/update-opportunity.dto';
import { ListOpportunitiesQueryDto } from './dto/list-opportunities-query.dto';
import { SortOrder, PaginationMeta } from '../../common/dto/pagination.dto';

@Injectable()
export class OpportunitiesService {
  constructor(
    @InjectRepository(Opportunity)
    private readonly opportunityRepository: Repository<Opportunity>,
    @InjectRepository(PipelineStage)
    private readonly pipelineStageRepository: Repository<PipelineStage>,
  ) {}

  async findAll(tenantId: string, query: ListOpportunitiesQueryDto) {
    const {
      page = 1,
      pageSize = 20,
      sortBy = 'createdAt',
      sortOrder = SortOrder.DESC,
      search,
      status,
      stageId,
      prospectId,
      assignedToId,
      minValue,
      maxValue,
    } = query;

    const qb = this.opportunityRepository
      .createQueryBuilder('opportunity')
      .leftJoinAndSelect('opportunity.stage', 'stage')
      .leftJoinAndSelect('opportunity.assignedTo', 'assignedTo')
      .leftJoinAndSelect('opportunity.prospect', 'prospect')
      .where('opportunity.tenantId = :tenantId', { tenantId });

    if (search) {
      qb.andWhere('opportunity.title ILIKE :search', { search: `%${search}%` });
    }

    if (status) {
      qb.andWhere('opportunity.status = :status', { status });
    }

    if (stageId) {
      qb.andWhere('opportunity.stageId = :stageId', { stageId });
    }

    if (prospectId) {
      qb.andWhere('opportunity.prospectId = :prospectId', { prospectId });
    }

    if (assignedToId) {
      qb.andWhere('opportunity.assignedToId = :assignedToId', { assignedToId });
    }

    if (minValue !== undefined) {
      qb.andWhere('opportunity.value >= :minValue', { minValue });
    }

    if (maxValue !== undefined) {
      qb.andWhere('opportunity.value <= :maxValue', { maxValue });
    }

    // Safely apply sorting
    const allowedSortFields = [
      'createdAt',
      'updatedAt',
      'title',
      'value',
      'probability',
      'closeDate',
    ];
    const safeSortBy = allowedSortFields.includes(sortBy)
      ? sortBy
      : 'createdAt';
    qb.orderBy(`opportunity.${safeSortBy}`, sortOrder);

    const [items, total] = await qb
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();

    const totalPages = Math.ceil(total / pageSize);

    const meta: PaginationMeta = {
      total,
      page,
      pageSize,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1,
    };

    return { data: items, meta };
  }

  async findById(id: string, tenantId: string) {
    const opportunity = await this.opportunityRepository.findOne({
      where: { id, tenantId },
      relations: ['stage', 'assignedTo', 'prospect'],
    });

    if (!opportunity) {
      throw new NotFoundException('Opportunity not found');
    }

    return opportunity;
  }

  async create(tenantId: string, userId: string, dto: CreateOpportunityDto) {
    // Validate stage belongs to tenant
    const stage = await this.pipelineStageRepository.findOne({
      where: { id: dto.stageId, tenantId },
    });

    if (!stage) {
      throw new BadRequestException('Invalid pipeline stage');
    }

    const opportunity = this.opportunityRepository.create({
      ...dto,
      tenantId,
      status: OpportunityStatus.OPEN,
      // If stage has default probability and none was provided, use stage probability
      probability: dto.probability ?? stage.probability,
    });

    return this.opportunityRepository.save(opportunity);
  }

  async update(
    id: string,
    tenantId: string,
    userId: string,
    dto: UpdateOpportunityDto,
  ) {
    const opportunity = await this.findById(id, tenantId);

    const updateData: Partial<Opportunity> = {
      ...dto,
    } as unknown as Partial<Opportunity>;

    // Auto-set wonAt/lostAt based on status change
    if (dto.status && dto.status !== opportunity.status) {
      if (dto.status === OpportunityStatus.WON) {
        updateData.wonAt = new Date();
        updateData.probability = 100;
      } else if (dto.status === OpportunityStatus.LOST) {
        updateData.lostAt = new Date();
        updateData.probability = 0;
      } else {
        updateData.wonAt = null;
        updateData.lostAt = null;
      }
    }

    if (dto.stageId && dto.stageId !== opportunity.stageId) {
      // Validate new stage belongs to tenant
      const stage = await this.pipelineStageRepository.findOne({
        where: { id: dto.stageId, tenantId },
      });

      if (!stage) {
        throw new BadRequestException('Invalid pipeline stage');
      }
    }

    Object.assign(opportunity, updateData);
    return this.opportunityRepository.save(opportunity);
  }

  async moveStage(
    id: string,
    tenantId: string,
    userId: string,
    stageId: string,
  ) {
    const opportunity = await this.findById(id, tenantId);

    const stage = await this.pipelineStageRepository.findOne({
      where: { id: stageId, tenantId },
    });

    if (!stage) {
      throw new BadRequestException('Invalid pipeline stage');
    }

    const updateData: Partial<Opportunity> = { stageId };

    // Terminal stage logic
    if (stage.isWon && opportunity.status !== OpportunityStatus.WON) {
      updateData.status = OpportunityStatus.WON;
      updateData.wonAt = new Date();
      updateData.probability = 100;
    } else if (stage.isLost && opportunity.status !== OpportunityStatus.LOST) {
      updateData.status = OpportunityStatus.LOST;
      updateData.lostAt = new Date();
      updateData.probability = 0;
    } else if (!stage.isWon && !stage.isLost) {
      updateData.probability = stage.probability;
      if (
        opportunity.status === OpportunityStatus.WON ||
        opportunity.status === OpportunityStatus.LOST
      ) {
        // Re-open if moving back from a terminal stage
        updateData.status = OpportunityStatus.OPEN;
        updateData.wonAt = null;
        updateData.lostAt = null;
      }
    }

    Object.assign(opportunity, updateData);
    return this.opportunityRepository.save(opportunity);
  }

  async remove(id: string, tenantId: string) {
    const opportunity = await this.findById(id, tenantId);
    await this.opportunityRepository.softRemove(opportunity);
  }
}
