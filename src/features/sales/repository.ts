import { derivePackagingLabel } from '@/features/products/domain';
import { getPowerSync } from '@/lib/powersync';
import { MOVEMENT_TYPES, TABLES } from '@/shared/constants';
import { nowIso, sqlNormalizedTimestamp } from '@/shared/datetime';
import { roundMoney, roundRate } from '@/shared/money';
import { toBaseUnit } from '@/shared/units';
import type { BaseUnit } from '@/shared/units';
import { ADVISORY_SEVERITY, toSoldLine } from './domain';
import type { BatchStock, SaleAdvisory, SaleMovementInput, SalePackaging, SalePayment } from './domain';

// Only module in this feature allowed to import lib/ (see docs/DESIGN_NOTES.md).

type SqlQuery = { sql: string; parameters: (string | number)[] };

const POS_PRODUCT_LIST_LIMIT = 100;

interface PackagingColumns {
  packaging_uuid: string | null;
  packaging_label: string | null;
  packaging_type_name: string | null;
  conversion_factor: number | null;
  base_unit: string | null;
}

function toSalePackaging(row: PackagingColumns): SalePackaging | null {
  if (!row.packaging_uuid || !row.conversion_factor) return null;
  const derived = derivePackagingLabel(
    row.packaging_type_name ?? 'Presentación',
    row.conversion_factor,
    toBaseUnit(row.base_unit),
  );
  return {
    uuid: row.packaging_uuid,
    label: row.packaging_label?.trim() || derived,
    factor: row.conversion_factor,
  };
}

interface PosProductRow extends PackagingColumns {
  id: string;
  name: string;
  unit_price: number;
  min_stock: number | null;
  packaging_price: number | null;
  advisory_name: string | null;
  advisory_message: string | null;
  advisory_severity: string | null;
}

// One sellable thing: the product by its base unit, or one of its presentations.
export interface PosProduct {
  uuid: string;
  name: string;
  // Price of one of what is sold (a box, when packaging is set).
  unitPrice: number;
  baseUnit: BaseUnit;
  // Sellable base units in the branch, shared by every presentation of the product.
  stock: number;
  // Expired base units still to be written off: never part of `stock`.
  expiredStock: number;
  // The batch the next unit comes from, or null when nothing can be sold.
  nextBatch: AvailableBatch | null;
  // Own low-stock limit in base units, or null for the shared default.
  minStock: number | null;
  packaging: SalePackaging | null;
  advisory: SaleAdvisory | null;
}

export interface PosProductFilters {
  branchUuid: string;
  search: string;
  categoryUuid: string;
}

