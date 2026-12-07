import { column, Schema, Table } from '@powersync/web';
import { TABLES } from './tables';

// Mirrors only the columns exposed by Sync Rules (sync_rules.yaml), not the
// full Postgres schema. PK column must be named `id` (aliased from `uuid`);
// dates are ISO TEXT and booleans are INTEGER — SQLite has no native types.

const branches = new Table({
  name: column.text,
  address: column.text,
});

// deleted_at is client-write-only (never downsynced — the "global" bucket
// filters WHERE deleted_at IS NULL): softDeleteProduct sets it locally so the
// row's own repository queries can hide it before the next sync round-trip.
const products = new Table({
  code: column.text,
  name: column.text,
  description: column.text,
  unit_price: column.real,
  category_uuid: column.text,
  brand_uuid: column.text,
  status: column.text,
  base_unit: column.text,
  product_type: column.text,
  min_stock: column.integer,
  // Code in sale_advisories, or NULL (020_sale_advisories.sql).
  sale_advisory: column.text,
  deleted_at: column.text,
});

// Shared catalog, synced in the "global" bucket alongside branches/products.
const categories = new Table({
  name: column.text,
  description: column.text,
  deleted_at: column.text,
});

// What a branch sells at a different price, or restocks at a different minimum. NULL in a
// column means "use the general value" (025_branch_product_settings.sql).
const branchProductSettings = new Table(
  {
    branch_uuid: column.text,
    product_uuid: column.text,
    packaging_uuid: column.text,
    unit_price: column.real,
    min_stock: column.integer,
  },
  { indexes: { branch_product: ['branch_uuid', 'product_uuid'] } },
);

// Same shape and same client-only deleted_at as categories.
const brands = new Table({
  name: column.text,
  deleted_at: column.text,
});

// WHERE the signed-in user may operate: one row per assigned branch (015_multi_tenant.sql).
const profileBranches = new Table({
  profile_uuid: column.text,
  branch_uuid: column.text,
});

// Shared catalog, read-only from the client — labels for `profiles.role`.
const roles = new Table({
  code: column.text,
  display_name: column.text,
});

const profiles = new Table({
  branch_uuid: column.text,
  role: column.text,
  full_name: column.text,
});

const batches = new Table(
  {
    product_uuid: column.text,
    branch_uuid: column.text,
    warehouse_uuid: column.text,
    batch_number: column.text,
    expiry_date: column.text,
    unit_cost: column.real,
  },
  { indexes: { branch_expiry: ['branch_uuid', 'expiry_date'], product: ['product_uuid'] } },
);

// Append-only kardex, synced down for local stock derivation.
const inventoryMovements = new Table(
  {
    batch_uuid: column.text,
    branch_uuid: column.text,
    movement_type: column.text,
    quantity: column.integer,
    user_uuid: column.text,
    reference_uuid: column.text,
    created_at: column.text,
    // Only on purchase entries: what that entry paid per unit (018_gross_margin.sql).
    unit_cost: column.real,
  },
  { indexes: { batch: ['batch_uuid'], branch_created: ['branch_uuid', 'created_at'] } },
);

const sales = new Table(
  {
    branch_uuid: column.text,
    user_uuid: column.text,
    started_at: column.text,
    finished_at: column.text,
    total_amount: column.real,
  },
  { indexes: { branch_started: ['branch_uuid', 'started_at'] } },
);

const saleItems = new Table(
  {
    sale_uuid: column.text,
    batch_uuid: column.text,
    branch_uuid: column.text,
    quantity: column.integer,
    unit_price: column.real,
    line_total: column.real,
    packaging_uuid: column.text,
    // Cost snapshot at sale time, never recomputed (018_gross_margin.sql).
    unit_cost: column.real,
  },
  { indexes: { sale: ['sale_uuid'] } },
);

// 1..N per sale: the money applied to it, by method (019_sale_payments.sql).
const salePayments = new Table(
  {
    sale_uuid: column.text,
    branch_uuid: column.text,
    payment_method: column.text,
    amount: column.real,
  },
  { indexes: { sale: ['sale_uuid'] } },
);

// Shared catalog, read-only from the client — mirrors `roles`.
const paymentMethods = new Table({
  code: column.text,
  display_name: column.text,
  sort_order: column.integer,
});

