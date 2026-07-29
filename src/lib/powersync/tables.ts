// Lives in lib/, not shared/ — lib/ must not import shared/; shared/constants/tables.ts re-exports this.
export const TABLES = {
  BRANCHES: 'branches',
  PRODUCTS: 'products',
  PROFILES: 'profiles',
  BATCHES: 'batches',
  INVENTORY_MOVEMENTS: 'inventory_movements',
  SALES: 'sales',
  SALE_ITEMS: 'sale_items',
  EXPIRY_ALERTS: 'expiry_alerts',
  CATEGORIES: 'categories',
  INVENTORY_AUDITS: 'inventory_audits',
  ROLES: 'roles',
} as const;
