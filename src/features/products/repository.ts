import { getPowerSync } from '@/lib/powersync';
import { TABLES, toProductType, type ProductType } from '@/shared/constants';
import { nowIso } from '@/shared/datetime';
import { toBaseUnit, type BaseUnit } from '@/shared/units';
import type { ProductFormValues, ProductStatus } from './domain';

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
}

const PRODUCTS_SELECT = `
  SELECT p.id AS id, p.code AS code, p.name AS name, p.description AS description,
         p.unit_price AS unit_price,
         p.category_uuid AS category_uuid, p.status AS status, p.base_unit AS base_unit,
         p.product_type AS product_type, p.min_stock AS min_stock,
         p.sale_advisory AS sale_advisory, a.display_name AS sale_advisory_name,
         c.name AS category_name
  FROM ${TABLES.PRODUCTS} p
  LEFT JOIN ${TABLES.CATEGORIES} c ON c.id = p.category_uuid
  LEFT JOIN ${TABLES.SALE_ADVISORIES} a ON a.id = p.sale_advisory
`;

export interface ProductsPageFilters {
  search: string;
  categoryUuid: string;
}

export interface ProductsPageParams extends ProductsPageFilters {
  page: number;
  pageSize: number;
}

type SqlQuery = { sql: string; parameters: (string | number)[] };

function buildFilterConditions({ search, categoryUuid }: ProductsPageFilters): {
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
  };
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
}

export interface ProductStock {
  productUuid: string;
  stock: number;
}

export function productStockByBranchQuery(branchUuid: string): { sql: string; parameters: string[] } {
  return {
    sql: `SELECT b.product_uuid AS product_uuid, COALESCE(SUM(m.quantity), 0) AS stock
          FROM ${TABLES.BATCHES} b
          LEFT JOIN ${TABLES.INVENTORY_MOVEMENTS} m ON m.batch_uuid = b.id
          WHERE b.branch_uuid = ?
          GROUP BY b.product_uuid`,
    parameters: [branchUuid],
  };
}

export function mapProductStockRow(row: ProductStockRow): ProductStock {
  return { productUuid: row.product_uuid, stock: row.stock };
}

function emptyToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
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
          status, base_unit, product_type, sale_advisory)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
           category_uuid = ?, status = ?, base_unit = ?, product_type = ?, sale_advisory = ?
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

