// EN codes mirror the Postgres check constraint on products.product_type
// (013_catalog_model.sql) — Spanish labels live client-side only.
export const PRODUCT_TYPES = { Good: 'good', Service: 'service' } as const;

export type ProductType = (typeof PRODUCT_TYPES)[keyof typeof PRODUCT_TYPES];

export const PRODUCT_TYPE_LABELS: Record<ProductType, string> = {
  [PRODUCT_TYPES.Good]: 'Bien',
  [PRODUCT_TYPES.Service]: 'Servicio',
};

// Guards the repository boundary the same way units.ts's toBaseUnit does:
// local SQLite rows predate this column until the bucket re-syncs.
export function toProductType(value: unknown): ProductType {
  return Object.values(PRODUCT_TYPES).includes(value as ProductType)
    ? (value as ProductType)
    : PRODUCT_TYPES.Good;
}
