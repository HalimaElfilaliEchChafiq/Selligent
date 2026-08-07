/**
 * StorageService — S3/MinIO file storage operations.
 *
 * All public methods accept fully-qualified keys.
 * Use StorageService.buildKey() to create tenant-prefixed keys before calling:
 *   key = StorageService.buildKey(tenantId, 'documents', filename)
 *   → '{tenantId}/documents/{uuid}/{filename}'
 *
 * The S3Client is pre-configured at module startup (StorageModule) and the
 * bucket is auto-created if it doesn't exist.
 */
import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  CreateBucketCommand,
  HeadBucketCommand,
  ListObjectsV2CommandOutput,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Readable } from 'stream';
import { randomUUID } from 'crypto';

/** Injection token for the configured S3Client */
export const S3_CLIENT = 'S3_CLIENT';
/** Injection token for the bucket name string */
export const S3_BUCKET = 'S3_BUCKET';

// ─── File Validation ──────────────────────────────────────────────────────────

/** Maximum upload size in bytes (50 MB). */
export const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024;

/**
 * MIME types allowed for upload.
 * Covers PDFs, Office documents, CSV/plain text, and common image formats.
 */
export const ALLOWED_MIME_TYPES: ReadonlySet<string> = new Set([
  'application/pdf',
  // Word / Excel / PowerPoint (Office Open XML)
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  // Legacy Office formats
  'application/msword',
  'application/vnd.ms-excel',
  'application/vnd.ms-powerpoint',
  // Text
  'text/csv',
  'text/plain',
  // Images
  'image/jpeg',
  'image/png',
  'image/webp',
]);

// ─── Result Shapes ────────────────────────────────────────────────────────────

export interface UploadResult {
  /** Full S3 key of the uploaded object. */
  key: string;
  /** Content-Type that was stored. */
  contentType: string;
  /** File size in bytes. */
  size: number;
  /** ETag returned by S3 (useful for CDN cache busting). */
  etag: string | undefined;
}

