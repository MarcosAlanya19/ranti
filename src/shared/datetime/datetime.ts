// Only module allowed to construct `new Date()` for "now" (enforced in eslint.config.js).
// Client only captures the instant and formats it; date math lives in Postgres.
const LIMA_TIME_ZONE = 'America/Lima';

export function nowIso(): string {
  return new Date().toISOString();
}

// Intl's es-PE formatter separates "a. m."/"p. m." with a non-breaking space
// (U+00A0); normalized here to a regular ASCII space, mirroring shared/money's
// currency-symbol normalization.
const NON_BREAKING_SPACE = String.fromCharCode(0xa0);
function normalizeSpaces(formatted: string): string {
  return formatted.split(NON_BREAKING_SPACE).join(String.fromCharCode(0x20));
}

const dateTimeFormatter = new Intl.DateTimeFormat('es-PE', {
  timeZone: LIMA_TIME_ZONE,
  dateStyle: 'medium',
  timeStyle: 'short',
});

const dateFormatter = new Intl.DateTimeFormat('es-PE', {
  timeZone: LIMA_TIME_ZONE,
  dateStyle: 'medium',
});

// A date-only string ('YYYY-MM-DD') is a calendar day, not an instant. Date parses
// it as UTC midnight, which is still the PREVIOUS day in Lima.
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const calendarDayFormatter = new Intl.DateTimeFormat('es-PE', {
  timeZone: 'UTC',
  dateStyle: 'medium',
});

const longDateFormatter = new Intl.DateTimeFormat('es-PE', {
  timeZone: LIMA_TIME_ZONE,
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

const dayPartsFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: LIMA_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const hourFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: LIMA_TIME_ZONE,
  hour: 'numeric',
  hour12: false,
});

export function formatDateTime(iso: string): string {
  return normalizeSpaces(dateTimeFormatter.format(new Date(iso)));
}

export function formatDate(iso: string): string {
  const formatter = DATE_ONLY.test(iso) ? calendarDayFormatter : dateFormatter;
  return normalizeSpaces(formatter.format(new Date(iso)));
}

export function formatTodayLong(): string {
  return normalizeSpaces(longDateFormatter.format(new Date()));
}

// Lima has no DST (fixed UTC-5), so local midnight is always 05:00 UTC.
export function startOfTodayIso(): string {
  const day = dayPartsFormatter.format(new Date());
  return `${day}T05:00:00.000Z`;
}

// Today in Lima as a calendar day ('YYYY-MM-DD'), comparable with an expiry date.
export function todayIsoDate(): string {
  return startOfTodayIso().slice(0, 10);
}

export type PartOfDay = 'morning' | 'afternoon' | 'evening';

// Label-free by design (mirrors features/alerts/domain/severity.ts): callers
// map the bucket to locale text, this stays a pure Lima-hour classification.
export function partOfDay(iso: string): PartOfDay {
  const hour = Number(hourFormatter.format(new Date(iso)));
  if (hour < 12) return 'morning';
  if (hour < 19) return 'afternoon';
  return 'evening';
}

// ISO 8601 ('YYYY-MM-DDTHH:mm:ss.sssZ') strings compare correctly with plain
// string comparison — FEFO (features/sales/domain/fefo.ts) already relies on
// this for its 'YYYY-MM-DD' expiry dates. Kept here as the documented,
// reusable form of that same guarantee.
export function compareIsoDates(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

// Both are calendar days. A product is still good on its expiry date.
export function isExpired(expiryDate: string, today: string): boolean {
  return compareIsoDates(expiryDate, today) < 0;
}

// PowerSync tables hold timestamp columns in TWO valid text formats for the
// same UTC instant: rows synced down from Postgres use a space separator
// ('YYYY-MM-DD HH:MM:SS.ffffff+00'), rows written locally via nowIso() use
// 'T'/'Z' ('YYYY-MM-DDTHH:MM:SS.sssZ'). Plain string comparison/ORDER BY
// breaks because ' ' (0x20) sorts before 'T' (0x54) regardless of the actual
// instant. sqlNormalizedTimestamp() wraps a column or '?' placeholder in the
// SQL expression that normalizes both forms to a comparable
// 'YYYY-MM-DDTHH:MM:SS' prefix (safe since both are UTC).
export function sqlNormalizedTimestamp(sqlExpression: string): string {
  return `substr(replace(${sqlExpression}, ' ', 'T'), 1, 19)`;
}

// Pure-JS mirror of sqlNormalizedTimestamp's logic, for unit-testing the
// normalization without a SQLite harness.
export function normalizeTimestampPrefix(value: string): string {
  return value.replace(' ', 'T').slice(0, 19);
}

// Date.parse (not `new Date`) keeps this a plain millisecond diff. Shared by
// the sales POS live timer and the sales-history "Duración" column (OE.3).
export function elapsedSeconds(startIso: string, endIso: string): number {
  return Math.max(0, Math.round((Date.parse(endIso) - Date.parse(startIso)) / 1000));
}

export function formatMmSs(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.round(totalSeconds));
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

const MS_PER_DAY = 86_400_000;

// Both args are truncated to their 'YYYY-MM-DD' date part before diffing, so
// time-of-day never skews the whole-day count — pass startOfTodayIso() (not
// nowIso()) as todayIso so the Lima calendar day, not the UTC one, is used.
export function daysUntil(expiryDateIso: string, todayIso: string): number {
  const expiryDateOnly = expiryDateIso.slice(0, 10);
  const todayDateOnly = todayIso.slice(0, 10);
  return Math.round((Date.parse(expiryDateOnly) - Date.parse(todayDateOnly)) / MS_PER_DAY);
}
