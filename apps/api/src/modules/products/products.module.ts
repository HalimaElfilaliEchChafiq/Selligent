/**
 * ProductsModule — full product catalog management.
 *
 * Features:
 *  - Products CRUD with PostgreSQL full-text search (tsvector)
 *  - Hierarchical categories (self-referencing tree)
 *  - AI-powered embeddings for semantic search (OpenAI text-embedding-3-small)
 *  - Product promotions (discount codes, date ranges, usage limits)
 *  - S3 image upload (presigned URL via StorageModule)
 *
 * Exports:
 *  - ProductsService  (for AI module, quotes module, etc.)
 *  - CategoriesService
 */
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Product } from './entities/product.entity';
import { Category } from './entities/category.entity';
import { ProductPromotion } from './entities/product-promotion.entity';

import { ProductsService } from './products.service';
import { CategoriesService } from './categories.service';

import { ProductsController } from './products.controller';
import { CategoriesController } from './categories.controller';

import { KnowledgeBaseModule } from '../knowledge-base/knowledge-base.module';
import { StorageModule } from '../storage/storage.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Product, Category, ProductPromotion]),
    StorageModule, // for S3 image upload presigned URLs
    KnowledgeBaseModule, // shared EmbeddingService
  ],
  controllers: [ProductsController, CategoriesController],
  providers: [ProductsService, CategoriesService],
  exports: [ProductsService, CategoriesService],
})
export class ProductsModule {}