export interface ListObjectsResult {
  /** Relative key of the object. */
  key: string;
  /** Size in bytes. */
  size: number;
  /** Last modified timestamp. */
  lastModified: Date | undefined;
}

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);

  constructor(
    @Inject(S3_CLIENT) private readonly s3: S3Client,
    @Inject(S3_BUCKET) private readonly bucket: string,
  ) {}

  // ─── Key Builder ──────────────────────────────────────────────────────────

  /**
   * Build a canonical S3 key for a file.
   * Format: {tenantId}/{module}/{uuid}/{originalFilename}
   *
   * @example
   * StorageService.buildKey('tenant-abc', 'documents', 'report.pdf')
   * // → 'tenant-abc/documents/550e8400-e29b/report.pdf'
   */
  static buildKey(
    tenantId: string,
    module: string,
    originalFilename: string,
  ): string {
    const uuid = randomUUID().split('-').slice(0, 2).join('-');
    // Sanitise the filename — strip path separators and non-printable chars
    const safeFilename = originalFilename
      .replace(/[/\\]/g, '_')
      .replace(/[^\w.\-]/g, '_');
    return `${tenantId}/${module}/${uuid}/${safeFilename}`;
  }

  // ─── Validation ───────────────────────────────────────────────────────────

  /**
   * Validate a file before upload.
   * Throws BadRequestException on MIME-type or size violations.
   */
  validateFile(
    contentType: string,
    sizeBytes: number,
    maxSizeBytes = MAX_FILE_SIZE_BYTES,
  ): void {
    if (!ALLOWED_MIME_TYPES.has(contentType)) {
      throw new BadRequestException({
        message: `File type '${contentType}' is not allowed`,
        error: 'INVALID_FILE_TYPE',
        details: { allowed: [...ALLOWED_MIME_TYPES] },
      });
    }

    if (sizeBytes > maxSizeBytes) {
      const maxMb = maxSizeBytes / 1024 / 1024;
      const fileMb = (sizeBytes / 1024 / 1024).toFixed(2);
      throw new BadRequestException({
        message: `File size ${fileMb}MB exceeds the ${maxMb}MB limit`,
        error: 'FILE_TOO_LARGE',
        details: { maxBytes: maxSizeBytes, actualBytes: sizeBytes },
      });
    }
  }

  // ─── Upload ───────────────────────────────────────────────────────────────

  /**
   * Upload a file buffer directly to S3/MinIO.
   *
   * The key is expected to be pre-built using StorageService.buildKey().
   * The tenantId parameter is used only for logging / audit purposes here;
   * it should already be embedded in the key.
   *
   * @param file        Raw file bytes
   * @param key         Full S3 object key (tenant-prefixed)
   * @param contentType MIME type (e.g. 'application/pdf')
   * @param tenantId    Owning tenant UUID (for logging)
   * @returns           Upload result with key, contentType, size, and etag
   */
  async upload(
    file: Buffer,
    key: string,
    contentType: string,
    tenantId: string,
  ): Promise<UploadResult> {
    this.logger.log(
      `Uploading ${key} (${file.length} bytes) for tenant ${tenantId}`,
    );

    const response = await this.s3.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: file,
        ContentType: contentType,
        ContentLength: file.length,
        Metadata: {
          tenantId,
          uploadedAt: new Date().toISOString(),
        },
      }),
    );

    this.logger.log(`Upload complete: ${key}`);

    return {
      key,
      contentType,
      size: file.length,
      etag: response.ETag,
    };
  }

  // ─── Download ─────────────────────────────────────────────────────────────

  /**
   * Download an object from S3 as a Node.js Readable stream.
   * Stream the result directly into an HTTP response with res.pipe().
   *
   * @throws NotFoundException if the object does not exist
   */
  async download(key: string): Promise<Readable> {
    this.logger.log(`Downloading: ${key}`);

    try {
      const response = await this.s3.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: key,
        }),
      );

      if (!response.Body) {
        throw new NotFoundException({
          message: `File not found: ${key}`,
          error: 'FILE_NOT_FOUND',
        });
      }

      return response.Body as Readable;
    } catch (err: unknown) {
      const code = (err as { name?: string }).name;
      if (code === 'NoSuchKey' || code === 'NotFound') {
        throw new NotFoundException({
          message: `File not found: ${key}`,
          error: 'FILE_NOT_FOUND',
        });
      }
      throw err;
    }
  }

  // ─── Delete ───────────────────────────────────────────────────────────────

  /**
   * Permanently delete an object from S3.
   * Silently succeeds if the key does not exist (S3 idempotent behaviour).
   */
  async delete(key: string): Promise<void> {
    this.logger.log(`Deleting: ${key}`);

    await this.s3.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );

    this.logger.log(`Deleted: ${key}`);
  }

  // ─── Presigned URLs ───────────────────────────────────────────────────────

  /**
   * Generate a presigned URL for direct client-side upload.
   *
   * The client uploads directly to S3, bypassing your API server — ideal for
   * large files. The server only receives the resulting key afterwards.
   *
   * @param key         Target S3 key (must already be tenant-prefixed)
   * @param contentType MIME type that the client MUST use in Content-Type header
   * @param expiresIn   Seconds until the URL expires (default 15 min)
   */
  async getPresignedUploadUrl(
    key: string,
    contentType: string,
    expiresIn = 900,
  ): Promise<string> {
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: contentType,
    });

    const url = await getSignedUrl(this.s3, command, { expiresIn });

    this.logger.debug(
      `Presigned upload URL generated for ${key} (${expiresIn}s)`,
    );
    return url;
  }

  /**
   * Generate a presigned URL for secure, time-limited file download.
   *
   * @param key       Full S3 key of the object
   * @param expiresIn Seconds until the URL expires (default 1 hour)
   */
  async getPresignedDownloadUrl(
    key: string,
    expiresIn = 3600,
  ): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
    });

    const url = await getSignedUrl(this.s3, command, { expiresIn });

    this.logger.debug(
      `Presigned download URL generated for ${key} (${expiresIn}s)`,
    );
    return url;
  }

  // ─── List Objects ─────────────────────────────────────────────────────────

  /**
   * List all objects under a given key prefix.
   * Handles S3 pagination automatically (up to 10 000 objects).
   *
   * @param prefix  Usually '{tenantId}/' or '{tenantId}/{module}/'
   * @returns       Flat list of objects with key, size, and lastModified
   */
  async listObjects(prefix: string): Promise<ListObjectsResult[]> {
    const results: ListObjectsResult[] = [];
    let continuationToken: string | undefined;

    do {
      const response: ListObjectsV2CommandOutput = await this.s3.send(
        new ListObjectsV2Command({
          Bucket: this.bucket,
          Prefix: prefix,
          ContinuationToken: continuationToken,
        }),
      );

      for (const obj of response.Contents ?? []) {
        if (obj.Key) {
          results.push({
            key: obj.Key,
            size: obj.Size ?? 0,
            lastModified: obj.LastModified,
          });
        }
      }

      continuationToken = response.NextContinuationToken;
    } while (continuationToken);

    return results;
  }

  // ─── Object Metadata ──────────────────────────────────────────────────────

  /**
   * Retrieve the size (in bytes) of an object without downloading it.
   *
   * @throws NotFoundException if the key does not exist
   */
  async getObjectSize(key: string): Promise<number> {
    try {
      const response = await this.s3.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: key,
        }),
      );
      return response.ContentLength ?? 0;
    } catch (err: unknown) {
      const code = (err as { name?: string }).name;
      if (code === 'NotFound' || code === 'NoSuchKey') {
        throw new NotFoundException({
          message: `File not found: ${key}`,
          error: 'FILE_NOT_FOUND',
        });
      }
      throw err;
    }
  }

  // ─── Bucket Lifecycle ─────────────────────────────────────────────────────

  /**
   * Ensure the configured bucket exists.
   * Called once at module startup — creates the bucket if missing.
   * Safe to call multiple times (idempotent).
   */
  async ensureBucketExists(): Promise<void> {
    try {
      await this.s3.send(new HeadBucketCommand({ Bucket: this.bucket }));
      this.logger.log(`Bucket '${this.bucket}' already exists`);
    } catch (err: unknown) {
      const code = (err as { name?: string }).name;
      if (code === 'NotFound' || code === '404' || code === 'NoSuchBucket') {
        this.logger.log(`Bucket '${this.bucket}' not found — creating...`);
        await this.s3.send(new CreateBucketCommand({ Bucket: this.bucket }));
        this.logger.log(`Bucket '${this.bucket}' created successfully`);
      } else {
        // Re-throw unexpected errors (auth failure, network error, etc.)
        throw err;
      }
    }
  }
}
