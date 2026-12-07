-- INVENTED DATA, for development only. NEVER run it in the database the thesis results come
-- from. It also assumes an old state of the database (see "Known DB state" below) and predates
-- the migrations after 013, so it may fail on a current one.
--
-- Thesis dataset seed for Ranti (pharmacy ERP).
--
-- Purpose: fill the (currently empty) products/batches/movements/sales/audits
-- tables with realistic, internally-coherent data so the three thesis
-- indicator views (current_stock / weekly_expired_products /
-- avg_sale_registration_time) and the Auditoría history return real values
-- instead of zeros.
--
-- Anchor: all expiry/date math below is relative to current_date /
-- now() at execution time (NOT a hardcoded "today") so this script stays
-- correct whenever it is actually run.
--
-- Known DB state assumed (verified before writing this script):
--   branches: 'Sede Centro' = f27c6167-85c0-41f1-8b37-328bd3ea49c4
--             'Sede Mercado' = ab4e6789-6c0e-4208-8a51-f30977e98025
--   profiles: only one row, admin, uuid 87223003-9b1d-4b6f-8fa4-bddb19d78d16
--   categories: 2 pre-existing user rows (left untouched below)
--   products/batches/inventory_movements/sales/sale_items/inventory_audits: empty
--
-- Idempotency: categories/products/batches use fixed UUIDs + ON CONFLICT
-- guards (products.code is unique; batches has a unique
-- (product_uuid,branch_uuid,batch_number)). The sales/movements phase is
-- randomized and NOT idempotent by design (append-only kardex) — do not
-- re-run this file blindly once sales have been generated.

begin;

-- 1) CATEGORIES --------------------------------------------------
-- Pre-existing user rows ('Analgésicosss', 'Categorai') are left untouched;
-- these are NEW, separate rows with fixed uuids.

insert into categories (uuid, name, description) values
  ('c1a00000-0000-0000-0000-000000000001', 'Analgésicos',              'Medicamentos para el alivio del dolor y la fiebre'),
  ('c1a00000-0000-0000-0000-000000000002', 'Antibióticos',             'Medicamentos para el tratamiento de infecciones bacterianas'),
  ('c1a00000-0000-0000-0000-000000000003', 'Antialérgicos',            'Medicamentos para el control de reacciones alérgicas'),
  ('c1a00000-0000-0000-0000-000000000004', 'Vitaminas y suplementos',  'Complementos vitamínicos y nutricionales'),
  ('c1a00000-0000-0000-0000-000000000005', 'Cuidado personal',         'Productos de higiene y cuidado personal'),
  ('c1a00000-0000-0000-0000-000000000006', 'Rehidratación',            'Sales y soluciones de rehidratación oral'),
  ('c1a00000-0000-0000-0000-000000000007', 'Gastrointestinales',       'Medicamentos para trastornos del sistema digestivo')
on conflict (uuid) do nothing;

-- 2) PRODUCTS ------------------------------------------------------
-- 13 products (~12), unique codes, Peruvian pharmacy catalog, PEN prices.
-- MED-012 / MED-013 are seeded as 'inactive' to exercise that filter.

