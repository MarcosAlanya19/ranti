-- Catalog expansion: product categories + product presentation/status.
--
-- ADDITIVE migration. Run manually in the Supabase SQL Editor after
-- 002_expiry_alerts_generation.sql. Written idempotent-friendly (if not
-- exists / if exists guards) since there is no migration runner here.
--
-- Rationale (offline four-place rule, nullability, defaults): see
-- docs/DESIGN_NOTES.md, "Catalog expansion (003_catalog_expansion.sql)".

-- TABLES ------------------------------------------------------

create table if not exists categories (
  uuid        uuid primary key default gen_random_uuid(),
  name        text not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz
);

-- ALTER products ------------------------------------------------

-- Nullable: existing rows predate categories and have none assigned yet.
alter table products add column if not exists category_uuid uuid references categories (uuid);
alter table products add column if not exists presentation text;
alter table products add column if not exists status text not null default 'active' check (status in ('active', 'inactive'));

-- RLS ----------------------------------------------------------

alter table categories enable row level security;

-- Shared catalog: everyone reads, only admin writes (mirrors products_*)
create policy categories_read on categories
  for select to authenticated using (true);
create policy categories_admin_write on categories
  for all to authenticated
  using (my_role() = 'admin') with check (my_role() = 'admin');

-- INDEXES ------------------------------------------------------

create index if not exists idx_products_category on products (category_uuid);

-- UPDATED_AT TRIGGER ---------------------------------------------

-- Reuses touch_updated_at() defined in 001_initial_schema.sql.
create trigger trg_categories_touch before update on categories
  for each row execute function touch_updated_at();
