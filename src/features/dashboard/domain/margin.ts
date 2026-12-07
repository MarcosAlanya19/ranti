import { compareIsoDates } from '@/shared/datetime';
import { addMoney, roundMoney, sumMoney } from '@/shared/money';

export interface MarginFigures {
  revenue: number;
  // Sales whose line has no recorded cost. Excluded from profit and margin: a
  // percentage over two different populations would overstate the result.
  uncostedRevenue: number;
  cost: number;
}

export interface WeeklyMarginInput extends MarginFigures {
  branchUuid: string;
  weekStart: string;
}

export interface WeeklyShrinkageInput {
  branchUuid: string;
  weekStart: string;
  shrinkageCost: number;
}

export interface WeeklyMargin extends WeeklyMarginInput {
  shrinkageCost: number;
}

export interface MarginSummary extends MarginFigures {
  grossProfit: number;
  marginPct: number | null;
  shrinkageCost: number;
}

export interface WeeklyProfit {
  weekStart: string;
  grossProfit: number;
}

export function grossProfit({ revenue, uncostedRevenue, cost }: MarginFigures): number {
  return roundMoney(revenue - uncostedRevenue - cost);
}

// Gross margin = profit over SALES (not over cost, which would be the markup).
// Null when nothing sold has a cost: there is no percentage to report, not a 0%.
export function marginPct(figures: MarginFigures): number | null {
  const costedRevenue = roundMoney(figures.revenue - figures.uncostedRevenue);
  if (costedRevenue <= 0) return null;
  return (grossProfit(figures) / costedRevenue) * 100;
}

export function formatPct(value: number | null): string {
  return value === null ? '—' : `${value.toFixed(1)} %`;
}

// Full outer join by branch and week: a week with shrinkage and no sales must still
// appear. Newest week first, like the other dashboard tables.
export function mergeWeeklyMargin(
  margins: WeeklyMarginInput[],
  shrinkages: WeeklyShrinkageInput[],
): WeeklyMargin[] {
  const rows = new Map<string, WeeklyMargin>();
  const keyOf = (row: { branchUuid: string; weekStart: string }) => `${row.branchUuid}-${row.weekStart}`;

  for (const margin of margins) rows.set(keyOf(margin), { ...margin, shrinkageCost: 0 });
  for (const { branchUuid, weekStart, shrinkageCost } of shrinkages) {
    const key = keyOf({ branchUuid, weekStart });
    const row = rows.get(key) ?? { branchUuid, weekStart, revenue: 0, uncostedRevenue: 0, cost: 0, shrinkageCost: 0 };
    rows.set(key, { ...row, shrinkageCost });
  }
  return Array.from(rows.values()).sort((a, b) => compareIsoDates(b.weekStart, a.weekStart));
}

export function summarizeMargin(rows: (MarginFigures & { shrinkageCost: number })[]): MarginSummary {
  const figures: MarginFigures = {
    revenue: sumMoney(rows.map((row) => row.revenue)),
    uncostedRevenue: sumMoney(rows.map((row) => row.uncostedRevenue)),
    cost: sumMoney(rows.map((row) => row.cost)),
  };
  return {
    ...figures,
    grossProfit: grossProfit(figures),
    marginPct: marginPct(figures),
    shrinkageCost: sumMoney(rows.map((row) => row.shrinkageCost)),
  };
}

export function aggregateProfitByWeek(rows: WeeklyProfit[]): WeeklyProfit[] {
  const totals = new Map<string, number>();
  for (const row of rows) {
    totals.set(row.weekStart, addMoney(totals.get(row.weekStart) ?? 0, row.grossProfit));
  }
  return Array.from(totals, ([weekStart, profit]) => ({ weekStart, grossProfit: profit })).sort((a, b) =>
    compareIsoDates(a.weekStart, b.weekStart),
  );
}

// Expired units still on the shelf, at cost: a loss not yet registered as shrinkage.
// Same boundary as weekly_expired_products: a batch is expired the day AFTER its date.
export function expiredStockValue(
  rows: { expiryDate: string; stock: number; value: number }[],
  today: string,
): number {
  return sumMoney(
    rows.filter((row) => row.stock > 0 && compareIsoDates(row.expiryDate, today) < 0).map((row) => row.value),
  );
}
