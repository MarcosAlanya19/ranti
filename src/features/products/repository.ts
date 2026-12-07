import { getPowerSync } from '@/lib/powersync';
import { LOW_STOCK_THRESHOLD, PRODUCT_TYPES, TABLES, toProductType, type ProductType } from '@/shared/constants';
import { nowIso } from '@/shared/datetime';
import { toBaseUnit, type BaseUnit } from '@/shared/units';
import type { BranchSetting, BranchSettingWrites, ProductFormValues, ProductStatus } from './domain';

// Only module in this feature allowed to import lib/ (PROJECT_SPEC.md section 6).

interface ProductRow {
  id: string;
  code: string;
  name: string;
  description: string | null;
  unit_price: number;
  category_uuid: string | null;
  category_name: string | null;
  status: string;
  base_unit: string;
  product_type: string | null;
  min_stock: number | null;
  sale_advisory: string | null;
  sale_advisory_name: string | null;
  brand_uuid: string | null;
  brand_name: string | null;
}

export interface Product {
  uuid: string;
  code: string;
  name: string;
  description: string | null;
  unitPrice: number;
  categoryUuid: string | null;
  categoryName: string | null;
  status: ProductStatus;
  baseUnit: BaseUnit;
  productType: ProductType;
  minStock: number | null;
  saleAdvisory: string | null;
  saleAdvisoryName: string | null;
  brandUuid: string | null;
  brandName: string | null;
}

const PRODUCTS_SELECT = `
  SELECT p.id AS id, p.code AS code, p.name AS name, p.description AS description,
         p.unit_price AS unit_price,
         p.category_uuid AS category_uuid, p.status AS status, p.base_unit AS base_unit,
         p.product_type AS product_type, p.min_stock AS min_stock,
         p.sale_advisory AS sale_advisory, a.display_name AS sale_advisory_name,
         p.brand_uuid AS brand_uuid, br.name AS brand_name,
         c.name AS category_name
  FROM ${TABLES.PRODUCTS} p
  LEFT JOIN ${TABLES.CATEGORIES} c ON c.id = p.category_uuid
  LEFT JOIN ${TABLES.SALE_ADVISORIES} a ON a.id = p.sale_advisory
  LEFT JOIN ${TABLES.BRANDS} br ON br.id = p.brand_uuid AND br.deleted_at IS NULL
`;

export interface StockScope {
  branchUuid: string;
  // 'YYYY-MM-DD'. What expired before it cannot be sold, so it does not count as stock.
  today: string;
}

// Parameters: branch, today. The same stock the POS offers.
const SELLABLE_STOCK = `COALESCE((
         SELECT SUM(m.quantity) FROM ${TABLES.INVENTORY_MOVEMENTS} m
         JOIN ${TABLES.BATCHES} bt ON bt.id = m.batch_uuid
         WHERE bt.product_uuid = p.id AND m.branch_uuid = ? AND bt.expiry_date >= ?
       ), 0)`;

export interface ProductsPageFilters {
  search: string;
  categoryUuid: string;
  // Set to list only what is running low in that branch.
  lowStock?: StockScope;
}

export interface ProductsPageParams extends ProductsPageFilters {
  page: number;
  pageSize: number;
}

type SqlQuery = { sql: string; parameters: (string | number)[] };

function buildFilterConditions({ search, categoryUuid, lowStock }: ProductsPageFilters): {
  conditions: string[];
  parameters: (string | number)[];
} {
  const conditions = ['p.deleted_at IS NULL'];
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
  // Same rule as isLowStock (shared/constants/stock.ts), in SQL because the list is
  // paginated, with the branch's own minimum where it set one. An inactive product or a
  // service has nothing to restock, and neither has one the branch never handled.
  if (lowStock) {
    conditions.push(
      `p.status = 'active' AND COALESCE(p.product_type, '') <> '${PRODUCT_TYPES.Service}'
       AND EXISTS (SELECT 1 FROM ${TABLES.BATCHES} hb WHERE hb.product_uuid = p.id AND hb.branch_uuid = ?)
       AND ${SELLABLE_STOCK} <= COALESCE((
         SELECT st.min_stock FROM ${TABLES.BRANCH_PRODUCT_SETTINGS} st
         WHERE st.product_uuid = p.id AND st.packaging_uuid IS NULL AND st.branch_uuid = ?
           AND st.min_stock IS NOT NULL LIMIT 1
       ), p.min_stock, ${LOW_STOCK_THRESHOLD})`,
    );
    const { branchUuid, today } = lowStock;
    parameters.push(branchUuid, branchUuid, today, branchUuid);
  }

  return { conditions, parameters };
}

