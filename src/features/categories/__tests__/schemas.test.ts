import { describe, expect, it } from 'vitest';
import { categorySchema } from '../domain/schemas';

describe('categorySchema', () => {
  it('accepts a non-empty name', () => {
    expect(categorySchema.safeParse({ name: 'Analgésicos' }).success).toBe(true);
  });

  it('rejects an empty name', () => {
    expect(categorySchema.safeParse({ name: '' }).success).toBe(false);
  });

  // Same LENGTH-only hole as products.code — .min(1) alone measures raw
  // length, so whitespace passed as a real name.
  it('rejects a whitespace-only name', () => {
    expect(categorySchema.safeParse({ name: '   ' }).success).toBe(false);
  });

  it('trims a valid name before storing it', () => {
    const result = categorySchema.safeParse({ name: '  Analgésicos  ' });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.name).toBe('Analgésicos');
  });

  it('accepts a missing description', () => {
    expect(categorySchema.safeParse({ name: 'Analgésicos' }).success).toBe(true);
  });

  it('accepts a description', () => {
    expect(
      categorySchema.safeParse({ name: 'Analgésicos', description: 'Para el dolor' }).success,
    ).toBe(true);
  });
});
