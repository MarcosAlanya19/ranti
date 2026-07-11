import { describe, expect, it } from 'vitest';
import { calculateStockAccuracy } from '../domain/stockAccuracy';
import type { StockCountLine } from '../domain/stockAccuracy';

function line(overrides: Partial<StockCountLine> & Pick<StockCountLine, 'batchUuid'>): StockCountLine {
  return { calculatedStock: 10, countedStock: 10, ...overrides };
}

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
