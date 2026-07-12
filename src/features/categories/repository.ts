import { getPowerSync } from '@/lib/powersync';
import { TABLES } from '@/shared/constants';
import { nowIso } from '@/shared/datetime';
import type { CategoryFormValues } from './domain';

// Only module in this feature allowed to import lib/ (PROJECT_SPEC.md section 6).

interface CategoryRow {
  id: string;
  name: string;
}

export interface Category {
  uuid: string;
  name: string;
}

// deleted_at is excluded here (not by the sync bucket) so a local soft-delete
// hides its own row immediately, without waiting for the next sync round-trip.
export function categoriesQuery(): { sql: string; parameters: [] } {
  return {
    sql: `SELECT id, name FROM ${TABLES.CATEGORIES} WHERE deleted_at IS NULL ORDER BY name ASC`,
    parameters: [],
  };
}

export function mapCategoryRow(row: CategoryRow): Category {
  return { uuid: row.id, name: row.name };
}

export async function createCategory(values: CategoryFormValues): Promise<void> {
  await getPowerSync().execute(`INSERT INTO ${TABLES.CATEGORIES} (id, name) VALUES (?, ?)`, [
    crypto.randomUUID(),
    values.name,
  ]);
}

export async function updateCategory(uuid: string, values: CategoryFormValues): Promise<void> {
  await getPowerSync().execute(`UPDATE ${TABLES.CATEGORIES} SET name = ? WHERE id = ?`, [
    values.name,
    uuid,
  ]);
}

// Local UPDATE uploaded as a PATCH (see acknowledgeAlert in features/alerts/repository.ts):
// the row leaves every sync bucket once deleted_at is set, so no hard DELETE is issued.
export async function softDeleteCategory(uuid: string): Promise<void> {
  await getPowerSync().execute(`UPDATE ${TABLES.CATEGORIES} SET deleted_at = ? WHERE id = ?`, [
    nowIso(),
    uuid,
  ]);
}
