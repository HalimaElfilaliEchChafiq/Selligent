/**
 * ProductsController — RESTful product catalog endpoints.
 *
 * Base: /api/v1/products
 *
 * Routes:
 *  GET    /products                     — list with FTS + filters
 *  POST   /products                     — create product
 *  GET    /products/search/semantic     — semantic similarity search
 *  GET    /products/:id                 — get one
 *  PATCH  /products/:id                 — update
 *  DELETE /products/:id                 — soft delete
 *  POST   /products/:id/image           — request presigned upload URL
 *  POST   /products/:id/embed           — manually trigger embedding
 *  POST   /products/embeddings/backfill — batch re-embed tenant's products
 *  GET    /products/:id/promotions      — list promotions
 *  POST   /products/:id/promotions      — create promotion
 *  DELETE /products/:id/promotions/:pid — delete promotion
 */
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { ProductsService } from './products.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ListProductsQueryDto } from './dto/list-products-query.dto';
import { CreatePromotionDto } from './dto/create-promotion.dto';

@ApiTags('Products')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  // ─── Products CRUD ──────────────────────────────────────────────────────────

  @Post()
  @ApiOperation({ summary: 'Create a new product or service' })
  create(@CurrentTenant() tenantId: string, @Body() dto: CreateProductDto) {
    return this.productsService.create(tenantId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List products with full-text search and filters' })
  findAll(
    @CurrentTenant() tenantId: string,
    @Query() query: ListProductsQueryDto,
  ) {
    return this.productsService.findAll(tenantId, query);
  }

  @Get('search/semantic')
  @ApiOperation({ summary: 'Semantic similarity search using AI embeddings' })
  @ApiQuery({
    name: 'q',
    description: 'Natural language query',
    required: true,
  })
  @ApiQuery({ name: 'limit', description: 'Max results', required: false })
  semanticSearch(
    @CurrentTenant() tenantId: string,
    @Query('q') q: string,
    @Query('limit') limit?: string,
  ) {
    return this.productsService.semanticSearch(
      tenantId,
      q,
      limit ? Number(limit) : 10,
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a single product by ID' })
  findOne(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.productsService.findOne(tenantId, id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update product fields' })
  update(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductDto,
  ) {
    return this.productsService.update(tenantId, id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Soft-delete a product' })
  remove(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.productsService.remove(tenantId, id);
  }

  // ─── Embedding endpoints ────────────────────────────────────────────────────

  @Post(':id/embed')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: 'Manually trigger embedding generation for a product',
  })
  async triggerEmbed(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.productsService.findOne(tenantId, id); // assert exists + tenant
    void this.productsService.generateAndSaveEmbedding(id);
    return { message: 'Embedding generation started' };
  }

  @Post('embeddings/backfill')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: 'Batch re-embed all tenant products missing embeddings',
  })
  @ApiQuery({
    name: 'maxAgeDays',
    required: false,
    description: 'Re-embed if older than N days (default 30)',
  })
  backfillEmbeddings(
    @CurrentTenant() tenantId: string,
    @Query('maxAgeDays') maxAgeDays?: string,
  ) {
    return this.productsService.backfillEmbeddings(
      tenantId,
      maxAgeDays ? Number(maxAgeDays) : 30,
    );
  }

  // ─── Promotions ─────────────────────────────────────────────────────────────

  @Get(':id/promotions')
  @ApiOperation({ summary: 'List all promotions for a product' })
  findPromotions(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.productsService.findPromotions(tenantId, id);
  }

  @Post(':id/promotions')
  @ApiOperation({ summary: 'Create a promotion for a product' })
  createPromotion(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreatePromotionDto,
  ) {
    return this.productsService.createPromotion(tenantId, {
      ...dto,
      productId: id,
    });
  }

  @Delete(':id/promotions/:promotionId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a promotion' })
  removePromotion(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('promotionId', ParseUUIDPipe) promotionId: string,
  ) {
    return this.productsService.removePromotion(tenantId, id, promotionId);
  }
}
