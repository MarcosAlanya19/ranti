import { describe, expect, it } from 'vitest';
import { BASE_UNITS } from '@/shared/units';
import { PRODUCT_STATUS, productSchema } from '../domain';

function values(overrides: Record<string, unknown> = {}) {
  return {
    code: 'C1',
    name: 'Paracetamol',
    description: '',
    unitPrice: 10,
    categoryUuid: '',
    status: PRODUCT_STATUS.Active,
    baseUnit: BASE_UNITS.Unidad,
    productType: 'good',
    saleAdvisory: '',
    brandUuid: '',
    minStock: '',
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

  // Regression: products.code is UNIQUE in Postgres — a whitespace-only code
  // used to parse successfully because .min(1) measures raw length, not
  // content, silently occupying a real catalogue slot.
  it('rejects a whitespace-only code', () => {
    expect(productSchema.safeParse(values({ code: '  ' })).success).toBe(false);
  });

  it('rejects a whitespace-only name', () => {
    expect(productSchema.safeParse(values({ name: '     ' })).success).toBe(false);
  });

  it('trims a valid code/name before storing them', () => {
    const result = productSchema.safeParse(values({ code: '  C1  ', name: '  Paracetamol  ' }));
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.code).toBe('C1');
      expect(result.data.name).toBe('Paracetamol');
    }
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
