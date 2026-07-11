import { describe, expect, it } from 'vitest';
import { InsufficientStockError, pickBatchesFEFO } from '../domain/fefo';
import type { BatchStock } from '../domain/fefo';

function batch(overrides: Partial<BatchStock> & Pick<BatchStock, 'batchUuid'>): BatchStock {
  return {
    productUuid: 'product-1',
    batchNumber: 'B1',
    expiryDate: '2026-01-01',
    stock: 10,
    ...overrides,
  };
}

describe('pickBatchesFEFO', () => {
  it('consumes the earliest-expiring batch first', () => {
    const batches = [
      batch({ batchUuid: 'b2', expiryDate: '2026-06-01', stock: 10 }),
      batch({ batchUuid: 'b1', expiryDate: '2026-01-01', stock: 10 }),
    ];

    expect(pickBatchesFEFO(batches, 5)).toEqual([{ batchUuid: 'b1', quantity: 5 }]);
  });

  it('splits an allocation across batches when the earliest one is insufficient', () => {
    const batches = [
      batch({ batchUuid: 'b1', expiryDate: '2026-01-01', stock: 3 }),
      batch({ batchUuid: 'b2', expiryDate: '2026-02-01', stock: 10 }),
    ];

    expect(pickBatchesFEFO(batches, 5)).toEqual([
      { batchUuid: 'b1', quantity: 3 },
      { batchUuid: 'b2', quantity: 2 },
    ]);
  });

  it('ignores batches with zero stock', () => {
    const batches = [
      batch({ batchUuid: 'b1', expiryDate: '2026-01-01', stock: 0 }),
      batch({ batchUuid: 'b2', expiryDate: '2026-02-01', stock: 5 }),
    ];

    expect(pickBatchesFEFO(batches, 5)).toEqual([{ batchUuid: 'b2', quantity: 5 }]);
  });

  it('throws InsufficientStockError with the exact shortfall data', () => {
    const batches = [batch({ batchUuid: 'b1', productUuid: 'p1', stock: 3 })];

    expect(() => pickBatchesFEFO(batches, 5)).toThrow(InsufficientStockError);
    try {
      pickBatchesFEFO(batches, 5);
      throw new Error('expected pickBatchesFEFO to throw');
    } catch (error) {
      const stockError = error as InsufficientStockError;
      expect(stockError.productUuid).toBe('p1');
      expect(stockError.requested).toBe(5);
      expect(stockError.available).toBe(3);
    }
  });

  it('rejects non-positive quantities', () => {
    expect(() => pickBatchesFEFO([], 0)).toThrow('Quantity must be positive');
    expect(() => pickBatchesFEFO([], -1)).toThrow('Quantity must be positive');
  });
});
