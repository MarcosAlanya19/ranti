import { derivePackagingLabel } from '@/features/products/domain';
import { getPowerSync } from '@/lib/powersync';
import { MOVEMENT_TYPES, TABLES } from '@/shared/constants';
import type { MovementType } from '@/shared/constants';
import { nowIso, sqlNormalizedTimestamp } from '@/shared/datetime';
import { roundMoney } from '@/shared/money';
import { toBaseUnit, type BaseUnit } from '@/shared/units';
import type { AuditSnapshot, InventoryMovementInput, NewBatch, PurchasePackaging } from './domain';

// Only module in this feature allowed to import lib/ — see docs/DESIGN_NOTES.md
// for why product search is duplicated and why HAVING is dropped vs. sales/.

export interface ProductRow {
  id: string;
  code: string;
  name: string;
  description: string | null;
  unit_price: number;
  base_unit: string;
}

export interface Product {
  uuid: string;
  code: string;
  name: string;
  description: string | null;
  unitPrice: number;
  baseUnit: BaseUnit;
}

const MIN_SEARCH_TERM_LENGTH = 2;
const SEARCH_RESULTS_LIMIT = 20;

const PRODUCT_COLUMNS = 'id, code, name, description, unit_price, base_unit';

export function searchProductsQuery(term: string): { sql: string; parameters: string[] } {
  const trimmed = term.trim();
  if (trimmed.length < MIN_SEARCH_TERM_LENGTH) {
    return {
      sql: `SELECT ${PRODUCT_COLUMNS} FROM ${TABLES.PRODUCTS} WHERE 0`,
      parameters: [],
    };
  }
  const pattern = `%${trimmed}%`;
  return {
    sql:
      `SELECT ${PRODUCT_COLUMNS} FROM ${TABLES.PRODUCTS} ` +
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
    baseUnit: toBaseUnit(row.base_unit),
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
      sql: `SELECT ${PRODUCT_COLUMNS} FROM ${TABLES.PRODUCTS} WHERE 0`,
      parameters: [],
    };
  }
  return {
    sql: `SELECT ${PRODUCT_COLUMNS} FROM ${TABLES.PRODUCTS} WHERE id = ?`,
    parameters: [productUuid],
  };
}

interface BatchWithStockRow {
  batch_uuid: string;
  batch_number: string;
  expiry_date: string;
  stock: number;
  last_unit_cost: number;
}

export interface BatchWithStock {
  batchUuid: string;
  batchNumber: string;
  expiryDate: string;
  stock: number;
  // Cost of the batch's most recent purchase entry: the restock form's starting value.
  lastUnitCost: number;
}

export async function getBatchesWithStock(
  productUuid: string,
  branchUuid: string,
): Promise<BatchWithStock[]> {
  const rows = await getPowerSync().getAll<BatchWithStockRow>(
    `SELECT b.id AS batch_uuid, b.batch_number AS batch_number, b.expiry_date AS expiry_date,
            COALESCE(SUM(m.quantity), 0) AS stock,
            COALESCE((
              SELECT last.unit_cost FROM ${TABLES.INVENTORY_MOVEMENTS} last
              WHERE last.batch_uuid = b.id AND last.movement_type = ? AND last.unit_cost IS NOT NULL
              ORDER BY ${sqlNormalizedTimestamp('last.created_at')} DESC LIMIT 1
            ), b.unit_cost) AS last_unit_cost
     FROM ${TABLES.BATCHES} b
     LEFT JOIN ${TABLES.INVENTORY_MOVEMENTS} m ON m.batch_uuid = b.id
     WHERE b.product_uuid = ? AND b.branch_uuid = ?
     GROUP BY b.id, b.batch_number, b.expiry_date, b.unit_cost
     ORDER BY b.expiry_date ASC`,
    [MOVEMENT_TYPES.PurchaseEntry, productUuid, branchUuid],
  );

  return rows.map((row) => ({
    batchUuid: row.batch_uuid,
    batchNumber: row.batch_number,
    expiryDate: row.expiry_date,
    stock: row.stock,
    lastUnitCost: row.last_unit_cost,
  }));
}

interface PurchasePackagingRow {
  id: string;
  label: string | null;
  type_name: string | null;
  conversion_factor: number;
  base_unit: string | null;
}

