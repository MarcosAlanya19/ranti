-- Each branch with its own prices and minimum stock, over one shared catalog.
--
-- Run in the SQL Editor after 024, BEFORE using a client that writes these rows. Then
-- redeploy powersync/sync-config.yaml. Safe to re-run.

-- An OVERRIDE, not a copy. The product keeps its general price and minimum, and a
-- branch only has a row where it differs, so a new branch works from the first day and
-- a product with one price is still edited in one place. NULL means "use the general
-- value".
--
-- packaging_uuid NULL is the base unit; otherwise the row prices that presentation.
-- The price of a presentation resolves in this order (features/sales/repository.ts):
--   1. its price in the branch
--   2. its own general price
--   3. its content, at the branch's unit price or else the general one
--
-- WHICH products a branch handles is deliberately not stored here: it is derived from
-- its batches. A product belongs to a branch from its first purchase there.
create table if not exists branch_product_settings (
  uuid           uuid primary key,  -- client-generated
  branch_uuid    uuid not null references branches (uuid),
  product_uuid   uuid not null references products (uuid),
  packaging_uuid uuid,
  unit_price     numeric(18,8) check (unit_price >= 0),
  min_stock      integer check (min_stock >= 0),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  -- Stock is counted in base units, so only the base-unit row can set a minimum.
  constraint branch_product_settings_min_stock_base_only check (min_stock is null or packaging_uuid is null)
);

-- A presentation can only be priced under its own product.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'product_packagings_uuid_product_key') then
    alter table product_packagings add constraint product_packagings_uuid_product_key unique (uuid, product_uuid);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'branch_product_settings_packaging_fkey') then
    alter table branch_product_settings add constraint branch_product_settings_packaging_fkey
      foreign key (packaging_uuid, product_uuid) references product_packagings (uuid, product_uuid);
  end if;
end $$;

-- NULLS NOT DISTINCT: without it, two base-unit rows of one product would both be valid.
create unique index if not exists branch_product_settings_key
  on branch_product_settings (branch_uuid, product_uuid, packaging_uuid) nulls not distinct;

create index if not exists idx_branch_product_settings_product on branch_product_settings (product_uuid);

drop trigger if exists trg_branch_product_settings_touch on branch_product_settings;
create trigger trg_branch_product_settings_touch before update on branch_product_settings
  for each row execute function touch_updated_at();

-- RLS ------------------------------------------------------------------------------

alter table branch_product_settings enable row level security;

drop policy if exists branch_product_settings_read on branch_product_settings;
create policy branch_product_settings_read on branch_product_settings
  for select to authenticated
  using (
    branch_uuid in (select my_branches())
    or (my_role() = 'admin' and branch_uuid in (select my_org_branches()))
  );

-- Prices are the admin's, like the rest of the catalog.
drop policy if exists branch_product_settings_admin_write on branch_product_settings;
create policy branch_product_settings_admin_write on branch_product_settings
  for all to authenticated
  using (my_role() = 'admin' and branch_uuid in (select my_org_branches()))
  with check (
    my_role() = 'admin'
    and branch_uuid in (select my_org_branches())
    and exists (select 1 from products p where p.uuid = product_uuid and p.organization_uuid = my_org())
  );

revoke all on branch_product_settings from anon;

-- POWERSYNC PUBLICATION ---------------------------------------------------------------

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'powersync' and tablename = 'branch_product_settings') then
    alter publication powersync add table branch_product_settings;
  end if;
end $$;