insert into products (uuid, code, name, unit_price, category_uuid, status) values
  ('a1a00000-0000-0000-0000-000000000001', 'MED-001', 'Paracetamol 500mg',           8.50,  'c1a00000-0000-0000-0000-000000000001', 'active'),
  ('a1a00000-0000-0000-0000-000000000002', 'MED-002', 'Ibuprofeno 400mg',            12.00, 'c1a00000-0000-0000-0000-000000000001', 'active'),
  ('a1a00000-0000-0000-0000-000000000003', 'MED-003', 'Amoxicilina 500mg',           15.50, 'c1a00000-0000-0000-0000-000000000002', 'active'),
  ('a1a00000-0000-0000-0000-000000000004', 'MED-004', 'Azitromicina 500mg',          18.00, 'c1a00000-0000-0000-0000-000000000002', 'active'),
  ('a1a00000-0000-0000-0000-000000000005', 'MED-005', 'Loratadina 10mg',             9.00,  'c1a00000-0000-0000-0000-000000000003', 'active'),
  ('a1a00000-0000-0000-0000-000000000006', 'MED-006', 'Cetirizina 10mg',             10.50, 'c1a00000-0000-0000-0000-000000000003', 'active'),
  ('a1a00000-0000-0000-0000-000000000007', 'MED-007', 'Complejo B',                  22.00, 'c1a00000-0000-0000-0000-000000000004', 'active'),
  ('a1a00000-0000-0000-0000-000000000008', 'MED-008', 'Vitamina C 500mg',            14.50, 'c1a00000-0000-0000-0000-000000000004', 'active'),
  ('a1a00000-0000-0000-0000-000000000009', 'MED-009', 'Alcohol Medicinal 70°',       6.00,  'c1a00000-0000-0000-0000-000000000005', 'active'),
  ('a1a00000-0000-0000-0000-000000000010', 'MED-010', 'Suero de Rehidratación Oral', 3.50,  'c1a00000-0000-0000-0000-000000000006', 'active'),
  ('a1a00000-0000-0000-0000-000000000011', 'MED-011', 'Omeprazol 20mg',              11.00, 'c1a00000-0000-0000-0000-000000000007', 'active'),
  ('a1a00000-0000-0000-0000-000000000012', 'MED-012', 'Loperamida 2mg',              7.50,  'c1a00000-0000-0000-0000-000000000007', 'inactive'),
  ('a1a00000-0000-0000-0000-000000000013', 'MED-013', 'Ranitidina 150mg',            6.50,  'c1a00000-0000-0000-0000-000000000007', 'inactive')
on conflict (code) do nothing;

-- 3) BATCHES ---------------------------------------------------------
-- 22 batches across both branches. expiry_date is expressed relative to
-- current_date so the semáforo bucket each batch lands in stays correct
-- regardless of when this script actually runs:
--   3  already expired (different weeks)   -> OE.2 has multiple bars
--   4  <= 30 days   (danger)
--   4  31-60 days   (warning)
--   4  61-90 days   (success)
--   7  > 90 days    (no alert)
-- unit_cost is kept below unit_price so current_stock.value / margin makes sense.

-- warehouse_uuid became NOT NULL in 013_catalog_model.sql. Rather than repeat a
-- warehouse id on all 22 rows, the values below keep their original shape and
-- the SELECT derives it with the SAME deterministic formula 013 used for its
-- backfill, so seeded batches land in each branch's 'Principal' warehouse.
insert into batches (uuid, product_uuid, branch_uuid, warehouse_uuid, batch_number, expiry_date, unit_cost)
select v.uuid::uuid, v.product_uuid::uuid, v.branch_uuid::uuid,
       md5('warehouse:' || v.branch_uuid)::uuid,
       v.batch_number, v.expiry_date, v.unit_cost
