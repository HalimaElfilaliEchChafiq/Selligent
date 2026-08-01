/**
 * Shared formatting utilities for currency, dates, phone numbers, and names.
 * These run in both Node.js and browser environments.
 */

// ─── Currency ─────────────────────────────────────────────────────────────────

/**
 * Formats a numeric amount as a localized currency string.
 * @example formatCurrency(1234.5, 'USD') → '$1,234.50'
 */
export function formatCurrency(
  amount: number,
  currency: string = 'USD',
  locale: string = 'en-US',
): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

/**
 * Formats a number with thousands separators.
 * @example formatNumber(1234567) → '1,234,567'
 */
export function formatNumber(value: number, locale: string = 'en-US'): string {
  return new Intl.NumberFormat(locale).format(value);
}

/**
 * Formats a percentage value.
 * @example formatPercent(0.1234) → '12.34%'
 */
export function formatPercent(value: number, decimals: number = 1): string {
  return `${(value * 100).toFixed(decimals)}%`;
}

// ─── Dates ────────────────────────────────────────────────────────────────────

/**
 * Formats a date to a human-readable local string.
 * @example formatDate(new Date()) → 'Jan 15, 2026'
 */
export function formatDate(
  date: Date | string,
  locale: string = 'en-US',
  options?: Intl.DateTimeFormatOptions,
): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return new Intl.DateTimeFormat(
    locale,
    options ?? {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    },
  ).format(d);
}

/**
 * Formats a date + time.
 * @example formatDateTime(new Date()) → 'Jan 15, 2026, 3:45 PM'
 */
export function formatDateTime(date: Date | string, locale: string = 'en-US'): string {
  return formatDate(date, locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Returns a relative time string.
 * @example formatRelativeTime(new Date(Date.now() - 60000)) → '1 minute ago'
 */
export function formatRelativeTime(date: Date | string, locale: string = 'en-US'): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const diffSeconds = Math.round((d.getTime() - Date.now()) / 1000);

  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });

  const thresholds: [number, Intl.RelativeTimeFormatUnit][] = [
    [60, 'second'],
    [3600, 'minute'],
    [86400, 'hour'],
    [604800, 'day'],
    [2592000, 'week'],
    [31536000, 'month'],
  ];

  let value = diffSeconds;
  let unit: Intl.RelativeTimeFormatUnit = 'second';

  for (const [threshold, u] of thresholds) {
    if (Math.abs(diffSeconds) < threshold) break;
    value = Math.round(diffSeconds / (threshold / (unit === 'second' ? 1 : 1)));
    unit = u;
  }

  return rtf.format(value, unit);
}

// ─── Phone ────────────────────────────────────────────────────────────────────

/**
 * Formats a raw phone number string for display (basic formatting).
 * @example formatPhone('+12125551234') → '+1 (212) 555-1234'
 */
export function formatPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) {
    return `+1 (${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7)}`;
  }
  // For international numbers, just add spacing
  return phone.startsWith('+') ? phone : `+${phone}`;
}

// ─── Names ────────────────────────────────────────────────────────────────────

/**
 * Returns the display name for a user object.
 */
export function formatFullName(firstName: string, lastName: string): string {
  return `${firstName} ${lastName}`.trim();
}

/**
 * Returns user initials from first and last name.
 * @example getInitials('Halima', 'El Filali') → 'HE'
 */
export function getInitials(firstName: string, lastName: string): string {
  return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
}

// ─── File size ────────────────────────────────────────────────────────────────

/**
 * Formats bytes into a human-readable file size string.
 * @example formatFileSize(1048576) → '1.0 MB'
 */
export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
}