export function productsPageQuery({ page, pageSize, ...filters }: ProductsPageParams): SqlQuery {
  const { conditions, parameters } = buildFilterConditions(filters);
  const offset = (page - 1) * pageSize;

  return {
    sql: `${PRODUCTS_SELECT} WHERE ${conditions.join(' AND ')} ORDER BY p.name ASC LIMIT ? OFFSET ?`,
    parameters: [...parameters, pageSize, offset],
  };
}

export function productsCountQuery(filters: ProductsPageFilters): SqlQuery {
  const { conditions, parameters } = buildFilterConditions(filters);
  return {
    sql: `SELECT COUNT(*) AS product_count FROM ${TABLES.PRODUCTS} p WHERE ${conditions.join(' AND ')}`,
    parameters,
  };
}

export function mapProductRow(row: ProductRow): Product {
  return {
    uuid: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    unitPrice: row.unit_price,
    categoryUuid: row.category_uuid,
    categoryName: row.category_name,
    status: row.status as ProductStatus,
    baseUnit: toBaseUnit(row.base_unit),
    productType: toProductType(row.product_type),
    minStock: row.min_stock,
    saleAdvisory: row.sale_advisory,
    saleAdvisoryName: row.sale_advisory_name,
    brandUuid: row.brand_uuid,
    brandName: row.brand_name,
  };
}

interface LowStockProductRow {
  id: string;
  name: string;
  base_unit: string;
  stock: number;
}

export interface LowStockProduct {
  uuid: string;
  name: string;
  baseUnit: BaseUnit;
  stock: number;
}

// The "Stock bajo" filter of Productos for the bell: what ran out goes first.
export function lowStockProductsQuery(scope: StockScope): SqlQuery {
  const { conditions, parameters } = buildFilterConditions({ search: '', categoryUuid: '', lowStock: scope });
  return {
    sql: `SELECT p.id AS id, p.name AS name, p.base_unit AS base_unit, ${SELLABLE_STOCK} AS stock
          FROM ${TABLES.PRODUCTS} p
          WHERE ${conditions.join(' AND ')}
          ORDER BY stock ASC, p.name ASC`,
    parameters: [scope.branchUuid, scope.today, ...parameters],
  };
}

export function mapLowStockProductRow(row: LowStockProductRow): LowStockProduct {
  return { uuid: row.id, name: row.name, baseUnit: toBaseUnit(row.base_unit), stock: row.stock };
}

interface ProductsCountRow {
  product_count: number;
}

export function mapProductsCountRow(row: ProductsCountRow): number {
  return row.product_count;
}

interface CategoryOptionRow {
  id: string;
  name: string;
}

export interface CategoryOption {
  uuid: string;
  name: string;
}

// Own copy of a categories SELECT — mirrors inventory/repository.ts's duplicated
// searchProductsQuery (see DESIGN_NOTES.md): cross-feature imports may only
// reach another feature's barrel, and categories doesn't export this.
export function categoryOptionsQuery(): { sql: string; parameters: [] } {
  return {
    sql: `SELECT id, name FROM ${TABLES.CATEGORIES} WHERE deleted_at IS NULL ORDER BY name ASC`,
    parameters: [],
  };
}

export function mapCategoryOptionRow(row: CategoryOptionRow): CategoryOption {
  return { uuid: row.id, name: row.name };
}

interface BrandOptionRow {
  id: string;
  name: string;
}

export interface BrandOption {
  uuid: string;
  name: string;
}

// Own copy for the same reason as categoryOptionsQuery above.
export function brandOptionsQuery(): { sql: string; parameters: [] } {
  return {
    sql: `SELECT id, name FROM ${TABLES.BRANDS} WHERE deleted_at IS NULL ORDER BY name COLLATE NOCASE ASC`,
    parameters: [],
  };
}

export function mapBrandOptionRow(row: BrandOptionRow): BrandOption {
  return { uuid: row.id, name: row.name };
}

interface SaleAdvisoryOptionRow {
  code: string;
  display_name: string;
}

