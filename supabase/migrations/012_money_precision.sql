-- Money vs. rate precision split (SUNAT VUV/PUV distinction) + sale_items.line_total.
--
-- ADDITIVE migration. Run manually in the Supabase SQL Editor after
-- 011_product_purchase_unit.sql. Written idempotent-friendly (if not exists
-- guard, re-runnable ALTER COLUMN TYPE / SET NOT NULL) since there is no
-- migration runner here.
--
-- SUNAT's e-invoicing spec distinguishes "Valor Unitario de Venta" (computed
-- unit rate, up to 8 decimals) from "Precio Unitario de Venta" (money the
-- customer is actually charged, 2 decimals). Storing sale_items.unit_price as
-- numeric(10,2) truncates the rate: reconstructing quantity * unit_price then
-- drifts from sales.total_amount whenever the true per-unit rate isn't a
-- clean multiple of 0.01. The fix: money paid is stored and authoritative
-- (sale_items.line_total, sales.total_amount — both numeric(10,2), summed
-- directly); the unit rate is only ever derived, never accumulated, so it can
-- widen to numeric(18,8) without touching what the customer pays.
--
-- Number 013 is reserved for the upcoming packaging migration — do not use it
-- here.

-- RATE WIDENING ---------------------------------------------------
--
-- Widens numeric(10,2) -> numeric(18,8): a strict widening of the same base
-- type, existing values are preserved exactly, no USING clause required.
-- Re-running this against an already-widened column is a harmless no-op
-- reparse. Per PostgreSQL docs, ALTER COLUMN ... TYPE automatically
-- reparses and keeps simple table constraints (including inline CHECK) and
-- NOT NULL on the column — none of these are separately named constraints
-- in 001_initial_schema.sql, and none needs to be re-added here.
--
-- batches.unit_cost is read by the current_stock view (005). Postgres
-- refuses ALTER COLUMN ... TYPE on a column a view depends on, so the view
-- must be dropped and recreated around the widening (drop/recreate, not
-- CASCADE, so any unexpected dependents fail loudly instead of vanishing).

drop view if exists current_stock;

alter table products    alter column unit_price type numeric(18,8);
alter table batches     alter column unit_cost  type numeric(18,8);
alter table sale_items  alter column unit_price type numeric(18,8);

-- Recreated verbatim from 005_current_stock_value.sql — only unit_cost's
-- underlying type changed, the view's shape is untouched.
create or replace view current_stock as
select
  b.branch_uuid, b.product_uuid, b.uuid as batch_uuid,
  b.batch_number, b.expiry_date,
  coalesce(sum(m.quantity), 0) as stock,
  b.unit_cost,
  coalesce(sum(m.quantity), 0) * b.unit_cost as value
from batches b
left join inventory_movements m on m.batch_uuid = b.uuid
where b.deleted_at is null
group by b.branch_uuid, b.product_uuid, b.uuid, b.batch_number, b.expiry_date, b.unit_cost;

-- sales.total_amount stays numeric(10,2) — it is money paid, not a rate.

-- SALE_ITEMS.LINE_TOTAL ---------------------------------------------------
--
-- The authoritative amount paid for a sale_items line. Added nullable,
-- backfilled, verified against sales.total_amount, then locked to NOT NULL —
-- an UPDATE ... WHERE line_total IS NULL keeps the backfill re-runnable.

alter table sale_items add column if not exists line_total numeric(10,2);

update sale_items
set line_total = round(quantity * unit_price, 2)
where line_total is null;

-- Mandatory verification gate: abort the migration rather than silently
-- accepting a pre-existing data defect. Today's data is all 2-decimal, so
-- this is expected to pass; a failure here means sale_items.unit_price and
-- sales.total_amount already disagree for some sale and that needs the
-- owner's attention, not a silent warning.
do $$
declare
  mismatched_count integer;
begin
  select count(*) into mismatched_count
  from (
    select si.sale_uuid
    from sale_items si
    join sales s on s.uuid = si.sale_uuid
    group by si.sale_uuid, s.total_amount
    having sum(si.line_total) <> s.total_amount
  ) mismatches;

  if mismatched_count > 0 then
    raise exception 'line_total backfill mismatch: % sale(s) have sum(sale_items.line_total) <> sales.total_amount',
      mismatched_count;
  end if;
end $$;

alter table sale_items alter column line_total set not null;
