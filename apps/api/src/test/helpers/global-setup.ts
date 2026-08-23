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
}
