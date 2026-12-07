import { describe, expect, it, vi } from 'vitest';
import { pendingAlertsCountQuery, pendingAlertsQuery, recentPendingAlertsQuery } from '../repository';

vi.mock('@/lib/powersync', () => ({ getPowerSync: vi.fn() }));

// Everything from FROM up to ORDER BY: which alerts a query covers.
function coverage(sql: string): string {
  const normalized = sql.replace(/\s+/g, ' ');
  return normalized.slice(normalized.indexOf(' FROM '), normalized.indexOf(' ORDER BY ') >>> 0).trim();
}

describe('pending alerts queries', () => {
  it('counts exactly the alerts the list shows', () => {
    const count = pendingAlertsCountQuery('branch-1');

    expect(coverage(count.sql)).toContain('JOIN batches b');
    expect(coverage(count.sql)).toContain('JOIN products p');
    expect(coverage(count.sql)).toBe(coverage(pendingAlertsQuery('branch-1').sql));
    expect(coverage(count.sql)).toBe(coverage(recentPendingAlertsQuery('branch-1', 5).sql));
  });

  it('scopes the count to the branch', () => {
    expect(pendingAlertsCountQuery('branch-1').parameters).toEqual(['branch-1']);
  });
});