export interface SaleAdvisoryOption {
  code: string;
  label: string;
}

export function saleAdvisoryOptionsQuery(): { sql: string; parameters: [] } {
  return {
    sql: `SELECT code, display_name FROM ${TABLES.SALE_ADVISORIES} ORDER BY sort_order ASC, display_name ASC`,
    parameters: [],
  };
}

export function mapSaleAdvisoryOptionRow(row: SaleAdvisoryOptionRow): SaleAdvisoryOption {
  return { code: row.code, label: row.display_name };
}

interface ProductStockRow {
  product_uuid: string;
  stock: number;
  expired_stock: number;
}

export interface ProductStock {
  productUuid: string;
  // Sellable: what expired is counted apart, as in the POS.
  stock: number;
  expiredStock: number;
}

export function productStockByBranchQuery({ branchUuid, today }: StockScope): SqlQuery {
  return {
    sql: `SELECT b.product_uuid AS product_uuid,
                 COALESCE(SUM(CASE WHEN b.expiry_date >= ? THEN m.quantity END), 0) AS stock,
                 COALESCE(SUM(CASE WHEN b.expiry_date < ? THEN m.quantity END), 0) AS expired_stock
          FROM ${TABLES.BATCHES} b
          LEFT JOIN ${TABLES.INVENTORY_MOVEMENTS} m ON m.batch_uuid = b.id
          WHERE b.branch_uuid = ?
          GROUP BY b.product_uuid`,
    parameters: [today, today, branchUuid],
  };
}

export function mapProductStockRow(row: ProductStockRow): ProductStock {
  return { productUuid: row.product_uuid, stock: row.stock, expiredStock: row.expired_stock };
}

interface BranchOverrideRow {
  product_uuid: string;
  unit_price: number | null;
  min_stock: number | null;
}

// The base-unit overrides of one branch, for the products list.
export function branchOverridesQuery(branchUuid: string): { sql: string; parameters: string[] } {
  return {
    sql: `SELECT product_uuid, unit_price, min_stock FROM ${TABLES.BRANCH_PRODUCT_SETTINGS}
          WHERE branch_uuid = ? AND packaging_uuid IS NULL`,
    parameters: [branchUuid],
  };
}

export function mapBranchOverrideRow(row: BranchOverrideRow) {
  return { productUuid: row.product_uuid, unitPrice: row.unit_price, minStock: row.min_stock };
}

interface BranchSettingRow {
  id: string;
  branch_uuid: string;
  packaging_uuid: string | null;
  unit_price: number | null;
  min_stock: number | null;
}

// Every branch on this device, which is every branch the user is assigned to.
export function branchSettingsQuery(productUuid: string): { sql: string; parameters: string[] } {
  return {
    sql: `SELECT id, branch_uuid, packaging_uuid, unit_price, min_stock
          FROM ${TABLES.BRANCH_PRODUCT_SETTINGS} WHERE product_uuid = ?`,
    parameters: [productUuid],
  };
}

export function mapBranchSettingRow(row: BranchSettingRow): BranchSetting {
  return {
    uuid: row.id,
    branchUuid: row.branch_uuid,
    packagingUuid: row.packaging_uuid,
    unitPrice: row.unit_price,
    minStock: row.min_stock,
  };
}

