const CRLF = '\r\n';
// Matches shared/money's/shared/datetime's pattern of spelling out a non-ASCII
// char code instead of embedding it raw in the source file.
const UTF8_BOM = String.fromCharCode(0xfeff);
const NEEDS_QUOTING = /["\r\n,]/;

function escapeField(value: string | number | null): string {
  const stringValue = value === null ? '' : String(value);
  if (!NEEDS_QUOTING.test(stringValue)) return stringValue;
  return `"${stringValue.replace(/"/g, '""')}"`;
}

// RFC-4180 CSV with a UTF-8 BOM so Excel opens it without mangling accents.
export function buildCsv(headers: string[], rows: (string | number | null)[][]): string {
  const lines = [headers, ...rows].map((line) => line.map(escapeField).join(','));
  return UTF8_BOM + lines.join(CRLF) + CRLF;
}
