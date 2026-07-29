import { getPowerSync } from '@/lib/powersync';
import { TABLES } from '@/shared/constants';
import { nowIso } from '@/shared/datetime';
import type { ProductFormValues, ProductStatus } from './domain';

// Only module in this feature allowed to import lib/ (PROJECT_SPEC.md section 6).

interface ProductRow {
  id: string;
  code: string;
  name: string;
  description: string | null;
  presentation: string | null;
  unit_price: number;
  category_uuid: string | null;
  category_name: string | null;
  status: string;
}

export interface Product {
  uuid: string;
  code: string;
  name: string;
  description: string | null;
  presentation: string | null;
  unitPrice: number;
  categoryUuid: string | null;
  categoryName: string | null;
  status: ProductStatus;
}

const PRODUCTS_SELECT = `
  SELECT p.id AS id, p.code AS code, p.name AS name, p.description AS description,
         p.presentation AS presentation, p.unit_price AS unit_price,
         p.category_uuid AS category_uuid, p.status AS status, c.name AS category_name
  FROM ${TABLES.PRODUCTS} p
  LEFT JOIN ${TABLES.CATEGORIES} c ON c.id = p.category_uuid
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
    presentation: row.presentation,
    unitPrice: row.unit_price,
    categoryUuid: row.category_uuid,
    categoryName: row.category_name,
    status: row.status as ProductStatus,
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

export async function createProduct(values: ProductFormValues): Promise<void> {
  await getPowerSync().execute(
    `INSERT INTO ${TABLES.PRODUCTS}
       (id, code, name, description, presentation, unit_price, category_uuid, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      crypto.randomUUID(),
      values.code,
      values.name,
      emptyToNull(values.description),
      emptyToNull(values.presentation),
      values.unitPrice,
      emptyToNull(values.categoryUuid),
      values.status,
    ],
  );
}

export async function updateProduct(uuid: string, values: ProductFormValues): Promise<void> {
  await getPowerSync().execute(
    `UPDATE ${TABLES.PRODUCTS}
     SET code = ?, name = ?, description = ?, presentation = ?, unit_price = ?,
         category_uuid = ?, status = ?
     WHERE id = ?`,
    [
      values.code,
      values.name,
      emptyToNull(values.description),
      emptyToNull(values.presentation),
      values.unitPrice,
      emptyToNull(values.categoryUuid),
      values.status,
      uuid,
    ],
  );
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
