-- Multi-tenancy (organizations) + multi-branch user access + brands catalog.
--
-- ADDITIVE migration. Run manually in the Supabase SQL Editor after
-- 014_catalog_cleanup.sql.
--
-- Re-run safety: tables, columns, indexes, backfills and the seed are all
-- re-runnable (if not exists / on conflict / deterministic uuids / "where
-- ... is null" backfills). Every constraint and every publication membership
-- is wrapped in a `do $$` guard against pg_constraint / pg_publication_tables,
-- and EVERY policy touched here is written as `drop policy if exists` +
-- `create policy` — Postgres has no `create policy if not exists`, and this
-- migration writes 32 policies, so a partial apply MUST be resumable
-- by re-running the whole file rather than hand-picking the failing
-- statement (which is what 013's header had to ask for).
--
-- WHAT THIS INTRODUCES
--
--   organizations          one row = one tenant; sits ABOVE branches.
--   branches.organization_uuid   which tenant owns the store.
--   profiles.organization_uuid   which tenant a user belongs to.
--   profile_branches       WHERE a user may operate (N rows per user).
--   brands                 org-scoped brand catalog + products.brand_uuid.
--   organization_uuid on products / categories / product_packagings —
--                        without it, multi-tenancy leaks at the catalog
--                        level.
--
-- ROLE vs. PLACE
--
--   profiles.role (admin | seller) answers WHAT a user may do and is
--   unchanged. profile_branches answers WHERE. They are deliberately NOT
--   merged: a seller gets one profile_branches row, an owner/admin gets one
--   per branch they oversee, and a supervisor over 2 of 5 stores is
--   expressible. A "NULL branch means all branches" flag was rejected —
--   PowerSync parameter queries have documented operator limitations for
--   conditional logic, whereas a single-table parameter query returning N
--   rows produces N buckets and sidesteps them entirely.
--
-- profiles.branch_uuid IS DELIBERATELY KEPT (see the note before the
-- profile_branches section). Do not drop it here.

-- ORGANIZATIONS -------------------------------------------------------------

create table if not exists organizations (
  uuid       uuid primary key default gen_random_uuid(),
  name       text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

alter table organizations enable row level security;

drop trigger if exists trg_organizations_touch on organizations;
create trigger trg_organizations_touch before update on organizations
  for each row execute function touch_updated_at();

-- Deterministic uuid (same md5 technique as 013's warehouses backfill) so a
-- re-run after a partial apply is a no-op instead of creating a second
-- tenant that every backfill below would then have to choose between.
--
-- NAME IS A PLACEHOLDER: 'Ranti' is the application's own name (package.json,
-- README.md, index.html <title>) — there is no existing table, column or
-- seed row anywhere in migrations 001-013 carrying the real business name of
-- the pharmacy. The owner should rename this row (a plain UPDATE) once the
-- legal/commercial name is decided; nothing keys off the name.
insert into organizations (uuid, name)
values (md5('organization:ranti')::uuid, 'Ranti')
on conflict (uuid) do nothing;

-- BRANCHES.ORGANIZATION_UUID ------------------------------------------------

-- add nullable -> backfill -> set not null (the sequence 012/013 already use
-- for sale_items.line_total and batches.warehouse_uuid).
alter table branches add column if not exists organization_uuid uuid references organizations (uuid);

update branches
set organization_uuid = md5('organization:ranti')::uuid
where organization_uuid is null;

alter table branches alter column organization_uuid set not null;

-- PROFILES.ORGANIZATION_UUID ------------------------------------------------

-- This column is NOT redundant with branches.organization_uuid. Two hard
-- requirements force it onto profiles directly:
--   1. my_org() below must be a single-table STABLE lookup with the same
--      shape as my_branch() (001_initial_schema.sql:129). Deriving the org
--      through a join to branches would make it depend on
--      profiles.branch_uuid — the column this migration marks for removal.
--   2. PowerSync parameter queries cannot JOIN. The by_organization bucket's
--      parameter query is `SELECT organization_uuid FROM profiles WHERE uuid
--      = request.user_id()`; without this column that bucket is impossible.
alter table profiles add column if not exists organization_uuid uuid references organizations (uuid);

update profiles p
set organization_uuid = b.organization_uuid
from branches b
where b.uuid = p.branch_uuid
  and p.organization_uuid is null;

alter table profiles alter column organization_uuid set not null;

-- PROFILE_BRANCHES ----------------------------------------------------------

-- Replaces profiles.branch_uuid as the source of WHERE a user may operate.
--
-- profiles.branch_uuid IS NOT DROPPED IN THIS MIGRATION, on purpose:
--   * this file already writes 32 RLS policies; dropping the column
--     the old policies read in the SAME migration makes a partial failure
--     unrecoverable — the half-applied database would have neither the old
--     predicate's column nor the new predicate's policies;
--   * the client still reads it (src/lib/powersync/schema.ts's `profiles`
--     table and everything downstream of it);
--   * 007_profile_self_update.sql's escalation guard pins branch_uuid by
--     comparing it against my_branch(), which reads this exact column. That
--     guard is preserved verbatim below, so the column is still load-bearing
--     until the client stops writing branch_uuid at all.
-- Marked for a LATER migration (015+): drop profiles.branch_uuid once the
-- client reads profile_branches and profiles_self_update no longer pins it.
create table if not exists profile_branches (
  profile_uuid uuid not null references profiles (uuid) on delete cascade,
  branch_uuid  uuid not null references branches (uuid),
  created_at   timestamptz not null default now(),
  primary key (profile_uuid, branch_uuid)
);

alter table profile_branches enable row level security;

-- One row per existing profile, from its current profiles.branch_uuid.
-- `on conflict do nothing` against the composite PK makes this re-runnable
-- and makes it non-destructive once an admin has added extra branches to a
-- user by hand.
insert into profile_branches (profile_uuid, branch_uuid)
select p.uuid, p.branch_uuid
from profiles p
on conflict (profile_uuid, branch_uuid) do nothing;

-- BRANDS ---------------------------------------------------------------------

-- Org-scoped catalog. Structure mirrors categories (003_catalog_expansion.sql)
-- with the tenant key added and a per-tenant name uniqueness constraint.
create table if not exists brands (
  uuid              uuid primary key default gen_random_uuid(),
  organization_uuid uuid not null references organizations (uuid),
  name              text not null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  unique (organization_uuid, name)
);

alter table brands enable row level security;

drop trigger if exists trg_brands_touch on brands;
create trigger trg_brands_touch before update on brands
  for each row execute function touch_updated_at();

-- CATALOG TENANT KEYS ---------------------------------------------------------
--
-- products / categories / product_packagings all carry
-- their own organization_uuid rather than deriving it through a join. Same
-- reason 013 refused to derive batches.branch_uuid from warehouse_uuid
-- (013_catalog_model.sql, "batches.branch_uuid is intentionally NOT removed"):
-- PowerSync data queries cannot JOIN, so every partition column must be a
-- direct column on every partitioned table.

alter table products           add column if not exists organization_uuid uuid references organizations (uuid);
alter table categories         add column if not exists organization_uuid uuid references organizations (uuid);
alter table product_packagings add column if not exists organization_uuid uuid references organizations (uuid);

update products         set organization_uuid = md5('organization:ranti')::uuid where organization_uuid is null;
update categories       set organization_uuid = md5('organization:ranti')::uuid where organization_uuid is null;

-- product_packagings inherits from its product, not from the seeded org, so
-- this backfill stays correct when a second tenant exists.
update product_packagings pp
set organization_uuid = p.organization_uuid
from products p
where p.uuid = pp.product_uuid
  and pp.organization_uuid is null;

alter table products           alter column organization_uuid set not null;
alter table categories         alter column organization_uuid set not null;
alter table product_packagings alter column organization_uuid set not null;

-- packaging_types DELIBERATELY GETS NO organization_uuid — it stays a
-- SYSTEM-LEVEL table, exactly like `roles` (008_roles_catalog.sql).
-- Reasoning:
--   * its PRIMARY KEY is `code` (text), and product_packagings.packaging_type
--     is a foreign key onto that code. A per-tenant type would need
--     `unique (organization_uuid, code)` and a COMPOSITE foreign key on
--     product_packagings — a redesign of a shipped FK, not a column addition;
--   * the rows are universal container names (caja, blíster, paquete, bolsa
--     after 014 trimmed the list) and carry `sunat_code`, which ties them to
--     Peru's national SUNAT catálogo 03. A national catalog is the
--     definition of a system-level row: two tenants must not disagree about
--     what "BX" means;
--   * the alternative the brief floated — a NULLABLE organization_uuid where
--     NULL means "system row" — was rejected because it does not solve the
--     PK collision above (two tenants still cannot both define code
--     'ampolla'), so it buys the RLS/sync complexity of a split table
--     without buying the capability.
-- If per-tenant packaging types are ever needed, that is its own migration:
-- composite key + composite FK + splitting the table across two sync buckets.

-- PRODUCTS.BRAND_UUID ---------------------------------------------------------

-- Nullable: existing products predate brands and have none assigned yet
-- (same shape as products.category_uuid in 003).
alter table products add column if not exists brand_uuid uuid references brands (uuid);

-- SAME-TENANT REFERENCES -------------------------------------------------------
--
-- A single-column FK accepts a category or brand of ANOTHER organization: the FK
-- engine bypasses RLS. Composite FKs (the mechanism of 013 and 014) refuse it.
-- MATCH SIMPLE keeps a NULL category_uuid / brand_uuid valid.

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'categories_uuid_organization_key') then
    alter table categories add constraint categories_uuid_organization_key unique (uuid, organization_uuid);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'brands_uuid_organization_key') then
    alter table brands add constraint brands_uuid_organization_key unique (uuid, organization_uuid);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'products_category_same_org_fkey') then
    alter table products add constraint products_category_same_org_fkey
      foreign key (category_uuid, organization_uuid) references categories (uuid, organization_uuid);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'products_brand_same_org_fkey') then
    alter table products add constraint products_brand_same_org_fkey
      foreign key (brand_uuid, organization_uuid) references brands (uuid, organization_uuid);
  end if;
