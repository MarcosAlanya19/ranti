import { describe, expect, it } from 'vitest';
import { brandSchema, isBrandNameTaken } from '../domain';

const BRANDS = [{ uuid: 'b1', name: 'Bayer' }];

describe('isBrandNameTaken', () => {
  it('ignores case and outer spaces, like the index in Postgres', () => {
    expect(isBrandNameTaken(BRANDS, '  BAYER ')).toBe(true);
    expect(isBrandNameTaken(BRANDS, 'Bayern')).toBe(false);
  });

  it('lets a brand keep its own name when edited', () => {
    expect(isBrandNameTaken(BRANDS, 'bayer', 'b1')).toBe(false);
  });
});

describe('brandSchema', () => {
  it('rejects a blank name and trims a valid one', () => {
    expect(brandSchema.safeParse({ name: '   ' }).success).toBe(false);
    expect(brandSchema.parse({ name: ' Bayer ' }).name).toBe('Bayer');
  });
});
