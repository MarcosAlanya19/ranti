import { describe, expect, it } from 'vitest';
import { compareIsoDates, formatDate, formatDateTime, nowIso } from './datetime';

describe('nowIso', () => {
  it('returns an ISO 8601 UTC instant', () => {
    expect(nowIso()).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  });
});

describe('formatDateTime', () => {
  it('formats a fixed instant as es-PE date + time in America/Lima', () => {
    expect(formatDateTime('2026-07-11T20:30:00.000Z')).toBe('11 jul. 2026, 3:30 p. m.');
  });
});

describe('formatDate', () => {
  it('formats a fixed instant as es-PE date only in America/Lima', () => {
    expect(formatDate('2026-07-11T20:30:00.000Z')).toBe('11 jul. 2026');
  });

  it('stays on the previous Lima day for a late-UTC instant', () => {
    expect(formatDate('2026-07-12T02:00:00.000Z')).toBe('11 jul. 2026');
  });
});

describe('compareIsoDates', () => {
  it('returns 0 for equal ISO strings', () => {
    expect(compareIsoDates('2026-07-11', '2026-07-11')).toBe(0);
  });

  it('returns -1 when a is earlier than b', () => {
    expect(compareIsoDates('2026-07-11', '2026-08-01')).toBe(-1);
  });

  it('returns 1 when a is later than b', () => {
    expect(compareIsoDates('2026-08-01', '2026-07-11')).toBe(1);
  });
});
