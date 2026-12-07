import { getPowerSync } from '@/lib/powersync';
import { MOVEMENT_TYPES, TABLES } from '@/shared/constants';
import { nowIso, sqlNormalizedTimestamp } from '@/shared/datetime';
import { roundRate } from '@/shared/money';
import { ADVISORY_SEVERITY } from './domain';
import type { BatchStock, SaleAdvisory, SaleMovementInput, SalePayment } from './domain';

// Only module in this feature allowed to import lib/ (see docs/DESIGN_NOTES.md).

type SqlQuery = { sql: string; parameters: (string | number)[] };

const POS_PRODUCT_LIST_LIMIT = 50;

interface PosProductRow {
  id: string;
  name: string;
  unit_price: number;
  stock: number;
  advisory_name: string | null;
  advisory_message: string | null;
  advisory_severity: string | null;
}

export interface PosProduct {
  uuid: string;
  name: string;
  unitPrice: number;
  stock: number;
  advisory: SaleAdvisory | null;
}

export interface PosProductFilters {
  branchUuid: string;
  search: string;
  categoryUuid: string;
}

export function posProductListQuery({ branchUuid, search, categoryUuid }: PosProductFilters): SqlQuery {
  const conditions = ["p.status = 'active'", 'p.deleted_at IS NULL'];
  const parameters: (string | number)[] = [];

  const trimmed = search.trim();
  if (trimmed) {
    const pattern = `%${trimmed}%`;
    conditions.push('(p.name LIKE ? OR p.code LIKE ?)');
    parameters.push(pattern, pattern);
  }
  if (categoryUuid) {
    conditions.push('p.category_uuid = ?');
    parameters.push(categoryUuid);
  }

  return {
    sql: `SELECT p.id AS id, p.name AS name, p.unit_price AS unit_price,
                 COALESCE((
                   SELECT SUM(m.quantity) FROM ${TABLES.INVENTORY_MOVEMENTS} m
                   JOIN ${TABLES.BATCHES} bt ON bt.id = m.batch_uuid
                   WHERE bt.product_uuid = p.id AND m.branch_uuid = ?
                 ), 0) AS stock,
                 a.display_name AS advisory_name, a.message AS advisory_message,
                 a.severity AS advisory_severity
          FROM ${TABLES.PRODUCTS} p
          LEFT JOIN ${TABLES.SALE_ADVISORIES} a ON a.id = p.sale_advisory
          WHERE ${conditions.join(' AND ')}
          ORDER BY p.name ASC
          LIMIT ${POS_PRODUCT_LIST_LIMIT}`,
    parameters: [branchUuid, ...parameters],
  };
}

export function mapPosProductRow(row: PosProductRow): PosProduct {
  return {
    uuid: row.id,
    name: row.name,
    unitPrice: row.unit_price,
    stock: row.stock,
    advisory:
      row.advisory_name === null
        ? null
        : {
            name: row.advisory_name,
            message: row.advisory_message ?? '',
            severity:
              row.advisory_severity === ADVISORY_SEVERITY.Info ? ADVISORY_SEVERITY.Info : ADVISORY_SEVERITY.Warning,
          },
  };
}

export interface SalesPageParams {
  branchUuid: string;
  page: number;
  pageSize: number;
}

interface SaleListRow {
  id: string;
  started_at: string;
  finished_at: string;
  total_amount: number;
  branch_uuid: string;
  branch_name: string | null;
  cashier_name: string | null;
  item_count: number;
}

export interface SaleListItem {
  uuid: string;
  startedAt: string;
  finishedAt: string;
  totalAmount: number;
  branchUuid: string;
  branchName: string | null;
  cashierName: string | null;
  itemCount: number;
}

