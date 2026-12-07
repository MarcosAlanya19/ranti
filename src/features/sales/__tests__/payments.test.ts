import { describe, expect, it } from 'vitest';
import { sumMoney } from '@/shared/money';
import { resolvePayments } from '../domain/payments';

function split(method: string, amount: string) {
  return { id: method, method, amount };
}

describe('resolvePayments', () => {
  it('charges the whole sale to the main method when it is not divided', () => {
    expect(resolvePayments(12.5, 'efectivo', [])).toEqual({
      ok: true,
      payments: [{ method: 'efectivo', amount: 12.5 }],
      remainder: 12.5,
    });
  });

  it('derives the main amount so the parts always add up to the total', () => {
    const result = resolvePayments(10, 'efectivo', [split('yape', '3.33'), split('plin', '3.33')]);

    expect(result).toEqual({
      ok: true,
      payments: [
        { method: 'efectivo', amount: 3.34 },
        { method: 'yape', amount: 3.33 },
        { method: 'plin', amount: 3.33 },
      ],
      remainder: 3.34,
    });
    if (result.ok) expect(sumMoney(result.payments.map((payment) => payment.amount))).toBe(10);
  });

  it('omits the main method when the other parts cover the total', () => {
    const result = resolvePayments(10, 'efectivo', [split('yape', '10')]);
    expect(result).toEqual({ ok: true, payments: [{ method: 'yape', amount: 10 }], remainder: 0 });
  });

  it('merges a repeated method into one payment', () => {
    const result = resolvePayments(10, 'yape', [split('yape', '4')]);
    expect(result).toMatchObject({ payments: [{ method: 'yape', amount: 10 }] });
  });

  it.each(['', '0', '-1', '0.001', 'abc'])('rejects "%s" as the amount of a part', (amount) => {
    expect(resolvePayments(10, 'efectivo', [split('yape', amount)])).toEqual({ ok: false, error: 'amount_required' });
  });

  it('rejects parts that exceed the total', () => {
    expect(resolvePayments(10, 'efectivo', [split('yape', '10.01')])).toEqual({ ok: false, error: 'exceeds_total' });
  });

  it('records no payment for a free sale', () => {
    expect(resolvePayments(0, 'efectivo', [])).toEqual({ ok: true, payments: [], remainder: 0 });
  });
});
