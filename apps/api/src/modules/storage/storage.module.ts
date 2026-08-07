/**
 * StorageModule — configures the AWS S3 / MinIO client and exports StorageService.
 *
 * On module initialization (onModuleInit) it ensures the S3 bucket exists,
 * creating it automatically if this is the first startup.
 *
 * Configuration is read from the 's3' config namespace (s3.config.ts):
 *   S3_ENDPOINT    — MinIO URL (e.g. http://localhost:9000)
 *   S3_ACCESS_KEY  — MinIO / AWS access key
 *   S3_SECRET_KEY  — MinIO / AWS secret key
 *   S3_BUCKET_NAME — Bucket name (default: 'selligent-dev')
 *   S3_REGION      — AWS region (default: 'us-east-1')
 *
 * Usage in other modules:
 *   @Module({ imports: [StorageModule] })
 *   class MyModule {}
 *
 *   constructor(private readonly storageService: StorageService) {}
 */
import { Module, OnModuleInit, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { S3Client } from '@aws-sdk/client-s3';

import { StorageService, S3_CLIENT, S3_BUCKET } from './storage.service';

@Module({
  providers: [
    // ── S3 Client factory ──────────────────────────────────────────────────
    {
      provide: S3_CLIENT,
      inject: [ConfigService],
      useFactory: (configService: ConfigService): S3Client => {
        const endpoint = configService.get<string>('s3.endpoint');
        const accessKeyId = configService.get<string>('s3.accessKeyId', '');
        const secretAccessKey = configService.get<string>(
          's3.secretAccessKey',
          '',
        );
        const region = configService.get<string>('s3.region', 'us-east-1');
        const forcePathStyle = configService.get<boolean>(
          's3.forcePathStyle',
          false,
        );

        return new S3Client({
          region,
          // Custom endpoint is only set for MinIO / non-AWS S3-compatible storage.
          // Omitting it entirely (undefined) falls back to the standard AWS endpoint.
          ...(endpoint ? { endpoint } : {}),
          credentials: { accessKeyId, secretAccessKey },
          // forcePathStyle MUST be true for MinIO (bucket name in URL path, not subdomain)
          forcePathStyle,
        });
      },
    },

    // ── Bucket name token ──────────────────────────────────────────────────
    {
      provide: S3_BUCKET,
      inject: [ConfigService],
      useFactory: (configService: ConfigService): string =>
        configService.get<string>('s3.bucketName', 'selligent-dev'),
    },

    StorageService,
  ],
  exports: [StorageService],
})
export class StorageModule implements OnModuleInit {
  private readonly logger = new Logger(StorageModule.name);

  constructor(private readonly storageService: StorageService) {}

  /**
   * Runs once after the module's providers have been resolved.
   * Creates the S3 bucket on first startup if it doesn't exist.
   */
  async onModuleInit(): Promise<void> {
    try {
      await this.storageService.ensureBucketExists();
    } catch (err: unknown) {
      // Log and continue — a missing bucket shouldn't crash the API at startup.
      // The first upload attempt will surface a clearer error.
      this.logger.error(
        `Failed to ensure bucket exists: ${(err as Error).message}`,
        (err as Error).stack,
      );
    }
  }
}
