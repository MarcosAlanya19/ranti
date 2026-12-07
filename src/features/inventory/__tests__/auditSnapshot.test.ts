import { describe, expect, it } from 'vitest';
import { buildAuditSnapshot } from '../domain/auditSnapshot';
import type { StockCountLine } from '../domain/stockAccuracy';

const PARAMS = {
  uuid: 'audit-1',
  branchUuid: 'branch-1',
  userUuid: 'user-1',
  createdAt: '2026-07-11T10:00:00.000Z',
  eligibleBatches: 2,
};

function line(overrides: Partial<StockCountLine> & Pick<StockCountLine, 'batchUuid'>): StockCountLine {
  return { calculatedStock: 10, countedStock: 10, ...overrides };
}

describe('buildAuditSnapshot', () => {
  it('carries the identity/context params through unchanged', () => {
    const snapshot = buildAuditSnapshot([line({ batchUuid: 'b1' })], PARAMS);
    expect(snapshot).toMatchObject(PARAMS);
  });

  it('reuses calculateStockAccuracy (OE.1) and derives countedBatches/differences from it', () => {
    const snapshot = buildAuditSnapshot(
      [
        line({ batchUuid: 'b1', calculatedStock: 10, countedStock: 8 }),
        line({ batchUuid: 'b2', calculatedStock: 5, countedStock: 5 }),
      ],
      PARAMS,
    );

    expect(snapshot.countedBatches).toBe(2);
    expect(snapshot.lineAccuracy).toBe(50);
    expect(snapshot.quantityAccuracy).toBe(86.67);
    expect(snapshot.differences).toBe(1);
  });

  it('returns zero differences and 100% accuracy for an empty count', () => {
    const snapshot = buildAuditSnapshot([], PARAMS);

    expect(snapshot.countedBatches).toBe(0);
    expect(snapshot.lineAccuracy).toBe(100);
    expect(snapshot.quantityAccuracy).toBe(100);
    expect(snapshot.differences).toBe(0);
  });
});
