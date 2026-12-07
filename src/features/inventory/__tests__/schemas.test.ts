import { describe, expect, it } from 'vitest';
import {
  adjustmentSchema,
  physicalCountLineSchema,
  purchaseEntrySchema,
  shrinkageSchema,
} from '../domain/schemas';

describe('purchaseEntrySchema', () => {
  function values(overrides: Record<string, unknown> = {}) {
    return {
      batchMode: 'new',
      productUuid: 'p1',
      batchUuid: '',
      packagingUuid: '',
      batchNumber: 'B-001',
      expiryDate: '2099-12-31',
      unitCost: 3,
      quantity: 10,
      ...overrides,
    };
  }

  it('accepts a valid new-batch entry', () => {
    expect(purchaseEntrySchema.safeParse(values()).success).toBe(true);
  });

  it('accepts a valid existing-batch entry', () => {
    const result = purchaseEntrySchema.safeParse(
      values({ batchMode: 'existing', batchUuid: 'b1', batchNumber: '', expiryDate: '' }),
    );
    expect(result.success).toBe(true);
  });

  it('rejects a non-positive quantity', () => {
    const result = purchaseEntrySchema.safeParse(
      values({ batchMode: 'existing', batchUuid: 'b1', quantity: 0 }),
    );
    expect(result.success).toBe(false);
  });

  it('rejects a negative unit cost on the new-batch variant', () => {
    const result = purchaseEntrySchema.safeParse(values({ unitCost: -1 }));
    expect(result.success).toBe(false);
  });

  it('rejects a negative unit cost on the existing-batch variant', () => {
    const result = purchaseEntrySchema.safeParse(values({ batchMode: 'existing', batchUuid: 'b1', unitCost: -1 }));
    expect(result.success).toBe(false);
  });

  it('requires a batch number on the new-batch variant', () => {
    const result = purchaseEntrySchema.safeParse(values({ batchNumber: '  ' }));
    expect(result.success).toBe(false);
  });

  it('rejects an expiry date that already passed', () => {
    expect(purchaseEntrySchema.safeParse(values({ expiryDate: '2020-01-01' })).success).toBe(false);
  });

  it('requires a selected batch on the existing-batch variant', () => {
    const result = purchaseEntrySchema.safeParse(values({ batchMode: 'existing', batchUuid: '' }));
    expect(result.success).toBe(false);
  });
});

describe('adjustmentSchema', () => {
  it('accepts a positive or negative quantity', () => {
    expect(
      adjustmentSchema.safeParse({ productUuid: 'p1', batchUuid: 'b1', quantity: 5 }).success,
    ).toBe(true);
    expect(
      adjustmentSchema.safeParse({ productUuid: 'p1', batchUuid: 'b1', quantity: -5 }).success,
    ).toBe(true);
  });

  it('rejects a zero quantity', () => {
    expect(
      adjustmentSchema.safeParse({ productUuid: 'p1', batchUuid: 'b1', quantity: 0 }).success,
    ).toBe(false);
  });
});

describe('shrinkageSchema', () => {
  it('accepts a positive quantity', () => {
    expect(
      shrinkageSchema.safeParse({ productUuid: 'p1', batchUuid: 'b1', quantity: 3 }).success,
    ).toBe(true);
  });

  it('rejects a negative or zero quantity', () => {
    expect(
      shrinkageSchema.safeParse({ productUuid: 'p1', batchUuid: 'b1', quantity: -3 }).success,
    ).toBe(false);
    expect(
      shrinkageSchema.safeParse({ productUuid: 'p1', batchUuid: 'b1', quantity: 0 }).success,
    ).toBe(false);
  });
});

describe('physicalCountLineSchema', () => {
  it('accepts a non-negative integer count', () => {
    expect(physicalCountLineSchema.safeParse({ batchUuid: 'b1', countedStock: 0 }).success).toBe(true);
  });

  it('rejects a negative count', () => {
    expect(physicalCountLineSchema.safeParse({ batchUuid: 'b1', countedStock: -1 }).success).toBe(false);
  });
});
