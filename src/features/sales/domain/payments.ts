import { roundMoney, sumMoney } from '@/shared/money';

// One extra part of a divided payment. `amount` is the raw text of its input.
export interface PaymentSplit {
  id: string;
  method: string;
  amount: string;
}

export interface SalePayment {
  method: string;
  amount: number;
}

export const PAYMENT_ERROR = {
  AmountRequired: 'amount_required',
  ExceedsTotal: 'exceeds_total',
} as const;

export type PaymentError = (typeof PAYMENT_ERROR)[keyof typeof PAYMENT_ERROR];

export type PaymentResolution =
  | { ok: true; payments: SalePayment[]; remainder: number }
  | { ok: false; error: PaymentError };

// The main method always takes what the splits leave: that amount is derived, never
// typed, so the payments add up to the total by construction. Postgres cannot
// enforce that sum declaratively (019_sale_payments.sql).
export function resolvePayments(total: number, mainMethod: string, splits: PaymentSplit[]): PaymentResolution {
  const parts = splits.map((split) => ({ method: split.method, amount: roundMoney(Number(split.amount)) }));
  if (parts.some((part) => !Number.isFinite(part.amount) || part.amount <= 0)) {
    return { ok: false, error: PAYMENT_ERROR.AmountRequired };
  }

  const remainder = roundMoney(total - sumMoney(parts.map((part) => part.amount)));
  if (remainder < 0) return { ok: false, error: PAYMENT_ERROR.ExceedsTotal };

  // One row per method, and none for zero: a free sale has no payments.
  const byMethod = new Map<string, number>();
  for (const { method, amount } of [{ method: mainMethod, amount: remainder }, ...parts]) {
    if (amount > 0) byMethod.set(method, sumMoney([byMethod.get(method) ?? 0, amount]));
  }
  return {
    ok: true,
    payments: Array.from(byMethod, ([method, amount]) => ({ method, amount })),
    remainder,
  };
}
