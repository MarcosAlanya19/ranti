-- Catalog model: product families, warehouses, packaging units and the
-- product/batch/sale_items columns that connect to them.
--
-- ADDITIVE migration. Run manually in the Supabase SQL Editor after
-- 012_money_precision.sql.
--
-- Re-run safety: tables, columns, indexes and the seed/backfill are all
-- re-runnable (if not exists / on conflict / deterministic uuids). The
-- policies, constraints and the publication do-blocks are NOT — `create
-- policy` and `alter table ... add constraint` have no IF NOT EXISTS in
-- Postgres, matching how 003 and 008 already do it. A partial apply must be
-- resumed from the failing statement, not by re-running the whole file.
--
-- Replaces the purchase_unit/purchase_factor pair from
-- 011_product_purchase_unit.sql (deleted, never reached a remote database —
-- confirmed via `supabase migration list`) with a proper packaging model:
-- a product can now have several named packagings (caja x50, caja x100,
-- blíster x10, ...), each with its own quantity-in-base-units and,
-- optionally, its own sale price.

-- PRODUCT_FAMILIES --------------------------------------------------------

create table if not exists product_families (
  uuid        uuid primary key default gen_random_uuid(),
  name        text not null unique,
  description text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz
);

alter table product_families enable row level security;

-- Shared catalog: everyone reads, only admin writes (mirrors categories_*,
-- 003_catalog_expansion.sql).
create policy product_families_read on product_families
  for select to authenticated using (true);
create policy product_families_admin_write on product_families
  for all to authenticated
  using (my_role() = 'admin') with check (my_role() = 'admin');

create trigger trg_product_families_touch before update on product_families
  for each row execute function touch_updated_at();

-- WAREHOUSES ----------------------------------------------------------------

create table if not exists warehouses (
  uuid        uuid primary key default gen_random_uuid(),
  branch_uuid uuid not null references branches (uuid),
  name        text not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  unique (branch_uuid, name)
);

-- Branch-scoped catalog: readable by everyone (mirrors branches_read), but
-- writes are admin-only (strictest existing pattern, not branch_uuid = my_branch()
-- like batches_insert) since warehouse setup is a back-office concern.
alter table warehouses enable row level security;

create policy warehouses_read on warehouses
  for select to authenticated using (true);
create policy warehouses_admin_write on warehouses
  for all to authenticated
  using (my_role() = 'admin') with check (my_role() = 'admin');

create trigger trg_warehouses_touch before update on warehouses
  for each row execute function touch_updated_at();

-- Backfill one 'Principal' warehouse per existing branch. The uuid is
-- DETERMINISTIC (md5 of a fixed prefix + the branch uuid, cast to uuid)
-- rather than gen_random_uuid()'s default, so re-running this INSERT after a
-- partial apply is a no-op instead of creating duplicate warehouses.
insert into warehouses (uuid, branch_uuid, name)
select md5('warehouse:' || b.uuid::text)::uuid, b.uuid, 'Principal'
from branches b
on conflict (uuid) do nothing;

-- PACKAGING_UNITS -----------------------------------------------------------

-- Roles-style catalog (008_roles_catalog.sql): CODES stay lowercase-English
-- slugs, display_name carries the Spanish label. No created_at/updated_at —
-- this is a short, rarely-changing seed list, not an audited record.
create table if not exists packaging_units (
  code         text primary key,
  display_name text not null,
  sunat_code   text
);

-- Idempotent seed: safe to re-run, keeps display_name authoritative here.
-- Only caja/blister/docena carry a sunat_code today — those three are
-- owner-verified against SUNAT catálogo 03 (e.g. U2 = "tableta o blíster").
-- The rest are NULL on purpose: they await row-by-row extraction from the
-- official SUNAT catálogo 03 Excel by the owner; NULL means invoicing falls
-- back to the product's base_unit SUNAT code until then.
insert into packaging_units (code, display_name, sunat_code) values
  ('caja', 'Caja', 'BX'),
  ('blister', 'Blíster', 'U2'),
  ('docena', 'Docena', 'DZN'),
  ('frasco', 'Frasco', null),
  ('bolsa', 'Bolsa', null),
  ('saco', 'Saco', null),
  ('paquete', 'Paquete', null)
on conflict (code) do nothing;

alter table packaging_units enable row level security;

-- Shared catalog, read-only from the client — mirrors roles_read/roles_admin_write
-- (008_roles_catalog.sql): everyone reads, only admin writes.
create policy packaging_units_read on packaging_units
  for select to authenticated using (true);
create policy packaging_units_admin_write on packaging_units
  for all to authenticated
  using (my_role() = 'admin') with check (my_role() = 'admin');

-- PRODUCT_PACKAGINGS ---------------------------------------------------------