from (values
  -- expired (3, spread across different weeks)
  ('b0a00000-0000-0000-0000-000000000001', 'a1a00000-0000-0000-0000-000000000001', 'f27c6167-85c0-41f1-8b37-328bd3ea49c4', 'L-25-101', current_date - 45, 5.50),
  ('b0a00000-0000-0000-0000-000000000002', 'a1a00000-0000-0000-0000-000000000003', 'ab4e6789-6c0e-4208-8a51-f30977e98025', 'L-25-102', current_date - 31, 10.00),
  ('b0a00000-0000-0000-0000-000000000003', 'a1a00000-0000-0000-0000-000000000009', 'f27c6167-85c0-41f1-8b37-328bd3ea49c4', 'L-25-103', current_date - 10, 3.80),
  -- <= 30 days (danger)
  ('b0a00000-0000-0000-0000-000000000004', 'a1a00000-0000-0000-0000-000000000002', 'f27c6167-85c0-41f1-8b37-328bd3ea49c4', 'L-26-201', current_date + 5,  7.80),
  ('b0a00000-0000-0000-0000-000000000005', 'a1a00000-0000-0000-0000-000000000005', 'ab4e6789-6c0e-4208-8a51-f30977e98025', 'L-26-202', current_date + 12, 5.80),
  ('b0a00000-0000-0000-0000-000000000006', 'a1a00000-0000-0000-0000-000000000010', 'f27c6167-85c0-41f1-8b37-328bd3ea49c4', 'L-26-203', current_date + 20, 2.00),
  ('b0a00000-0000-0000-0000-000000000007', 'a1a00000-0000-0000-0000-000000000006', 'ab4e6789-6c0e-4208-8a51-f30977e98025', 'L-26-204', current_date + 28, 6.80),
  -- 31-60 days (warning)
  ('b0a00000-0000-0000-0000-000000000008', 'a1a00000-0000-0000-0000-000000000001', 'ab4e6789-6c0e-4208-8a51-f30977e98025', 'L-26-301', current_date + 35, 5.50),
  ('b0a00000-0000-0000-0000-000000000009', 'a1a00000-0000-0000-0000-000000000004', 'f27c6167-85c0-41f1-8b37-328bd3ea49c4', 'L-26-302', current_date + 42, 12.50),
  ('b0a00000-0000-0000-0000-000000000010', 'a1a00000-0000-0000-0000-000000000007', 'ab4e6789-6c0e-4208-8a51-f30977e98025', 'L-26-303', current_date + 50, 15.00),
  ('b0a00000-0000-0000-0000-000000000011', 'a1a00000-0000-0000-0000-000000000011', 'f27c6167-85c0-41f1-8b37-328bd3ea49c4', 'L-26-304', current_date + 58, 7.20),
  -- 61-90 days (success)
  ('b0a00000-0000-0000-0000-000000000012', 'a1a00000-0000-0000-0000-000000000002', 'ab4e6789-6c0e-4208-8a51-f30977e98025', 'L-26-401', current_date + 65, 7.80),
  ('b0a00000-0000-0000-0000-000000000013', 'a1a00000-0000-0000-0000-000000000003', 'f27c6167-85c0-41f1-8b37-328bd3ea49c4', 'L-26-402', current_date + 75, 10.00),
  ('b0a00000-0000-0000-0000-000000000014', 'a1a00000-0000-0000-0000-000000000008', 'ab4e6789-6c0e-4208-8a51-f30977e98025', 'L-26-403', current_date + 82, 9.50),
  ('b0a00000-0000-0000-0000-000000000015', 'a1a00000-0000-0000-0000-000000000012', 'f27c6167-85c0-41f1-8b37-328bd3ea49c4', 'L-26-404', current_date + 89, 4.80),
  -- > 90 days (far future)
  ('b0a00000-0000-0000-0000-000000000016', 'a1a00000-0000-0000-0000-000000000001', 'f27c6167-85c0-41f1-8b37-328bd3ea49c4', 'L-26-501', current_date + 95,  5.50),
  ('b0a00000-0000-0000-0000-000000000017', 'a1a00000-0000-0000-0000-000000000002', 'f27c6167-85c0-41f1-8b37-328bd3ea49c4', 'L-26-502', current_date + 120, 7.80),
  ('b0a00000-0000-0000-0000-000000000018', 'a1a00000-0000-0000-0000-000000000003', 'ab4e6789-6c0e-4208-8a51-f30977e98025', 'L-26-503', current_date + 150, 10.00),
  ('b0a00000-0000-0000-0000-000000000019', 'a1a00000-0000-0000-0000-000000000005', 'f27c6167-85c0-41f1-8b37-328bd3ea49c4', 'L-26-504', current_date + 180, 5.80),
  ('b0a00000-0000-0000-0000-000000000020', 'a1a00000-0000-0000-0000-000000000007', 'f27c6167-85c0-41f1-8b37-328bd3ea49c4', 'L-26-505', current_date + 210, 15.00),
  ('b0a00000-0000-0000-0000-000000000021', 'a1a00000-0000-0000-0000-000000000009', 'ab4e6789-6c0e-4208-8a51-f30977e98025', 'L-26-506', current_date + 270, 3.80),
  ('b0a00000-0000-0000-0000-000000000022', 'a1a00000-0000-0000-0000-000000000013', 'ab4e6789-6c0e-4208-8a51-f30977e98025', 'L-26-507', current_date + 340, 4.20)
) as v(uuid, product_uuid, branch_uuid, batch_number, expiry_date, unit_cost)
on conflict (product_uuid, branch_uuid, batch_number) do nothing;

-- 4) PURCHASE ENTRY MOVEMENTS ------------------------------------------
-- One positive movement per batch, created well before the 8-week sales
-- window below (window starts at now() - 56 days), so every batch is
-- chronologically available before any sale that might consume it.

insert into inventory_movements (uuid, batch_uuid, branch_uuid, movement_type, quantity, user_uuid, created_at)
select gen_random_uuid(), v.batch_uuid, v.branch_uuid, 'purchase_entry', v.qty,
       '87223003-9b1d-4b6f-8fa4-bddb19d78d16', now() - interval '75 days'
