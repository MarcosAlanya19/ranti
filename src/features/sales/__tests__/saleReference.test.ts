import { describe, expect, it } from 'vitest';
import { saleReference } from '../domain/saleReference';

describe('saleReference', () => {
  it('prefixes the first 8 characters of the uuid, uppercased', () => {
    expect(saleReference('1a2b3c4d-5e6f-7890-abcd-ef1234567890')).toBe('V-1A2B3C4D');
  });
});
