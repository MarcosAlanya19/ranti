-- Initial schema migration for the pharmacy inventory system.
--
-- IMPORTANT: This file is NOT applied automatically by this project (there is
-- no Supabase CLI/API wiring here). Run it manually in the Supabase SQL Editor
-- of your project, once, before configuring PowerSync sync rules.
--
-- Source: docs/PROJECT_SPEC.md, section 4 (copied verbatim).

-- TABLES ------------------------------------------------------

create table branches (
  uuid        uuid primary key default gen_random_uuid(),
  name        text not null,
  address     text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz
);

create table profiles (
  uuid        uuid primary key references auth.users (id) on delete cascade,
  branch_uuid uuid not null references branches (uuid),
  role        text not null check (role in ('admin', 'seller')),
  full_name   text not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table products (
  uuid        uuid primary key default gen_random_uuid(),
  code        text not null unique,
  name        text not null,
  description text,
  unit_price  numeric(10,2) not null check (unit_price >= 0),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz
);

create table batches (
  uuid          uuid primary key default gen_random_uuid(),
  product_uuid  uuid not null references products (uuid),
  branch_uuid   uuid not null references branches (uuid),
  batch_number  text not null,
  expiry_date   date not null,
  unit_cost     numeric(10,2) not null check (unit_cost >= 0),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  unique (product_uuid, branch_uuid, batch_number)
);

-- Append-only kardex. Stock is DERIVED, never stored.
-- PK generated CLIENT-SIDE (offline) -> natural idempotency key.
create table inventory_movements (
  uuid           uuid primary key,
  batch_uuid     uuid not null references batches (uuid),
  branch_uuid    uuid not null references branches (uuid),
  movement_type  text not null check (movement_type in
                   ('purchase_entry', 'sale', 'adjustment', 'shrinkage')),
  quantity       integer not null check (quantity <> 0),  -- signed
  user_uuid      uuid not null references profiles (uuid),
  reference_uuid uuid,
  created_at     timestamptz not null default now()
);

create table sales (
  uuid         uuid primary key,          -- client-generated
  branch_uuid  uuid not null references branches (uuid),
  user_uuid    uuid not null references profiles (uuid),
  started_at   timestamptz not null,      -- OE.3 indicator
  finished_at  timestamptz not null,      -- OE.3 indicator
  total_amount numeric(10,2) not null check (total_amount >= 0),
  created_at   timestamptz not null default now(),
  check (finished_at >= started_at)
);

-- branch_uuid denormalized on purpose: PowerSync data queries
-- cannot JOIN, and it simplifies RLS.
create table sale_items (
  uuid        uuid primary key,           -- client-generated
  sale_uuid   uuid not null references sales (uuid) on delete cascade,
  batch_uuid  uuid not null references batches (uuid),
  branch_uuid uuid not null references branches (uuid),
  quantity    integer not null check (quantity > 0),
  unit_price  numeric(10,2) not null check (unit_price >= 0)
);

create table expiry_alerts (
  uuid           uuid primary key default gen_random_uuid(),
  batch_uuid     uuid not null references batches (uuid),
  branch_uuid    uuid not null references branches (uuid),
  days_remaining integer not null,
  acknowledged   boolean not null default false,
  generated_at   timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- VIEWS (thesis indicators) -----------------------------------

create view current_stock as
select
  b.branch_uuid, b.product_uuid, b.uuid as batch_uuid,
  b.batch_number, b.expiry_date,
  coalesce(sum(m.quantity), 0) as stock
from batches b
left join inventory_movements m on m.batch_uuid = b.uuid
where b.deleted_at is null
group by b.branch_uuid, b.product_uuid, b.uuid, b.batch_number, b.expiry_date;

create view weekly_expired_products as
select branch_uuid,
       date_trunc('week', expiry_date)::date as week_start,
       count(*) as expired_batches
from batches
where expiry_date < current_date and deleted_at is null
group by branch_uuid, date_trunc('week', expiry_date);

create view avg_sale_registration_time as
select branch_uuid,
       date_trunc('week', started_at)::date as week_start,
       avg(extract(epoch from (finished_at - started_at))) as avg_seconds,
       count(*) as sales_count
from sales
group by branch_uuid, date_trunc('week', started_at);

-- RLS HELPERS --------------------------------------------------

create function my_branch() returns uuid
language sql stable security definer set search_path = public as $$
  select branch_uuid from profiles where uuid = auth.uid()
$$;

create function my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from profiles where uuid = auth.uid()
$$;

-- RLS ----------------------------------------------------------

alter table branches            enable row level security;
alter table profiles            enable row level security;
alter table products            enable row level security;
alter table batches             enable row level security;
alter table inventory_movements enable row level security;
alter table sales               enable row level security;
alter table sale_items          enable row level security;
alter table expiry_alerts       enable row level security;

-- Shared catalog: everyone reads, only admin writes
create policy branches_read on branches
  for select to authenticated using (true);
create policy branches_admin_write on branches
  for all to authenticated
  using (my_role() = 'admin') with check (my_role() = 'admin');

create policy products_read on products
  for select to authenticated using (true);
create policy products_admin_write on products
  for all to authenticated
  using (my_role() = 'admin') with check (my_role() = 'admin');

-- Profiles
create policy profiles_read on profiles
  for select to authenticated
  using (uuid = auth.uid() or my_role() = 'admin');
create policy profiles_admin_write on profiles
  for all to authenticated
  using (my_role() = 'admin') with check (my_role() = 'admin');

-- Branch-partitioned tables: read own branch (admin all), insert own branch
create policy batches_read on batches
  for select to authenticated
  using (branch_uuid = my_branch() or my_role() = 'admin');
create policy batches_insert on batches
  for insert to authenticated with check (branch_uuid = my_branch());
create policy batches_update on batches
  for update to authenticated
  using (branch_uuid = my_branch()) with check (branch_uuid = my_branch());

create policy sales_read on sales
  for select to authenticated
  using (branch_uuid = my_branch() or my_role() = 'admin');
create policy sales_insert on sales
  for insert to authenticated
  with check (branch_uuid = my_branch() and user_uuid = auth.uid());

create policy sale_items_read on sale_items
  for select to authenticated
  using (branch_uuid = my_branch() or my_role() = 'admin');
create policy sale_items_insert on sale_items
  for insert to authenticated with check (branch_uuid = my_branch());

create policy expiry_alerts_read on expiry_alerts
  for select to authenticated
  using (branch_uuid = my_branch() or my_role() = 'admin');
create policy expiry_alerts_ack on expiry_alerts
  for update to authenticated
  using (branch_uuid = my_branch()) with check (branch_uuid = my_branch());

-- Kardex: APPEND-ONLY. No UPDATE/DELETE policies exist on purpose:
-- with RLS enabled, operations without a policy are denied.
create policy movements_read on inventory_movements
  for select to authenticated
  using (branch_uuid = my_branch() or my_role() = 'admin');
create policy movements_insert on inventory_movements
  for insert to authenticated
  with check (branch_uuid = my_branch() and user_uuid = auth.uid());

-- INDEXES ------------------------------------------------------

create index idx_movements_branch_created on inventory_movements (branch_uuid, created_at);
create index idx_movements_batch on inventory_movements (batch_uuid);
create index idx_batches_branch_expiry on batches (branch_uuid, expiry_date);
create index idx_batches_product on batches (product_uuid);
create index idx_sales_branch_started on sales (branch_uuid, started_at);
create index idx_sale_items_sale on sale_items (sale_uuid);
create index idx_alerts_branch_ack on expiry_alerts (branch_uuid, acknowledged);

-- UPDATED_AT TRIGGER -------------------------------------------

create function touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger trg_branches_touch before update on branches
  for each row execute function touch_updated_at();
create trigger trg_profiles_touch before update on profiles
  for each row execute function touch_updated_at();
create trigger trg_products_touch before update on products
  for each row execute function touch_updated_at();
create trigger trg_batches_touch before update on batches
  for each row execute function touch_updated_at();
create trigger trg_alerts_touch before update on expiry_alerts
  for each row execute function touch_updated_at();