end $$;

-- PER-TENANT UNIQUENESS -------------------------------------------------------
--
-- 001_initial_schema.sql declared `products.code text not null unique` —
-- GLOBAL. Under multi-tenancy a global unique code is a cross-tenant
-- collision: the second pharmacy cannot create product code 'PARA500'
-- because the first one already did, and the failure leaks the existence of
-- the other tenant's row. It becomes per-organization.
--
-- The DROP uses the Postgres auto-generated name (`products_code_key`) with
-- `if exists`, the same defensive shape 008_roles_catalog.sql used for
-- `profiles_role_check`. If the real name differs, the drop is a no-op and
-- the ADD below fails loudly rather than silently leaving the global
-- constraint in force.

alter table products drop constraint if exists products_code_key;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'products_org_code_key'
  ) then
    alter table products add constraint products_org_code_key unique (organization_uuid, code);
  end if;
end $$;

-- RLS HELPERS -----------------------------------------------------------------

-- Same shape as my_branch()/my_role() (001_initial_schema.sql:129-136):
-- STABLE SECURITY DEFINER with a pinned search_path. SECURITY DEFINER runs
-- as the table owner, which bypasses RLS, so these are safe to call from
-- inside policies on the very tables they read (profiles, profile_branches)
-- without recursion — exactly how my_role() is already used inside
-- profiles_read.

