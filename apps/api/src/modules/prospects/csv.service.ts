/**
 * CsvService — CSV import/export for prospects.
 *
 * Import:
 *  - Uses csv-parser (streaming) for memory efficiency with 1000+ records
 *  - Processes in batches of 100
 *  - Validates each row and checks for duplicates
 *  - Returns detailed summary with imported/skipped/error counts
 *
 * Export:
 *  - Streams all matching prospects to CSV string
 *  - Includes key fields for CRM integration
 */
import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as csvParser from 'csv-parser';
import { Readable } from 'stream';
import { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';

import {
  Prospect,
  ProspectSource,
  ProspectStatus,
} from './entities/prospect.entity';

/** Batch size for bulk inserts during CSV import. */
const IMPORT_BATCH_SIZE = 100;

/** CSV column headers for export. */
const EXPORT_HEADERS = [
  'name',
  'email',
  'phone',
  'company',
  'jobTitle',
  'industry',
  'companySize',
  'country',
  'city',
  'source',
  'status',
  'aiScore',
  'language',
  'linkedinUrl',
  'website',
  'createdAt',
];

export interface CsvImportResult {
  imported: number;
  skipped: number;
  duplicates: Array<{ row: number; email?: string; reason: string }>;
  errors: Array<{ row: number; message: string }>;
  total: number;
}

interface CsvRow {
  name?: string;
  email?: string;
  phone?: string;
  company?: string;
  jobTitle?: string;
  job_title?: string;
  industry?: string;
  companySize?: string;
  company_size?: string;
  country?: string;
  city?: string;
  source?: string;
  language?: string;
  linkedinUrl?: string;
  linkedin_url?: string;
  website?: string;
  [key: string]: string | undefined;
}

@Injectable()
export class CsvService {
  private readonly logger = new Logger(CsvService.name);

  constructor(
    @InjectRepository(Prospect)
    private readonly prospectRepo: Repository<Prospect>,
  ) {}

  // ─── Import ─────────────────────────────────────────────────────────────────

  /**
   * Import prospects from a CSV file buffer.
   *
   * @param tenantId   Tenant scope
   * @param fileBuffer Raw CSV file content
   * @param userId     UUID of the user performing the import
   * @returns          Import summary with counts and error details
   */

  async importCsv(
    tenantId: string,
    fileBuffer: Buffer,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    _userId: string,
  ): Promise<CsvImportResult> {
    const rows = await this.parseCsv(fileBuffer);

    if (rows.length === 0) {
      throw new BadRequestException({
        message: 'CSV file is empty or has no valid rows',
        error: 'EMPTY_CSV',
      });
    }

    const result: CsvImportResult = {
      imported: 0,
      skipped: 0,
      duplicates: [],
      errors: [],
      total: rows.length,
    };

    // Process in batches for memory efficiency
    for (let i = 0; i < rows.length; i += IMPORT_BATCH_SIZE) {
      const batch = rows.slice(i, i + IMPORT_BATCH_SIZE);
      await this.processBatch(tenantId, batch, i, result);
    }

    this.logger.log(
      `CSV import completed for tenant ${tenantId}: ` +
        `${result.imported} imported, ${result.skipped} skipped, ` +
        `${result.duplicates.length} duplicates, ${result.errors.length} errors`,
    );

    return result;
  }

  /**
   * Parse CSV buffer into an array of row objects.
   */
  private parseCsv(fileBuffer: Buffer): Promise<CsvRow[]> {
    return new Promise((resolve, reject) => {
      const rows: CsvRow[] = [];
      const stream = Readable.from(fileBuffer.toString('utf-8'));

      stream
        .pipe(
          csvParser.default
            ? csvParser.default()
            : (csvParser as unknown as () => NodeJS.ReadWriteStream)(),
        )
        .on('data', (row: CsvRow) => rows.push(row))
        .on('end', () => resolve(rows))
        .on('error', (err: Error) => reject(err));
    });
  }

  /**
   * Process a batch of CSV rows: validate, check duplicates, and insert.
   */
  private async processBatch(
    tenantId: string,
    batch: CsvRow[],
    batchOffset: number,
    result: CsvImportResult,
  ): Promise<void> {
    const toInsert: Partial<Prospect>[] = [];

    for (let j = 0; j < batch.length; j++) {
      const row = batch[j];
      const rowNumber = batchOffset + j + 2; // +2 for 1-indexed + header row

      // ── Validate required fields ─────────────────────────────────────────
      const name = row.name?.trim();
      if (!name) {
        result.errors.push({
          row: rowNumber,
          message: 'Missing required field: name',
        });
        result.skipped++;
        continue;
      }

      // ── Validate email format if provided ────────────────────────────────
      const email = row.email?.trim().toLowerCase() || null;
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        result.errors.push({
          row: rowNumber,
          message: `Invalid email format: ${email}`,
        });
        result.skipped++;
        continue;
      }

      // ── Check for duplicates ─────────────────────────────────────────────
      if (email) {
        const existingByEmail = await this.prospectRepo.findOne({
          where: { tenantId, email },
          select: ['id'],
        });
        if (existingByEmail) {
          result.duplicates.push({
            row: rowNumber,
            email,
            reason: 'Email already exists',
          });
          result.skipped++;
          continue;
        }
      }

      const phone = row.phone?.trim() || null;
      if (phone) {
        const existingByPhone = await this.prospectRepo.findOne({
          where: { tenantId, phone },
          select: ['id'],
        });
        if (existingByPhone) {
          result.duplicates.push({
            row: rowNumber,
            email: email ?? undefined,
            reason: 'Phone number already exists',
          });
          result.skipped++;
          continue;
        }
      }

      // ── Map source enum ──────────────────────────────────────────────────
      const sourceStr = row.source?.trim().toLowerCase();
      const source = Object.values(ProspectSource).includes(
        sourceStr as ProspectSource,
      )
        ? (sourceStr as ProspectSource)
        : ProspectSource.MANUAL;

      // ── Build prospect entity ────────────────────────────────────────────
      toInsert.push({
        tenantId,
        name,
        email,
        phone,
        company: row.company?.trim() || null,
        jobTitle: (row.jobTitle ?? row.job_title)?.trim() || null,
        industry: row.industry?.trim() || null,
        companySize: (row.companySize ?? row.company_size)?.trim() || null,
        country: row.country?.trim() || null,
        city: row.city?.trim() || null,
        source,
        language: row.language?.trim() || null,
        linkedinUrl: (row.linkedinUrl ?? row.linkedin_url)?.trim() || null,
        website: row.website?.trim() || null,
        status: ProspectStatus.NEW,
        aiScore: 0,
        metadata: {},
      });
    }

    // ── Bulk insert the batch ────────────────────────────────────────────────
    if (toInsert.length > 0) {
      await this.prospectRepo
        .createQueryBuilder()
        .insert()
        .into(Prospect)
        .values(toInsert as QueryDeepPartialEntity<Prospect>[])
        .execute();

      result.imported += toInsert.length;
    }
  }

  // ─── Export ─────────────────────────────────────────────────────────────────

  /**
   * Export prospects to a CSV string.
   *
   * @param tenantId Tenant scope
   * @param filters  Optional filters (same as list query)
   * @returns        CSV content as a string
   */
  async exportCsv(
    tenantId: string,
    filters?: {
      status?: ProspectStatus;
      source?: ProspectSource;
      assignedToId?: string;
      search?: string;
    },
  ): Promise<string> {
    const qb = this.prospectRepo
      .createQueryBuilder('p')
      .where('p.tenant_id = :tenantId', { tenantId })
      .andWhere('p.deleted_at IS NULL')
      .orderBy('p.created_at', 'DESC');

    if (filters?.status) {
      qb.andWhere('p.status = :status', { status: filters.status });
    }
    if (filters?.source) {
      qb.andWhere('p.source = :source', { source: filters.source });
    }
    if (filters?.assignedToId) {
      qb.andWhere('p.assigned_to_id = :assignedToId', {
        assignedToId: filters.assignedToId,
      });
    }
    if (filters?.search) {
      const term = `%${filters.search.toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(p.name) LIKE :term OR LOWER(p.email) LIKE :term OR LOWER(p.company) LIKE :term)',
        { term },
      );
    }

    const prospects = await qb.getMany();

    // ── Build CSV ───────────────────────────────────────────────────────────
    const lines: string[] = [EXPORT_HEADERS.join(',')];

    for (const p of prospects) {
      const row = EXPORT_HEADERS.map((header) => {
        const value = (p as unknown as Record<string, unknown>)[header];
        if (value === null || value === undefined) return '';

        let str = '';
        if (value instanceof Date) {
          str = value.toISOString();
        } else if (typeof value === 'object') {
          str = JSON.stringify(value);
        } else if (typeof value === 'string') {
          str = value;
        } else if (typeof value === 'number' || typeof value === 'boolean') {
          str = String(value);
        }
        // Spreadsheet formula injection: a value typed by a website visitor
        // such as "=HYPERLINK(...)" must not run when the file is opened
        if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`;
        // Escape CSV values containing commas, quotes, or newlines
        if (str.includes(',') || str.includes('"') || str.includes('\n')) {
          return `"${str.replace(/"/g, '""')}"`;
        }
        return str;
      });
      lines.push(row.join(','));
    }

    return lines.join('\n');
  }
}
