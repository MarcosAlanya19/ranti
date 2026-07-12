import { getPowerSync } from '@/lib/powersync';
import { TABLES } from '@/shared/constants';
import type { MovementType } from '@/shared/constants';
import { nowIso } from '@/shared/datetime';
import type { InventoryMovementInput, NewBatch } from './domain';

// Only module in this feature allowed to import lib/ — see docs/DESIGN_NOTES.md
// for why product search is duplicated and why HAVING is dropped vs. sales/.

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

interface ProductsCountRow {
  product_count: number;
}

// A synced-down row is already deleted_at IS NULL, but a just-soft-deleted
// local row (features/products/repository.ts's softDeleteProduct) still needs
// filtering out here until the next sync round-trip removes it (see DESIGN_NOTES.md).
export function activeProductsCountQuery(): { sql: string; parameters: string[] } {
  return {
    sql: `SELECT COUNT(*) AS product_count FROM ${TABLES.PRODUCTS} WHERE deleted_at IS NULL`,
    parameters: [],
  };
}

export function mapProductsCountRow(row: ProductsCountRow): number {
  return row.product_count;
}

export function productByUuidQuery(productUuid: string): { sql: string; parameters: string[] } {
  if (!productUuid) {
    return {
      sql: `SELECT id, code, name, description, unit_price FROM ${TABLES.PRODUCTS} WHERE 0`,
      parameters: [],
    };
  }
  return {
    sql: `SELECT id, code, name, description, unit_price FROM ${TABLES.PRODUCTS} WHERE id = ?`,
    parameters: [productUuid],
  };
}

interface BatchWithStockRow {
  batch_uuid: string;
  batch_number: string;
  expiry_date: string;
  stock: number;
}

export interface BatchWithStock {
  batchUuid: string;
  batchNumber: string;
  expiryDate: string;
  stock: number;
}

export async function getBatchesWithStock(
  productUuid: string,
  branchUuid: string,
): Promise<BatchWithStock[]> {
  const rows = await getPowerSync().getAll<BatchWithStockRow>(
    `SELECT b.id AS batch_uuid, b.batch_number AS batch_number, b.expiry_date AS expiry_date,
            COALESCE(SUM(m.quantity), 0) AS stock
     FROM ${TABLES.BATCHES} b
     LEFT JOIN ${TABLES.INVENTORY_MOVEMENTS} m ON m.batch_uuid = b.id
     WHERE b.product_uuid = ? AND b.branch_uuid = ?
     GROUP BY b.id, b.batch_number, b.expiry_date
     ORDER BY b.expiry_date ASC`,
    [productUuid, branchUuid],
  );

  return rows.map((row) => ({
    batchUuid: row.batch_uuid,
    batchNumber: row.batch_number,
    expiryDate: row.expiry_date,
    stock: row.stock,
  }));
}

interface StockByBatchRow {
  batch_uuid: string;
  product_uuid: string;
  product_name: string;
  batch_number: string;
  expiry_date: string;
  stock: number;
}

export interface BatchStockLine {
  batchUuid: string;
  productUuid: string;
  productName: string;
  batchNumber: string;
  expiryDate: string;
  calculatedStock: number;
}

export async function getAllStockByBatch(branchUuid: string): Promise<BatchStockLine[]> {
  const rows = await getPowerSync().getAll<StockByBatchRow>(
    `SELECT b.id AS batch_uuid, b.product_uuid AS product_uuid, p.name AS product_name,
            b.batch_number AS batch_number, b.expiry_date AS expiry_date,
            COALESCE(SUM(m.quantity), 0) AS stock
     FROM ${TABLES.BATCHES} b
     JOIN ${TABLES.PRODUCTS} p ON p.id = b.product_uuid
     LEFT JOIN ${TABLES.INVENTORY_MOVEMENTS} m ON m.batch_uuid = b.id
     WHERE b.branch_uuid = ?
     GROUP BY b.id, b.product_uuid, p.name, b.batch_number, b.expiry_date
     ORDER BY p.name ASC, b.expiry_date ASC`,
    [branchUuid],
  );

  return rows.map((row) => ({
    batchUuid: row.batch_uuid,
    productUuid: row.product_uuid,
    productName: row.product_name,
    batchNumber: row.batch_number,
    expiryDate: row.expiry_date,
    calculatedStock: row.stock,
  }));
}

export interface CreatePurchaseEntryInput {
  batch: NewBatch | null;
  movement: InventoryMovementInput;
}

// batch === null is the existing-batch variant: movement only, no batch insert.
export async function createPurchaseEntry({
  batch,
  movement,
}: CreatePurchaseEntryInput): Promise<void> {
  const db = getPowerSync();
  await db.writeTransaction(async (tx) => {
    if (batch) {
      await tx.execute(
        `INSERT INTO ${TABLES.BATCHES} (id, product_uuid, branch_uuid, batch_number, expiry_date, unit_cost)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          batch.uuid,
          batch.productUuid,
          batch.branchUuid,
          batch.batchNumber,
          batch.expiryDate,
          batch.unitCost,
        ],
      );
    }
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
  });
}

export async function createMovement(movement: InventoryMovementInput): Promise<void> {
  await getPowerSync().execute(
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

export async function createCountAdjustments(movements: InventoryMovementInput[]): Promise<void> {
  const db = getPowerSync();
  await db.writeTransaction(async (tx) => {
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

interface KardexRow {
  id: string;
  batch_uuid: string;
  batch_number: string;
  movement_type: string;
  quantity: number;
  reference_uuid: string | null;
  created_at: string;
}

export interface KardexEntry {
  uuid: string;
  batchUuid: string;
  batchNumber: string;
  movementType: MovementType;
  quantity: number;
  referenceUuid: string | null;
  createdAt: string;
}

export function getKardex(
  productUuid: string,
  branchUuid: string,
): { sql: string; parameters: string[] } {
  return {
    sql: `SELECT m.id AS id, m.batch_uuid AS batch_uuid, b.batch_number AS batch_number,
              m.movement_type AS movement_type, m.quantity AS quantity,
              m.reference_uuid AS reference_uuid, m.created_at AS created_at
       FROM ${TABLES.INVENTORY_MOVEMENTS} m
       JOIN ${TABLES.BATCHES} b ON b.id = m.batch_uuid
       WHERE b.product_uuid = ? AND m.branch_uuid = ?
       ORDER BY m.created_at DESC`,
    parameters: [productUuid, branchUuid],
  };
}

export function mapKardexRow(row: KardexRow): KardexEntry {
  return {
    uuid: row.id,
    batchUuid: row.batch_uuid,
    batchNumber: row.batch_number,
    movementType: row.movement_type as MovementType,
    quantity: row.quantity,
    referenceUuid: row.reference_uuid,
    createdAt: row.created_at,
  };
}
