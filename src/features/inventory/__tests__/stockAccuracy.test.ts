import { describe, expect, it } from 'vitest';
import { calculateStockAccuracy, countEligibleBatches, toCountLines } from '../domain/stockAccuracy';
import type { StockCountLine } from '../domain/stockAccuracy';

function line(overrides: Partial<StockCountLine> & Pick<StockCountLine, 'batchUuid'>): StockCountLine {
  return { calculatedStock: 10, countedStock: 10, ...overrides };
}

describe('toCountLines', () => {
  const BATCHES = [
    { batchUuid: 'a', calculatedStock: 10 },
    { batchUuid: 'b', calculatedStock: 10 },
    { batchUuid: 'empty', calculatedStock: 0 },
  ];

  it('measures only what was counted: untouched batches are not exact by default', () => {
    const lines = toCountLines(BATCHES, { a: 8 });

    expect(lines).toEqual([{ batchUuid: 'a', calculatedStock: 10, countedStock: 8 }]);
    expect(calculateStockAccuracy(lines).lineAccuracyPercent).toBe(0);
    expect(countEligibleBatches(BATCHES, lines)).toBe(2);
  });

  it('takes a counted zero as a count', () => {
    expect(toCountLines(BATCHES, { a: 0 })).toEqual([{ batchUuid: 'a', calculatedStock: 10, countedStock: 0 }]);
  });

  it('gives no credit for confirming that a sold-out batch is empty', () => {
    const lines = toCountLines(BATCHES, { a: 8, empty: 0 });
    expect(lines.map((counted) => counted.batchUuid)).toEqual(['a']);
  });

  it('counts units found in a batch the system believed sold out', () => {
    const lines = toCountLines(BATCHES, { empty: 3 });

    expect(lines).toEqual([{ batchUuid: 'empty', calculatedStock: 0, countedStock: 3 }]);
    expect(countEligibleBatches(BATCHES, lines)).toBe(3);
  });
});

describe('calculateStockAccuracy', () => {
  it('reports 100% on both metrics when every line matches', () => {
    const result = calculateStockAccuracy([
      line({ batchUuid: 'b1', calculatedStock: 10, countedStock: 10 }),
      line({ batchUuid: 'b2', calculatedStock: 5, countedStock: 5 }),
    ]);

    expect(result.lineAccuracyPercent).toBe(100);
    expect(result.quantityPrecisionPercent).toBe(100);
    expect(result.accurateLines).toBe(2);
    expect(result.totalLines).toBe(2);
    expect(result.lines.every((l) => l.isAccurate)).toBe(true);
  });

  it('returns neutral defaults for empty input', () => {
    const result = calculateStockAccuracy([]);

    expect(result.totalLines).toBe(0);
    expect(result.accurateLines).toBe(0);
    expect(result.lineAccuracyPercent).toBe(100);
    expect(result.quantityPrecisionPercent).toBe(100);
    expect(result.lines).toEqual([]);
  });

  it('computes the per-line difference and marks mismatches inaccurate', () => {
    const result = calculateStockAccuracy([
      line({ batchUuid: 'b1', calculatedStock: 10, countedStock: 8 }),
      line({ batchUuid: 'b2', calculatedStock: 5, countedStock: 5 }),
    ]);

    expect(result.lines[0]).toMatchObject({ difference: -2, isAccurate: false });
    expect(result.lines[1]).toMatchObject({ difference: 0, isAccurate: true });
    expect(result.lineAccuracyPercent).toBe(50);
  });

  it('handles counted greater than calculated (surplus)', () => {
    const result = calculateStockAccuracy([line({ batchUuid: 'b1', calculatedStock: 10, countedStock: 13 })]);

    expect(result.lines[0]).toMatchObject({ difference: 3, isAccurate: false });
    expect(result.lineAccuracyPercent).toBe(0);
    // quantityPrecisionPercent = (1 - 3/10) * 100 = 70
    expect(result.quantityPrecisionPercent).toBe(70);
  });

  it('treats calculated stock of 0 with a matching count of 0 as perfect precision', () => {
    const result = calculateStockAccuracy([line({ batchUuid: 'b1', calculatedStock: 0, countedStock: 0 })]);

    expect(result.lineAccuracyPercent).toBe(100);
    expect(result.quantityPrecisionPercent).toBe(100);
  });

  it('bounds quantity precision at 0 when the total calculated stock is 0 but a count exists', () => {
    const result = calculateStockAccuracy([line({ batchUuid: 'b1', calculatedStock: 0, countedStock: 4 })]);

    expect(result.lineAccuracyPercent).toBe(0);
    expect(result.quantityPrecisionPercent).toBe(0);
  });

  it('never returns a negative quantity precision when the discrepancy exceeds total calculated stock', () => {
    const result = calculateStockAccuracy([line({ batchUuid: 'b1', calculatedStock: 2, countedStock: 20 })]);

    expect(result.quantityPrecisionPercent).toBe(0);
  });
});
