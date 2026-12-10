/**
 * Deterministic helpers for the tool planner.
 *
 * Small local models (7-8B) are unreliable at date arithmetic ("lundi
 * prochain" became the wrong day) and sometimes forget to save contact
 * details given together with another request. These helpers compute what
 * code can compute exactly; the tool executor still validates everything.
 */

const FR_DAYS = [
  'dimanche',
  'lundi',
  'mardi',
  'mercredi',
  'jeudi',
  'vendredi',
  'samedi',
];
const EN_DAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];
const ES_DAYS = [
  'domingo',
  'lunes',
  'martes',
  'miércoles',
  'jueves',
  'viernes',
  'sábado',
];

const RELATIVE: Array<[RegExp, number]> = [
  [/\b(après-demain|apres-demain|day after tomorrow|pasado mañana)\b/, 2],
  [/\b(demain|tomorrow|mañana)\b/, 1],
  [/\b(aujourd'hui|aujourd’hui|today|hoy)\b/, 0],
];

/** Calendar date (Y, M, D) of "now" in the tenant timezone. */
function localToday(timezone: string, now: Date): Date {
  let iso: string;
  try {
    iso = new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(now);
  } catch {
    iso = now.toISOString().slice(0, 10);
  }
  return new Date(`${iso}T12:00:00Z`);
}

function describe(d: Date): string {
  const weekday = EN_DAYS[d.getUTCDay()]!;
  return `${weekday[0]!.toUpperCase()}${weekday.slice(1)} ${d.toISOString().slice(0, 10)}`;
}

/**
 * Resolve relative day words of the message to exact dates, e.g.
 * ['"lundi prochain" = Monday 2026-12-14'].
 */
export function dateHints(
  text: string,
  timezone: string,
  now: Date = new Date(),
): string[] {
  const t = text.toLowerCase();
  const today = localToday(timezone, now);
  const hints: string[] = [];
  const plus = (n: number) => new Date(today.getTime() + n * 86_400_000);

  for (const [re, days] of RELATIVE) {
    const m = t.match(re);
    // "demain" inside "après-demain" is handled by the first rule
    if (m && !hints.some((h) => h.includes(m[0]))) {
      if (
        days === 1 &&
        /après-demain|apres-demain|day after tomorrow|pasado mañana/.test(t)
      ) {
        continue;
      }
      hints.push(`"${m[0]}" = ${describe(plus(days))}`);
    }
  }

  for (const names of [FR_DAYS, EN_DAYS, ES_DAYS]) {
    names.forEach((name, weekday) => {
      const re = new RegExp(
        `(?:^|[^\\p{L}])((?:next\\s+|el\\s+próximo\\s+)?${name}(?:\\s+(?:prochain|próximo|que\\s+viene))?)(?![\\p{L}])(?!\\s*\\d)`,
        'u',
      );
      const m = t.match(re);
      if (!m) return;
      // A weekday followed by a day number ("mardi 22") is an absolute date:
      // no hint, the model reads it as written.
      // Next occurrence strictly after today (same weekday -> next week)
      const delta = (weekday - today.getUTCDay() + 7) % 7 || 7;
      hints.push(`"${m[1]}" = ${describe(plus(delta))}`);
    });
  }
  return hints;
}

const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const PHONE_RE = /(?:\+|00)?\d[\d .-]{7,}\d/;
const NAME_RE =
  /(?:^|[\s,.;!?])(?:[Jj]e m['’]appelle|[Jj]e suis|[Mm]on nom est|[Mm]y name is|I am|I['’]m|[Mm]e llamo|[Ss]oy)\s+([\p{Lu}][\p{L}'’-]+(?:\s+[\p{Lu}][\p{L}'’-]+){0,3})/u;

/**
 * Contact details written in the message, to save even when the model did
 * not call save_contact_info. Values are copied verbatim from the text.
 */
export function extractContact(text: string): {
  name?: string;
  email?: string;
  phone?: string;
} {
  const out: { name?: string; email?: string; phone?: string } = {};
  const email = text.match(EMAIL_RE)?.[0];
  if (email) out.email = email;
  const phone = text.replace(EMAIL_RE, ' ').match(PHONE_RE)?.[0];
  if (phone && phone.replace(/\D/g, '').length >= 9) out.phone = phone.trim();
  const name = text.match(NAME_RE)?.[1];
  if (name) out.name = name.trim();
  return out;
}
