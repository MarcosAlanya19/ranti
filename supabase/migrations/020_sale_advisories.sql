-- Sale advisories: a notice the point of sale shows for some products
-- ("Requiere receta médica"), without any pharmacy-specific column in the core.
--
-- Run in the SQL Editor after 019, BEFORE using a client that writes
-- products.sale_advisory. Then redeploy powersync/sync-config.yaml. Safe to re-run.

-- SALE_ADVISORIES ---------------------------------------------------------------

-- The vocabulary of a vertical lives in seeded rows, never in column names: the
-- POS only knows "this product carries an advisory". A cafetería would seed
-- "Contiene alérgenos" here and need no schema change.
--
-- There is no 'danger' severity on purpose. An advisory informs and never blocks
-- the sale, and nothing is recorded when it is shown.
--
-- System-level and read-only, like payment_methods (019): no write policy.
create table if not exists sale_advisories (
  code         text primary key,
  display_name text not null,
  message      text not null,
  severity     text not null default 'warning' check (severity in ('info', 'warning')),
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

insert into sale_advisories (code, display_name, message, severity, sort_order) values
  ('receta_medica', 'Requiere receta médica', 'Pide la receta antes de entregar el producto.', 'warning', 1)
on conflict (code) do nothing;

alter table sale_advisories enable row level security;

drop policy if exists sale_advisories_read on sale_advisories;
create policy sale_advisories_read on sale_advisories
  for select to authenticated using (true);

drop trigger if exists trg_sale_advisories_touch on sale_advisories;
create trigger trg_sale_advisories_touch before update on sale_advisories
  for each row execute function touch_updated_at();

revoke all on sale_advisories from anon;

-- PRODUCTS.SALE_ADVISORY ----------------------------------------------------------

-- One advisory per product. NULL means none, which is the state of every existing
-- product: WHICH ones need a prescription is for the pharmacist to decide, so
-- nothing is assigned here.
--
-- Two advisories on one product would need a join table. Not built: there is no
-- confirmed case.
alter table products add column if not exists sale_advisory text;

alter table products drop constraint if exists products_sale_advisory_fkey;
alter table products add constraint products_sale_advisory_fkey
  foreign key (sale_advisory) references sale_advisories (code);

-- POWERSYNC PUBLICATION -------------------------------------------------------------

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'powersync' and tablename = 'sale_advisories') then
    alter publication powersync add table sale_advisories;
  end if;
end $$;
