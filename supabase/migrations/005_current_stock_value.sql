-- Adds unit_cost/value to the current_stock view for the dashboard's
-- "Stock actual" Valorizado column/chart.
--
-- ADDITIVE, non-breaking migration. Run manually in the Supabase SQL Editor
-- after 004 (whatever the latest applied migration is) — there is no
-- migration runner here. `create or replace view` keeps every existing
-- column (branch_uuid, product_uuid, batch_uuid, batch_number, expiry_date,
-- stock) untouched; it only appends two new ones.
--
-- Rationale: see docs/DESIGN_NOTES.md, "current_stock value (005)".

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
