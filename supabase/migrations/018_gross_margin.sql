-- Gross margin: cost snapshot on every sale line, cost on every purchase entry,
-- and the admin views the dashboard reads.
--
-- Run in the SQL Editor after 017, BEFORE using a client that writes these
-- columns (an unknown column is a permanent upload error: the sale would be
-- discarded). Then redeploy powersync/sync-config.yaml. Safe to re-run.

-- SALE_ITEMS.UNIT_COST --------------------------------------------------------

-- What one SOLD unit cost at the moment of the sale. A snapshot, not a join to
-- the batch: a later purchase into the same batch changes the batch's cost, and
-- must not rewrite the profit of sales that already happened.
--
-- Nullable on purpose (the sequence 012 used for line_total): a device still
-- running the previous client omits it. SET NOT NULL belongs in a later
-- migration, once every device has the new version.
alter table sale_items add column if not exists unit_cost numeric(18,8);
alter table sale_items drop constraint if exists sale_items_unit_cost_check;
alter table sale_items add constraint sale_items_unit_cost_check check (unit_cost >= 0);

-- INVENTORY_MOVEMENTS.UNIT_COST -----------------------------------------------

-- What each purchase entry paid per unit. Restocking an existing batch used to
-- record no cost at all. It lives on the movement, not as an UPDATE of
-- batches.unit_cost, because the kardex is append-only and because 015 made
-- updating a batch admin-only while sellers do receive goods.
alter table inventory_movements add column if not exists unit_cost numeric(18,8);
alter table inventory_movements drop constraint if exists inventory_movements_unit_cost_check;
alter table inventory_movements add constraint inventory_movements_unit_cost_check
  check (unit_cost is null or (unit_cost >= 0 and movement_type = 'purchase_entry'));

-- BACKFILL --------------------------------------------------------------------

-- Exact, not an estimate: no client path ever updated batches.unit_cost, so the
-- batch still holds the cost every existing row was bought and sold at.
update inventory_movements m
set unit_cost = b.unit_cost
from batches b
where b.uuid = m.batch_uuid and m.movement_type = 'purchase_entry' and m.unit_cost is null;

update sale_items si
set unit_cost = b.unit_cost
from batches b
where b.uuid = si.batch_uuid and si.unit_cost is null;

-- BATCH COST ------------------------------------------------------------------

-- Quantity-weighted average of everything purchased into the batch. The client
-- computes the same expression when it sells (features/sales/repository.ts):
-- change both or neither.
--
-- KNOWN LIMIT: it averages all purchases of the batch, not only the units still
-- on hand. It differs from a moving average only when one batch is restocked at
-- a different cost after part of it was sold.
create or replace view batch_unit_costs with (security_invoker = true) as
select
  b.uuid as batch_uuid,
  b.branch_uuid,
  coalesce(
    sum(m.quantity * coalesce(m.unit_cost, b.unit_cost)) / nullif(sum(m.quantity), 0),
    b.unit_cost
  )::numeric(18,8) as unit_cost
from batches b
left join inventory_movements m on m.batch_uuid = b.uuid and m.movement_type = 'purchase_entry'
group by b.uuid, b.branch_uuid, b.unit_cost;

-- Same columns as 012. unit_cost is now the batch average, and value is rounded
-- to money so that adding it up never accumulates 8-decimal residue.
-- security_invoker is repeated because CREATE OR REPLACE VIEW resets options.
create or replace view current_stock with (security_invoker = true) as
select
  b.branch_uuid, b.product_uuid, b.uuid as batch_uuid,
  b.batch_number, b.expiry_date,
  coalesce(sum(m.quantity), 0) as stock,
  c.unit_cost,
  round(coalesce(sum(m.quantity), 0) * c.unit_cost, 2) as value
from batches b
join batch_unit_costs c on c.batch_uuid = b.uuid
left join inventory_movements m on m.batch_uuid = b.uuid
where b.deleted_at is null
group by b.branch_uuid, b.product_uuid, b.uuid, b.batch_number, b.expiry_date, c.unit_cost;

-- MARGIN AND LOSSES (ADMIN ONLY) ------------------------------------------------

-- Realized margin: what was sold, against what those units cost. `my_role()`
-- makes both views empty for a seller; security_invoker keeps RLS on top.
-- Weeks are Lima calendar weeks: a Sunday-night sale belongs to that Sunday.
--
-- uncosted_revenue is exposed separately so the percentage is computed over the
-- same lines as the cost. Mixing both would overstate the margin.
create or replace view weekly_gross_margin with (security_invoker = true) as
select
  s.branch_uuid,
  date_trunc('week', s.started_at at time zone 'America/Lima')::date as week_start,
  sum(si.line_total) as revenue,
  coalesce(sum(si.line_total) filter (where si.unit_cost is null), 0) as uncosted_revenue,
  round(coalesce(sum(si.quantity * si.unit_cost), 0), 2) as cost
from sales s
join sale_items si on si.sale_uuid = s.uuid
where my_role() = 'admin'
group by 1, 2;

-- Shrinkage at cost. Reported next to the margin, never subtracted from it.
create or replace view weekly_shrinkage_cost with (security_invoker = true) as
select
  m.branch_uuid,
  date_trunc('week', m.created_at at time zone 'America/Lima')::date as week_start,
  round(sum(-m.quantity * c.unit_cost), 2) as shrinkage_cost
from inventory_movements m
join batch_unit_costs c on c.batch_uuid = m.batch_uuid
where m.movement_type = 'shrinkage' and my_role() = 'admin'
group by 1, 2;

revoke all on current_stock, batch_unit_costs, weekly_gross_margin, weekly_shrinkage_cost from anon;