from (values
  ('b0a00000-0000-0000-0000-000000000001'::uuid, 'f27c6167-85c0-41f1-8b37-328bd3ea49c4'::uuid, 40),
  ('b0a00000-0000-0000-0000-000000000002'::uuid, 'ab4e6789-6c0e-4208-8a51-f30977e98025'::uuid, 35),
  ('b0a00000-0000-0000-0000-000000000003'::uuid, 'f27c6167-85c0-41f1-8b37-328bd3ea49c4'::uuid, 30),
  ('b0a00000-0000-0000-0000-000000000004'::uuid, 'f27c6167-85c0-41f1-8b37-328bd3ea49c4'::uuid, 80),
  ('b0a00000-0000-0000-0000-000000000005'::uuid, 'ab4e6789-6c0e-4208-8a51-f30977e98025'::uuid, 60),
  ('b0a00000-0000-0000-0000-000000000006'::uuid, 'f27c6167-85c0-41f1-8b37-328bd3ea49c4'::uuid, 100),
  ('b0a00000-0000-0000-0000-000000000007'::uuid, 'ab4e6789-6c0e-4208-8a51-f30977e98025'::uuid, 70),
  ('b0a00000-0000-0000-0000-000000000008'::uuid, 'ab4e6789-6c0e-4208-8a51-f30977e98025'::uuid, 90),
  ('b0a00000-0000-0000-0000-000000000009'::uuid, 'f27c6167-85c0-41f1-8b37-328bd3ea49c4'::uuid, 45),
  ('b0a00000-0000-0000-0000-000000000010'::uuid, 'ab4e6789-6c0e-4208-8a51-f30977e98025'::uuid, 50),
  ('b0a00000-0000-0000-0000-000000000011'::uuid, 'f27c6167-85c0-41f1-8b37-328bd3ea49c4'::uuid, 65),
  ('b0a00000-0000-0000-0000-000000000012'::uuid, 'ab4e6789-6c0e-4208-8a51-f30977e98025'::uuid, 85),
  ('b0a00000-0000-0000-0000-000000000013'::uuid, 'f27c6167-85c0-41f1-8b37-328bd3ea49c4'::uuid, 55),
  ('b0a00000-0000-0000-0000-000000000014'::uuid, 'ab4e6789-6c0e-4208-8a51-f30977e98025'::uuid, 60),
  ('b0a00000-0000-0000-0000-000000000015'::uuid, 'f27c6167-85c0-41f1-8b37-328bd3ea49c4'::uuid, 25),
  ('b0a00000-0000-0000-0000-000000000016'::uuid, 'f27c6167-85c0-41f1-8b37-328bd3ea49c4'::uuid, 120),
  ('b0a00000-0000-0000-0000-000000000017'::uuid, 'f27c6167-85c0-41f1-8b37-328bd3ea49c4'::uuid, 100),
  ('b0a00000-0000-0000-0000-000000000018'::uuid, 'ab4e6789-6c0e-4208-8a51-f30977e98025'::uuid, 90),
  ('b0a00000-0000-0000-0000-000000000019'::uuid, 'f27c6167-85c0-41f1-8b37-328bd3ea49c4'::uuid, 70),
  ('b0a00000-0000-0000-0000-000000000020'::uuid, 'f27c6167-85c0-41f1-8b37-328bd3ea49c4'::uuid, 55),
  ('b0a00000-0000-0000-0000-000000000021'::uuid, 'ab4e6789-6c0e-4208-8a51-f30977e98025'::uuid, 130),
  ('b0a00000-0000-0000-0000-000000000022'::uuid, 'ab4e6789-6c0e-4208-8a51-f30977e98025'::uuid, 20)
) as v(batch_uuid, branch_uuid, qty);

-- 5) ADJUSTMENT / SHRINKAGE MOVEMENTS (admin-authored, Kardex variety) ----
-- Two expired batches get shrinkage write-offs; two active batches get
-- physical-count adjustments (one positive, one negative). All stay >= 0.