export function salesPageQuery({ branchUuid, page, pageSize }: SalesPageParams): SqlQuery {
  const offset = (page - 1) * pageSize;
  return {
    sql: `SELECT s.id AS id, s.started_at AS started_at, s.finished_at AS finished_at,
                 s.total_amount AS total_amount, s.branch_uuid AS branch_uuid, b.name AS branch_name,
                 pr.full_name AS cashier_name,
                 (SELECT COUNT(*) FROM ${TABLES.SALE_ITEMS} si WHERE si.sale_uuid = s.id) AS item_count
          FROM ${TABLES.SALES} s
          LEFT JOIN ${TABLES.BRANCHES} b ON b.id = s.branch_uuid
          LEFT JOIN ${TABLES.PROFILES} pr ON pr.id = s.user_uuid
          WHERE s.branch_uuid = ?
          ORDER BY ${sqlNormalizedTimestamp('s.started_at')} DESC
          LIMIT ? OFFSET ?`,
    parameters: [branchUuid, pageSize, offset],
  };
}

export function salesCountQuery(branchUuid: string): SqlQuery {
  return {
    sql: `SELECT COUNT(*) AS sale_count FROM ${TABLES.SALES} WHERE branch_uuid = ?`,
    parameters: [branchUuid],
  };
}

export function mapSaleRow(row: SaleListRow): SaleListItem {
  return {
    uuid: row.id,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    totalAmount: row.total_amount,
    branchUuid: row.branch_uuid,
    branchName: row.branch_name,
    cashierName: row.cashier_name,
    itemCount: row.item_count,
  };
}

interface SalesCountRow {
  sale_count: number;
}

export function mapSalesCountRow(row: SalesCountRow): number {
  return row.sale_count;
}

interface SaleItemDetailRow {
  id: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  product_name: string;
  batch_number: string;
}

