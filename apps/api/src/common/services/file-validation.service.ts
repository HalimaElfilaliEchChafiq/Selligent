/**
 * FileValidationService — validates uploaded files before storage.
 *
 * Defence-in-depth strategy:
 *  1. Validate file extension against allowlist
 *  2. Validate MIME type reported by multer
 *  3. Validate magic bytes (file header) to catch MIME spoofing
 *  4. Enforce maximum file size
 *  5. Generate a safe random storage key (no user-controlled path components)
 *  6. Virus scan integration point (EICAR test + placeholder for real AV)
 *
 * Never trust client-provided MIME or filename alone.
 */
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import * as path from 'path';
import * as crypto from 'crypto';
import * as mime from 'mime-types';

/** Maximum upload size: 50 MB */
export const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024;

/** Allowed file extensions → expected MIME prefixes */
const ALLOWED_EXTENSIONS: Record<string, string[]> = {
  '.pdf': ['application/pdf'],
  '.docx': [
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ],
  '.doc': ['application/msword'],
  '.xlsx': [
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ],
  '.xls': ['application/vnd.ms-excel'],
  '.csv': ['text/csv', 'text/plain', 'application/csv'],
  '.txt': ['text/plain'],
  '.md': ['text/plain', 'text/markdown'],
};

/** Magic-byte signatures for common file types */
const MAGIC_BYTES: Array<{ signature: Buffer; mime: string }> = [
  { signature: Buffer.from([0x25, 0x50, 0x44, 0x46]), mime: 'application/pdf' }, // %PDF
  { signature: Buffer.from([0x50, 0x4b, 0x03, 0x04]), mime: 'application/zip' }, // PK (docx/xlsx are zip)
  { signature: Buffer.from([0x50, 0x4b, 0x05, 0x06]), mime: 'application/zip' },
  {
    signature: Buffer.from([0xd0, 0xcf, 0x11, 0xe0]),
    mime: 'application/msword',
  }, // Compound doc (doc/xls)
];

/** The signature each binary extension must start with */
const EXPECTED_MAGIC: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.docx': 'application/zip',
  '.xlsx': 'application/zip',
  '.doc': 'application/msword',
  '.xls': 'application/msword',
};

/** Executables and scripts are never accepted, whatever their name */
const EXECUTABLE_SIGNATURES: Buffer[] = [
  Buffer.from([0x4d, 0x5a]), // MZ — Windows .exe/.dll
  Buffer.from([0x7f, 0x45, 0x4c, 0x46]), // ELF — Linux
  Buffer.from([0xfe, 0xed, 0xfa, 0xce]), // Mach-O
  Buffer.from([0xfe, 0xed, 0xfa, 0xcf]),
  Buffer.from([0xcf, 0xfa, 0xed, 0xfe]),
  Buffer.from([0xca, 0xfe, 0xba, 0xbe]), // Mach-O universal / Java class
  Buffer.from('#!'), // shell scripts
];

/** EICAR test string — detects placeholder AV integration */
const EICAR_SIGNATURE =
  'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';

export interface ValidationResult {
  safeFilename: string;
  detectedMime: string;
  extension: string;
  sizeBytes: number;
}

@Injectable()
export class FileValidationService {
  private readonly logger = new Logger(FileValidationService.name);

  validate(file: Express.Multer.File): ValidationResult {
    // 1. Size check (belt-and-suspenders; multer also enforces this)
    if (file.size > MAX_FILE_SIZE_BYTES) {
      throw new BadRequestException(
        `File too large (max ${MAX_FILE_SIZE_BYTES / 1024 / 1024} MB)`,
      );
    }

    // 2. Extension allowlist (lowercase, no path traversal via extname)
    const originalExt = path.extname(file.originalname).toLowerCase();
    const allowedMimes = ALLOWED_EXTENSIONS[originalExt];
    if (!allowedMimes) {
      throw new BadRequestException(
        `File type '${originalExt}' is not supported. Allowed: ${Object.keys(ALLOWED_EXTENSIONS).join(', ')}`,
      );
    }

    // 3. Client MIME must be in the allowlist for the extension
    const clientMime = (file.mimetype ?? '').toLowerCase();
    if (!allowedMimes.includes(clientMime)) {
      // Allow text/plain for CSV/TXT — common browser inconsistency
      const isTextFallback =
        clientMime === 'text/plain' &&
        (originalExt === '.csv' ||
          originalExt === '.txt' ||
          originalExt === '.md');
      if (!isTextFallback) {
        this.logger.warn('MIME type mismatch on upload', {
          ext: originalExt,
          clientMime,
        });
        throw new BadRequestException(
          `MIME type '${clientMime}' does not match extension '${originalExt}'`,
        );
      }
    }

    // 4. Magic-byte validation (detect MIME spoofing)
    const detectedMime = this.detectMimeFromBytes(file.buffer, originalExt);

    // 5. EICAR test (placeholder for real antivirus scanner)
    this.checkForVirus(file.buffer);

    // 6. Generate a safe, random storage key — NO user-controlled path segments
    const safeFilename = this.generateSafeKey(originalExt);

    return {
      safeFilename,
      detectedMime,
      extension: originalExt,
      sizeBytes: file.size,
    };
  }

  /**
   * Inspect file header bytes to verify the real file type. The content
   * must match the extension: an executable renamed to .pdf is rejected.
   */
  private detectMimeFromBytes(buffer: Buffer, ext: string): string {
    const head = buffer.subarray(0, 8);
    if (
      EXECUTABLE_SIGNATURES.some((sig) =>
        head.subarray(0, sig.length).equals(sig),
      )
    ) {
      this.logger.warn('Executable content rejected', { ext });
      throw new BadRequestException(
        'File content is not allowed (executable or script detected)',
      );
    }

    // Text files have no magic bytes: they must simply not be binary
    const textExtensions = ['.txt', '.csv', '.md'];
    if (textExtensions.includes(ext)) {
      if (buffer.subarray(0, 8192).includes(0)) {
        throw new BadRequestException(
          `File content does not match its extension '${ext}'`,
        );
      }
      return `text/${ext === '.md' ? 'markdown' : 'plain'}`;
    }

    const detected = MAGIC_BYTES.find(
      ({ signature }) =>
        buffer.length >= signature.length &&
        buffer.subarray(0, signature.length).equals(signature),
    )?.mime;

    const expected = EXPECTED_MAGIC[ext];
    if (expected && detected !== expected) {
      this.logger.warn('File content does not match extension', {
        ext,
        detected: detected ?? 'unknown',
      });
      throw new BadRequestException(
        `File content does not match its extension '${ext}'`,
      );
    }

    return detected ?? (mime.lookup(ext) || 'application/octet-stream');
  }

  /** Placeholder virus scan — detects EICAR test string, logs ClamAV hook point */
  private checkForVirus(buffer: Buffer): void {
    const content = buffer.toString('utf8', 0, Math.min(buffer.length, 1024));
    if (content.includes(EICAR_SIGNATURE)) {
      this.logger.error('EICAR test file detected — rejecting upload');
      throw new BadRequestException('File failed security scan');
    }
    // TODO: Integrate ClamAV / cloud AV scanner here.
    // Example: await clamav.scanBuffer(buffer);
  }

  /**
   * Generate a safe random storage key.
   * Format: documents/<uuid>/<random-hex>.<ext>
   * Never includes the original filename to prevent path traversal.
   */
  private generateSafeKey(ext: string): string {
    const random = crypto.randomBytes(16).toString('hex');
    const folder = crypto.randomUUID();
    return `documents/${folder}/${random}${ext}`;
  }
}