insert into inventory_movements (uuid, batch_uuid, branch_uuid, movement_type, quantity, user_uuid, created_at) values
  (gen_random_uuid(), 'b0a00000-0000-0000-0000-000000000002', 'ab4e6789-6c0e-4208-8a51-f30977e98025', 'shrinkage', -10, '87223003-9b1d-4b6f-8fa4-bddb19d78d16', now() - interval '25 days'),
  (gen_random_uuid(), 'b0a00000-0000-0000-0000-000000000003', 'f27c6167-85c0-41f1-8b37-328bd3ea49c4', 'shrinkage', -8,  '87223003-9b1d-4b6f-8fa4-bddb19d78d16', now() - interval '5 days'),
  (gen_random_uuid(), 'b0a00000-0000-0000-0000-000000000006', 'f27c6167-85c0-41f1-8b37-328bd3ea49c4', 'adjustment', 5,  '87223003-9b1d-4b6f-8fa4-bddb19d78d16', now() - interval '20 days'),
  (gen_random_uuid(), 'b0a00000-0000-0000-0000-000000000017', 'f27c6167-85c0-41f1-8b37-328bd3ea49c4', 'adjustment', -6, '87223003-9b1d-4b6f-8fa4-bddb19d78d16', now() - interval '15 days');

-- 6) SALES + SALE_ITEMS + SALE MOVEMENTS -------------------------------
-- Generated procedurally so no batch is ever oversold: a temp table tracks
-- remaining stock per (non-expired, active-product) batch and every random
-- pick is drawn only from batches with remaining > 0 for the sale's branch.
-- Expired batches (1-3) and inactive-product batches (15, 22) are excluded
-- from the sales pool on purpose (selling already-expired or discontinued
-- stock would be incoherent).
--
-- Duration trend: week 7 (oldest, ~8 weeks ago) averages ~150s per sale,
-- week 0 (current week) averages ~50s -- a visible pretest/postest-style
-- improvement, with natural jitter so it isn't a perfectly straight line.

create temp table batch_stock (
  batch_uuid uuid primary key,
  branch_uuid uuid not null,
  unit_price numeric not null,
  remaining int not null
) on commit drop;

insert into batch_stock (batch_uuid, branch_uuid, unit_price, remaining)
select b.uuid, b.branch_uuid, p.unit_price, coalesce(sum(m.quantity), 0)
from batches b
join products p on p.uuid = b.product_uuid
left join inventory_movements m on m.batch_uuid = b.uuid
where b.uuid not in (
  'b0a00000-0000-0000-0000-000000000001', 'b0a00000-0000-0000-0000-000000000002', 'b0a00000-0000-0000-0000-000000000003',
  'b0a00000-0000-0000-0000-000000000015', 'b0a00000-0000-0000-0000-000000000022'
)
group by b.uuid, b.branch_uuid, p.unit_price;

create temp table tmp_sales (
  sale_uuid uuid primary key,
  branch_uuid uuid not null,
  started_at timestamptz not null,
  finished_at timestamptz not null
) on commit drop;

create temp table tmp_sale_items (
  item_uuid uuid primary key,
  sale_uuid uuid not null,
  batch_uuid uuid not null,
  branch_uuid uuid not null,
  quantity int not null,
  unit_price numeric not null
) on commit drop;

do $$
declare
  admin_uuid  uuid := '87223003-9b1d-4b6f-8fa4-bddb19d78d16';
  centro      uuid := 'f27c6167-85c0-41f1-8b37-328bd3ea49c4';
  mercado     uuid := 'ab4e6789-6c0e-4208-8a51-f30977e98025';
  wk          int;
  n_sales     int;
  s           int;
  branch      uuid;
  n_items     int;
  i           int;
  chosen      record;
  items_inserted int;
  sale_uuid   uuid;
  item_uuid   uuid;
  week_start  timestamptz;
  duration_base numeric;
  duration_secs numeric;
  started     timestamptz;
  finished    timestamptz;
