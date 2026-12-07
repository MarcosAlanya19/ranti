import { describe, expect, it } from 'vitest';
import {
  aggregateProfitByWeek,
  expiredStockValue,
  formatPct,
  grossProfit,
  marginPct,
  mergeWeeklyMargin,
  summarizeMargin,
} from '../domain/margin';

describe('grossProfit and marginPct', () => {
  it('computes the margin over sales, not over cost', () => {
    const figures = { revenue: 100, uncostedRevenue: 0, cost: 60 };
    expect(grossProfit(figures)).toBe(40);
    expect(marginPct(figures)).toBe(40);
  });

  it('leaves sales without a recorded cost out of both figures', () => {
    const figures = { revenue: 150, uncostedRevenue: 50, cost: 60 };
    expect(grossProfit(figures)).toBe(40);
    expect(marginPct(figures)).toBe(40);
  });

  it('reports a loss as a negative margin', () => {
    expect(marginPct({ revenue: 50, uncostedRevenue: 0, cost: 60 })).toBe(-20);
  });

  it('has no percentage when nothing sold has a cost', () => {
    expect(marginPct({ revenue: 50, uncostedRevenue: 50, cost: 0 })).toBeNull();
    expect(formatPct(null)).toBe('—');
  });
});

describe('mergeWeeklyMargin', () => {
  const margin = { branchUuid: 'b1', weekStart: '2026-06-01', revenue: 100, uncostedRevenue: 0, cost: 60 };

  it('joins sales and shrinkage of the same branch and week', () => {
    expect(mergeWeeklyMargin([margin], [{ branchUuid: 'b1', weekStart: '2026-06-01', shrinkageCost: 5 }])).toEqual([
      { ...margin, shrinkageCost: 5 },
    ]);
  });

  it('keeps a week that only has shrinkage, newest first', () => {
    const rows = mergeWeeklyMargin([margin], [{ branchUuid: 'b1', weekStart: '2026-06-08', shrinkageCost: 5 }]);
    expect(rows.map((row) => [row.weekStart, row.revenue, row.shrinkageCost])).toEqual([
      ['2026-06-08', 0, 5],
      ['2026-06-01', 100, 0],
    ]);
  });

  it('does not mix branches', () => {
    expect(
      mergeWeeklyMargin([margin], [{ branchUuid: 'b2', weekStart: '2026-06-01', shrinkageCost: 5 }]),
    ).toHaveLength(2);
  });
});

describe('summarizeMargin', () => {
  it('derives the total margin from the totals, not from an average of percentages', () => {
    const summary = summarizeMargin([
      { revenue: 100, uncostedRevenue: 0, cost: 50, shrinkageCost: 3 },
      { revenue: 900, uncostedRevenue: 0, cost: 810, shrinkageCost: 2 },
    ]);
    expect(summary.grossProfit).toBe(140);
    expect(summary.marginPct).toBeCloseTo(14);
    expect(summary.shrinkageCost).toBe(5);
  });
});

describe('aggregateProfitByWeek', () => {
  it('adds branches and sorts ascending', () => {
    expect(
      aggregateProfitByWeek([
        { weekStart: '2026-06-08', grossProfit: 1 },
        { weekStart: '2026-06-01', grossProfit: 0.1 },
        { weekStart: '2026-06-01', grossProfit: 0.2 },
      ]),
    ).toEqual([
      { weekStart: '2026-06-01', grossProfit: 0.3 },
      { weekStart: '2026-06-08', grossProfit: 1 },
    ]);
  });
});

describe('expiredStockValue', () => {
  it('counts only expired batches that still have stock', () => {
    const today = '2026-06-10';
    expect(
      expiredStockValue(
        [
          { expiryDate: '2026-06-09', stock: 2, value: 10 },
          { expiryDate: '2026-06-10', stock: 2, value: 20 },
          { expiryDate: '2026-06-01', stock: 0, value: 0 },
          { expiryDate: '2026-06-01', stock: -1, value: -5 },
        ],
        today,
      ),
    ).toBe(10);
  });
});