// A fractional factor is left out, as in the POS list: the kardex only holds integers.
export async function getPurchasePackagings(productUuid: string): Promise<PurchasePackaging[]> {
  const rows = await getPowerSync().getAll<PurchasePackagingRow>(
    `SELECT pk.id AS id, pk.label AS label, pt.display_name AS type_name,
            pk.conversion_factor AS conversion_factor, p.base_unit AS base_unit
     FROM ${TABLES.PRODUCT_PACKAGINGS} pk
     JOIN ${TABLES.PRODUCTS} p ON p.id = pk.product_uuid
     LEFT JOIN ${TABLES.PACKAGING_TYPES} pt ON pt.id = pk.packaging_type
     WHERE pk.product_uuid = ? AND pk.deleted_at IS NULL AND pk.for_purchase = 1
       AND pk.conversion_factor = CAST(pk.conversion_factor AS INTEGER)
     ORDER BY pk.sort_order ASC`,
    [productUuid],
  );
  return rows.map((row) => ({
    uuid: row.id,
    label:
      row.label?.trim() ||
      derivePackagingLabel(row.type_name ?? 'Presentación', row.conversion_factor, toBaseUnit(row.base_unit)),
    factor: row.conversion_factor,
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
     WHERE b.branch_uuid = ? AND p.deleted_at IS NULL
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

interface StockOverviewRow {
  batch_uuid: string;
  product_name: string;
  product_code: string;
  base_unit: string;
  batch_number: string;
  expiry_date: string;
  stock: number;
  alert_uuid: string | null;
  alert_acknowledged: number | null;
}

export interface StockOverviewLine {
  batchUuid: string;
  productName: string;
  productCode: string;
  baseUnit: BaseUnit;
  batchNumber: string;
  expiryDate: string;
  stock: number;
  alertUuid: string | null;
  alertAcknowledged: boolean;
}

export interface StockOverviewParams {
  branchUuid: string;
  search: string;
}

// LEFT JOIN expiry_alerts (1:1 per batch, unique index on batch_uuid — see
// 002_expiry_alerts_generation.sql) so the Stock semáforo can show/ack the
// alert inline. See DESIGN_NOTES.md for why this differs from
// getAllStockByBatch (order, p.deleted_at filter).
export function stockOverviewQuery({
  branchUuid,
  search,
}: StockOverviewParams): { sql: string; parameters: string[] } {
  const trimmed = search.trim();
  const hasSearch = trimmed.length >= MIN_SEARCH_TERM_LENGTH;
  const pattern = `%${trimmed}%`;

  return {
    sql: `SELECT b.id AS batch_uuid, p.name AS product_name, p.code AS product_code,
                 p.base_unit AS base_unit, b.batch_number AS batch_number,
                 b.expiry_date AS expiry_date, COALESCE(SUM(m.quantity), 0) AS stock,
                 ea.id AS alert_uuid, ea.acknowledged AS alert_acknowledged
          FROM ${TABLES.BATCHES} b
          JOIN ${TABLES.PRODUCTS} p ON p.id = b.product_uuid
          LEFT JOIN ${TABLES.INVENTORY_MOVEMENTS} m ON m.batch_uuid = b.id
          LEFT JOIN ${TABLES.EXPIRY_ALERTS} ea ON ea.batch_uuid = b.id AND ea.branch_uuid = b.branch_uuid
          WHERE b.branch_uuid = ? AND p.deleted_at IS NULL
          ${hasSearch ? 'AND (p.name LIKE ? OR p.code LIKE ?)' : ''}
          GROUP BY b.id, p.name, p.code, p.base_unit, b.batch_number, b.expiry_date,
                   ea.id, ea.acknowledged
          ORDER BY b.expiry_date ASC`,
    parameters: hasSearch ? [branchUuid, pattern, pattern] : [branchUuid],
  };
}

export function mapStockOverviewRow(row: StockOverviewRow): StockOverviewLine {
  return {
    batchUuid: row.batch_uuid,
    productName: row.product_name,
    productCode: row.product_code,
    baseUnit: toBaseUnit(row.base_unit),
    batchNumber: row.batch_number,
    expiryDate: row.expiry_date,
    stock: row.stock,
    alertUuid: row.alert_uuid ?? null,
    alertAcknowledged: row.alert_acknowledged === 1,
  };
}

export interface CreatePurchaseEntryInput {
  batch: NewBatch | null;
  movement: InventoryMovementInput;
}

// batches.warehouse_uuid is NOT NULL with no default since 013_catalog_model.sql.
// Resolved here instead of asked in the form: today every branch has exactly one
// warehouse, so it is a question with a single answer. Throwing when none is found
// is deliberate — inserting without it succeeds locally and is then DISCARDED by
// the upload connector's fatal-error path, losing the entry with no user-visible
// trace. A loud failure is strictly better than a silent one.
// No deleted_at filter: the sync rules already exclude deleted warehouses, and the
// local table does not declare that column, so naming it makes the query fail.
async function branchWarehouseUuid(branchUuid: string): Promise<string> {
  const rows = await getPowerSync().getAll<{ id: string }>(
    `SELECT id FROM ${TABLES.WAREHOUSES}
     WHERE branch_uuid = ?
     ORDER BY name ASC LIMIT 1`,
    [branchUuid],
  );
  const warehouseUuid = rows[0]?.id;
  if (!warehouseUuid) {
    throw new Error(`No hay un almacén registrado para esta sede (${branchUuid}).`);
  }
  return warehouseUuid;
}

// batch === null is the existing-batch variant: movement only, no batch insert.
export async function createPurchaseEntry({
  batch,
  movement,
}: CreatePurchaseEntryInput): Promise<void> {
  const db = getPowerSync();
  const warehouseUuid = batch ? await branchWarehouseUuid(batch.branchUuid) : null;
  await db.writeTransaction(async (tx) => {
    if (batch) {
      await tx.execute(
        `INSERT INTO ${TABLES.BATCHES}
           (id, product_uuid, branch_uuid, warehouse_uuid, batch_number, expiry_date, unit_cost)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          batch.uuid,
          batch.productUuid,
          batch.branchUuid,
          warehouseUuid,
          batch.batchNumber,
          batch.expiryDate,
          batch.unitCost,
        ],
      );
    }
    await tx.execute(
      `INSERT INTO ${TABLES.INVENTORY_MOVEMENTS}
         (id, batch_uuid, branch_uuid, movement_type, quantity, user_uuid, reference_uuid, created_at, unit_cost)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        movement.uuid,
        movement.batchUuid,
        movement.branchUuid,
        movement.movementType,
        movement.quantity,
        movement.userUuid,
        movement.referenceUuid,
        nowIso(),
        movement.unitCost,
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
       ORDER BY ${sqlNormalizedTimestamp('m.created_at')} DESC`,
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

interface AuditRow {
  id: string;
  branch_uuid: string;
  user_uuid: string;
  counted_batches: number;
  line_accuracy: number;
  quantity_accuracy: number;
  differences: number;
  created_at: string;
  eligible_batches: number | null;
}

export interface Audit {
  uuid: string;
  branchUuid: string;
  userUuid: string;
  countedBatches: number;
  lineAccuracy: number;
  quantityAccuracy: number;
  differences: number;
  createdAt: string;
  // Null on audits saved before coverage was recorded.
  eligibleBatches: number | null;
}

export function auditsQuery(branchUuid: string): { sql: string; parameters: string[] } {
  return {
    sql: `SELECT id, branch_uuid, user_uuid, counted_batches, line_accuracy,
                 quantity_accuracy, differences, created_at, eligible_batches
          FROM ${TABLES.INVENTORY_AUDITS}
          WHERE branch_uuid = ?
          ORDER BY ${sqlNormalizedTimestamp('created_at')} DESC`,
    parameters: [branchUuid],
  };
}

export function mapAuditRow(row: AuditRow): Audit {
  return {
    uuid: row.id,
    branchUuid: row.branch_uuid,
    userUuid: row.user_uuid,
    countedBatches: row.counted_batches,
    lineAccuracy: row.line_accuracy,
    quantityAccuracy: row.quantity_accuracy,
    differences: row.differences,
    createdAt: row.created_at,
    eligibleBatches: row.eligible_batches,
  };
}

export async function createAudit(audit: AuditSnapshot): Promise<void> {
  await getPowerSync().execute(
    `INSERT INTO ${TABLES.INVENTORY_AUDITS}
       (id, branch_uuid, user_uuid, counted_batches, line_accuracy, quantity_accuracy, differences, created_at,
        eligible_batches)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      audit.uuid,
      audit.branchUuid,
      audit.userUuid,
      audit.countedBatches,
      audit.lineAccuracy,
      audit.quantityAccuracy,
      audit.differences,
      audit.createdAt,
      audit.eligibleBatches,
    ],
  );
}

interface PurchaseEntryRow {
  id: string;
  created_at: string;
  product_name: string;
  batch_number: string;
  quantity: number;
  unit_cost: number;
  base_unit: string;
}

export interface PurchaseEntryHistoryLine {
  uuid: string;
  createdAt: string;
  productName: string;
  batchNumber: string;
  quantity: number;
  unitCost: number;
  total: number;
  baseUnit: BaseUnit;
}

export function purchaseEntriesQuery(branchUuid: string): { sql: string; parameters: string[] } {
  return {
    sql: `SELECT m.id AS id, m.created_at AS created_at, p.name AS product_name,
                 b.batch_number AS batch_number, m.quantity AS quantity,
                 COALESCE(m.unit_cost, b.unit_cost) AS unit_cost,
                 p.base_unit AS base_unit
          FROM ${TABLES.INVENTORY_MOVEMENTS} m
          JOIN ${TABLES.BATCHES} b ON b.id = m.batch_uuid
          JOIN ${TABLES.PRODUCTS} p ON p.id = b.product_uuid
          WHERE m.movement_type = ? AND m.branch_uuid = ?
          ORDER BY ${sqlNormalizedTimestamp('m.created_at')} DESC`,
    parameters: [MOVEMENT_TYPES.PurchaseEntry, branchUuid],
  };
}

export function mapPurchaseEntryRow(row: PurchaseEntryRow): PurchaseEntryHistoryLine {
  return {
    uuid: row.id,
    createdAt: row.created_at,
    productName: row.product_name,
    batchNumber: row.batch_number,
    quantity: row.quantity,
    unitCost: row.unit_cost,
    // unit_cost is a rate: round the product, never the rate itself.
    total: roundMoney(row.unit_cost * row.quantity),
    baseUnit: toBaseUnit(row.base_unit),
  };
}

interface AdjustmentRow {
  id: string;
  created_at: string;
  product_name: string;
  batch_number: string;
  movement_type: string;
  quantity: number;
  base_unit: string;
}

export interface AdjustmentHistoryLine {
  uuid: string;
  createdAt: string;
  productName: string;
  batchNumber: string;
  movementType: typeof MOVEMENT_TYPES.Adjustment | typeof MOVEMENT_TYPES.Shrinkage;
  quantity: number;
  baseUnit: BaseUnit;
}

export function adjustmentsQuery(branchUuid: string): { sql: string; parameters: string[] } {
  return {
    sql: `SELECT m.id AS id, m.created_at AS created_at, p.name AS product_name,
                 b.batch_number AS batch_number, m.movement_type AS movement_type,
                 m.quantity AS quantity, p.base_unit AS base_unit
          FROM ${TABLES.INVENTORY_MOVEMENTS} m
          JOIN ${TABLES.BATCHES} b ON b.id = m.batch_uuid
          JOIN ${TABLES.PRODUCTS} p ON p.id = b.product_uuid
          WHERE m.movement_type IN (?, ?) AND m.branch_uuid = ?
          ORDER BY ${sqlNormalizedTimestamp('m.created_at')} DESC`,
    parameters: [MOVEMENT_TYPES.Adjustment, MOVEMENT_TYPES.Shrinkage, branchUuid],
  };
}

export function mapAdjustmentRow(row: AdjustmentRow): AdjustmentHistoryLine {
  return {
    uuid: row.id,
    createdAt: row.created_at,
    productName: row.product_name,
    batchNumber: row.batch_number,
    movementType: row.movement_type as AdjustmentHistoryLine['movementType'],
    quantity: row.quantity,
    baseUnit: toBaseUnit(row.base_unit),
  };
}
