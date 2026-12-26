/**
 * Cryptography utilities.
 * AES-256-GCM encryption and decryption for sensitive data at rest.
 * Uses the ENCRYPTION_KEY environment variable (must be 32 bytes / base64-encoded).
 */
import * as crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12; // 96-bit IV recommended for GCM

function getKey(): Buffer {
  const key = process.env.ENCRYPTION_KEY ?? '';
  // Accept either a 32-char ASCII key or a base64-encoded 32-byte key
  const buf = Buffer.from(key, 'base64');
  if (buf.length === 32) return buf;
  // Fall back to raw bytes (dev key is ASCII 32-char)
  return Buffer.from(key.substring(0, 32), 'utf8');
}

/**
 * Encrypts plaintext using AES-256-GCM.
 * Returns a base64-encoded string: iv:authTag:ciphertext
 */
export function encrypt(plaintext: string): string {
  const key = getKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return [iv, authTag, encrypted].map((b) => b.toString('base64')).join(':');
}

/**
 * Decrypts an AES-256-GCM encrypted string produced by `encrypt()`.
 */
export function decrypt(ciphertext: string): string {
  const key = getKey();
  const [ivB64, authTagB64, encryptedB64] = ciphertext.split(':');

  const iv = Buffer.from(ivB64, 'base64');
  const authTag = Buffer.from(authTagB64, 'base64');
  const encrypted = Buffer.from(encryptedB64, 'base64');

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString(
    'utf8',
  );
}

/** Hashes a value using SHA-256 (for non-reversible fingerprinting) */
export function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}