export async function saveBranchSettings(
  productUuid: string,
  { inserts, updates }: BranchSettingWrites,
): Promise<void> {
  await getPowerSync().writeTransaction(async (tx) => {
    for (const row of inserts) {
      await tx.execute(
        `INSERT INTO ${TABLES.BRANCH_PRODUCT_SETTINGS}
           (id, branch_uuid, product_uuid, packaging_uuid, unit_price, min_stock)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [crypto.randomUUID(), row.branchUuid, productUuid, row.packagingUuid, row.unitPrice, row.minStock],
      );
    }
    for (const row of updates) {
      await tx.execute(
        `UPDATE ${TABLES.BRANCH_PRODUCT_SETTINGS} SET unit_price = ?, min_stock = ? WHERE id = ?`,
        [row.unitPrice, row.minStock, row.uuid],
      );
    }
  });
}

function emptyToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function toMinStock(value: string): number | null {
  const trimmed = emptyToNull(value);
  return trimmed === null ? null : Number(trimmed);
}

// Presentations entered in the SAME "Nuevo producto" pass (ProductForm +
// usePackagingDraftEditor) are inserted in this SAME writeTransaction —
// template: features/sales/repository.ts's createSale. The client generates
// productUuid up front specifically so the packaging inserts below can
// reference it before the product row has ever been committed on its own;
// either everything lands or nothing does. `packagings` is always isNew here
// (nothing to UPDATE — the product doesn't exist yet), so this only ever
// INSERTs, unlike updateProduct's upsert loop below. base_unit is copied from
// the product's own unit, same invariant updateProduct enforces on INSERT.
export async function createProduct(
  values: ProductFormValues,
  packagings: PackagingUpsertRow[] = [],
): Promise<void> {
  const db = getPowerSync();
  const productUuid = crypto.randomUUID();

  await db.writeTransaction(async (tx) => {
    await tx.execute(
      `INSERT INTO ${TABLES.PRODUCTS}
         (id, code, name, description, unit_price, category_uuid,
          status, base_unit, product_type, sale_advisory, brand_uuid, min_stock)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        productUuid,
        values.code,
        values.name,
        emptyToNull(values.description),
        values.unitPrice,
        emptyToNull(values.categoryUuid),
        values.status,
        values.baseUnit,
        values.productType,
        emptyToNull(values.saleAdvisory),
        emptyToNull(values.brandUuid),
        toMinStock(values.minStock),
      ],
    );

    for (const row of packagings) {
      await tx.execute(
        `INSERT INTO ${TABLES.PRODUCT_PACKAGINGS}
           (id, product_uuid, packaging_type, conversion_factor, base_unit, label, for_purchase, for_sale, unit_price, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          row.id,
          productUuid,
          row.packagingType,
          row.conversionFactor,
          values.baseUnit,
          row.label,
          row.forPurchase ? 1 : 0,
          row.forSale ? 1 : 0,
          row.unitPrice,
          row.sortOrder,
        ],
      );
    }
  });
}

// ONE writeTransaction (template: features/sales/repository.ts's createSale):
// the product UPDATE plus every packaging INSERT, UPDATE and soft-delete the
// draft editor resolved (usePackagingDraftEditor) — either the whole edit
// lands or none of it does. base_unit is written on packaging INSERT only, copied
// from THIS SAME transaction's values.baseUnit, and never included in a
// packaging UPDATE — frozen for the row's lifetime (014_catalog_cleanup.sql).
export async function updateProduct(
  uuid: string,
  values: ProductFormValues,
  packagings: PackagingUpsertRow[] = [],
  removedIds: string[] = [],
): Promise<void> {
  const db = getPowerSync();

  await db.writeTransaction(async (tx) => {
    await tx.execute(
      `UPDATE ${TABLES.PRODUCTS}
       SET code = ?, name = ?, description = ?, unit_price = ?,
           category_uuid = ?, status = ?, base_unit = ?, product_type = ?, sale_advisory = ?,
           brand_uuid = ?, min_stock = ?
       WHERE id = ?`,
      [
        values.code,
        values.name,
        emptyToNull(values.description),
        values.unitPrice,
        emptyToNull(values.categoryUuid),
        values.status,
        values.baseUnit,
        values.productType,
        emptyToNull(values.saleAdvisory),
        emptyToNull(values.brandUuid),
        toMinStock(values.minStock),
        uuid,
      ],
    );

    for (const row of packagings) {
      if (row.isNew) {
        await tx.execute(
          `INSERT INTO ${TABLES.PRODUCT_PACKAGINGS}
             (id, product_uuid, packaging_type, conversion_factor, base_unit, label, for_purchase, for_sale, unit_price, sort_order)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            row.id,
            uuid,
            row.packagingType,
            row.conversionFactor,
            values.baseUnit,
            row.label,
            row.forPurchase ? 1 : 0,
            row.forSale ? 1 : 0,
            row.unitPrice,
            row.sortOrder,
          ],
        );
        continue;
      }

      // Unlike base_unit, label is NOT frozen — it's editable for the row's
      // whole lifetime (014_catalog_cleanup.sql), so it belongs in the UPDATE.
      await tx.execute(
        `UPDATE ${TABLES.PRODUCT_PACKAGINGS}
         SET packaging_type = ?, conversion_factor = ?, label = ?, for_purchase = ?, for_sale = ?,
             unit_price = ?, sort_order = ?
         WHERE id = ?`,
        [
          row.packagingType,
          row.conversionFactor,
          row.label,
          row.forPurchase ? 1 : 0,
          row.forSale ? 1 : 0,
          row.unitPrice,
          row.sortOrder,
          row.id,
        ],
      );
    }

    for (const id of removedIds) {
      await tx.execute(`UPDATE ${TABLES.PRODUCT_PACKAGINGS} SET deleted_at = ? WHERE id = ?`, [
        nowIso(),
        id,
      ]);
    }
  });
}

