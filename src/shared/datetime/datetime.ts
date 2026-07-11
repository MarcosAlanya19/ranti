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

export function formatDateTime(iso: string): string {
  return normalizeSpaces(dateTimeFormatter.format(new Date(iso)));
}

export function formatDate(iso: string): string {
  return normalizeSpaces(dateFormatter.format(new Date(iso)));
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
