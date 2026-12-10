/**
 * KnowledgeBaseController — HTTP layer for document management and semantic search.
 *
 * Route prefix: /api/v1/knowledge-base
 *
 * Endpoints:
 *  POST   /documents              — Upload file (multipart)           [document:write]
 *  GET    /documents              — List documents (paginated)        [knowledge_base:read]
 *  GET    /documents/:id          — Get document details              [knowledge_base:read]
 *  DELETE /documents/:id          — Delete document + chunks          [document:delete]
 *  POST   /documents/scrape       — Scrape a URL                      [document:write]
 *  POST   /search                 — Semantic search                   [knowledge_base:read]
 */
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { memoryStorage } from 'multer';

import { KnowledgeBaseService } from './knowledge-base.service';
import { UploadDocumentDto } from './dto/upload-document.dto';
import { ScrapeUrlDto } from './dto/scrape-url.dto';
import { SearchQueryDto } from './dto/search-query.dto';
import { ListDocumentsQueryDto } from './dto/list-documents-query.dto';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { User } from '../users/entities/user.entity';
import { Throttle } from '@nestjs/throttler';
import { FileValidationService } from '../../common/services/file-validation.service';

// 50 MB limit on multer memory storage (matches StorageService.MAX_FILE_SIZE_BYTES)
const UPLOAD_LIMIT = 50 * 1024 * 1024;

@ApiTags('Knowledge Base')
@Controller('knowledge-base')
@ApiBearerAuth('accessToken')
export class KnowledgeBaseController {
  constructor(
    private readonly knowledgeBaseService: KnowledgeBaseService,
    private readonly fileValidation: FileValidationService,
  ) {}

  // ─── Upload document ──────────────────────────────────────────────────────

  @Post('documents')
  @Permissions('document:write')
  @Throttle({ upload: { limit: 10, ttl: 60_000 } })
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: UPLOAD_LIMIT },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Upload a document',
    description:
      'Upload a file (PDF, DOCX, XLSX, CSV, TXT) to be parsed, chunked, and embedded asynchronously. ' +
      'Returns immediately with status=pending; polling GET /documents/:id to check status.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: { type: 'string', format: 'binary' },
        name: { type: 'string', description: 'Optional display name override' },
      },
    },
  })
  @ApiResponse({
    status: 201,
    description: 'Document created and queued for processing',
  })
  @ApiResponse({ status: 400, description: 'Invalid file type or size' })
  @ApiResponse({ status: 401, description: 'Not authenticated' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async uploadDocument(
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: UploadDocumentDto,
    @CurrentUser() currentUser: User,
    @CurrentTenant() tenantId: string,
  ) {
    if (!file) throw new BadRequestException('A file is required');
    // Extension, MIME type and real content (magic bytes) must all agree
    this.fileValidation.validate(file);
    return this.knowledgeBaseService.uploadDocument(
      file,
      tenantId,
      currentUser.id,
      dto.name,
    );
  }

  // ─── List documents ───────────────────────────────────────────────────────

  @Get('documents')
  @Permissions('knowledge_base:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'List documents',
    description: 'Returns a paginated list of documents. Filter by status.',
  })
  @ApiResponse({ status: 200, description: 'Paginated document list' })
  async listDocuments(
    @CurrentTenant() tenantId: string,
    @Query() query: ListDocumentsQueryDto,
  ) {
    return this.knowledgeBaseService.listDocuments(tenantId, query);
  }

  // ─── Scrape URL (must come before :id route) ──────────────────────────────

  @Post('documents/scrape')
  @Permissions('document:write')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Scrape a URL',
    description:
      'Fetch a web page and index its content. Returns immediately with status=pending.',
  })
  @ApiResponse({
    status: 201,
    description: 'Document created and scraping queued',
  })
  @ApiResponse({ status: 400, description: 'Invalid URL' })
  async scrapeUrl(
    @Body() dto: ScrapeUrlDto,
    @CurrentUser() currentUser: User,
    @CurrentTenant() tenantId: string,
  ) {
    return this.knowledgeBaseService.scrapeUrl(dto, tenantId, currentUser.id);
  }

  // ─── Get document ─────────────────────────────────────────────────────────

  @Get('documents/:id')
  @Permissions('knowledge_base:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get document details',
    description: 'Returns a document including status and chunk count.',
  })
  @ApiParam({ name: 'id', description: 'Document UUID' })
  @ApiResponse({ status: 200, description: 'Document details' })
  @ApiResponse({ status: 404, description: 'Document not found' })
  async getDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentTenant() tenantId: string,
  ) {
    return this.knowledgeBaseService.getDocument(id, tenantId);
  }

  // ─── Delete document ──────────────────────────────────────────────────────

  @Delete('documents/:id')
  @Permissions('document:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete a document',
    description:
      'Permanently deletes the document, all its vector chunks from pgvector, and the file from S3.',
  })
  @ApiParam({ name: 'id', description: 'Document UUID' })
  @ApiResponse({ status: 204, description: 'Document and all chunks deleted' })
  @ApiResponse({ status: 404, description: 'Document not found' })
  async deleteDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentTenant() tenantId: string,
  ): Promise<void> {
    await this.knowledgeBaseService.deleteDocument(id, tenantId);
  }

  // ─── Semantic search ──────────────────────────────────────────────────────

  @Post('search')
  @Permissions('knowledge_base:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Semantic search',
    description:
      'Search across all indexed documents using natural language. ' +
      'Returns the top-K most similar chunks with source attribution and similarity scores.',
  })
  @ApiResponse({
    status: 200,
    description: 'Relevant chunks with similarity scores',
  })
  @ApiResponse({ status: 400, description: 'Query too short' })
  async search(@Body() dto: SearchQueryDto, @CurrentTenant() tenantId: string) {
    return this.knowledgeBaseService.search(tenantId, dto);
  }
}
