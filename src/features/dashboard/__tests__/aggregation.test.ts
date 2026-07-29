import { describe, expect, it } from 'vitest';
import {
  aggregateExpiredByWeek,
  aggregateSaleTimeByWeek,
  aggregateStockValueByProduct,
  aggregateValorizadoByBranch,
} from '../domain/aggregation';

describe('aggregateStockValueByProduct', () => {
  it('sums stock and valorizado across batches for the same branch/product', () => {
    const result = aggregateStockValueByProduct([
      { branchName: 'Sede A', productName: 'Paracetamol', stock: 10, valorizado: 20 },
      { branchName: 'Sede A', productName: 'Paracetamol', stock: 5, valorizado: 10 },
      { branchName: 'Sede A', productName: 'Ibuprofeno', stock: 8, valorizado: 16 },
    ]);

    expect(result).toEqual([
      { branchName: 'Sede A', productName: 'Ibuprofeno', lotes: 1, stock: 8, valorizado: 16 },
      { branchName: 'Sede A', productName: 'Paracetamol', lotes: 2, stock: 15, valorizado: 30 },
    ]);
  });

  it('keeps the same product separate per branch', () => {
    const result = aggregateStockValueByProduct([
      { branchName: 'Sede A', productName: 'Paracetamol', stock: 10, valorizado: 20 },
      { branchName: 'Sede B', productName: 'Paracetamol', stock: 4, valorizado: 8 },
    ]);

    expect(result).toEqual([
      { branchName: 'Sede A', productName: 'Paracetamol', lotes: 1, stock: 10, valorizado: 20 },
      { branchName: 'Sede B', productName: 'Paracetamol', lotes: 1, stock: 4, valorizado: 8 },
    ]);
  });

  it('sorts ascending by branch name then product name', () => {
    const result = aggregateStockValueByProduct([
      { branchName: 'Sede B', productName: 'Z', stock: 1, valorizado: 1 },
      { branchName: 'Sede A', productName: 'B', stock: 1, valorizado: 1 },
      { branchName: 'Sede A', productName: 'A', stock: 1, valorizado: 1 },
    ]);

    expect(result.map((row) => [row.branchName, row.productName])).toEqual([
      ['Sede A', 'A'],
      ['Sede A', 'B'],
      ['Sede B', 'Z'],
    ]);
  });

  it('returns an empty array for no rows', () => {
    expect(aggregateStockValueByProduct([])).toEqual([]);
  });
});

describe('aggregateValorizadoByBranch', () => {
  it('sums valorizado across products for the same branch', () => {
    const result = aggregateValorizadoByBranch([
      { branchName: 'Sede A', valorizado: 100 },
      { branchName: 'Sede A', valorizado: 50 },
      { branchName: 'Sede B', valorizado: 80 },
    ]);

    expect(result).toEqual([
      { branchName: 'Sede A', valorizado: 150 },
      { branchName: 'Sede B', valorizado: 80 },
    ]);
  });

  it('sorts descending by total valorizado', () => {
    const result = aggregateValorizadoByBranch([
      { branchName: 'A', valorizado: 1 },
      { branchName: 'B', valorizado: 9 },
      { branchName: 'C', valorizado: 5 },
    ]);

    expect(result.map((row) => row.branchName)).toEqual(['B', 'C', 'A']);
  });

  it('returns an empty array for no rows', () => {
    expect(aggregateValorizadoByBranch([])).toEqual([]);
  });
});

describe('aggregateExpiredByWeek', () => {
  it('sums expired batches across branches for the same week', () => {
    const result = aggregateExpiredByWeek([
      { weekStart: '2026-06-01', expiredBatches: 3 },
      { weekStart: '2026-06-01', expiredBatches: 2 },
      { weekStart: '2026-06-08', expiredBatches: 1 },
    ]);

    expect(result).toEqual([
      { weekStart: '2026-06-01', expiredBatches: 5 },
      { weekStart: '2026-06-08', expiredBatches: 1 },
    ]);
  });

  it('sorts ascending by week, regardless of input order', () => {
    const result = aggregateExpiredByWeek([
      { weekStart: '2026-06-15', expiredBatches: 1 },
      { weekStart: '2026-06-01', expiredBatches: 1 },
      { weekStart: '2026-06-08', expiredBatches: 1 },
    ]);

    expect(result.map((row) => row.weekStart)).toEqual(['2026-06-01', '2026-06-08', '2026-06-15']);
  });
});

describe('aggregateSaleTimeByWeek', () => {
  it('computes a sales-weighted average across branches for the same week', () => {
    const result = aggregateSaleTimeByWeek([
      { weekStart: '2026-06-01', avgSeconds: 100, salesCount: 1 },
      { weekStart: '2026-06-01', avgSeconds: 50, salesCount: 3 },
    ]);

    expect(result).toEqual([{ weekStart: '2026-06-01', avgSeconds: 62.5 }]);
  });

  it('sorts ascending by week', () => {
    const result = aggregateSaleTimeByWeek([
      { weekStart: '2026-06-08', avgSeconds: 60, salesCount: 1 },
      { weekStart: '2026-06-01', avgSeconds: 30, salesCount: 1 },
    ]);

    expect(result.map((row) => row.weekStart)).toEqual(['2026-06-01', '2026-06-08']);
  });

  it('avoids dividing by zero when a week has no sales', () => {
    const result = aggregateSaleTimeByWeek([{ weekStart: '2026-06-01', avgSeconds: 0, salesCount: 0 }]);

    expect(result).toEqual([{ weekStart: '2026-06-01', avgSeconds: 0 }]);
  });
});