create or replace function my_org() returns uuid
language sql stable security definer set search_path = public as $$
  select organization_uuid from profiles where uuid = auth.uid()
$$;

-- The client does not declare organization_uuid on these tables, so its inserts
-- omit the column. Without a default every new product, category or packaging
-- would fail with 23502, which the upload connector discards as permanent.
-- The policies below still check the value, so a default cannot cross tenants.
alter table products           alter column organization_uuid set default my_org();
alter table categories         alter column organization_uuid set default my_org();
alter table product_packagings alter column organization_uuid set default my_org();

-- WHERE the caller may operate. Returns a SET: one row for a seller, N rows
-- for an owner/admin over N stores. Used as `branch_uuid in (select my_branches())`.
create or replace function my_branches() returns setof uuid
language sql stable security definer set search_path = public as $$
  select branch_uuid from profile_branches where profile_uuid = auth.uid()
$$;

-- Every branch belonging to the caller's organization. This is the ceiling
-- for the `or my_role() = 'admin'` clauses below: before this migration an
-- admin read every branch in the database, which under multi-tenancy is a
-- cross-TENANT read, not a cross-branch one. Bounding those clauses by org
-- is a strict tightening that changes nothing today (one organization ->
-- my_org_branches() is every branch) while making the admin escape hatch
-- tenant-safe the moment a second organization exists.
create or replace function my_org_branches() returns setof uuid
language sql stable security definer set search_path = public as $$
  select uuid from branches where organization_uuid = (
    select organization_uuid from profiles where uuid = auth.uid()
  )
