/** Converts a token lifetime in seconds into an absolute timestamp in milliseconds. */
export function tokenExpiresAt(expiresInSeconds: number): number {
  return Date.now() + expiresInSeconds * 1000;
}
