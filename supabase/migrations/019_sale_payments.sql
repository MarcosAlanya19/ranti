-- Payment methods: a system catalog plus 1..N payments per sale.
--
-- Run in the SQL Editor after 018, BEFORE using a client that writes payments.
-- Then redeploy powersync/sync-config.yaml. Safe to re-run.

-- PAYMENT_METHODS ---------------------------------------------------------------

-- System-level, like roles and packaging_types: the same rows for every tenant.
-- No write policy on purpose: with RLS enabled, what has no policy is denied, so
-- the catalog only changes through a migration.
create table if not exists payment_methods (
  code         text primary key,
  display_name text not null,
  -- NULL until checked against SUNAT's official catalog. Do not fill from memory.
  sunat_code   text,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

insert into payment_methods (code, display_name, sort_order) values
  ('efectivo',      'Efectivo',      1),
  ('yape',          'Yape',          2),
  ('plin',          'Plin',          3),
  ('tarjeta',       'Tarjeta',       4),
  ('transferencia', 'Transferencia', 5)
on conflict (code) do nothing;

alter table payment_methods enable row level security;

drop policy if exists payment_methods_read on payment_methods;
create policy payment_methods_read on payment_methods
  for select to authenticated using (true);

drop trigger if exists trg_payment_methods_touch on payment_methods;
create trigger trg_payment_methods_touch before update on payment_methods
  for each row execute function touch_updated_at();

-- SALE_PAYMENTS -------------------------------------------------------------------

-- Parent key for the composite FK below.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'sales_uuid_branch_key') then
    alter table sales add constraint sales_uuid_branch_key unique (uuid, branch_uuid);
  end if;
end $$;

-- A child table and not a column on sales: one sale can be paid with several
-- methods. `amount` is the money applied to the sale, not the money handed over:
-- change and cash counts are out of scope.
--
-- There is deliberately no unique (sale_uuid, payment_method). The upload
-- connector treats 23505 as "already applied", so a real duplicate would stay on
-- the device and never reach this table. The client merges instead.
create table if not exists sale_payments (
  uuid           uuid primary key,  -- client-generated
  sale_uuid      uuid not null,
  branch_uuid    uuid not null,
  payment_method text not null references payment_methods (code),
  amount         numeric(10,2) not null check (amount > 0),
  created_at     timestamptz not null default now(),
  -- Composite: a payment cannot claim a branch its sale does not belong to.
  constraint sale_payments_sale_branch_fkey
    foreign key (sale_uuid, branch_uuid) references sales (uuid, branch_uuid) on delete cascade
);

create index if not exists idx_sale_payments_sale   on sale_payments (sale_uuid);
create index if not exists idx_sale_payments_branch on sale_payments (branch_uuid);

alter table sale_payments enable row level security;

drop policy if exists sale_payments_read on sale_payments;
create policy sale_payments_read on sale_payments
  for select to authenticated
  using (
    branch_uuid in (select my_branches())
    or (my_role() = 'admin' and branch_uuid in (select my_org_branches()))
  );

-- Append-only (no update/delete policy), and only on the caller's own sales.
drop policy if exists sale_payments_insert on sale_payments;
create policy sale_payments_insert on sale_payments
  for insert to authenticated
  with check (
    branch_uuid in (select my_branches())
    and exists (select 1 from sales s where s.uuid = sale_uuid and s.user_uuid = auth.uid())
  );

-- ADMIN VIEWS -----------------------------------------------------------------------

-- Lima calendar weeks, like weekly_gross_margin (018).
create or replace view weekly_payments with (security_invoker = true) as
select
  s.branch_uuid,
  date_trunc('week', s.started_at at time zone 'America/Lima')::date as week_start,
  sp.payment_method,
  sum(sp.amount) as amount,
  count(distinct s.uuid) as sales_count
from sale_payments sp
join sales s on s.uuid = sp.sale_uuid
where my_role() = 'admin'
group by 1, 2, 3;

-- "The payments add up to the total" spans several rows, so no declarative
-- constraint can enforce it. The client guarantees it by construction and this
-- view proves it: it must be empty. Sales older than the first sale with a
-- payment are left out, because payments did not exist yet.
create or replace view unreconciled_sales with (security_invoker = true) as
select s.uuid as sale_uuid, s.branch_uuid, s.started_at, s.total_amount,
       coalesce(p.paid, 0) as paid_amount
from sales s
left join (
  select sale_uuid, sum(amount) as paid from sale_payments group by sale_uuid
) p on p.sale_uuid = s.uuid
where my_role() = 'admin'
  and s.total_amount <> coalesce(p.paid, 0)
  and s.started_at >= (
    select min(f.started_at) from sales f where exists (select 1 from sale_payments fp where fp.sale_uuid = f.uuid)
  );

revoke all on payment_methods, sale_payments, weekly_payments, unreconciled_sales from anon;

-- POWERSYNC PUBLICATION ---------------------------------------------------------------

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'powersync' and tablename = 'payment_methods') then
    alter publication powersync add table payment_methods;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'powersync' and tablename = 'sale_payments') then
    alter publication powersync add table sale_payments;
  end if;
end $$;
