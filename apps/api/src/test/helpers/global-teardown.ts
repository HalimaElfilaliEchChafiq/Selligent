/**
 * Jest global teardown — placeholder for any post-suite cleanup.
 * The test database is wiped on each run via dropSchema: true in
 * createTestApp, so no explicit cleanup is needed here.
 */
export default async function globalTeardown(): Promise<void> {
  // No-op: dropSchema: true in TypeORM config handles cleanup
}
