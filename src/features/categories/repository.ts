import { getPowerSync } from '@/lib/powersync';
import { TABLES } from '@/shared/constants';
import { nowIso } from '@/shared/datetime';
import type { CategoryFormValues } from './domain';

// Only module in this feature allowed to import lib/ (PROJECT_SPEC.md section 6).

interface CategoryRow {
  id: string;
  name: string;
  description: string | null;
}

export interface Category {
  uuid: string;
  name: string;
  description: string | null;
}

function emptyToNull(value: string | undefined): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed ? trimmed : null;
}

// deleted_at is excluded here (not by the sync bucket) so a local soft-delete
// hides its own row immediately, without waiting for the next sync round-trip.
export function categoriesQuery(): { sql: string; parameters: [] } {
  return {
    sql: `SELECT id, name, description FROM ${TABLES.CATEGORIES} WHERE deleted_at IS NULL ORDER BY name ASC`,
    parameters: [],
  };
}

export function mapCategoryRow(row: CategoryRow): Category {
  return { uuid: row.id, name: row.name, description: row.description };
}

export async function createCategory(values: CategoryFormValues): Promise<void> {
  await getPowerSync().execute(
    `INSERT INTO ${TABLES.CATEGORIES} (id, name, description) VALUES (?, ?, ?)`,
    [crypto.randomUUID(), values.name, emptyToNull(values.description)],
  );
}

export async function updateCategory(uuid: string, values: CategoryFormValues): Promise<void> {
  await getPowerSync().execute(
    `UPDATE ${TABLES.CATEGORIES} SET name = ?, description = ? WHERE id = ?`,
    [values.name, emptyToNull(values.description), uuid],
  );
}

// Local UPDATE uploaded as a PATCH (see acknowledgeAlert in features/alerts/repository.ts):
// the row leaves every sync bucket once deleted_at is set, so no hard DELETE is issued.
export async function softDeleteCategory(uuid: string): Promise<void> {
  await getPowerSync().execute(`UPDATE ${TABLES.CATEGORIES} SET deleted_at = ? WHERE id = ?`, [
    nowIso(),
    uuid,
  ]);
}

interface CategoryProductCountRow {
  category_uuid: string;
  product_count: number;
}

export interface CategoryProductCount {
  categoryUuid: string;
  productCount: number;
}

export function categoryProductCountsQuery(): { sql: string; parameters: [] } {
  return {
    sql: `SELECT category_uuid, COUNT(*) AS product_count FROM ${TABLES.PRODUCTS}
          WHERE category_uuid IS NOT NULL AND deleted_at IS NULL GROUP BY category_uuid`,
    parameters: [],
  };
}

export function mapCategoryProductCountRow(row: CategoryProductCountRow): CategoryProductCount {
  return { categoryUuid: row.category_uuid, productCount: row.product_count };
}
