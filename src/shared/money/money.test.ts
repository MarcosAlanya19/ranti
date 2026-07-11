import { describe, expect, it } from 'vitest';
import { addMoney, formatPEN, multiplyMoney, roundMoney, sumMoney } from './money';

describe('addMoney', () => {
  it('avoids the classic 0.1 + 0.2 floating point drift', () => {
    expect(addMoney(0.1, 0.2)).toBe(0.3);
  });
});

describe('multiplyMoney', () => {
  it('avoids float drift in 19.9 * 3', () => {
    expect(multiplyMoney(19.9, 3)).toBe(59.7);
  });

  it('avoids float drift in 0.1 * 3', () => {
    expect(multiplyMoney(0.1, 3)).toBe(0.3);
  });
});

describe('sumMoney', () => {
  it('avoids drift accumulating over many small values', () => {
    const amounts = Array<number>(10).fill(0.1);
    expect(sumMoney(amounts)).toBe(1);
  });

  it('returns 0 for an empty list', () => {
    expect(sumMoney([])).toBe(0);
  });
});

describe('roundMoney', () => {
  it('rounds the classic 0.1 + 0.2 floating point case to 0.3', () => {
    expect(roundMoney(0.1 + 0.2)).toBe(0.3);
  });

  it('rounds half up to the next cent', () => {
    expect(roundMoney(9.995)).toBe(10);
  });

  it('leaves whole numbers unchanged', () => {
    expect(roundMoney(10)).toBe(10);
  });

  it('rounds 9.999 up to the next cent', () => {
    expect(roundMoney(9.999)).toBe(10);
  });
});

describe('formatPEN', () => {
  it('formats a plain amount as "S/ 12.50"', () => {
    expect(formatPEN(12.5)).toBe('S/ 12.50');
  });

  it('pads a whole number to 2 decimals', () => {
    expect(formatPEN(10)).toBe('S/ 10.00');
  });

  it('formats zero', () => {
    expect(formatPEN(0)).toBe('S/ 0.00');
  });

  it('groups thousands', () => {
    expect(formatPEN(1234.5)).toBe('S/ 1,234.50');
  });
});