// One row per sellable thing, so adding to the cart stays one click (OE.3). The UNION's
// second half is the base-unit row every product has. A fractional factor is left out:
// the kardex only holds whole quantities.
//
// The catalog is shared, but a branch lists only what it handles: the products it has
// bought at least once. One that ran out stays, as "Sin stock". Prices and minimums are
// the branch's own where it set them (025_branch_product_settings.sql). Those are scalar
// subqueries and not joins so that a duplicated row could never duplicate a card.
export function posProductListQuery({ branchUuid, search, categoryUuid }: PosProductFilters): SqlQuery {
  const conditions = [
    "p.status = 'active'",
    'p.deleted_at IS NULL',
    `EXISTS (SELECT 1 FROM ${TABLES.BATCHES} hb WHERE hb.product_uuid = p.id AND hb.branch_uuid = ?)`,
  ];
  const parameters: (string | number)[] = [branchUuid];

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
    sql: `SELECT p.id AS id, p.name AS name,
                 COALESCE((
                   SELECT st.unit_price FROM ${TABLES.BRANCH_PRODUCT_SETTINGS} st
                   WHERE st.product_uuid = p.id AND st.packaging_uuid IS NULL AND st.branch_uuid = ?
                     AND st.unit_price IS NOT NULL LIMIT 1
                 ), p.unit_price) AS unit_price,
                 a.display_name AS advisory_name, a.message AS advisory_message,
                 a.severity AS advisory_severity,
                 pk.id AS packaging_uuid, pk.label AS packaging_label, pt.display_name AS packaging_type_name,
                 pk.conversion_factor AS conversion_factor,
                 COALESCE((
                   SELECT st.unit_price FROM ${TABLES.BRANCH_PRODUCT_SETTINGS} st
                   WHERE st.packaging_uuid = pk.id AND st.branch_uuid = ? AND st.unit_price IS NOT NULL LIMIT 1
                 ), pk.unit_price) AS packaging_price,
                 COALESCE((
                   SELECT st.min_stock FROM ${TABLES.BRANCH_PRODUCT_SETTINGS} st
                   WHERE st.product_uuid = p.id AND st.packaging_uuid IS NULL AND st.branch_uuid = ?
                     AND st.min_stock IS NOT NULL LIMIT 1
                 ), p.min_stock) AS min_stock,
                 p.base_unit AS base_unit
          FROM ${TABLES.PRODUCTS} p
          JOIN (
            SELECT id, product_uuid, packaging_type, label, conversion_factor, unit_price, sort_order
            FROM ${TABLES.PRODUCT_PACKAGINGS}
            WHERE deleted_at IS NULL AND for_sale = 1
              AND conversion_factor = CAST(conversion_factor AS INTEGER)
            UNION ALL
            SELECT NULL, id, NULL, NULL, NULL, NULL, -1 FROM ${TABLES.PRODUCTS}
          ) pk ON pk.product_uuid = p.id
          LEFT JOIN ${TABLES.PACKAGING_TYPES} pt ON pt.id = pk.packaging_type
          LEFT JOIN ${TABLES.SALE_ADVISORIES} a ON a.id = p.sale_advisory
          WHERE ${conditions.join(' AND ')}
          ORDER BY p.name ASC, p.id ASC, pk.sort_order ASC
          LIMIT ${POS_PRODUCT_LIST_LIMIT}`,
    // One per `branch_uuid = ?` of the SELECT list; the WHERE has its own.
    parameters: [branchUuid, branchUuid, branchUuid, ...parameters],
  };
}

function sumStock(batches: BatchStock[]): number {
  return batches.reduce((sum, batch) => sum + batch.stock, 0);
}

