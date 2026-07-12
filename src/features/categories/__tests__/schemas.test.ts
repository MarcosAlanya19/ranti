import { describe, expect, it } from 'vitest';
import { categorySchema } from '../domain/schemas';

describe('categorySchema', () => {
  it('accepts a non-empty name', () => {
    expect(categorySchema.safeParse({ name: 'Analgésicos' }).success).toBe(true);
  });

  it('rejects an empty name', () => {
    expect(categorySchema.safeParse({ name: '' }).success).toBe(false);
  });
});
