-- Inventory audits: append-only physical-count snapshots (history), replacing
-- the old live-count-only Auditoría view.
--
-- IMPORTANT: run manually in the Supabase SQL Editor after 003/005 — there is
-- no migration runner here. ADDITIVE, non-breaking (new table only).

-- TABLES ------------------------------------------------------

-- PK client-generated (offline) -> natural idempotency key, mirrors sales/inventory_movements.
create table if not exists inventory_audits (
  uuid               uuid primary key,
  branch_uuid        uuid not null references branches (uuid),
  user_uuid          uuid not null references profiles (uuid),
  counted_batches    integer not null,
  line_accuracy      numeric(5,2) not null check (line_accuracy between 0 and 100),
  quantity_accuracy  numeric(5,2) not null check (quantity_accuracy between 0 and 100),
  differences        integer not null,
  created_at         timestamptz not null default now()
);

-- RLS ----------------------------------------------------------

alter table inventory_audits enable row level security;

-- Branch-partitioned, append-only: mirrors sales_read/sales_insert. No
-- update/delete policies exist on purpose — with RLS enabled, operations
-- without a policy are denied.
create policy inventory_audits_read on inventory_audits
  for select to authenticated
  using (branch_uuid = my_branch() or my_role() = 'admin');
create policy inventory_audits_insert on inventory_audits
  for insert to authenticated
  with check (branch_uuid = my_branch() and user_uuid = auth.uid());

-- INDEXES ------------------------------------------------------

create index if not exists idx_inventory_audits_branch_created on inventory_audits (branch_uuid, created_at);

-- POWERSYNC PUBLICATION -----------------------------------------

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'powersync' and tablename = 'inventory_audits'
  ) then
    alter publication powersync add table inventory_audits;
  end if;
end $$;
