/**
 * DataNormalizer — canonical data normalization utilities for CRM sync.
 *
 * Ensures consistent data format regardless of source CRM.
 *
 * Normalization rules:
 *  - Phone numbers → E.164 (best-effort, requires country hint)
 *  - Email → lowercase + trim
 *  - Dates → ISO 8601 UTC Date objects
 *  - Names → title-cased, trimmed
 *  - Strings → trimmed, null if empty
 */

const PHONE_DIGITS_RE = /\D/g;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class DataNormalizer {
  /**
   * Normalize an email address — lowercase + trim.
   * Returns null if invalid.
   */
  static email(value: unknown): string | null {
    if (!value || typeof value !== 'string') return null;
    const normalized = value.trim().toLowerCase();
    return EMAIL_RE.test(normalized) ? normalized : null;
  }

  /**
   * Normalize a phone number to E.164 format (best-effort).
   * If the number already starts with +, strip non-digits and re-prepend +.
   * Otherwise, uses countryCode prefix (default US: +1).
   */
  static phone(value: unknown, countryCode = '1'): string | null {
    if (!value || typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!trimmed) return null;

    const digits = trimmed.replace(PHONE_DIGITS_RE, '');
    if (!digits || digits.length < 7) return null;

    if (trimmed.startsWith('+')) {
      return `+${digits}`;
    }

    // Remove leading country code if already present
    const withCountry = digits.startsWith(countryCode)
      ? `+${digits}`
      : `+${countryCode}${digits}`;

    return withCountry;
  }

  /**
   * Parse a date from various formats → UTC Date.
   * Returns null if unparseable.
   */
  static date(value: unknown): Date | null {
    if (!value) return null;
    if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
    if (typeof value === 'number') {
      const d = new Date(value);
      return isNaN(d.getTime()) ? null : d;
    }
    if (typeof value === 'string') {
      const d = new Date(value);
      return isNaN(d.getTime()) ? null : d;
    }
    return null;
  }

  /**
   * Normalize a string field — trim + null if empty.
   */
  static str(value: unknown): string | null {
    if (!value || typeof value !== 'string') return null;
    return value.trim() || null;
  }

  /**
   * Normalize a numeric value — returns 0 if not a finite number.
   */
  static num(value: unknown, defaultValue = 0): number {
    const n = Number(value);
    return isFinite(n) ? n : defaultValue;
  }

  /**
   * Split a full name into first + last.
   * Uses first token as first name, rest as last name.
   */
  static splitName(fullName: string): { firstName: string; lastName: string } {
    const parts = fullName.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return { firstName: 'Unknown', lastName: '' };
    if (parts.length === 1) return { firstName: parts[0], lastName: '' };
    return { firstName: parts[0], lastName: parts.slice(1).join(' ') };
  }

  /**
   * Compare two records for last-write-wins conflict resolution.
   * Returns true if externalUpdatedAt is newer than localUpdatedAt.
   */
  static externalIsNewer(
    externalUpdatedAt: Date | null,
    localUpdatedAt: Date | null,
  ): boolean {
    if (!externalUpdatedAt) return false;
    if (!localUpdatedAt) return true;
    return externalUpdatedAt.getTime() > localUpdatedAt.getTime();
  }
}
