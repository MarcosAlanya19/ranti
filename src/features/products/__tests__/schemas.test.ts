import { describe, expect, it } from 'vitest';
import { PRODUCT_STATUS, productSchema } from '../domain';

function values(overrides: Record<string, unknown> = {}) {
  return {
    code: 'C1',
    name: 'Paracetamol',
    description: '',
    presentation: '',
    unitPrice: 10,
    categoryUuid: '',
    status: PRODUCT_STATUS.Active,
    ...overrides,
  };
}

describe('productSchema', () => {
  it('accepts a minimal valid product', () => {
    expect(productSchema.safeParse(values()).success).toBe(true);
  });

  it('rejects an empty code', () => {
    expect(productSchema.safeParse(values({ code: '' })).success).toBe(false);
  });

  it('rejects an empty name', () => {
    expect(productSchema.safeParse(values({ name: '' })).success).toBe(false);
  });

  it('rejects a negative unit price', () => {
    expect(productSchema.safeParse(values({ unitPrice: -1 })).success).toBe(false);
  });

  it('accepts a zero unit price', () => {
    expect(productSchema.safeParse(values({ unitPrice: 0 })).success).toBe(true);
  });

  it('rejects an unknown status', () => {
    expect(productSchema.safeParse(values({ status: 'discontinued' })).success).toBe(false);
  });
});
