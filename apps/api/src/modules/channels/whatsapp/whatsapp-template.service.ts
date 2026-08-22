/**
 * WhatsAppTemplateService — CRUD for WhatsApp Business message templates.
 *
 * Templates must be approved by Meta before use in outbound messages
 * outside the 24-hour customer service window.
 */
import {
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import {
  WhatsAppTemplate,
  WhatsAppTemplateStatus,
  WhatsAppTemplateComponent,
} from './entities/whatsapp-template.entity';
import { CreateWhatsAppTemplateDto } from './dto/send-whatsapp-message.dto';

@Injectable()
export class WhatsAppTemplateService {
  private readonly logger = new Logger(WhatsAppTemplateService.name);

  constructor(
    @InjectRepository(WhatsAppTemplate)
    private readonly templateRepo: Repository<WhatsAppTemplate>,
  ) {}

  /**
   * Create a new WhatsApp template (local record — not yet submitted to Meta).
   */
  async create(
    tenantId: string,
    dto: CreateWhatsAppTemplateDto,
  ): Promise<WhatsAppTemplate> {
    // Check uniqueness: name + language per tenant
    const existing = await this.templateRepo.findOne({
      where: {
        tenantId,
        name: dto.name,
        language: dto.language ?? 'en_US',
      },
    });
    if (existing) {
      throw new ConflictException(
        `Template "${dto.name}" with language "${dto.language ?? 'en_US'}" already exists`,
      );
    }

    const template = this.templateRepo.create({
      tenantId,
      name: dto.name,
      language: dto.language ?? 'en_US',
      category: dto.category,
      components: dto.components as unknown as WhatsAppTemplateComponent[],
      status: WhatsAppTemplateStatus.DRAFT,
    });

    const saved = await this.templateRepo.save(template);
    this.logger.log(
      `WhatsApp template created — name="${saved.name}", tenant=${tenantId}`,
    );
    return saved;
  }

  /**
   * List all templates for a tenant.
   */
  async findAll(
    tenantId: string,
    status?: WhatsAppTemplateStatus,
  ): Promise<WhatsAppTemplate[]> {
    const where: Record<string, unknown> = { tenantId };
    if (status) {
      where.status = status;
    }
    return this.templateRepo.find({
      where,
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Get a template by ID.
   */
  async findById(tenantId: string, id: string): Promise<WhatsAppTemplate> {
    const template = await this.templateRepo.findOne({
      where: { id, tenantId },
    });
    if (!template) {
      throw new NotFoundException(`WhatsApp template ${id} not found`);
    }
    return template;
  }

  /**
   * Find a template by name and language.
   */
  async findByName(
    tenantId: string,
    name: string,
    language: string = 'en_US',
  ): Promise<WhatsAppTemplate | null> {
    return this.templateRepo.findOne({
      where: { tenantId, name, language },
    });
  }

  /**
   * Update a template (only if not yet submitted).
   */
  async update(
    tenantId: string,
    id: string,
    updates: Partial<CreateWhatsAppTemplateDto>,
  ): Promise<WhatsAppTemplate> {
    const template = await this.findById(tenantId, id);

    if (
      template.status !== WhatsAppTemplateStatus.DRAFT &&
      template.status !== WhatsAppTemplateStatus.REJECTED
    ) {
      throw new ConflictException(
        `Cannot edit template in status "${template.status}". Only DRAFT or REJECTED templates can be modified.`,
      );
    }

    if (updates.name) template.name = updates.name;
    if (updates.language) template.language = updates.language;
    if (updates.category) template.category = updates.category;
    if (updates.components) {
      template.components =
        updates.components as unknown as WhatsAppTemplateComponent[];
    }

    return this.templateRepo.save(template);
  }

  /**
   * Delete a template.
   */
  async delete(tenantId: string, id: string): Promise<void> {
    const template = await this.findById(tenantId, id);
    await this.templateRepo.softRemove(template);
    this.logger.log(
      `WhatsApp template deleted — name="${template.name}", tenant=${tenantId}`,
    );
  }

  /**
   * Mark a template as submitted for review (pending_review).
   */
  async markSubmitted(
    tenantId: string,
    id: string,
    metaTemplateId?: string,
  ): Promise<WhatsAppTemplate> {
    const template = await this.findById(tenantId, id);
    template.status = WhatsAppTemplateStatus.PENDING_REVIEW;
    if (metaTemplateId) {
      template.metaTemplateId = metaTemplateId;
    }
    return this.templateRepo.save(template);
  }

  /**
   * Update template status from Meta webhook (approved/rejected).
   */
  async updateStatus(
    tenantId: string,
    templateName: string,
    status: WhatsAppTemplateStatus,
    rejectionReason?: string,
  ): Promise<void> {
    const template = await this.templateRepo.findOne({
      where: { tenantId, name: templateName },
    });

    if (template) {
      template.status = status;
      if (rejectionReason) {
        template.rejectionReason = rejectionReason;
      }
      await this.templateRepo.save(template);
      this.logger.log(
        `WhatsApp template status updated — name="${templateName}", status=${status}`,
      );
    }
  }

  /**
   * Get only approved templates (ready for outbound sends).
   */
  async getApproved(tenantId: string): Promise<WhatsAppTemplate[]> {
    return this.findAll(tenantId, WhatsAppTemplateStatus.APPROVED);
  }
}
