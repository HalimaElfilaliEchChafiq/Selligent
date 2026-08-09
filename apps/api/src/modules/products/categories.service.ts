/**
 * CategoriesService — hierarchical product category management.
 *
 * Supports self-referencing tree via parentId.  Two helpers load
 * the full tree (loadTree) or find all descendants (subtree).
 */
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { Category } from './entities/category.entity';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

@Injectable()
export class CategoriesService {
  constructor(
    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>,
  ) {}

  // ─── Helpers ──────────────────────────────────────────────────────────────

  private slugify(name: string): string {
    return name
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_-]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  /** Ensure no circular parent chain (e.g., A → B → A). */
  private async assertNoCycle(
    tenantId: string,
    categoryId: string,
    newParentId: string,
  ): Promise<void> {
    let current: Category | null = await this.categoryRepository.findOne({
      where: { id: newParentId, tenantId },
    });
    while (current) {
      if (current.id === categoryId) {
        throw new BadRequestException(
          'Setting this parent would create a circular reference',
        );
      }
      if (!current.parentId) break;
      current = await this.categoryRepository.findOne({
        where: { id: current.parentId, tenantId },
      });
    }
  }

  // ─── CRUD ─────────────────────────────────────────────────────────────────

  async create(tenantId: string, dto: CreateCategoryDto): Promise<Category> {
    if (dto.parentId) {
      const parent = await this.categoryRepository.findOne({
        where: { id: dto.parentId, tenantId },
      });
      if (!parent) {
        throw new BadRequestException(
          `Parent category ${dto.parentId} not found`,
        );
      }
    }

    const category = this.categoryRepository.create({
      tenantId,
      name: dto.name,
      slug: dto.slug ?? this.slugify(dto.name),
      description: dto.description ?? null,
      parentId: dto.parentId ?? null,
      position: dto.position ?? 0,
      isActive: dto.isActive ?? true,
      metadata: dto.metadata ?? {},
    });

    return this.categoryRepository.save(category);
  }

  async findAll(tenantId: string): Promise<Category[]> {
    return this.categoryRepository.find({
      where: { tenantId },
      order: { position: 'ASC', name: 'ASC' },
    });
  }

  /**
   * Returns the full category tree as nested objects.
   * Only loads root-level categories with children eagerly resolved.
   */
  async findTree(tenantId: string): Promise<Category[]> {
    // Load all categories flat, then nest in-memory
    const all = await this.categoryRepository.find({
      where: { tenantId },
      order: { position: 'ASC', name: 'ASC' },
    });

    const map = new Map<string, Category & { children: Category[] }>();
    for (const cat of all) {
      map.set(cat.id, { ...cat, children: [] });
    }

    const roots: (Category & { children: Category[] })[] = [];
    for (const cat of map.values()) {
      if (cat.parentId && map.has(cat.parentId)) {
        map.get(cat.parentId)!.children.push(cat);
      } else {
        roots.push(cat);
      }
    }
    return roots;
  }

  async findOne(tenantId: string, id: string): Promise<Category> {
    const category = await this.categoryRepository.findOne({
      where: { id, tenantId },
      relations: ['children', 'parent'],
    });
    if (!category) {
      throw new NotFoundException(`Category ${id} not found`);
    }
    return category;
  }

  async update(
    tenantId: string,
    id: string,
    dto: UpdateCategoryDto,
  ): Promise<Category> {
    const category = await this.findOne(tenantId, id);

    if (dto.parentId !== undefined) {
      if (dto.parentId === id) {
        throw new BadRequestException('A category cannot be its own parent');
      }
      if (dto.parentId) {
        const parent = await this.categoryRepository.findOne({
          where: { id: dto.parentId, tenantId },
        });
        if (!parent) {
          throw new BadRequestException(
            `Parent category ${dto.parentId} not found`,
          );
        }
        await this.assertNoCycle(tenantId, id, dto.parentId);
      }
      category.parentId = dto.parentId ?? null;
    }

    if (dto.name !== undefined) {
      category.name = dto.name;
      if (!dto.slug) {
        category.slug = this.slugify(dto.name);
      }
    }
    if (dto.slug !== undefined) category.slug = dto.slug;
    if (dto.description !== undefined) category.description = dto.description;
    if (dto.position !== undefined) category.position = dto.position;
    if (dto.isActive !== undefined) category.isActive = dto.isActive;
    if (dto.metadata !== undefined) category.metadata = dto.metadata;

    return this.categoryRepository.save(category);
  }

  async remove(tenantId: string, id: string): Promise<void> {
    const category = await this.findOne(tenantId, id);

    // Check for children before deleting
    const childCount = await this.categoryRepository.count({
      where: { parentId: id, tenantId },
    });
    if (childCount > 0) {
      throw new BadRequestException(
        `Cannot delete category "${category.name}" — it has ${childCount} child categories. ` +
          'Move or delete children first.',
      );
    }

    await this.categoryRepository.softDelete({ id, tenantId });
  }
}
