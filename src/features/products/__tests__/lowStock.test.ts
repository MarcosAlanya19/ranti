import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppSchema } from '@/lib/powersync/schema';
import { lowStockProductsQuery, productsCountQuery, productStockByBranchQuery } from '../repository';

vi.mock('@/lib/powersync', () => ({ getPowerSync: vi.fn() }));

// The real queries on a real SQLite.
const SCOPE = { branchUuid: 'branch', today: '2026-12-07' };
let db: DatabaseSync;

function product(id: string, minStock: number | null = null, status = 'active') {
  db.prepare(
    "INSERT INTO products (id, code, name, status, product_type, base_unit, min_stock) VALUES (?, ?, ?, ?, 'good', 'unidad', ?)",
  ).run(id, id, id, status, minStock);
}

function move(productId: string, quantity: number, { expiry = '2028-01-01', branch = 'branch' } = {}) {
  const batch = `${productId}-${expiry}-${branch}`;
  if (!db.prepare('SELECT id FROM batches WHERE id = ?').get(batch)) {
    db.prepare(
      'INSERT INTO batches (id, product_uuid, branch_uuid, batch_number, expiry_date) VALUES (?, ?, ?, ?, ?)',
    ).run(batch, productId, branch, batch, expiry);
  }
  db.prepare('INSERT INTO inventory_movements (id, batch_uuid, branch_uuid, quantity) VALUES (?, ?, ?, ?)').run(
    crypto.randomUUID(),
    batch,
    branch,
    quantity,
  );
}

function lowStock() {
  const { sql, parameters } = lowStockProductsQuery(SCOPE);
  return db.prepare(sql).all(...parameters).map((row) => [row.name, row.stock]);
}

describe('low stock alerts', () => {
  beforeEach(() => {
    db = new DatabaseSync(':memory:');
    for (const table of AppSchema.tables) {
      db.exec(`CREATE TABLE ${table.name} (id TEXT, ${table.columns.map((c) => `${c.name} ${c.type}`).join(', ')})`);
    }
  });

  it('alerts when the last unit is sold and clears when it is restocked', () => {
    product('alcohol', 0);
    move('alcohol', 10);
    expect(lowStock()).toEqual([]);
    move('alcohol', -10);
    expect(lowStock()).toEqual([['alcohol', 0]]);
    move('alcohol', 20, { expiry: '2029-01-01' });
    expect(lowStock()).toEqual([]);
  });

  it('uses the minimum of the branch, then of the product, then 5, with what ran out first', () => {
    product('a-default');
    move('a-default', 5);
    product('b-own', 20);
    move('b-own', 20);
    product('c-branch', 20);
    move('c-branch', 20);
    db.exec(
      "INSERT INTO branch_product_settings (id, branch_uuid, product_uuid, min_stock) VALUES ('s', 'branch', 'c-branch', 3)",
    );
    product('d-out');
    move('d-out', 1);
    move('d-out', -1);
    expect(lowStock()).toEqual([
      ['d-out', 0],
      ['a-default', 5],
      ['b-own', 20],
    ]);
  });

  it('does not count expired units, and Productos agrees', () => {
    product('syrup');
    move('syrup', 30, { expiry: '2026-12-06' });
    move('syrup', 2, { expiry: '2026-12-07' });
    expect(lowStock()).toEqual([['syrup', 2]]);

    const count = productsCountQuery({ search: '', categoryUuid: '', lowStock: SCOPE });
    expect(db.prepare(count.sql).get(...count.parameters)).toMatchObject({ product_count: 1 });
    const stock = productStockByBranchQuery(SCOPE);
    expect(db.prepare(stock.sql).get(...stock.parameters)).toMatchObject({ stock: 2, expired_stock: 30 });
  });

  it('ignores inactive products and those the branch never handled', () => {
    product('inactive', null, 'inactive');
    move('inactive', 1);
    product('elsewhere');
    move('elsewhere', 1, { branch: 'other' });
    product('never-bought');
    expect(lowStock()).toEqual([]);
  });
});
