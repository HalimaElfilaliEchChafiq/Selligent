/**
 * EmailTemplateService — CRUD, preview, test-send, and Handlebars rendering
 * for reusable email templates.
 */
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import {
  EmailTemplate,
  EmailTemplateStatus,
} from './entities/email-template.entity';
import { CreateEmailTemplateDto } from './dto/create-email-template.dto';
import { UpdateEmailTemplateDto } from './dto/update-email-template.dto';
import { ListEmailTemplatesQueryDto } from './dto/list-email-templates-query.dto';
import { paginated } from '../../common/dto/api-response.dto';
import { EmailService } from './email.service';

@Injectable()
export class EmailTemplateService {
  private readonly logger = new Logger(EmailTemplateService.name);

  constructor(
    @InjectRepository(EmailTemplate)
    private readonly templateRepo: Repository<EmailTemplate>,
    private readonly emailService: EmailService,
  ) {}

  // ───────────────────────────────────────────────────────────────────────────
  // CRUD
  // ───────────────────────────────────────────────────────────────────────────

  async create(
    tenantId: string,
    userId: string,
    dto: CreateEmailTemplateDto,
  ): Promise<EmailTemplate> {
    // Validate Handlebars syntax
    this.validateTemplateContent(dto.htmlContent);
    if (dto.textContent) {
      this.validateTemplateContent(dto.textContent);
    }

    const template = this.templateRepo.create({
      tenantId,
      createdById: userId,
      name: dto.name,
      subject: dto.subject,
      previewText: dto.previewText ?? null,
      type: dto.type,
      htmlContent: dto.htmlContent,
      textContent: dto.textContent ?? null,
      variables: dto.variables ?? [],
      language: dto.language ?? 'en',
      tags: dto.tags ?? [],
    });

    const saved = await this.templateRepo.save(template);
    this.logger.log(
      `Template created — id=${saved.id}, name="${saved.name}", tenant=${tenantId}`,
    );
    return saved;
  }

  async findAll(tenantId: string, query: ListEmailTemplatesQueryDto) {
    const {
      page = 1,
      pageSize = 20,
      sortBy,
      sortOrder,
      type,
      status,
      search,
    } = query;

    const qb = this.templateRepo
      .createQueryBuilder('t')
      .where('t.tenant_id = :tenantId', { tenantId });

    if (type) {
      qb.andWhere('t.type = :type', { type });
    }
    if (status) {
      qb.andWhere('t.status = :status', { status });
    }
    if (search) {
      qb.andWhere('(t.name ILIKE :search OR t.subject ILIKE :search)', {
        search: `%${search}%`,
      });
    }

    const orderField =
      sortBy && ['name', 'createdAt', 'type', 'status'].includes(sortBy)
        ? `t.${sortBy}`
        : 't.created_at';
    qb.orderBy(orderField, sortOrder ?? 'DESC');

    const skip = (page - 1) * pageSize;
    qb.skip(skip).take(pageSize);

    const [items, total] = await qb.getManyAndCount();
    return paginated(items, total, page, pageSize);
  }

  async findById(tenantId: string, id: string): Promise<EmailTemplate> {
    const template = await this.templateRepo.findOne({
      where: { id, tenantId },
    });
    if (!template) {
      throw new NotFoundException(`Email template ${id} not found`);
    }
    return template;
  }

  async update(
    tenantId: string,
    id: string,
    dto: UpdateEmailTemplateDto,
  ): Promise<EmailTemplate> {
    const template = await this.findById(tenantId, id);

    if (dto.htmlContent) {
      this.validateTemplateContent(dto.htmlContent);
    }
    if (dto.textContent) {
      this.validateTemplateContent(dto.textContent);
    }

    Object.assign(template, dto);
    return this.templateRepo.save(template);
  }

  async delete(tenantId: string, id: string): Promise<void> {
    const template = await this.findById(tenantId, id);
    await this.templateRepo.softRemove(template);
    this.logger.log(`Template deleted — id=${id}, tenant=${tenantId}`);
  }

  async duplicate(tenantId: string, id: string): Promise<EmailTemplate> {
    const source = await this.findById(tenantId, id);

    const clone = this.templateRepo.create({
      tenantId,
      createdById: source.createdById,
      name: `${source.name} (copy)`,
      subject: source.subject,
      previewText: source.previewText,
      type: source.type,
      status: EmailTemplateStatus.DRAFT,
      htmlContent: source.htmlContent,
      textContent: source.textContent,
      variables: source.variables,
      language: source.language,
      tags: source.tags,
    });

    const saved = await this.templateRepo.save(clone);
    this.logger.log(
      `Template duplicated — source=${id}, new=${saved.id}, tenant=${tenantId}`,
    );
    return saved;
  }

  // ───────────────────────────────────────────────────────────────────────────
  // Preview & Test Send
  // ───────────────────────────────────────────────────────────────────────────

  async preview(
    tenantId: string,
    id: string,
    variables: Record<string, string>,
  ): Promise<{ subject: string; html: string; text: string | null }> {
    const template = await this.findById(tenantId, id);

    return {
      subject: this.renderTemplate(template.subject, variables),
      html: this.renderTemplate(template.htmlContent, variables),
      text: template.textContent
        ? this.renderTemplate(template.textContent, variables)
        : null,
    };
  }

  async testSend(
    tenantId: string,
    id: string,
    recipientEmail: string,
    variables: Record<string, string>,
  ): Promise<void> {
    const rendered = await this.preview(tenantId, id, variables);

    await this.emailService.sendNotification(
      recipientEmail,
      `[TEST] ${rendered.subject}`,
      rendered.text ?? rendered.html.replace(/<[^>]*>/g, ''),
    );

    this.logger.log(
      `Test email sent — template=${id}, to=${recipientEmail}, tenant=${tenantId}`,
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // Template Rendering
  // ───────────────────────────────────────────────────────────────────────────

  /**
   * Replace {{variable}} placeholders with values from the variables map.
   * HTML-escapes values to prevent XSS in email clients.
   */
  renderTemplate(template: string, variables: Record<string, string>): string {
    return template.replace(/\{\{(\w+)\}\}/g, (_match, key: string) => {
      const value = variables[key] ?? '';
      return this.escapeHtml(value);
    });
  }

  // ── Private helpers ────────────────────────────────────────────────────────

  private validateTemplateContent(content: string): void {
    // Check for unmatched {{ or }} pairs
    const openCount = (content.match(/\{\{/g) ?? []).length;
    const closeCount = (content.match(/\}\}/g) ?? []).length;

    if (openCount !== closeCount) {
      throw new BadRequestException(
        `Template has mismatched variable delimiters: ${openCount} opening vs ${closeCount} closing`,
      );
    }
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
}
