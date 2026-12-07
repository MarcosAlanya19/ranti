import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppSchema } from '@/lib/powersync/schema';
import { splitExpired } from '../domain';
import { batchesInStockQuery, mapBatchStockRow, mapPosProductRow, posProductListQuery } from '../repository';

vi.mock('@/lib/powersync', () => ({ getPowerSync: vi.fn() }));

// The real queries on a real SQLite: a product's stock, and the order its batches leave in.
const TODAY = '2026-12-07';
let db: DatabaseSync;

function buy(number: string, expiryDate: string, quantity: number, createdAt: string, branch = 'branch') {
  const id = `${branch}-${number}`;
  db.prepare(
    'INSERT INTO batches (id, product_uuid, branch_uuid, batch_number, expiry_date, unit_cost) VALUES (?, ?, ?, ?, ?, 2)',
  ).run(id, 'alcohol', branch, number, expiryDate);
  db.prepare(
    "INSERT INTO inventory_movements (id, batch_uuid, branch_uuid, movement_type, quantity, unit_cost, created_at) VALUES (?, ?, ?, 'purchase_entry', ?, 2, ?)",
  ).run(`m-${id}`, id, branch, quantity, createdAt);
}

function card() {
  const batches = batchesInStockQuery('branch', 'alcohol');
  const rows = db.prepare(batches.sql).all(...batches.parameters) as unknown as Parameters<typeof mapBatchStockRow>[0][];
  const list = posProductListQuery({ branchUuid: 'branch', search: 'alc', categoryUuid: '' });
  const [product] = db.prepare(list.sql).all(...list.parameters) as unknown as Parameters<typeof mapPosProductRow>[0][];
  return mapPosProductRow(product, splitExpired(rows.map(mapBatchStockRow), TODAY));
}

describe('stock of a product with several batches', () => {
  beforeEach(() => {
    db = new DatabaseSync(':memory:');
    for (const table of AppSchema.tables) {
      db.exec(`CREATE TABLE ${table.name} (id TEXT, ${table.columns.map((c) => `${c.name} ${c.type}`).join(', ')})`);
    }
    db.exec(
      "INSERT INTO products (id, code, name, unit_price, status, base_unit) VALUES ('alcohol', 'ALC', 'Alcohol', 5, 'active', 'unidad')",
    );
  });

  it('adds up the batches of the branch and points at the one that expires first', () => {
    buy('NEW', '2028-06-01', 10, '2026-12-01T10:00:00.000Z');
    buy('OLD', '2027-01-15', 3, '2026-12-02T10:00:00.000Z');
    buy('OTHER', '2026-12-20', 50, '2026-12-02T10:00:00.000Z', 'other-branch');

    expect(card()).toMatchObject({ stock: 13, expiredStock: 0, nextBatch: { batchNumber: 'OLD', stock: 3 } });
  });

  it('neither counts nor offers an expired batch', () => {
    buy('EXPIRED', '2026-12-06', 6, '2026-01-01T10:00:00.000Z');
    expect(card()).toMatchObject({ stock: 0, expiredStock: 6, nextBatch: null });

    buy('NEW', '2028-06-01', 10, '2026-12-01T10:00:00.000Z');
    expect(card()).toMatchObject({ stock: 10, expiredStock: 6, nextBatch: { batchNumber: 'NEW' } });
  });

  it('takes the batch registered first when both expire the same day', () => {
    // One timestamp as Postgres sends it and one as the device writes it.
    buy('A', '2027-01-15', 10, '2026-12-02T08:00:00.000Z');
    buy('Z', '2027-01-15', 3, '2026-12-02 07:00:00.123456+00');
    expect(card().nextBatch?.batchNumber).toBe('Z');
  });
});
