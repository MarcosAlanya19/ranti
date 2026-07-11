import { describe, expect, it } from 'vitest';
import { buildBatch } from '../domain/batch';
import type { NewBatchInput } from '../domain/batch';

const TODAY = '2026-07-11';

function input(overrides: Partial<NewBatchInput> = {}): NewBatchInput {
  return {
    productUuid: 'product-1',
    branchUuid: 'branch-1',
    batchNumber: 'B-001',
    expiryDate: '2026-12-31',
    unitCost: 5.5,
    ...overrides,
  };
}

describe('buildBatch', () => {
  it('builds a batch with a client-generated uuid', () => {
    const batch = buildBatch(input(), TODAY);

    expect(batch.batchNumber).toBe('B-001');
    expect(typeof batch.uuid).toBe('string');
  });

  it('rejects an empty batch number', () => {
    expect(() => buildBatch(input({ batchNumber: '  ' }), TODAY)).toThrow('Batch number is required');
  });

  it('rejects an expiry date that is today or in the past', () => {
    expect(() => buildBatch(input({ expiryDate: TODAY }), TODAY)).toThrow('must be in the future');
    expect(() => buildBatch(input({ expiryDate: '2026-01-01' }), TODAY)).toThrow('must be in the future');
  });

  it('accepts an expiry date strictly after today', () => {
    expect(() => buildBatch(input({ expiryDate: '2026-07-12' }), TODAY)).not.toThrow();
  });

  it('rejects a negative unit cost', () => {
    expect(() => buildBatch(input({ unitCost: -1 }), TODAY)).toThrow('cannot be negative');
  });

  it('accepts a zero unit cost', () => {
    expect(() => buildBatch(input({ unitCost: 0 }), TODAY)).not.toThrow();
  });
});