$$;

-- RLS: ORGANIZATIONS / PROFILE_BRANCHES ---------------------------------------

drop policy if exists organizations_read on organizations;
create policy organizations_read on organizations
  for select to authenticated using (uuid = my_org());

drop policy if exists organizations_admin_write on organizations;
create policy organizations_admin_write on organizations
  for all to authenticated
  using (my_role() = 'admin' and uuid = my_org())
  with check (my_role() = 'admin' and uuid = my_org());

-- A user always sees their own assignments; an admin manages assignments for
-- profiles inside their own organization only.
drop policy if exists profile_branches_read on profile_branches;
create policy profile_branches_read on profile_branches
  for select to authenticated
  using (
    profile_uuid = auth.uid()
    or (my_role() = 'admin' and branch_uuid in (select my_org_branches()))
  );

drop policy if exists profile_branches_admin_write on profile_branches;
create policy profile_branches_admin_write on profile_branches
  for all to authenticated
  using (my_role() = 'admin' and branch_uuid in (select my_org_branches()))
  with check (my_role() = 'admin' and branch_uuid in (select my_org_branches()));

-- RLS: ORG-SCOPED CATALOG ------------------------------------------------------
--
-- These all replace `for select ... using (true)`. Before this migration
-- every authenticated user in the database could read every branch, product,
-- category and packaging of every tenant. `roles` and `packaging_types`
-- keep `using (true)` on purpose — they are system-level.

drop policy if exists branches_read on branches;
create policy branches_read on branches
  for select to authenticated using (organization_uuid = my_org());

drop policy if exists branches_admin_write on branches;
create policy branches_admin_write on branches
  for all to authenticated
  using (my_role() = 'admin' and organization_uuid = my_org())
  with check (my_role() = 'admin' and organization_uuid = my_org());

drop policy if exists products_read on products;
create policy products_read on products
  for select to authenticated using (organization_uuid = my_org());

drop policy if exists products_admin_write on products;
create policy products_admin_write on products
  for all to authenticated
  using (my_role() = 'admin' and organization_uuid = my_org())
  with check (my_role() = 'admin' and organization_uuid = my_org());

drop policy if exists categories_read on categories;
create policy categories_read on categories
  for select to authenticated using (organization_uuid = my_org());

drop policy if exists categories_admin_write on categories;
create policy categories_admin_write on categories
  for all to authenticated
  using (my_role() = 'admin' and organization_uuid = my_org())
  with check (my_role() = 'admin' and organization_uuid = my_org());

-- brands mirrors categories_read/categories_admin_write exactly.
drop policy if exists brands_read on brands;
create policy brands_read on brands
  for select to authenticated using (organization_uuid = my_org());

drop policy if exists brands_admin_write on brands;
create policy brands_admin_write on brands
  for all to authenticated
  using (my_role() = 'admin' and organization_uuid = my_org())
  with check (my_role() = 'admin' and organization_uuid = my_org());

drop policy if exists product_packagings_read on product_packagings;
create policy product_packagings_read on product_packagings
  for select to authenticated using (organization_uuid = my_org());

drop policy if exists product_packagings_admin_write on product_packagings;
create policy product_packagings_admin_write on product_packagings
  for all to authenticated
  using (my_role() = 'admin' and organization_uuid = my_org())
  with check (my_role() = 'admin' and organization_uuid = my_org());

