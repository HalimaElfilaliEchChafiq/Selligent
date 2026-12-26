/**
 * Jest global setup — loads .env.test environment variables before
 * any test suite runs, so createTestApp picks up the test DB credentials.
 */
import * as dotenv from 'dotenv';
import * as path from 'path';

export default async function globalSetup(): Promise<void> {
  // Load .env.test from the api root
  dotenv.config({ path: path.resolve(__dirname, '../../../.env.test') });
  dotenv.config({ path: path.resolve(__dirname, '../../../../.env.test') });

  // Defaults for a machine without .env.test. They must be set here: otherwise
  // ConfigModule falls back to .env and the suites use the dev database.
  process.env.DATABASE_NAME ??= 'selligent_test';
  process.env.JWT_ACCESS_SECRET ??= 'test-only-access-secret';
  process.env.JWT_REFRESH_SECRET ??= 'test-only-refresh-secret';
}