export async function setProductStatus(uuid: string, status: ProductStatus): Promise<void> {
  await getPowerSync().execute(`UPDATE ${TABLES.PRODUCTS} SET status = ? WHERE id = ?`, [
    status,
    uuid,
  ]);
}

// Local UPDATE uploaded as a PATCH (see features/categories/repository.ts's
// softDeleteCategory) — no hard DELETE, the row just leaves every sync bucket.
export async function softDeleteProduct(uuid: string): Promise<void> {
  await getPowerSync().execute(`UPDATE ${TABLES.PRODUCTS} SET deleted_at = ? WHERE id = ?`, [
    nowIso(),
    uuid,
  ]);
}

// PACKAGINGS ("Presentaciones") ---------------------------------------------
//
// The base_unit/productType freeze in ProductForm (013/014_catalog_cleanup.sql)
// used to be backed by a dedicated EXISTS query (productHasPackagingsQuery).
// Now that presentations are drafted inline in the SAME form for both create
// and edit (usePackagingDraftEditor), the freeze reads directly off that live
// draft array instead — "has packagings" means "has a visible row right now,
// saved or not", which the draft array already answers without a query.

interface PackagingTypeRow {
  code: string;
  display_name: string;
}

export interface PackagingTypeOption {
  code: string;
  label: string;
}

// Shared catalog, read-only from the client (packaging_types has no deleted_at
// — it is a short, rarely-changing seed list, see 013_catalog_model.sql).
export function packagingTypesQuery(): { sql: string; parameters: [] } {
  return {
    sql: `SELECT code, display_name FROM ${TABLES.PACKAGING_TYPES} ORDER BY display_name ASC`,
    parameters: [],
  };
}

export function mapPackagingTypeRow(row: PackagingTypeRow): PackagingTypeOption {
  return { code: row.code, label: row.display_name };
}

interface ProductPackagingRow {
  id: string;
  packaging_type: string;
  conversion_factor: number;
  label: string | null;
  for_purchase: number;
  for_sale: number;
  unit_price: number | null;
  sort_order: number;
}

export interface ProductPackaging {
  uuid: string;
  packagingType: string;
  conversionFactor: number;
  // Optional human name ("Sixpack"); NULL means the UI derives one instead
  // (014_catalog_cleanup.sql, domain/packaging.ts's derivePackagingLabel).
  label: string | null;
  forPurchase: boolean;
  forSale: boolean;
  unitPrice: number | null;
  sortOrder: number;
}

export function productPackagingsQuery(productUuid: string): SqlQuery {
  return {
    sql: `SELECT id, packaging_type, conversion_factor, label, for_purchase, for_sale, unit_price, sort_order
          FROM ${TABLES.PRODUCT_PACKAGINGS}
          WHERE product_uuid = ? AND deleted_at IS NULL
          ORDER BY sort_order ASC`,
    parameters: [productUuid],
  };
}

export function mapProductPackagingRow(row: ProductPackagingRow): ProductPackaging {
  return {
    uuid: row.id,
    packagingType: row.packaging_type,
    conversionFactor: row.conversion_factor,
    label: row.label,
    forPurchase: row.for_purchase === 1,
    forSale: row.for_sale === 1,
    unitPrice: row.unit_price,
    sortOrder: row.sort_order,
  };
}

export interface PackagingUpsertRow {
  id: string;
  isNew: boolean;
  packagingType: string;
  // Already resolved to an absolute number — composition is an input
  // affordance only, never persisted (see domain/packaging.ts).
  conversionFactor: number;
  // Resolved to trimmed-or-null by usePackagingDraftEditor.toUpsertRows() —
  // unlike base_unit, this is written on every UPDATE too (editable for the
  // row's lifetime).
  label: string | null;
  forPurchase: boolean;
  forSale: boolean;
  unitPrice: number | null;
  sortOrder: number;
}