-- warehouses is branch-scoped, not a catalog, but 013 gave it
-- `using (true)` for reads. Same cross-tenant read as above; tightened to
-- the caller's branches, with the admin clause bounded to their org.
drop policy if exists warehouses_read on warehouses;
create policy warehouses_read on warehouses
  for select to authenticated
  using (
    branch_uuid in (select my_branches())
    or (my_role() = 'admin' and branch_uuid in (select my_org_branches()))
  );

drop policy if exists warehouses_admin_write on warehouses;
create policy warehouses_admin_write on warehouses
  for all to authenticated
  using (my_role() = 'admin' and branch_uuid in (select my_org_branches()))
  with check (my_role() = 'admin' and branch_uuid in (select my_org_branches()));

-- RLS: PROFILES ----------------------------------------------------------------

-- Unchanged intent (own row, or admin). The admin clause is bounded to the
-- caller's organization for the same reason as above.
drop policy if exists profiles_read on profiles;
create policy profiles_read on profiles
  for select to authenticated
  using (
    uuid = auth.uid()
    or (my_role() = 'admin' and organization_uuid = my_org())
  );

drop policy if exists profiles_admin_write on profiles;
create policy profiles_admin_write on profiles
  for all to authenticated
  using (my_role() = 'admin' and organization_uuid = my_org())
  with check (my_role() = 'admin' and organization_uuid = my_org());

-- SELF-UPDATE GUARD (from 007_profile_self_update.sql) -------------------------
--
-- `branch_uuid = my_branch()` IS INTENTIONALLY NOT CONVERTED TO THE SET FORM
-- HERE. This is the one site where the predicate PINS a value rather than
-- AUTHORIZING one: my_branch() and my_role() are STABLE, so inside an UPDATE
-- they evaluate once against the PRE-UPDATE snapshot, and the WITH CHECK
-- therefore compares the proposed new value against the row's old value.
-- That is what stops a seller from renaming themselves into another branch
-- or another role. Rewriting it as `branch_uuid in (select my_branches())`
-- would WEAKEN it: an owner assigned to 3 branches could then move their own
-- profile between them inside a "rename me" update.
-- organization_uuid is pinned the same way, for the same reason.
drop policy if exists profiles_self_update on profiles;
create policy profiles_self_update on profiles
  for update to authenticated
  using (uuid = auth.uid())
  with check (
    uuid = auth.uid()
    and role = my_role()
    and branch_uuid = my_branch()
    and organization_uuid = my_org()
  );

-- RLS: BRANCH-PARTITIONED TABLES ------------------------------------------------
--
-- Mechanical rewrite of `branch_uuid = my_branch()` into
-- `branch_uuid in (select my_branches())`, plus org-bounding of the existing
-- `or my_role() = 'admin'` escape hatch. Apart from batches_update, nothing else
-- about these policies changes: the append-only tables still have NO update/delete policies (with
-- RLS enabled, an operation without a policy is denied), and the
-- movement_type / user_uuid conditions from 009 are carried over verbatim.

drop policy if exists batches_read on batches;
create policy batches_read on batches
  for select to authenticated
  using (
    branch_uuid in (select my_branches())
    or (my_role() = 'admin' and branch_uuid in (select my_org_branches()))
  );

drop policy if exists batches_insert on batches;
create policy batches_insert on batches
  for insert to authenticated
  with check (branch_uuid in (select my_branches()));

drop policy if exists batches_update on batches;
-- Admin-only, unlike its 001 predecessor, which let any seller rewrite any
-- column of a batch in their branch, unit_cost included. No client path issues
-- an UPDATE on batches (entries only INSERT), so this removes no feature.
create policy batches_update on batches
  for update to authenticated
  using (my_role() = 'admin' and branch_uuid in (select my_org_branches()))
  with check (my_role() = 'admin' and branch_uuid in (select my_org_branches()));

