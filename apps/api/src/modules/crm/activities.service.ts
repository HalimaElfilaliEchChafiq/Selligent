import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Activity } from './entities/activity.entity';
import { CreateActivityDto } from './dto/create-activity.dto';
import { ListActivitiesQueryDto } from './dto/list-activities-query.dto';
import { SortOrder, PaginationMeta } from '../../common/dto/pagination.dto';

@Injectable()
export class ActivitiesService {
  constructor(
    @InjectRepository(Activity)
    private readonly activityRepository: Repository<Activity>,
  ) {}

  async findAll(tenantId: string, query: ListActivitiesQueryDto) {
    const {
      page = 1,
      pageSize = 20,
      sortBy = 'occurredAt',
      sortOrder = SortOrder.DESC,
      type,
      prospectId,
      opportunityId,
      userId,
      from,
      to,
    } = query;

    const qb = this.activityRepository
      .createQueryBuilder('activity')
      .leftJoinAndSelect('activity.user', 'user')
      .leftJoinAndSelect('activity.prospect', 'prospect')
      .leftJoinAndSelect('activity.opportunity', 'opportunity')
      .where('activity.tenantId = :tenantId', { tenantId });

    if (type) {
      qb.andWhere('activity.type = :type', { type });
    }

    if (prospectId) {
      qb.andWhere('activity.prospectId = :prospectId', { prospectId });
    }

    if (opportunityId) {
      qb.andWhere('activity.opportunityId = :opportunityId', { opportunityId });
    }

    if (userId) {
      qb.andWhere('activity.userId = :userId', { userId });
    }

    if (from) {
      qb.andWhere('activity.occurredAt >= :from', { from });
    }

    if (to) {
      qb.andWhere('activity.occurredAt <= :to', { to });
    }

    // Safely apply sorting
    const allowedSortFields = ['createdAt', 'occurredAt', 'type'];
    const safeSortBy = allowedSortFields.includes(sortBy)
      ? sortBy
      : 'occurredAt';
    qb.orderBy(`activity.${safeSortBy}`, sortOrder);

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

  async create(tenantId: string, userId: string, dto: CreateActivityDto) {
    const activity = this.activityRepository.create({
      ...dto,
      tenantId,
      userId,
    });

    return this.activityRepository.save(activity);
  }
}
