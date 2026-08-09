import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PipelineStage } from './entities/pipeline-stage.entity';
import { Opportunity } from './entities/opportunity.entity';
import { CreatePipelineStageDto } from './dto/create-pipeline-stage.dto';
import { UpdatePipelineStageDto } from './dto/update-pipeline-stage.dto';

@Injectable()
export class PipelineStagesService {
  constructor(
    @InjectRepository(PipelineStage)
    private readonly pipelineStageRepository: Repository<PipelineStage>,
    @InjectRepository(Opportunity)
    private readonly opportunityRepository: Repository<Opportunity>,
  ) {}

  async findAll(tenantId: string) {
    return this.pipelineStageRepository.find({
      where: { tenantId },
      order: { position: 'ASC' },
    });
  }

  async findById(id: string, tenantId: string) {
    const stage = await this.pipelineStageRepository.findOne({
      where: { id, tenantId },
    });

    if (!stage) {
      throw new NotFoundException('Pipeline stage not found');
    }

    return stage;
  }

  async create(tenantId: string, dto: CreatePipelineStageDto) {
    // Check if name is unique within tenant
    const existing = await this.pipelineStageRepository.findOne({
      where: { name: dto.name, tenantId },
    });

    if (existing) {
      throw new BadRequestException('A stage with this name already exists');
    }

    const stage = this.pipelineStageRepository.create({
      ...dto,
      tenantId,
    });

    return this.pipelineStageRepository.save(stage);
  }

  async update(id: string, tenantId: string, dto: UpdatePipelineStageDto) {
    const stage = await this.findById(id, tenantId);

    if (dto.name && dto.name !== stage.name) {
      const existing = await this.pipelineStageRepository.findOne({
        where: { name: dto.name, tenantId },
      });

      if (existing) {
        throw new BadRequestException('A stage with this name already exists');
      }
    }

    Object.assign(stage, dto);
    return this.pipelineStageRepository.save(stage);
  }

  async remove(id: string, tenantId: string) {
    const stage = await this.findById(id, tenantId);

    // Check for existing opportunities in this stage
    const count = await this.opportunityRepository.count({
      where: { stageId: id, tenantId },
    });

    if (count > 0) {
      throw new BadRequestException(
        'Cannot delete stage because it contains opportunities',
      );
    }

    await this.pipelineStageRepository.remove(stage);
  }

  async seedDefaultStages(tenantId: string) {
    const count = await this.pipelineStageRepository.count({
      where: { tenantId },
    });
    if (count > 0) {
      return; // Already seeded
    }

    const defaultStages = [
      {
        name: 'Lead',
        position: 1,
        color: '#94a3b8',
        probability: 10,
        isWon: false,
        isLost: false,
      },
      {
        name: 'Qualified',
        position: 2,
        color: '#3b82f6',
        probability: 30,
        isWon: false,
        isLost: false,
      },
      {
        name: 'Proposal',
        position: 3,
        color: '#eab308',
        probability: 60,
        isWon: false,
        isLost: false,
      },
      {
        name: 'Negotiation',
        position: 4,
        color: '#f97316',
        probability: 80,
        isWon: false,
        isLost: false,
      },
      {
        name: 'Won',
        position: 5,
        color: '#22c55e',
        probability: 100,
        isWon: true,
        isLost: false,
      },
      {
        name: 'Lost',
        position: 6,
        color: '#ef4444',
        probability: 0,
        isWon: false,
        isLost: true,
      },
    ];

    const stages = defaultStages.map((stage) =>
      this.pipelineStageRepository.create({ ...stage, tenantId }),
    );

    await this.pipelineStageRepository.save(stages);
  }
}
