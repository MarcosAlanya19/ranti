import { describe, expect, it } from 'vitest';
import { allocateCart, previewPicks, splitExpired } from '../domain';
import type { BatchStock, CartLine } from '../domain';

const batch = (batchUuid: string, expiryDate: string, stock: number): BatchStock => ({
  batchUuid,
  productUuid: 'p1',
  batchNumber: batchUuid,
  expiryDate,
  stock,
});
const line = (quantity: number, extra: Partial<CartLine> = {}): CartLine => ({
  productUuid: 'p1',
  productName: 'Alcohol',
  unitPrice: 5,
  quantity,
  ...extra,
});
const PACK = { uuid: 'pack', label: 'Pack × 4 unidades', factor: 4 };

describe('splitExpired', () => {
  it('sets expired batches apart, and still sells on the expiry date', () => {
    const { sellable, expired } = splitExpired(
      [batch('yesterday', '2026-12-06', 1), batch('today', '2026-12-07', 1), batch('later', '2027-01-01', 1)],
      '2026-12-07',
    );
    expect(sellable.map((b) => b.batchUuid)).toEqual(['today', 'later']);
    expect(expired.map((b) => b.batchUuid)).toEqual(['yesterday']);
  });
});

describe('allocateCart', () => {
  const batches = new Map([['p1', [batch('old', '2027-01-01', 2), batch('new', '2028-01-01', 10)]]]);

  it('takes the batch that expires first and completes with the next one', () => {
    const [picks] = allocateCart([line(5)], batches);
    expect(picks.map((pick) => [pick.batch.batchUuid, pick.quantity])).toEqual([
      ['old', 2],
      ['new', 3],
    ]);
  });

  it('does not give two lines of one product the same units', () => {
    const picks = allocateCart([line(1, { packaging: PACK }), line(3)], batches);
    expect(picks.map((linePicks) => linePicks.map((pick) => [pick.batch.batchUuid, pick.quantity]))).toEqual([
      [
        ['old', 2],
        ['new', 2],
      ],
      [['new', 3]],
    ]);
  });

  it('keeps the given order among batches that expire the same day', () => {
    const tied = new Map([['p1', [batch('z-first', '2027-01-01', 3), batch('a-second', '2027-01-01', 3)]]]);
    expect(allocateCart([line(1)], tied)[0][0].batch.batchUuid).toBe('z-first');
  });

  it('fails when the stock is not enough', () => {
    expect(() => allocateCart([line(13)], batches)).toThrow('Insufficient stock');
  });
});

describe('previewPicks', () => {
  it('leaves out only the product that ran out', () => {
    const batches = new Map([['p1', [batch('old', '2027-01-01', 2)]]]);
    const picks = previewPicks([line(2), line(1, { productUuid: 'gone' })], batches);
    expect([...picks.keys()]).toEqual(['p1']);
  });
});
