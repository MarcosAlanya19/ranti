import { addMoney } from '@/shared/money';

export interface PaymentMethodTotal {
  methodName: string;
  amount: number;
}

export function aggregatePaymentsByMethod(rows: PaymentMethodTotal[]): PaymentMethodTotal[] {
  const totals = new Map<string, number>();
  for (const row of rows) {
    totals.set(row.methodName, addMoney(totals.get(row.methodName) ?? 0, row.amount));
  }
  return Array.from(totals, ([methodName, amount]) => ({ methodName, amount })).sort((a, b) => b.amount - a.amount);
}
