-- The tables PowerSync replicates. Run it in the SQL Editor on a new or restored database,
-- or when a synced table stays empty on the devices without any error: that is what a
-- table missing from the publication looks like. Safe to re-run; it only adds.
--
-- On a new database create the empty publication BEFORE the migrations, because from 004
-- on they add tables to it:  create publication powersync;

do $$
declare
  t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'powersync') then
    create publication powersync;
  end if;
  -- Every table powersync/sync-config.yaml reads.
  foreach t in array array[
    'roles', 'packaging_types', 'payment_methods', 'sale_advisories',
    'organizations', 'branches', 'brands', 'categories', 'products', 'product_packagings',
    'profiles', 'profile_branches',
    'warehouses', 'batches', 'inventory_movements', 'sales', 'sale_items', 'sale_payments',
    'branch_product_settings', 'expiry_alerts', 'inventory_audits'
  ] loop
    if not exists (
      select 1 from pg_publication_tables where pubname = 'powersync' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication powersync add table public.%I', t);
    end if;
  end loop;
end $$;

select count(*) as tablas_publicadas from pg_publication_tables where pubname = 'powersync';  -- 21
