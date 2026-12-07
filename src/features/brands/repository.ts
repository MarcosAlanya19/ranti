import { getPowerSync } from '@/lib/powersync';
import { TABLES } from '@/shared/constants';
import { nowIso } from '@/shared/datetime';
import type { BrandFormValues } from './domain';

// Only module in this feature allowed to import lib/.

interface BrandRow {
  id: string;
  name: string;
  product_count: number;
}

export interface Brand {
  uuid: string;
  name: string;
  productCount: number;
}

// deleted_at is filtered here (not only by the sync bucket) so a local soft-delete
// hides its own row immediately — same as categories.
export function brandsQuery(): { sql: string; parameters: [] } {
  return {
    sql: `SELECT b.id AS id, b.name AS name,
                 (SELECT COUNT(*) FROM ${TABLES.PRODUCTS} p
                  WHERE p.brand_uuid = b.id AND p.deleted_at IS NULL) AS product_count
          FROM ${TABLES.BRANDS} b
          WHERE b.deleted_at IS NULL
          ORDER BY b.name COLLATE NOCASE ASC`,
    parameters: [],
  };
}

export function mapBrandRow(row: BrandRow): Brand {
  return { uuid: row.id, name: row.name, productCount: row.product_count };
}

export async function createBrand(values: BrandFormValues): Promise<void> {
  await getPowerSync().execute(`INSERT INTO ${TABLES.BRANDS} (id, name) VALUES (?, ?)`, [
    crypto.randomUUID(),
    values.name,
  ]);
}

export async function updateBrand(uuid: string, values: BrandFormValues): Promise<void> {
  await getPowerSync().execute(`UPDATE ${TABLES.BRANDS} SET name = ? WHERE id = ?`, [values.name, uuid]);
}

export async function softDeleteBrand(uuid: string): Promise<void> {
  await getPowerSync().execute(`UPDATE ${TABLES.BRANDS} SET deleted_at = ? WHERE id = ?`, [nowIso(), uuid]);
}
