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
  presentation: column.text,
  status: column.text,
  deleted_at: column.text,
});

// Shared catalog, synced in the "global" bucket alongside branches/products.
const categories = new Table({
  name: column.text,
  description: column.text,
  deleted_at: column.text,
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
  },
  { indexes: { sale: ['sale_uuid'] } },
);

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
  },
  { indexes: { branch_created: ['branch_uuid', 'created_at'] } },
);

export const AppSchema = new Schema({
  [TABLES.BRANCHES]: branches,
  [TABLES.PRODUCTS]: products,
  [TABLES.PROFILES]: profiles,
  [TABLES.BATCHES]: batches,
  [TABLES.INVENTORY_MOVEMENTS]: inventoryMovements,
  [TABLES.SALES]: sales,
  [TABLES.SALE_ITEMS]: saleItems,
  [TABLES.EXPIRY_ALERTS]: expiryAlerts,
  [TABLES.CATEGORIES]: categories,
  [TABLES.INVENTORY_AUDITS]: inventoryAudits,
  [TABLES.ROLES]: roles,
});

export type Database = (typeof AppSchema)['types'];