begin
  for wk in reverse 7..0 loop
    n_sales := 4 + floor(random() * 3)::int; -- 4-6 sales/week -> ~35-45 over 8 weeks
    duration_base := 50 + wk * 14.0;         -- wk7 ~148s (oldest) -> wk0 ~50s (newest)
    week_start := date_trunc('week', now() - (wk * interval '7 days'));

    for s in 1..n_sales loop
      branch := case when random() < 0.5 then centro else mercado end;

      duration_secs := greatest(25, least(180, duration_base + (random() * 50 - 25)));

      started := week_start
                 + (floor(random() * 7))::int * interval '1 day'
                 + (8 + floor(random() * 10))::int * interval '1 hour'
                 + (floor(random() * 60))::int * interval '1 minute';
      -- never allow a sale in the future, regardless of week/day picked
      started := least(started, now() - (duration_secs + 30) * interval '1 second');
      finished := started + duration_secs * interval '1 second';

      sale_uuid := gen_random_uuid();
      n_items := 1 + floor(random() * 4)::int; -- 1-4 items
      items_inserted := 0;

      for i in 1..n_items loop
        select bs.batch_uuid, bs.unit_price, bs.remaining
          into chosen
          from batch_stock bs
          where bs.branch_uuid = branch and bs.remaining > 0
          order by random()
          limit 1;

        if not found then
          continue;
        end if;

        item_uuid := gen_random_uuid();
        declare
          pick_qty int := least(chosen.remaining, 1 + floor(random() * 5)::int);
        begin
          insert into tmp_sale_items (item_uuid, sale_uuid, batch_uuid, branch_uuid, quantity, unit_price)
          values (item_uuid, sale_uuid, chosen.batch_uuid, branch, pick_qty, chosen.unit_price);

          update batch_stock set remaining = remaining - pick_qty where batch_uuid = chosen.batch_uuid;
          items_inserted := items_inserted + 1;
        end;
      end loop;

      -- only materialize the sale header if at least one item was placed
      -- (tmp_sale_items rows for a skipped sale simply don't exist, so
      -- there is nothing to clean up when items_inserted = 0)
      if items_inserted > 0 then
        insert into tmp_sales (sale_uuid, branch_uuid, started_at, finished_at)
        values (sale_uuid, branch, started, finished);
      end if;
    end loop;
  end loop;
end $$;

-- materialize sales (total_amount = sum of its items)
insert into sales (uuid, branch_uuid, user_uuid, started_at, finished_at, total_amount)
select ts.sale_uuid, ts.branch_uuid, '87223003-9b1d-4b6f-8fa4-bddb19d78d16', ts.started_at, ts.finished_at,
       round(coalesce((select sum(tsi.quantity * tsi.unit_price) from tmp_sale_items tsi where tsi.sale_uuid = ts.sale_uuid), 0)::numeric, 2)
from tmp_sales ts;

-- materialize sale_items. line_total became NOT NULL in 012_money_precision.sql:
-- it is the money actually charged (2dp), computed the same way sales.total_amount
-- is above, so sum(line_total) per sale equals total_amount exactly.
insert into sale_items (uuid, sale_uuid, batch_uuid, branch_uuid, quantity, unit_price, line_total)
select item_uuid, sale_uuid, batch_uuid, branch_uuid, quantity, unit_price,
       round((quantity * unit_price)::numeric, 2)
from tmp_sale_items;

-- materialize the negative "sale" movements (one per sale_item)
insert into inventory_movements (uuid, batch_uuid, branch_uuid, movement_type, quantity, user_uuid, reference_uuid, created_at)
select gen_random_uuid(), tsi.batch_uuid, tsi.branch_uuid, 'sale', -tsi.quantity,
       '87223003-9b1d-4b6f-8fa4-bddb19d78d16', tsi.item_uuid, ts.finished_at
from tmp_sale_items tsi
join tmp_sales ts on ts.sale_uuid = tsi.sale_uuid;

-- 7) INVENTORY AUDITS (2 snapshots, Sede Centro) -----------------------

insert into inventory_audits (uuid, branch_uuid, user_uuid, counted_batches, line_accuracy, quantity_accuracy, differences, created_at) values
  ('d0a00000-0000-0000-0000-000000000001', 'f27c6167-85c0-41f1-8b37-328bd3ea49c4', '87223003-9b1d-4b6f-8fa4-bddb19d78d16', 10, 82.00, 96.00, 4, now() - interval '35 days'),
  ('d0a00000-0000-0000-0000-000000000002', 'f27c6167-85c0-41f1-8b37-328bd3ea49c4', '87223003-9b1d-4b6f-8fa4-bddb19d78d16', 12, 91.00, 98.50, 2, now() - interval '7 days')
on conflict (uuid) do nothing;

-- 8) EXPIRY ALERTS -------------------------------------------------------

select generate_expiry_alerts();

commit;