export interface SaleItemDetail {
  uuid: string;
  productName: string;
  batchNumber: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export function saleDetailQuery(saleUuid: string): SqlQuery {
  return {
    sql: `SELECT si.id AS id, si.quantity AS quantity, si.unit_price AS unit_price,
                 si.line_total AS line_total, p.name AS product_name, b.batch_number AS batch_number
          FROM ${TABLES.SALE_ITEMS} si
          JOIN ${TABLES.BATCHES} b ON b.id = si.batch_uuid
          JOIN ${TABLES.PRODUCTS} p ON p.id = b.product_uuid
          WHERE si.sale_uuid = ?
          ORDER BY p.name ASC`,
    parameters: [saleUuid],
  };
}

export function mapSaleItemDetailRow(row: SaleItemDetailRow): SaleItemDetail {
  return {
    uuid: row.id,
    productName: row.product_name,
    batchNumber: row.batch_number,
    quantity: row.quantity,
    unitPrice: row.unit_price,
    subtotal: row.line_total,
  };
}

interface PaymentMethodRow {
  code: string;
  display_name: string;
}

export interface PaymentMethod {
  code: string;
  name: string;
}

export function paymentMethodsQuery(): SqlQuery {
  return {
    sql: `SELECT code, display_name FROM ${TABLES.PAYMENT_METHODS} ORDER BY sort_order ASC, display_name ASC`,
    parameters: [],
  };
}

export function mapPaymentMethodRow(row: PaymentMethodRow): PaymentMethod {
  return { code: row.code, name: row.display_name };
}

interface SalePaymentRow {
  id: string;
  method_name: string;
  amount: number;
}

export interface SalePaymentDetail {
  uuid: string;
  methodName: string;
  amount: number;
}

// LEFT JOIN: a payment whose method has not synced yet still shows, by its code.
export function salePaymentsQuery(saleUuid: string): SqlQuery {
  return {
    sql: `SELECT sp.id AS id, COALESCE(pm.display_name, sp.payment_method) AS method_name, sp.amount AS amount
          FROM ${TABLES.SALE_PAYMENTS} sp
          LEFT JOIN ${TABLES.PAYMENT_METHODS} pm ON pm.id = sp.payment_method
          WHERE sp.sale_uuid = ?
          ORDER BY sp.amount DESC`,
    parameters: [saleUuid],
  };
}

export function mapSalePaymentRow(row: SalePaymentRow): SalePaymentDetail {
  return { uuid: row.id, methodName: row.method_name, amount: row.amount };
}

interface BatchStockRow {
  batch_uuid: string;
  batch_number: string;
  expiry_date: string;
  stock: number;
  unit_cost: number;
}

export interface AvailableBatch extends BatchStock {
  unitCost: number;
}

// unit_cost is the quantity-weighted average of the batch's purchase entries — the
// same expression as the batch_unit_costs view (018_gross_margin.sql).
// Aggregates the kardex per batch, FEFO order, zero stock excluded — never an UPDATE.
export async function getAvailableBatches(
  productUuid: string,
  branchUuid: string,
): Promise<AvailableBatch[]> {
  const rows = await getPowerSync().getAll<BatchStockRow>(
    `SELECT b.id AS batch_uuid, b.batch_number AS batch_number, b.expiry_date AS expiry_date,
            COALESCE(SUM(m.quantity), 0) AS stock,
            COALESCE(
              SUM(CASE WHEN m.movement_type = ? THEN m.quantity * COALESCE(m.unit_cost, b.unit_cost) END)
                / SUM(CASE WHEN m.movement_type = ? THEN m.quantity END),
              b.unit_cost
            ) AS unit_cost
     FROM ${TABLES.BATCHES} b
     LEFT JOIN ${TABLES.INVENTORY_MOVEMENTS} m ON m.batch_uuid = b.id
     WHERE b.product_uuid = ? AND b.branch_uuid = ?
     GROUP BY b.id, b.batch_number, b.expiry_date, b.unit_cost
     HAVING stock > 0
     ORDER BY b.expiry_date ASC`,
    [MOVEMENT_TYPES.PurchaseEntry, MOVEMENT_TYPES.PurchaseEntry, productUuid, branchUuid],
  );

  return rows.map((row) => ({
    batchUuid: row.batch_uuid,
    productUuid,
    batchNumber: row.batch_number,
    expiryDate: row.expiry_date,
    stock: row.stock,
    unitCost: roundRate(row.unit_cost),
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
    // started_at arrives in two text formats (Postgres-synced vs. locally
    // written, see sqlNormalizedTimestamp) — normalize both sides before
    // comparing, or synced rows silently compare as "before" sinceIso.
    sql: `SELECT SUM(total_amount) AS total FROM ${TABLES.SALES}
          WHERE branch_uuid = ? AND ${sqlNormalizedTimestamp('started_at')} >= ${sqlNormalizedTimestamp('?')}`,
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
  lineTotal: number;
  unitCost: number;
}

// ONE writeTransaction: sale + sale_items + one inventory_movements row per item + payments.
// Payments go LAST: the connector uploads operations one by one and a permanent error
// discards everything after it, so a rejected payment must never cost the stock exit.
export async function createSale(
  sale: CreateSaleInput,
  items: CreateSaleItemInput[],
  movements: SaleMovementInput[],
  payments: SalePayment[],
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
        `INSERT INTO ${TABLES.SALE_ITEMS} (id, sale_uuid, batch_uuid, branch_uuid, quantity, unit_price, line_total, unit_cost)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          item.uuid,
          item.saleUuid,
          item.batchUuid,
          item.branchUuid,
          item.quantity,
          item.unitPrice,
          item.lineTotal,
          item.unitCost,
        ],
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

    for (const payment of payments) {
      await tx.execute(
        `INSERT INTO ${TABLES.SALE_PAYMENTS} (id, sale_uuid, branch_uuid, payment_method, amount)
         VALUES (?, ?, ?, ?, ?)`,
        [crypto.randomUUID(), sale.uuid, sale.branchUuid, payment.method, payment.amount],
      );
    }
  });
}
