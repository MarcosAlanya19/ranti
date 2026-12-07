// Lives in lib/, not shared/ — lib/ must not import shared/; shared/constants/tables.ts re-exports this.
export const TABLES = {
  BRANCHES: 'branches',
  PRODUCTS: 'products',
  PROFILES: 'profiles',
  BATCHES: 'batches',
  INVENTORY_MOVEMENTS: 'inventory_movements',
  SALES: 'sales',
  SALE_ITEMS: 'sale_items',
  SALE_PAYMENTS: 'sale_payments',
  PAYMENT_METHODS: 'payment_methods',
  SALE_ADVISORIES: 'sale_advisories',
  EXPIRY_ALERTS: 'expiry_alerts',
  CATEGORIES: 'categories',
  INVENTORY_AUDITS: 'inventory_audits',
  ROLES: 'roles',
  WAREHOUSES: 'warehouses',
  PACKAGING_TYPES: 'packaging_types',
  PRODUCT_PACKAGINGS: 'product_packagings',
  // Local-only, never synced (see schema.ts).
  FAILED_UPLOADS: 'failed_uploads',
} as const;
