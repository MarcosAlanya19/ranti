import { compareIsoDates } from '@/shared/datetime';
import { addMoney } from '@/shared/money';

export interface StockValueRow {
  branchName: string;
  productName: string;
  lotes: number;
  stock: number;
  valorizado: number;
}

export interface BranchValueTotal {
  branchName: string;
  valorizado: number;
}

export interface WeeklyExpiredTotal {
  weekStart: string;
  expiredBatches: number;
}

export interface WeeklyAvgSaleTime {
  weekStart: string;
  avgSeconds: number;
}

// Aggregates current_stock's per-batch rows into per-(branch,product) rows for the
// Stock actual table (lotes = batch count) and, below, into per-branch totals for
// the "Valorizado por sede" chart. Both use shared/money's addMoney, never plain
// += , to keep the PEN sums drift-free.
export function aggregateStockValueByProduct(
  rows: { branchName: string; productName: string; stock: number; valorizado: number }[],
): StockValueRow[] {
  const totals = new Map<string, StockValueRow>();
  for (const row of rows) {
    const key = JSON.stringify([row.branchName, row.productName]);
    const bucket = totals.get(key) ?? {
      branchName: row.branchName,
      productName: row.productName,
      lotes: 0,
      stock: 0,
      valorizado: 0,
    };
    bucket.lotes += 1;
    bucket.stock += row.stock;
    bucket.valorizado = addMoney(bucket.valorizado, row.valorizado);
    totals.set(key, bucket);
  }
  return Array.from(totals.values()).sort(
    (a, b) => a.branchName.localeCompare(b.branchName) || a.productName.localeCompare(b.productName),
  );
}

export function aggregateValorizadoByBranch(
  rows: { branchName: string; valorizado: number }[],
): BranchValueTotal[] {
  const totals = new Map<string, number>();
  for (const row of rows) {
    totals.set(row.branchName, addMoney(totals.get(row.branchName) ?? 0, row.valorizado));
  }
  return Array.from(totals, ([branchName, valorizado]) => ({ branchName, valorizado })).sort(
    (a, b) => b.valorizado - a.valorizado,
  );
}

// Sums expired-batch counts across branches per week, ascending by week (OE.2 trend).
export function aggregateExpiredByWeek(
  rows: { weekStart: string; expiredBatches: number }[],
): WeeklyExpiredTotal[] {
  const totals = new Map<string, number>();
  for (const row of rows) {
    totals.set(row.weekStart, (totals.get(row.weekStart) ?? 0) + row.expiredBatches);
  }
  return Array.from(totals, ([weekStart, expiredBatches]) => ({ weekStart, expiredBatches })).sort(
    (a, b) => compareIsoDates(a.weekStart, b.weekStart),
  );
}

// Sales-weighted average seconds across branches per week, ascending by week (OE.3 trend).
export function aggregateSaleTimeByWeek(
  rows: { weekStart: string; avgSeconds: number; salesCount: number }[],
): WeeklyAvgSaleTime[] {
  const totals = new Map<string, { weightedSum: number; salesCount: number }>();
  for (const row of rows) {
    const bucket = totals.get(row.weekStart) ?? { weightedSum: 0, salesCount: 0 };
    bucket.weightedSum += row.avgSeconds * row.salesCount;
    bucket.salesCount += row.salesCount;
    totals.set(row.weekStart, bucket);
  }
  return Array.from(totals, ([weekStart, { weightedSum, salesCount }]) => ({
    weekStart,
    avgSeconds: salesCount > 0 ? weightedSum / salesCount : 0,
  })).sort((a, b) => compareIsoDates(a.weekStart, b.weekStart));
}
