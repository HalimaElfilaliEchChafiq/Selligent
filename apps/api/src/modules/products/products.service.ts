/**
 * ProductsService — full product catalog management.
 *
 * Features:
 *  - CRUD with soft delete
 *  - Full-text search via PostgreSQL tsvector (GIN index)
 *  - Embedding generation via OpenAI (text-embedding-3-small)
 *  - Semantic search by cosine similarity using pgvector extension
 *  - S3 image upload (presigned URL flow)
 *  - Promotion management sub-resource
 */
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EmbeddingService } from '../knowledge-base/services/embedding.service';
import { Product } from './entities/product.entity';
import { Category } from './entities/category.entity';
import { ProductPromotion } from './entities/product-promotion.entity';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ListProductsQueryDto } from './dto/list-products-query.dto';
import { CreatePromotionDto } from './dto/create-promotion.dto';
import { SortOrder } from '../../common/dto/pagination.dto';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ProductPage {
  data: Product[];
  meta: {
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

export interface SemanticSearchResult {
  product: Product;
  similarity: number;
}

@Injectable()
export class ProductsService {
  private readonly logger = new Logger(ProductsService.name);

  constructor(
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>,
    @InjectRepository(ProductPromotion)
    private readonly promotionRepository: Repository<ProductPromotion>,
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
    // Shared client: honours OPENAI_BASE_URL and EMBEDDING_MODEL
    private readonly embeddingService: EmbeddingService,
  ) {
    if (!this.embeddingService.isEnabled) {
      this.logger.warn('OPENAI_API_KEY not set — product embeddings disabled');
    }
  }

  // ─── Private helpers ───────────────────────────────────────────────────────

  private async validateCategory(
    tenantId: string,
    categoryId: string,
  ): Promise<void> {
    const exists = await this.categoryRepository.findOne({
      where: { id: categoryId, tenantId },
    });
    if (!exists) {
      throw new BadRequestException(`Category ${categoryId} not found`);
    }
  }

  private buildTextForEmbedding(product: Product): string {
    return [product.name, product.shortDescription, product.description]
      .filter(Boolean)
      .join('. ');
  }

  // ─── CRUD ─────────────────────────────────────────────────────────────────

  async create(tenantId: string, dto: CreateProductDto): Promise<Product> {
    if (dto.categoryId) {
      await this.validateCategory(tenantId, dto.categoryId);
    }

    const product = this.productRepository.create({
      tenantId,
      name: dto.name,
      description: dto.description ?? null,
      shortDescription: dto.shortDescription ?? null,
      categoryId: dto.categoryId ?? null,
      type: dto.type,
      pricingModel: dto.pricingModel,
      unitPrice: dto.unitPrice,
      currency: dto.currency ?? 'USD',
      taxRate: dto.taxRate ?? 0,
      unitOfMeasure: dto.unitOfMeasure ?? null,
      imageUrl: dto.imageUrl ?? null,
      tiers: dto.tiers ?? null,
      metadata: dto.metadata ?? {},
      sortOrder: dto.sortOrder ?? 0,
      isActive: dto.isActive ?? true,
    });

    const saved = await this.productRepository.save(product);

    // Update FTS vector immediately
    await this.refreshSearchVector(saved.id);

    // Generate embedding in background (don't block response)
    void this.generateAndSaveEmbedding(saved.id);

    return this.productRepository.findOneOrFail({
      where: { id: saved.id },
      relations: ['category'],
    });
  }

  async findAll(
    tenantId: string,
    query: ListProductsQueryDto,
  ): Promise<ProductPage> {
    const {
      page = 1,
      pageSize = 20,
      sortBy = 'sortOrder',
      sortOrder = SortOrder.ASC,
      search,
      categoryId,
      type,
      pricingModel,
      isActive,
      minPrice,
      maxPrice,
    } = query;

    const qb = this.productRepository
      .createQueryBuilder('product')
      .leftJoinAndSelect('product.category', 'category')
      .where('product.tenantId = :tenantId', { tenantId });

    // ── Full-text search via tsvector ──────────────────────────────────────
    if (search) {
      // Prefer tsvector search when possible, fall back to ILIKE for short queries
      const tsQuery = search.trim().split(/\s+/).join(' & ');
      qb.andWhere(
        `(product.search_vector @@ to_tsquery('english', :tsQuery) OR product.name ILIKE :searchLike)`,
        { tsQuery: `${tsQuery}:*`, searchLike: `%${search}%` },
      );
    }

    if (categoryId) {
      qb.andWhere('product.categoryId = :categoryId', { categoryId });
    }
    if (type) {
      qb.andWhere('product.type = :type', { type });
    }
    if (pricingModel) {
      qb.andWhere('product.pricingModel = :pricingModel', { pricingModel });
    }
    if (isActive !== undefined) {
      qb.andWhere('product.isActive = :isActive', { isActive });
    }
    if (minPrice !== undefined) {
      qb.andWhere('product.unitPrice >= :minPrice', { minPrice });
    }
    if (maxPrice !== undefined) {
      qb.andWhere('product.unitPrice <= :maxPrice', { maxPrice });
    }

    const allowedSort = [
      'name',
      'unitPrice',
      'sortOrder',
      'createdAt',
      'updatedAt',
    ];
    const safeSortBy = allowedSort.includes(sortBy) ? sortBy : 'sortOrder';
    qb.orderBy(
      `product.${safeSortBy}`,
      sortOrder === SortOrder.DESC ? 'DESC' : 'ASC',
    );
    qb.skip((page - 1) * pageSize).take(pageSize);

    const [data, total] = await qb.getManyAndCount();
    const totalPages = Math.ceil(total / pageSize);

    return {
      data,
      meta: {
        total,
        page,
        pageSize,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
      },
    };
  }

  async findOne(tenantId: string, id: string): Promise<Product> {
    const product = await this.productRepository.findOne({
      where: { id, tenantId },
      relations: ['category', 'promotions'],
    });
    if (!product) {
      throw new NotFoundException(`Product ${id} not found`);
    }
    return product;
  }

  async update(
    tenantId: string,
    id: string,
    dto: UpdateProductDto,
  ): Promise<Product> {
    const product = await this.findOne(tenantId, id);

    if (dto.categoryId !== undefined) {
      if (dto.categoryId) {
        await this.validateCategory(tenantId, dto.categoryId);
      }
      product.categoryId = dto.categoryId ?? null;
    }

    const textFields = ['name', 'description', 'shortDescription'] as const;
    const descriptionChanged = textFields.some(
      (f) => dto[f] !== undefined && dto[f] !== product[f],
    );

    Object.assign(product, {
      ...(dto.name !== undefined && { name: dto.name }),
      ...(dto.description !== undefined && { description: dto.description }),
      ...(dto.shortDescription !== undefined && {
        shortDescription: dto.shortDescription,
      }),
      ...(dto.type !== undefined && { type: dto.type }),
      ...(dto.pricingModel !== undefined && { pricingModel: dto.pricingModel }),
      ...(dto.unitPrice !== undefined && { unitPrice: dto.unitPrice }),
      ...(dto.currency !== undefined && { currency: dto.currency }),
      ...(dto.taxRate !== undefined && { taxRate: dto.taxRate }),
      ...(dto.unitOfMeasure !== undefined && {
        unitOfMeasure: dto.unitOfMeasure,
      }),
      ...(dto.imageUrl !== undefined && { imageUrl: dto.imageUrl }),
      ...(dto.tiers !== undefined && { tiers: dto.tiers }),
      ...(dto.metadata !== undefined && { metadata: dto.metadata }),
      ...(dto.sortOrder !== undefined && { sortOrder: dto.sortOrder }),
      ...(dto.isActive !== undefined && { isActive: dto.isActive }),
    });

    const saved = await this.productRepository.save(product);

    // Refresh FTS vector when text changes
    await this.refreshSearchVector(saved.id);

    // Re-embed only if text content changed
    if (descriptionChanged) {
      void this.generateAndSaveEmbedding(saved.id);
    }

    return this.findOne(tenantId, id);
  }

  async remove(tenantId: string, id: string): Promise<void> {
    const product = await this.findOne(tenantId, id);
    await this.productRepository.softDelete({ id: product.id });
  }

  // ─── Image upload (presigned URL) ──────────────────────────────────────────

  /**
   * Returns a signed S3 URL that the frontend can PUT the image to directly.
   * After upload, the frontend calls PATCH /products/:id with { imageUrl }.
   */
  async getImageUploadUrl(
    tenantId: string,
    id: string,
    contentType: string,
  ): Promise<{ uploadUrl: string; imageUrl: string; key: string }> {
    await this.findOne(tenantId, id); // assert exists

    const { StorageService } = await import('../storage/storage.service');
    const ext = contentType.split('/')[1] ?? 'jpg';
    const key = StorageService.buildKey(tenantId, 'products', `${id}.${ext}`);

    // We need the actual StorageService injected — this is only a static helper call.
    // Real presigned URL generation is done via the injected storage service in the controller.
    return {
      uploadUrl: '', // populated by controller
      imageUrl: '', // populated by controller
      key,
    };
  }

  // ─── Full-text search vector ───────────────────────────────────────────────

  /**
   * Refreshes the tsvector column for a product using raw SQL.
   * Called after create/update so the FTS index stays in sync.
   */
  async refreshSearchVector(productId: string): Promise<void> {
    await this.dataSource.query(
      `
      UPDATE products
      SET search_vector = to_tsvector(
        'english',
        coalesce(name, '') || ' ' ||
        coalesce(description, '') || ' ' ||
        coalesce(short_description, '')
      )
      WHERE id = $1
      `,
      [productId],
    );
  }

  // ─── AI Embeddings ─────────────────────────────────────────────────────────

  /**
   * Generates a 1536-dim embedding for the product using OpenAI
   * text-embedding-3-small and stores it in the `embedding` text column.
   *
   * Fire-and-forget — called after create/update, does NOT block the response.
   */
  async generateAndSaveEmbedding(productId: string): Promise<void> {
    if (!this.embeddingService.isEnabled) return;

    try {
      const product = await this.productRepository.findOne({
        where: { id: productId },
      });
      if (!product) return;

      const text = this.buildTextForEmbedding(product);
      if (!text.trim()) return;

      const [{ embedding: vector }] = await this.embeddingService.embedBatch([
        text,
      ]);
      if (!vector) return;

      // Persist as text — pgvector cast is applied in semantic search queries
      await this.productRepository.update(productId, {
        embedding: JSON.stringify(vector),
        embeddedAt: new Date(),
      });

      this.logger.debug(`Embedded product ${productId}`);
    } catch (err) {
      this.logger.error(`Failed to embed product ${productId}`, err);
    }
  }

  /**
   * Batch re-embed all products lacking an embedding (or older than maxAgeDays).
   * Useful for backfilling after the OPENAI_API_KEY is first configured.
   */
  async backfillEmbeddings(
    tenantId: string,
    maxAgeDays = 30,
  ): Promise<{ processed: number; skipped: number }> {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - maxAgeDays);

    const products = await this.productRepository
      .createQueryBuilder('p')
      .addSelect('p.embedding')
      .where('p.tenantId = :tenantId', { tenantId })
      .andWhere('p.isActive = true')
      .andWhere('(p.embeddedAt IS NULL OR p.embeddedAt < :cutoff)', { cutoff })
      .getMany();

    let processed = 0;
    let skipped = 0;

    for (const product of products) {
      const text = this.buildTextForEmbedding(product);
      if (!text.trim()) {
        skipped++;
        continue;
      }
      await this.generateAndSaveEmbedding(product.id);
      processed++;
    }

    return { processed, skipped };
  }

  /**
   * Semantic similarity search using pgvector cosine distance.
   * Requires the pgvector extension and `embedding` column to be
   * cast to vector(1536) in a migration.
   */
  async semanticSearch(
    tenantId: string,
    query: string,
    limit = 10,
  ): Promise<SemanticSearchResult[]> {
    if (!this.embeddingService.isEnabled) {
      throw new BadRequestException(
        'Semantic search is unavailable — OPENAI_API_KEY is not configured',
      );
    }

    const { embedding: queryVector } =
      await this.embeddingService.embedText(query);
    if (!queryVector) {
      throw new BadRequestException('Failed to generate query embedding');
    }

    const vectorLiteral = `[${queryVector.join(',')}]`;

    const rows = (await this.dataSource.query(
      `
      SELECT
        p.id,
        1 - (p.embedding::vector <=> $1::vector) AS similarity
      FROM products p
      WHERE p.tenant_id = $2
        AND p.deleted_at IS NULL
        AND p.is_active = true
        AND p.embedding IS NOT NULL
      ORDER BY p.embedding::vector <=> $1::vector
      LIMIT $3
      `,
      [vectorLiteral, tenantId, limit],
    )) as Array<Record<string, unknown>>;

    // Raw rows use column names (unit_price...): reload real entities so
    // every field is mapped, and the embedding (select: false) is left out
    const ids = rows.map((r) => String(r['id']));
    if (!ids.length) return [];
    const products = await this.productRepository.find({
      where: { id: In(ids), tenantId },
      relations: ['category'],
    });
    const byId = new Map(products.map((p) => [p.id, p]));
    return rows
      .filter((r) => byId.has(String(r['id'])))
      .map((r) => {
        const product = byId.get(String(r['id']))!;
        delete (product as Partial<Product>).searchVector;
        return { product, similarity: Number(r['similarity']) };
      });
  }

  // ─── Promotions ────────────────────────────────────────────────────────────

  async createPromotion(
    tenantId: string,
    dto: CreatePromotionDto,
  ): Promise<ProductPromotion> {
    await this.findOne(tenantId, dto.productId);

    const promotion = this.promotionRepository.create({
      tenantId,
      productId: dto.productId,
      name: dto.name,
      description: dto.description ?? null,
      discountPercent: dto.discountPercent ?? null,
      discountAmount: dto.discountAmount ?? null,
      code: dto.code?.toUpperCase() ?? null,
      startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
      endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
      usageLimit: dto.usageLimit ?? null,
      isActive: dto.isActive ?? true,
      metadata: dto.metadata ?? {},
    });

    return this.promotionRepository.save(promotion);
  }

  async findPromotions(
    tenantId: string,
    productId: string,
  ): Promise<ProductPromotion[]> {
    await this.findOne(tenantId, productId);
    return this.promotionRepository.find({
      where: { productId, tenantId },
      order: { createdAt: 'DESC' },
    });
  }

  async removePromotion(
    tenantId: string,
    productId: string,
    promotionId: string,
  ): Promise<void> {
    await this.findOne(tenantId, productId);
    const promo = await this.promotionRepository.findOne({
      where: { id: promotionId, productId, tenantId },
    });
    if (!promo) {
      throw new NotFoundException(`Promotion ${promotionId} not found`);
    }
    await this.promotionRepository.softDelete({ id: promotionId });
  }
}
