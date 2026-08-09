/**
 * TokenEncryptionUtil — AES-256-GCM symmetric encryption for OAuth tokens.
 *
 * Tokens (access + refresh) are encrypted before storage so they are
 * protected at rest even if the database is compromised.
 *
 * Key: CALENDAR_ENCRYPTION_KEY env variable (32-byte hex string, 64 chars).
 *       Generate with: openssl rand -hex 32
 */
import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12; // 96-bit IV recommended for GCM
const TAG_BYTES = 16;

export class TokenEncryptionUtil {
  /**
   * Encrypt plaintext token.
   * @returns  Base64 string: iv(12B) + authTag(16B) + ciphertext
   */
  static encrypt(plaintext: string, keyHex: string): string {
    const key = Buffer.from(keyHex, 'hex');
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, key, iv);

    const encrypted = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();

    return Buffer.concat([iv, tag, encrypted]).toString('base64');
  }

  /**
   * Decrypt a token previously encrypted with encrypt().
   */
  static decrypt(ciphertext: string, keyHex: string): string {
    const buf = Buffer.from(ciphertext, 'base64');
    const iv = buf.subarray(0, IV_BYTES);
    const tag = buf.subarray(IV_BYTES, IV_BYTES + TAG_BYTES);
    const encrypted = buf.subarray(IV_BYTES + TAG_BYTES);

    const decipher = createDecipheriv(
      ALGORITHM,
      Buffer.from(keyHex, 'hex'),
      iv,
    );
    decipher.setAuthTag(tag);

    return Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]).toString('utf8');
  }
}
