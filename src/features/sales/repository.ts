import { getPowerSync } from '@/lib/powersync';
import { TABLES } from '@/shared/constants';
import { nowIso } from '@/shared/datetime';
import type { BatchStock, SaleMovementInput } from './domain';

// Only module in this feature allowed to import lib/ (see docs/DESIGN_NOTES.md).

export interface ProductRow {
  id: string;
  code: string;
  name: string;
  description: string | null;
  unit_price: number;
}

export interface Product {
  uuid: string;
  code: string;
  name: string;
  description: string | null;
  unitPrice: number;
}

const MIN_SEARCH_TERM_LENGTH = 2;
const SEARCH_RESULTS_LIMIT = 20;

export function searchProductsQuery(term: string): { sql: string; parameters: string[] } {
  const trimmed = term.trim();
  if (trimmed.length < MIN_SEARCH_TERM_LENGTH) {
    return {
      sql: `SELECT id, code, name, description, unit_price FROM ${TABLES.PRODUCTS} WHERE 0`,
      parameters: [],
    };
  }
  const pattern = `%${trimmed}%`;
  return {
    sql:
      `SELECT id, code, name, description, unit_price FROM ${TABLES.PRODUCTS} ` +
      `WHERE name LIKE ? OR code LIKE ? ORDER BY name ASC LIMIT ${SEARCH_RESULTS_LIMIT}`,
    parameters: [pattern, pattern],
  };
}

export function mapProductRow(row: ProductRow): Product {
  return {
    uuid: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    unitPrice: row.unit_price,
  };
}

interface BatchStockRow {
  batch_uuid: string;
  batch_number: string;
  expiry_date: string;
  stock: number;
}

// Aggregates the kardex per batch, FEFO order, zero stock excluded — never an UPDATE.
export async function getAvailableBatches(
  productUuid: string,
  branchUuid: string,
): Promise<BatchStock[]> {
  const rows = await getPowerSync().getAll<BatchStockRow>(
    `SELECT b.id AS batch_uuid, b.batch_number AS batch_number, b.expiry_date AS expiry_date,
            COALESCE(SUM(m.quantity), 0) AS stock
     FROM ${TABLES.BATCHES} b
     LEFT JOIN ${TABLES.INVENTORY_MOVEMENTS} m ON m.batch_uuid = b.id
     WHERE b.product_uuid = ? AND b.branch_uuid = ?
     GROUP BY b.id, b.batch_number, b.expiry_date
     HAVING stock > 0
     ORDER BY b.expiry_date ASC`,
    [productUuid, branchUuid],
  );

  return rows.map((row) => ({
    batchUuid: row.batch_uuid,
    productUuid,
    batchNumber: row.batch_number,
    expiryDate: row.expiry_date,
    stock: row.stock,
  }));
}

interface TodaySalesTotalRow {
  total: number | null;
}

export function todaySalesTotalQuery(
  branchUuid: string,
  sinceIso: string,
): { sql: string; parameters: string[] } {
  return {
    sql: `SELECT SUM(total_amount) AS total FROM ${TABLES.SALES} WHERE branch_uuid = ? AND started_at >= ?`,
    parameters: [branchUuid, sinceIso],
  };
}

export function mapTodaySalesTotalRow(row: TodaySalesTotalRow): number {
  return row.total ?? 0;
}

export interface CreateSaleInput {
  uuid: string;
  branchUuid: string;
  userUuid: string;
  startedAt: string;
  finishedAt: string;
  totalAmount: number;
}

export interface CreateSaleItemInput {
  uuid: string;
  saleUuid: string;
  batchUuid: string;
  branchUuid: string;
  quantity: number;
  unitPrice: number;
}

// ONE writeTransaction: sale + sale_items + one inventory_movements row per item.
export async function createSale(
  sale: CreateSaleInput,
  items: CreateSaleItemInput[],
  movements: SaleMovementInput[],
): Promise<void> {
  const db = getPowerSync();
  await db.writeTransaction(async (tx) => {
    await tx.execute(
      `INSERT INTO ${TABLES.SALES} (id, branch_uuid, user_uuid, started_at, finished_at, total_amount)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        sale.uuid,
        sale.branchUuid,
        sale.userUuid,
        sale.startedAt,
        sale.finishedAt,
        sale.totalAmount,
      ],
    );

    for (const item of items) {
      await tx.execute(
        `INSERT INTO ${TABLES.SALE_ITEMS} (id, sale_uuid, batch_uuid, branch_uuid, quantity, unit_price)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [item.uuid, item.saleUuid, item.batchUuid, item.branchUuid, item.quantity, item.unitPrice],
      );
    }

    for (const movement of movements) {
      await tx.execute(
        `INSERT INTO ${TABLES.INVENTORY_MOVEMENTS}
           (id, batch_uuid, branch_uuid, movement_type, quantity, user_uuid, reference_uuid, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          movement.uuid,
          movement.batchUuid,
          movement.branchUuid,
          movement.movementType,
          movement.quantity,
          movement.userUuid,
          movement.referenceUuid,
          nowIso(),
        ],
      );
    }
  });
}