-- uuid has NO default: client-generated, matching the offline-first
-- write pattern used by sales/sale_items/inventory_movements (001_initial_schema.sql)
-- so an insert made offline already carries its own idempotency key.
create table if not exists product_packagings (
  uuid           uuid primary key,
  product_uuid   uuid not null references products (uuid),
  packaging_unit text not null references packaging_units (code),
  -- Expressed in the product's base_unit (010_product_base_unit.sql).
  quantity       numeric(14,3) not null check (quantity > 0),
  for_purchase   boolean not null default false,
  for_sale       boolean not null default false,
  -- Charged money price (2dp), unlike the 18,8-precision rates from
  -- 012_money_precision.sql. NULL means "proportional to quantity * products.unit_price".
  unit_price     numeric(10,2) check (unit_price >= 0),
  sort_order     integer not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  deleted_at     timestamptz,
  -- Same unit can repeat with a different quantity (caja x50 vs caja x100).
  unique (product_uuid, packaging_unit, quantity)
);

alter table product_packagings enable row level security;

-- Mirrors products_read/products_admin_write (001_initial_schema.sql).
create policy product_packagings_read on product_packagings
  for select to authenticated using (true);
create policy product_packagings_admin_write on product_packagings
  for all to authenticated
  using (my_role() = 'admin') with check (my_role() = 'admin');

create trigger trg_product_packagings_touch before update on product_packagings
  for each row execute function touch_updated_at();

-- PRODUCTS ADDITIONS ----------------------------------------------------------

-- Nullable: existing rows predate families and have none assigned yet.
alter table products add column if not exists family_uuid uuid references product_families (uuid);

-- EN codes per the roles-catalog house convention (008_roles_catalog.sql) —
-- Spanish labels live client-side only (src/shared/constants/productTypes.ts).
alter table products add column if not exists product_type text not null default 'good'
  check (product_type in ('good', 'service'));

-- Nullable: NULL falls back to the app's global LOW_STOCK_THRESHOLD.
alter table products add column if not exists min_stock integer check (min_stock >= 0);

-- BATCHES.WAREHOUSE_UUID ------------------------------------------------------

alter table batches add column if not exists warehouse_uuid uuid references warehouses (uuid);

-- Same deterministic-uuid formula as the warehouses backfill above, so this
-- UPDATE is safe to re-run against rows that already have a warehouse_uuid.
update batches b
set warehouse_uuid = md5('warehouse:' || b.branch_uuid::text)::uuid
where b.warehouse_uuid is null;

alter table batches alter column warehouse_uuid set not null;

-- batches.branch_uuid is intentionally NOT removed even though warehouse_uuid
-- could derive it via a JOIN: PowerSync's bucket parameter queries
-- (sync_rules.yaml's by_branch bucket) cannot JOIN, so the branch partition
-- column must stay a direct column on every branch-partitioned table.

-- SERVICE GUARD (declarative) ---------------------------------------------------

-- Services own no stock, so a batch against a service product is corrupt data.
-- Enforced with a COMPOSITE FOREIGN KEY rather than a trigger: a CHECK cannot
-- reach another table, and a trigger would hide a business rule in imperative
-- code the app layer never sees. This is visible in \d batches and enforced by
-- the FK engine in BOTH directions:
--   * inserting a batch for a service product finds no (uuid, 'good') parent;
--   * flipping an existing product to 'service' orphans its batches' parent key,
--     which NO ACTION refuses.
-- batches.product_type carries a default and a single-value CHECK, so the client
-- never writes it and it stays out of the sync rules entirely.

alter table products add constraint products_uuid_type_key unique (uuid, product_type);

alter table batches add column if not exists product_type text not null default 'good'
  check (product_type = 'good');

alter table batches add constraint batches_product_is_good_fkey
  foreign key (product_uuid, product_type) references products (uuid, product_type);

-- SALE_ITEMS.PACKAGING_UUID ----------------------------------------------------

-- NULL means sold by base unit. batch_uuid stays NOT NULL here — nullable
-- batch_uuid for service-item selling is Phase 4's own migration.
alter table sale_items add column if not exists packaging_uuid uuid references product_packagings (uuid);

-- INDEXES ---------------------------------------------------------------------

create index if not exists idx_warehouses_branch on warehouses (branch_uuid);
create index if not exists idx_product_packagings_product on product_packagings (product_uuid);
create index if not exists idx_products_family on products (family_uuid);
create index if not exists idx_batches_warehouse on batches (warehouse_uuid);

-- POWERSYNC PUBLICATION ---------------------------------------------------------

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'powersync' and tablename = 'product_families'
  ) then
    alter publication powersync add table product_families;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'powersync' and tablename = 'warehouses'
  ) then
    alter publication powersync add table warehouses;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'powersync' and tablename = 'packaging_units'
  ) then
    alter publication powersync add table packaging_units;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'powersync' and tablename = 'product_packagings'
  ) then
    alter publication powersync add table product_packagings;
  end if;
end $$;
