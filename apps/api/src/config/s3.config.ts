/**
 * S3 / MinIO storage configuration factory.
 * Supports both AWS S3 and self-hosted MinIO via custom endpoint.
 */
import { registerAs } from '@nestjs/config';

export const s3Config = registerAs('s3', () => ({
  endpoint: process.env.S3_ENDPOINT || undefined,
  accessKeyId: process.env.S3_ACCESS_KEY || '',
  secretAccessKey: process.env.S3_SECRET_KEY || '',
  bucketName: process.env.S3_BUCKET_NAME || 'selligent-dev',
  region: process.env.S3_REGION || 'us-east-1',
  forcePathStyle: !!process.env.S3_ENDPOINT, // Required for MinIO
}));
