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
  return normalizeSpaces(dateFormatter.format(new Date(iso)));
}

export function formatTodayLong(): string {
  return normalizeSpaces(longDateFormatter.format(new Date()));
}

// Lima has no DST (fixed UTC-5), so local midnight is always 05:00 UTC.
export function startOfTodayIso(): string {
  const day = dayPartsFormatter.format(new Date());
  return `${day}T05:00:00.000Z`;
}

export function greetingPrefix(): string {
  const hour = Number(hourFormatter.format(new Date()));
  if (hour < 12) return 'Buen día';
  if (hour < 19) return 'Buenas tardes';
  return 'Buenas noches';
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
