import { describe, expect, it } from 'vitest';
import {
  compareIsoDates,
  daysUntil,
  elapsedSeconds,
  formatDate,
  formatDateTime,
  formatMmSs,
  normalizeTimestampPrefix,
  nowIso,
  partOfDay,
  sqlNormalizedTimestamp,
} from './datetime';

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

  it('keeps the calendar day of a date-only string', () => {
    expect(formatDate('2026-06-01')).toBe('1 jun. 2026');
  });
});

describe('partOfDay', () => {
  it('is morning before noon Lima time', () => {
    expect(partOfDay('2026-07-11T14:00:00.000Z')).toBe('morning'); // 09:00 Lima
  });

  it('is afternoon between noon and 19:00 Lima time', () => {
    expect(partOfDay('2026-07-11T20:00:00.000Z')).toBe('afternoon'); // 15:00 Lima
  });

  it('is afternoon exactly at noon Lima time', () => {
    expect(partOfDay('2026-07-11T17:00:00.000Z')).toBe('afternoon'); // 12:00 Lima
  });

  it('is evening at or after 19:00 Lima time', () => {
    expect(partOfDay('2026-07-12T00:00:00.000Z')).toBe('evening'); // 19:00 Lima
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

describe('elapsedSeconds', () => {
  it('returns 0 for identical instants', () => {
    expect(elapsedSeconds('2026-07-11T10:00:00.000Z', '2026-07-11T10:00:00.000Z')).toBe(0);
  });

  it('returns the whole-second difference', () => {
    expect(elapsedSeconds('2026-07-11T10:00:00.000Z', '2026-07-11T10:00:41.000Z')).toBe(41);
  });

  it('rounds a fractional-second difference', () => {
    expect(elapsedSeconds('2026-07-11T10:00:00.000Z', '2026-07-11T10:00:41.600Z')).toBe(42);
  });

  it('never returns a negative number when end precedes start', () => {
    expect(elapsedSeconds('2026-07-11T10:00:41.000Z', '2026-07-11T10:00:00.000Z')).toBe(0);
  });
});

describe('formatMmSs', () => {
  it('formats 0 seconds as "0:00"', () => {
    expect(formatMmSs(0)).toBe('0:00');
  });

  it('formats a sub-minute duration', () => {
    expect(formatMmSs(41)).toBe('0:41');
  });

  it('formats a multi-minute duration with zero-padded seconds', () => {
    expect(formatMmSs(84)).toBe('1:24');
  });

  it('rounds a fractional total before formatting', () => {
    expect(formatMmSs(83.6)).toBe('1:24');
  });
});

describe('normalizeTimestampPrefix', () => {
  it('leaves a locally-written T/Z timestamp unchanged (already normalized)', () => {
    expect(normalizeTimestampPrefix('2026-07-27T16:53:22.622Z')).toBe('2026-07-27T16:53:22');
  });

  it('converts a Postgres-synced space-separated timestamp to the same form', () => {
    expect(normalizeTimestampPrefix('2026-07-27 16:53:22.622425+00')).toBe('2026-07-27T16:53:22');
  });

  it('makes the same instant in both wire formats compare equal', () => {
    const synced = normalizeTimestampPrefix('2026-07-27 16:53:22.622425+00');
    const local = normalizeTimestampPrefix('2026-07-27T16:53:22.622Z');
    expect(synced).toBe(local);
  });

  it('orders correctly across formats once normalized, unlike the raw strings', () => {
    const earlierSynced = '2026-07-27 09:00:00.000000+00';
    const laterLocal = '2026-07-27T10:00:00.000Z';
    // Raw string comparison is wrong: ' ' (0x20) sorts before 'T' (0x54), so
    // the earlier synced row would incorrectly compare as "less than" — this
    // is the exact bug that hid today's synced sales from the total.
    expect(earlierSynced < laterLocal).toBe(true); // true for the wrong reason (separator, not time)
    expect(normalizeTimestampPrefix(earlierSynced) < normalizeTimestampPrefix(laterLocal)).toBe(true);

    const laterSynced = '2026-07-27 16:53:22.622425+00';
    const earlierLocalThatLooksLater = '2026-07-27T05:00:00.000Z'; // startOfTodayIso() shape
    // Without normalization this synced sale (16:53) would wrongly compare as
    // BEFORE the 05:00 threshold, exactly reproducing BUG 2.
    expect(laterSynced < earlierLocalThatLooksLater).toBe(true);
    expect(
      normalizeTimestampPrefix(laterSynced) >= normalizeTimestampPrefix(earlierLocalThatLooksLater),
    ).toBe(true);
  });
});

describe('sqlNormalizedTimestamp', () => {
  it('wraps a column or placeholder in the substr/replace SQL expression', () => {
    expect(sqlNormalizedTimestamp('started_at')).toBe("substr(replace(started_at, ' ', 'T'), 1, 19)");
    expect(sqlNormalizedTimestamp('?')).toBe("substr(replace(?, ' ', 'T'), 1, 19)");
  });
});

describe('daysUntil', () => {
  const TODAY = '2026-07-11T05:00:00.000Z';

  it('is 0 for a batch expiring today', () => {
    expect(daysUntil('2026-07-11', TODAY)).toBe(0);
  });

  it('is negative for an already-expired batch', () => {
    expect(daysUntil('2026-07-01', TODAY)).toBe(-10);
  });

  it('is positive for a future expiry', () => {
    expect(daysUntil('2026-08-10', TODAY)).toBe(30);
  });

  it('ignores the time-of-day component of both arguments', () => {
    expect(daysUntil('2026-07-21T23:59:59.000Z', '2026-07-11T00:00:01.000Z')).toBe(10);
  });
});
