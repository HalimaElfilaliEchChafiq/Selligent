/**
 * Date utilities.
 * UTC-aware date helpers for consistent timestamp handling across the application.
 */

/** Returns the current UTC date-time as a Date object */
export function nowUtc(): Date {
  return new Date();
}

/** Formats a Date to ISO 8601 string in UTC */
export function toIsoString(date: Date): string {
  return date.toISOString();
}

/** Adds a given number of seconds to a date */
export function addSeconds(date: Date, seconds: number): Date {
  return new Date(date.getTime() + seconds * 1000);
}

/** Adds a given number of days to a date */
export function addDays(date: Date, days: number): Date {
  return addSeconds(date, days * 86400);
}

/** Returns true if the given date is in the past */
export function isPast(date: Date): boolean {
  return date.getTime() < Date.now();
}

/** Returns true if the given date is in the future */
export function isFuture(date: Date): boolean {
  return date.getTime() > Date.now();
}

/** Parses an expiry string like '15m', '7d', '1h' into seconds */
export function parseExpiry(expiry: string): number {
  const match = expiry.match(/^(\d+)(s|m|h|d)$/);
  if (!match) throw new Error(`Invalid expiry format: ${expiry}`);

  const value = parseInt(match[1], 10);
  const unit = match[2];

  const multipliers: Record<string, number> = {
    s: 1,
    m: 60,
    h: 3600,
    d: 86400,
  };

  return value * (multipliers[unit] ?? 1);
}
