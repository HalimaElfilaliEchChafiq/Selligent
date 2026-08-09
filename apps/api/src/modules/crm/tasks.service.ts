import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Task, TaskStatus } from './entities/task.entity';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { ListTasksQueryDto } from './dto/list-tasks-query.dto';
import { SortOrder, PaginationMeta } from '../../common/dto/pagination.dto';

@Injectable()
export class TasksService {
  constructor(
    @InjectRepository(Task)
    private readonly taskRepository: Repository<Task>,
  ) {}

  async findAll(tenantId: string, query: ListTasksQueryDto) {
    const {
      page = 1,
      pageSize = 20,
      sortBy = 'dueDate',
      sortOrder = SortOrder.ASC,
      status,
      priority,
      assignedToId,
      prospectId,
      opportunityId,
      overdue,
    } = query;

    const qb = this.taskRepository
      .createQueryBuilder('task')
      .leftJoinAndSelect('task.assignedTo', 'assignedTo')
      .leftJoinAndSelect('task.createdBy', 'createdBy')
      .leftJoinAndSelect('task.prospect', 'prospect')
      .leftJoinAndSelect('task.opportunity', 'opportunity')
      .where('task.tenantId = :tenantId', { tenantId });

    if (status) {
      qb.andWhere('task.status = :status', { status });
    }

    if (priority) {
      qb.andWhere('task.priority = :priority', { priority });
    }

    if (assignedToId) {
      qb.andWhere('task.assignedToId = :assignedToId', { assignedToId });
    }

    if (prospectId) {
      qb.andWhere('task.prospectId = :prospectId', { prospectId });
    }

    if (opportunityId) {
      qb.andWhere('task.opportunityId = :opportunityId', { opportunityId });
    }

    if (overdue === true) {
      qb.andWhere('task.dueDate < :now', { now: new Date() }).andWhere(
        'task.status NOT IN (:...completedStatuses)',
        {
          completedStatuses: [TaskStatus.DONE, TaskStatus.CANCELLED],
        },
      );
    } else if (overdue === false) {
      qb.andWhere(
        '(task.dueDate >= :now OR task.status IN (:...completedStatuses) OR task.dueDate IS NULL)',
        {
          now: new Date(),
          completedStatuses: [TaskStatus.DONE, TaskStatus.CANCELLED],
        },
      );
    }

    // Safely apply sorting
    const allowedSortFields = [
      'createdAt',
      'updatedAt',
      'title',
      'dueDate',
      'priority',
      'status',
    ];
    const safeSortBy = allowedSortFields.includes(sortBy) ? sortBy : 'dueDate';

    // For sorting by dueDate ASC, we want nulls last. TypeORM orderBy supports this in raw SQL depending on the driver,
    // but a standard way is to use NULLS LAST.
    if (safeSortBy === 'dueDate') {
      qb.orderBy(`task.dueDate`, sortOrder, 'NULLS LAST');
    } else {
      qb.orderBy(`task.${safeSortBy}`, sortOrder);
    }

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
    const task = await this.taskRepository.findOne({
      where: { id, tenantId },
      relations: ['assignedTo', 'createdBy', 'prospect', 'opportunity'],
    });

    if (!task) {
      throw new NotFoundException('Task not found');
    }

    return task;
  }

  async create(tenantId: string, userId: string, dto: CreateTaskDto) {
    const task = this.taskRepository.create({
      ...dto,
      tenantId,
      createdById: userId,
      // If not assigned to anyone, self-assign
      assignedToId: dto.assignedToId || userId,
      status: TaskStatus.TODO,
    });

    return this.taskRepository.save(task);
  }

  async update(id: string, tenantId: string, dto: UpdateTaskDto) {
    const task = await this.findById(id, tenantId);

    const updateData: Partial<Task> = { ...dto } as unknown as Partial<Task>;

    // Auto-set completedAt on status change
    if (dto.status && dto.status !== task.status) {
      if (dto.status === TaskStatus.DONE) {
        updateData.completedAt = new Date();
      } else {
        updateData.completedAt = null;
      }
    }

    Object.assign(task, updateData);
    return this.taskRepository.save(task);
  }

  async remove(id: string, tenantId: string) {
    const task = await this.findById(id, tenantId);
    await this.taskRepository.softRemove(task);
  }
}
