import { describe, expect, it } from 'vitest';
import { aggregatePaymentsByMethod } from '../domain/payments';

describe('aggregatePaymentsByMethod', () => {
  it('adds branches and weeks without drift, largest first', () => {
    expect(
      aggregatePaymentsByMethod([
        { methodName: 'Yape', amount: 0.1 },
        { methodName: 'Efectivo', amount: 5 },
        { methodName: 'Yape', amount: 0.2 },
      ]),
    ).toEqual([
      { methodName: 'Efectivo', amount: 5 },
      { methodName: 'Yape', amount: 0.3 },
    ]);
  });
});
