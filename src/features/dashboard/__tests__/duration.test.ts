import { describe, expect, it } from 'vitest';
import { formatSeconds } from '../domain/duration';

describe('formatSeconds', () => {
  it('formats exactly 0 seconds', () => {
    expect(formatSeconds(0)).toBe('0 s');
  });

  it('formats seconds under a minute without a minutes segment', () => {
    expect(formatSeconds(45)).toBe('45 s');
  });

  it('formats an exact minute', () => {
    expect(formatSeconds(60)).toBe('1 min 0 s');
  });

  it('formats minutes and remaining seconds', () => {
    expect(formatSeconds(92)).toBe('1 min 32 s');
  });

  it('rounds a fractional value up to the nearest whole second', () => {
    expect(formatSeconds(59.6)).toBe('1 min 0 s');
  });

  it('rounds a fractional value down to the nearest whole second', () => {
    expect(formatSeconds(89.4)).toBe('1 min 29 s');
  });

  it('formats multiple whole minutes', () => {
    expect(formatSeconds(150)).toBe('2 min 30 s');
  });

  it('throws for a negative duration', () => {
    expect(() => formatSeconds(-1)).toThrow();
  });
});