drop policy if exists sales_read on sales;
create policy sales_read on sales
  for select to authenticated
  using (
    branch_uuid in (select my_branches())
    or (my_role() = 'admin' and branch_uuid in (select my_org_branches()))
  );

drop policy if exists sales_insert on sales;
create policy sales_insert on sales
  for insert to authenticated
  with check (branch_uuid in (select my_branches()) and user_uuid = auth.uid());

drop policy if exists sale_items_read on sale_items;
create policy sale_items_read on sale_items
  for select to authenticated
  using (
    branch_uuid in (select my_branches())
    or (my_role() = 'admin' and branch_uuid in (select my_org_branches()))
  );

drop policy if exists sale_items_insert on sale_items;
create policy sale_items_insert on sale_items
  for insert to authenticated
  with check (branch_uuid in (select my_branches()));

drop policy if exists expiry_alerts_read on expiry_alerts;
create policy expiry_alerts_read on expiry_alerts
  for select to authenticated
  using (
    branch_uuid in (select my_branches())
    or (my_role() = 'admin' and branch_uuid in (select my_org_branches()))
  );

drop policy if exists expiry_alerts_ack on expiry_alerts;
create policy expiry_alerts_ack on expiry_alerts
  for update to authenticated
  using (branch_uuid in (select my_branches()))
  with check (branch_uuid in (select my_branches()));

-- KARDEX: append-only preserved. The movement_type restriction is
-- 009_restrict_adjustments.sql's rule, carried over unchanged — sellers may
-- insert 'sale' and 'purchase_entry'; 'adjustment' and 'shrinkage' require
-- my_role() = 'admin'. Only the branch predicate was rewritten.
drop policy if exists movements_read on inventory_movements;
create policy movements_read on inventory_movements
  for select to authenticated
  using (
    branch_uuid in (select my_branches())
    or (my_role() = 'admin' and branch_uuid in (select my_org_branches()))
  );

drop policy if exists movements_insert on inventory_movements;
create policy movements_insert on inventory_movements
  for insert to authenticated
  with check (
    branch_uuid in (select my_branches()) and user_uuid = auth.uid()
    and (movement_type in ('sale', 'purchase_entry') or my_role() = 'admin')
  );

-- INVENTORY AUDITS: read stays open to the branch (sellers keep seeing audit
-- history), inserts stay admin-only — 009's rule, unchanged.
drop policy if exists inventory_audits_read on inventory_audits;
create policy inventory_audits_read on inventory_audits
  for select to authenticated
  using (
    branch_uuid in (select my_branches())
    or (my_role() = 'admin' and branch_uuid in (select my_org_branches()))
  );

drop policy if exists inventory_audits_insert on inventory_audits;
create policy inventory_audits_insert on inventory_audits
  for insert to authenticated
  with check (
    branch_uuid in (select my_branches()) and user_uuid = auth.uid() and my_role() = 'admin'
  );

-- INDEXES ------------------------------------------------------------------------

create index if not exists idx_branches_organization           on branches (organization_uuid);
create index if not exists idx_profiles_organization           on profiles (organization_uuid);
create index if not exists idx_profile_branches_branch         on profile_branches (branch_uuid);
create index if not exists idx_brands_organization             on brands (organization_uuid);
create index if not exists idx_products_organization           on products (organization_uuid);
create index if not exists idx_products_brand                  on products (brand_uuid);
create index if not exists idx_categories_organization         on categories (organization_uuid);
create index if not exists idx_product_packagings_organization on product_packagings (organization_uuid);

-- POWERSYNC PUBLICATION -----------------------------------------------------------
--
-- Same guarded do-block pattern as 004/008/013. profile_branches has a
-- COMPOSITE primary key, which Postgres logical replication accepts as a
-- replica identity; the single-column `id` PowerSync requires on the CLIENT
-- is synthesised in the sync rules as `profile_uuid || ':' || branch_uuid`.

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'powersync' and tablename = 'organizations'
  ) then
    alter publication powersync add table organizations;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'powersync' and tablename = 'profile_branches'
  ) then
    alter publication powersync add table profile_branches;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'powersync' and tablename = 'brands'
  ) then
    alter publication powersync add table brands;
  end if;
end $$;
