import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppSchema } from '@/lib/powersync/schema';
import { mapAlertRow, pendingAlertsCountQuery, pendingAlertsQuery, recentPendingAlertsQuery } from '../repository';

vi.mock('@/lib/powersync', () => ({ getPowerSync: vi.fn() }));

// The real queries on a real SQLite.
const SCOPE = { branchUuid: 'branch', today: '2026-12-07' };
let db: DatabaseSync;

function batch(id: string, expiryDate: string, stock: number, { branch = 'branch', acknowledged = -1 } = {}) {
  db.prepare(
    "INSERT INTO batches (id, product_uuid, branch_uuid, batch_number, expiry_date) VALUES (?, 'p1', ?, ?, ?)",
  ).run(id, branch, id, expiryDate);
  db.prepare('INSERT INTO inventory_movements (id, batch_uuid, branch_uuid, quantity) VALUES (?, ?, ?, ?)').run(
    `m-${id}`,
    id,
    branch,
    stock,
  );
  if (acknowledged < 0) return;
  db.prepare('INSERT INTO expiry_alerts (id, batch_uuid, branch_uuid, acknowledged) VALUES (?, ?, ?, ?)').run(
    `a-${id}`,
    id,
    branch,
    acknowledged,
  );
}

function read() {
  const list = pendingAlertsQuery(SCOPE);
  const rows = db.prepare(list.sql).all(...list.parameters) as unknown as Parameters<typeof mapAlertRow>[0][];
  const count = pendingAlertsCountQuery(SCOPE);
  return {
    alerts: rows.map((row) => mapAlertRow(row, SCOPE.today)).map((alert) => [alert.batchNumber, alert.daysRemaining]),
    count: db.prepare(count.sql).get(...count.parameters)?.pending_count,
  };
}

describe('pending alerts', () => {
  beforeEach(() => {
    db = new DatabaseSync(':memory:');
    for (const table of AppSchema.tables) {
      db.exec(`CREATE TABLE ${table.name} (id TEXT, ${table.columns.map((c) => `${c.name} ${c.type}`).join(', ')})`);
    }
    db.exec("INSERT INTO products (id, name) VALUES ('p1', 'Alcohol')");
  });

  it('alerts from 90 days before, most urgent first, without waiting for the server', () => {
    batch('day-91', '2027-03-08', 5);
    batch('day-90', '2027-03-07', 5);
    batch('expired', '2026-12-06', 5);
    batch('day-20', '2026-12-27', 5, { acknowledged: 0 });

    expect(read()).toEqual({
      alerts: [
        ['expired', -1],
        ['day-20', 20],
        ['day-90', 90],
      ],
      count: 3,
    });
  });

  it('leaves out what was attended, what sold out and other branches', () => {
    batch('attended', '2026-12-27', 5, { acknowledged: 1 });
    batch('sold-out', '2026-12-27', 0, { acknowledged: 0 });
    batch('elsewhere', '2026-12-27', 5, { branch: 'other' });

    expect(read()).toEqual({ alerts: [], count: 0 });
  });

  it('limits the preview of the bell', () => {
    batch('a', '2026-12-27', 5);
    batch('b', '2026-12-28', 5);
    const preview = recentPendingAlertsQuery(SCOPE, 1);
    expect(db.prepare(preview.sql).all(...preview.parameters)).toMatchObject([{ batch_number: 'a' }]);
  });
});