// Stock comes from the same batches the sale takes it from, not from a sum of its own,
// so a card can never offer what the sale would refuse. `sellable` is in FEFO order.
export function mapPosProductRow(
  row: PosProductRow,
  { sellable, expired }: { sellable: AvailableBatch[]; expired: AvailableBatch[] },
): PosProduct {
  const packaging = toSalePackaging(row);
  return {
    uuid: row.id,
    name: row.name,
    // A presentation without its own price costs what its content costs (013).
    unitPrice: packaging
      ? (row.packaging_price ?? roundMoney(row.unit_price * packaging.factor))
      : row.unit_price,
    baseUnit: toBaseUnit(row.base_unit),
    stock: sumStock(sellable),
    expiredStock: sumStock(expired),
    nextBatch: sellable[0] ?? null,
    minStock: row.min_stock,
    packaging,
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

interface SaleItemDetailRow extends PackagingColumns {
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
  packagingLabel: string | null;
}

export function saleDetailQuery(saleUuid: string): SqlQuery {
  return {
    sql: `SELECT si.id AS id, si.quantity AS quantity, si.unit_price AS unit_price,
                 si.line_total AS line_total, p.name AS product_name, b.batch_number AS batch_number,
                 pk.id AS packaging_uuid, pk.label AS packaging_label, pt.display_name AS packaging_type_name,
                 pk.conversion_factor AS conversion_factor, p.base_unit AS base_unit
          FROM ${TABLES.SALE_ITEMS} si
          JOIN ${TABLES.BATCHES} b ON b.id = si.batch_uuid
          JOIN ${TABLES.PRODUCTS} p ON p.id = b.product_uuid
          LEFT JOIN ${TABLES.PRODUCT_PACKAGINGS} pk ON pk.id = si.packaging_uuid
          LEFT JOIN ${TABLES.PACKAGING_TYPES} pt ON pt.id = pk.packaging_type
          WHERE si.sale_uuid = ?
          ORDER BY p.name ASC`,
    parameters: [saleUuid],
  };
}

// A presentation deleted after the sale no longer syncs: the line then reads in base
// units, which is still correct.
export function mapSaleItemDetailRow(row: SaleItemDetailRow): SaleItemDetail {
  const packaging = toSalePackaging(row);
  const sold = toSoldLine(
    { quantity: row.quantity, unitPrice: row.unit_price, lineTotal: row.line_total },
    packaging?.factor ?? null,
  );
  return {
    uuid: row.id,
    productName: row.product_name,
    batchNumber: row.batch_number,
    quantity: sold.quantity,
    unitPrice: sold.unitPrice,
    subtotal: row.line_total,
    packagingLabel: packaging && (sold.isWholePackaging ? packaging.label : `Parte de ${packaging.label}`),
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
  product_uuid: string;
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
// Aggregates the kardex per batch, zero stock excluded — never an UPDATE. FEFO order;
// among batches that expire the same day, the one registered first goes first.
// Expired batches are included: splitExpired (domain/allocation.ts) sets them apart.
export function batchesInStockQuery(branchUuid: string, productUuid?: string): SqlQuery {
  return {
    sql: `SELECT b.id AS batch_uuid, b.product_uuid AS product_uuid, b.batch_number AS batch_number,
                 b.expiry_date AS expiry_date, COALESCE(SUM(m.quantity), 0) AS stock,
                 COALESCE(
                   SUM(CASE WHEN m.movement_type = ? THEN m.quantity * COALESCE(m.unit_cost, b.unit_cost) END)
                     / SUM(CASE WHEN m.movement_type = ? THEN m.quantity END),
                   b.unit_cost
                 ) AS unit_cost
          FROM ${TABLES.BATCHES} b
          LEFT JOIN ${TABLES.INVENTORY_MOVEMENTS} m ON m.batch_uuid = b.id
          WHERE b.branch_uuid = ? ${productUuid ? 'AND b.product_uuid = ?' : ''}
          GROUP BY b.id, b.product_uuid, b.batch_number, b.expiry_date, b.unit_cost
          HAVING stock > 0
          ORDER BY b.expiry_date ASC, MIN(${sqlNormalizedTimestamp('m.created_at')}) ASC, b.batch_number ASC`,
    parameters: [
      MOVEMENT_TYPES.PurchaseEntry,
      MOVEMENT_TYPES.PurchaseEntry,
      branchUuid,
      ...(productUuid ? [productUuid] : []),
    ],
  };
}

export function mapBatchStockRow(row: BatchStockRow): AvailableBatch {
  return {
    batchUuid: row.batch_uuid,
    productUuid: row.product_uuid,
    batchNumber: row.batch_number,
    expiryDate: row.expiry_date,
    stock: row.stock,
    unitCost: roundRate(row.unit_cost),
  };
}

export async function getBatchesInStock(productUuid: string, branchUuid: string): Promise<AvailableBatch[]> {
  const { sql, parameters } = batchesInStockQuery(branchUuid, productUuid);
  const rows = await getPowerSync().getAll<BatchStockRow>(sql, parameters);
  return rows.map(mapBatchStockRow);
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
  // The presentation it was sold in; quantity, price and cost stay per base unit.
  packagingUuid: string | null;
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
        `INSERT INTO ${TABLES.SALE_ITEMS} (id, sale_uuid, batch_uuid, branch_uuid, quantity, unit_price, line_total, unit_cost, packaging_uuid)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          item.uuid,
          item.saleUuid,
          item.batchUuid,
          item.branchUuid,
          item.quantity,
          item.unitPrice,
          item.lineTotal,
          item.unitCost,
          item.packagingUuid,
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