// Shared catalog, read-only from the client: notices the point of sale shows.
const saleAdvisories = new Table({
  code: column.text,
  display_name: column.text,
  message: column.text,
  severity: column.text,
  sort_order: column.integer,
});

const expiryAlerts = new Table(
  {
    batch_uuid: column.text,
    branch_uuid: column.text,
    days_remaining: column.integer,
    acknowledged: column.integer,
    generated_at: column.text,
  },
  { indexes: { branch_acknowledged: ['branch_uuid', 'acknowledged'] } },
);

// Branch-scoped, synced in the "by_branch" bucket (has branch_uuid).
const warehouses = new Table(
  {
    branch_uuid: column.text,
    name: column.text,
  },
  { indexes: { branch: ['branch_uuid'] } },
);

// Shared catalog, read-only from the client — mirrors `roles`.
const packagingTypes = new Table({
  code: column.text,
  display_name: column.text,
  sunat_code: column.text,
});

// Shared catalog, synced in the "global" bucket alongside products/categories.
// for_purchase/for_sale are SQLite 0/1 — see uploadMapping.ts's BOOLEAN_COLUMNS.
const productPackagings = new Table(
  {
    product_uuid: column.text,
    packaging_type: column.text,
    conversion_factor: column.real,
    // Denormalized from the product so a composite FK can freeze it: changing
    // products.base_unit would otherwise silently redefine every factor above
    // (014_catalog_cleanup.sql). Written on insert, never edited.
    base_unit: column.text,
    // Optional human name for this packaging ("Sixpack"). NULL means the UI
    // derives a label from the type and the factor instead.
    label: column.text,
    for_purchase: column.integer,
    for_sale: column.integer,
    unit_price: column.real,
    sort_order: column.integer,
    deleted_at: column.text,
  },
  { indexes: { product: ['product_uuid'] } },
);

// Append-only physical-count snapshots (history), synced down for the
// Auditoría list — each row is the OE.1 indicator at one point in time.
const inventoryAudits = new Table(
  {
    branch_uuid: column.text,
    user_uuid: column.text,
    counted_batches: column.integer,
    line_accuracy: column.real,
    quantity_accuracy: column.real,
    differences: column.integer,
    created_at: column.text,
    // Coverage: how many batches there were to count (022_thesis_indicators.sql).
    eligible_batches: column.integer,
  },
  { indexes: { branch_created: ['branch_uuid', 'created_at'] } },
);

// LOCAL-ONLY (never synced): the audit trail for upload transactions the
// connector had to discard. A permanent Postgres rejection (NOT NULL, RLS,
// unknown column) cannot be retried, so the transaction is dropped — without
// this table the only trace was console.error, which nobody reads behind a
// counter in Huanta. Local-only because the row describes a failure to reach
// the server; syncing it would be circular.
const failedUploads = new Table(
  {
    table_name: column.text,
    op: column.text,
    error_code: column.text,
    error_message: column.text,
    payload: column.text,
    created_at: column.text,
  },
  { localOnly: true, indexes: { created: ['created_at'] } },
);

export const AppSchema = new Schema({
  [TABLES.BRANCHES]: branches,
  [TABLES.PRODUCTS]: products,
  [TABLES.PROFILES]: profiles,
  [TABLES.PROFILE_BRANCHES]: profileBranches,
  [TABLES.BRANDS]: brands,
  [TABLES.BRANCH_PRODUCT_SETTINGS]: branchProductSettings,
  [TABLES.BATCHES]: batches,
  [TABLES.INVENTORY_MOVEMENTS]: inventoryMovements,
  [TABLES.SALES]: sales,
  [TABLES.SALE_ITEMS]: saleItems,
  [TABLES.SALE_PAYMENTS]: salePayments,
  [TABLES.PAYMENT_METHODS]: paymentMethods,
  [TABLES.SALE_ADVISORIES]: saleAdvisories,
  [TABLES.EXPIRY_ALERTS]: expiryAlerts,
  [TABLES.CATEGORIES]: categories,
  [TABLES.INVENTORY_AUDITS]: inventoryAudits,
  [TABLES.ROLES]: roles,
  [TABLES.WAREHOUSES]: warehouses,
  [TABLES.PACKAGING_TYPES]: packagingTypes,
  [TABLES.PRODUCT_PACKAGINGS]: productPackagings,
  [TABLES.FAILED_UPLOADS]: failedUploads,
});

export type Database = (typeof AppSchema)['types'];
