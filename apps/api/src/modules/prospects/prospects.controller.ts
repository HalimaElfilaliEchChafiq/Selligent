/**
 * ProspectsController — HTTP layer for prospect management endpoints.
 *
 * Route prefix: /api/v1/prospects (configured via global prefix in main.ts)
 *
 * Guards (applied globally via APP_GUARD in AppModule — no @UseGuards needed here):
 *  - JwtAuthGuard:      All routes require a valid JWT unless @Public()
 *  - PermissionsGuard:  Routes with @Permissions() enforce role-based access
 *
 * Endpoints:
 *  GET    /prospects                  — List with pagination, filters, search, sort   [prospect:read]
 *  GET    /prospects/export           — Export to CSV                                 [prospect:read]
 *  GET    /prospects/:id              — Get prospect with full history timeline       [prospect:read]
 *  POST   /prospects                  — Create (auto language + AI score)             [prospect:write]
 *  POST   /prospects/import           — Import from CSV                              [prospect:manage]
 *  POST   /prospects/:id/notes        — Add note                                     [prospect:write]
 *  POST   /prospects/:id/merge        — Merge duplicate                              [prospect:manage]
 *  PATCH  /prospects/:id              — Update prospect                              [prospect:write]
 *  PATCH  /prospects/:id/assign       — Assign to commercial user                    [prospect:manage]
 *  DELETE /prospects/:id              — Soft delete                                  [prospect:manage]
 *  DELETE /prospects/:id/anonymize    — GDPR anonymization                           [prospect:manage]
 *
 * IMPORTANT: Static routes (import, export) are registered BEFORE :id param routes
 * to avoid NestJS treating "import"/"export" as a UUID parameter.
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
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Response } from 'express';

import { ProspectsService } from './prospects.service';
import { AiScoreService } from './ai-score.service';
import { CsvService } from './csv.service';

import { CreateProspectDto } from './dto/create-prospect.dto';
import { UpdateProspectDto } from './dto/update-prospect.dto';
import { ListProspectsQueryDto } from './dto/list-prospects-query.dto';
import { CreateNoteDto } from './dto/create-note.dto';
import { AssignProspectDto } from './dto/assign-prospect.dto';
import { MergeProspectDto } from './dto/merge-prospect.dto';

import { Permissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { User } from '../users/entities/user.entity';

@ApiTags('Prospects')
@Controller('prospects')
@ApiBearerAuth('accessToken')
export class ProspectsController {
  constructor(
    private readonly prospectsService: ProspectsService,
    private readonly aiScoreService: AiScoreService,
    private readonly csvService: CsvService,
  ) {}

  // ─────────────────────────────────────────────────────────────────────────────
  // GET /prospects — List prospects (paginated + filtered)
  // ─────────────────────────────────────────────────────────────────────────────

  @Get()
  @Permissions('prospect:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'List prospects',
    description:
      'Returns a paginated list of prospects. Supports search across name/email/company, ' +
      'filters by status/source/assignedTo/aiScore range, and sorting by whitelisted fields.',
  })
  @ApiResponse({ status: 200, description: 'Paginated prospect list returned' })
  @ApiResponse({ status: 401, description: 'Not authenticated' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async findAll(
    @CurrentTenant() tenantId: string,
    @Query() query: ListProspectsQueryDto,
  ) {
    return this.prospectsService.findAll(tenantId, query);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // POST /prospects/import — Import from CSV (BEFORE :id routes)
  // ─────────────────────────────────────────────────────────────────────────────

  @Post('import')
  @Permissions('prospect:manage')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Import prospects from CSV',
    description:
      'Upload a CSV file to bulk-import prospects. Handles 1000+ records with ' +
      'streaming parsing. Returns a summary with imported/skipped/duplicate/error counts.',
  })
  @ApiResponse({
    status: 200,
    description: 'Import completed — summary returned',
  })
  @ApiResponse({ status: 400, description: 'Invalid CSV or empty file' })
  async importCsv(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: User,
    @CurrentTenant() tenantId: string,
  ) {
    if (!file || !file.buffer) {
      return {
        message: 'No file uploaded. Please upload a CSV file.',
        error: 'NO_FILE',
      };
    }
    return this.csvService.importCsv(tenantId, file.buffer, user.id);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // GET /prospects/export — Export to CSV (BEFORE :id routes)
  // ─────────────────────────────────────────────────────────────────────────────

  @Get('export')
  @Permissions('prospect:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Export prospects to CSV',
    description:
      'Download all prospects as a CSV file. Supports the same filters as the list endpoint.',
  })
  @ApiResponse({ status: 200, description: 'CSV file downloaded' })
  async exportCsv(
    @CurrentTenant() tenantId: string,
    @Query() query: ListProspectsQueryDto,
    @Res() res: Response,
  ) {
    const csv = await this.csvService.exportCsv(tenantId, {
      status: query.status,
      source: query.source,
      assignedToId: query.assignedToId,
      search: query.search,
    });

    const timestamp = new Date().toISOString().split('T')[0];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="prospects_${timestamp}.csv"`,
    );
    res.send(csv);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // GET /prospects/:id — Get prospect with full history timeline
  // ─────────────────────────────────────────────────────────────────────────────

  @Get(':id')
  @Permissions('prospect:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get prospect with history timeline',
    description:
      'Returns the prospect details along with a chronological timeline of all interactions: ' +
      'conversations, quotes, appointments, notes, and CRM activities.',
  })
  @ApiParam({ name: 'id', description: 'Prospect UUID', type: String })
  @ApiResponse({ status: 200, description: 'Prospect with timeline returned' })
  @ApiResponse({ status: 404, description: 'Prospect not found' })
  async findById(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentTenant() tenantId: string,
  ) {
    return this.prospectsService.findByIdWithTimeline(id, tenantId);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // POST /prospects — Create prospect
  // ─────────────────────────────────────────────────────────────────────────────

  @Post()
  @Permissions('prospect:write')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Create a new prospect',
    description:
      'Creates a prospect with auto-detected language (from country) and ' +
      'auto-calculated AI score (BANT framework). Returns the prospect and ' +
      'any detected duplicate matches.',
  })
  @ApiResponse({ status: 201, description: 'Prospect created' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  async create(
    @Body() dto: CreateProspectDto,
    @CurrentUser() user: User,
    @CurrentTenant() tenantId: string,
  ) {
    return this.prospectsService.create(tenantId, dto, user.id);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // PATCH /prospects/:id — Update prospect
  // ─────────────────────────────────────────────────────────────────────────────

  @Patch(':id')
  @Permissions('prospect:write')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Update prospect',
    description:
      'Partial update — only supplied fields are changed. If BANT scoring fields ' +
      'are modified, the AI score is automatically recalculated.',
  })
  @ApiParam({ name: 'id', description: 'Prospect UUID', type: String })
  @ApiResponse({ status: 200, description: 'Prospect updated' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 404, description: 'Prospect not found' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProspectDto,
    @CurrentUser() user: User,
    @CurrentTenant() tenantId: string,
  ) {
    return this.prospectsService.update(id, tenantId, dto, user.id);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // DELETE /prospects/:id — Soft delete
  // ─────────────────────────────────────────────────────────────────────────────

  @Delete(':id')
  @Permissions('prospect:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Soft delete a prospect',
    description:
      'Sets the deletedAt timestamp. The record is preserved in the database.',
  })
  @ApiParam({ name: 'id', description: 'Prospect UUID', type: String })
  @ApiResponse({ status: 204, description: 'Prospect deleted' })
  @ApiResponse({ status: 404, description: 'Prospect not found' })
  async softDelete(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
    @CurrentTenant() tenantId: string,
  ): Promise<void> {
    await this.prospectsService.softDelete(id, tenantId, user.id);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // POST /prospects/:id/notes — Add note
  // ─────────────────────────────────────────────────────────────────────────────

  @Post(':id/notes')
  @Permissions('prospect:write')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Add a note to a prospect',
    description:
      'Creates a note linked to the prospect. Triggers AI score recalculation ' +
      'as a new interaction.',
  })
  @ApiParam({ name: 'id', description: 'Prospect UUID', type: String })
  @ApiResponse({ status: 201, description: 'Note created' })
  @ApiResponse({ status: 404, description: 'Prospect not found' })
  async addNote(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateNoteDto,
    @CurrentUser() user: User,
    @CurrentTenant() tenantId: string,
  ) {
    return this.prospectsService.addNote(tenantId, id, dto, user.id);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // PATCH /prospects/:id/assign — Assign to commercial user
  // ─────────────────────────────────────────────────────────────────────────────

  @Patch(':id/assign')
  @Permissions('prospect:manage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Assign prospect to a commercial user',
    description: 'Updates the assignedToId field for the prospect.',
  })
  @ApiParam({ name: 'id', description: 'Prospect UUID', type: String })
  @ApiResponse({ status: 200, description: 'Prospect assigned' })
  @ApiResponse({ status: 404, description: 'Prospect not found' })
  async assign(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignProspectDto,
    @CurrentUser() user: User,
    @CurrentTenant() tenantId: string,
  ) {
    return this.prospectsService.assign(
      id,
      tenantId,
      dto.assignedToId,
      user.id,
    );
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // POST /prospects/:id/merge — Merge duplicate
  // ─────────────────────────────────────────────────────────────────────────────

  @Post(':id/merge')
  @Permissions('prospect:manage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Merge a duplicate prospect',
    description:
      'Merges the source prospect into the target (this prospect). All conversations, ' +
      'quotes, appointments, notes, and activities are reassigned. Empty fields on the ' +
      'target are filled from the source. The source is soft-deleted.',
  })
  @ApiParam({
    name: 'id',
    description: 'Target (surviving) prospect UUID',
    type: String,
  })
  @ApiResponse({
    status: 200,
    description: 'Prospects merged — target returned',
  })
  @ApiResponse({ status: 400, description: 'Self-merge or validation error' })
  @ApiResponse({
    status: 404,
    description: 'Target or source prospect not found',
  })
  async merge(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MergeProspectDto,
    @CurrentUser() user: User,
    @CurrentTenant() tenantId: string,
  ) {
    return this.prospectsService.merge(
      id,
      dto.sourceProspectId,
      tenantId,
      user.id,
    );
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // DELETE /prospects/:id/anonymize — GDPR right to be forgotten
  // ─────────────────────────────────────────────────────────────────────────────

  @Delete(':id/anonymize')
  @Permissions('prospect:manage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Anonymize prospect (GDPR)',
    description:
      'Hashes all PII (name, email, phone) with SHA-256 while preserving aggregate ' +
      'statistics (AI score, status, source, tags). Compliant with GDPR "right to be forgotten".',
  })
  @ApiParam({ name: 'id', description: 'Prospect UUID', type: String })
  @ApiResponse({ status: 200, description: 'Prospect anonymized' })
  @ApiResponse({ status: 404, description: 'Prospect not found' })
  async anonymize(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
    @CurrentTenant() tenantId: string,
  ) {
    return this.prospectsService.anonymize(id, tenantId, user.id);
  }
}
