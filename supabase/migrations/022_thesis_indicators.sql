-- Thesis indicators: what OE.1, OE.2 and OE.3 count, corrected before the pretest.
--
-- Run in the SQL Editor after 021, BEFORE using a client that saves audits with
-- eligible_batches. Then redeploy powersync/sync-config.yaml. Safe to re-run.
--
-- These definitions must stay fixed between the pretest and the postest.

-- OE.1: COVERAGE OF A PHYSICAL COUNT ----------------------------------------------

-- An audit only measures the batches somebody actually counted (the client used to
-- assume every untouched batch was exact). That makes coverage part of the result:
-- 100% accuracy over 3 of 100 batches is not 100% accuracy of the inventory.
-- NULL on audits saved before this migration, whose coverage is unknown.
alter table inventory_audits add column if not exists eligible_batches integer;
alter table inventory_audits drop constraint if exists inventory_audits_eligible_check;
alter table inventory_audits add constraint inventory_audits_eligible_check
  check (eligible_batches >= counted_batches);

-- OE.2: EXPIRED PRODUCTS PER WEEK ---------------------------------------------------

-- 001 counted every batch past its date, including the ones sold out long before.
-- A batch expired only if there was stock left at the END of its expiry date.
--
-- It is the stock at that moment, not today's: writing the batch off as shrinkage a
-- week later brings the current stock to zero, and must not erase the expiry.
--
-- Weeks without expiries are returned as zeros, from the branch's first movement to
-- the current week. Leaving them out would average only the bad weeks.
--
-- The first three columns keep 001's names and order. security_invoker is repeated
-- because CREATE OR REPLACE VIEW resets options (016).
create or replace view weekly_expired_products with (security_invoker = true) as
with expired as (
  select b.branch_uuid, b.product_uuid, b.uuid as batch_uuid,
         date_trunc('week', b.expiry_date)::date as week_start,
         sum(m.quantity) as units
  from batches b
  join inventory_movements m
    on m.batch_uuid = b.uuid
   and (m.created_at at time zone 'America/Lima')::date <= b.expiry_date
  where b.deleted_at is null
    and b.expiry_date < (now() at time zone 'America/Lima')::date
  group by b.branch_uuid, b.product_uuid, b.uuid, b.expiry_date
  having sum(m.quantity) > 0
),
weeks as (
  select branch_uuid,
         generate_series(
           date_trunc('week', min(created_at at time zone 'America/Lima')),
           date_trunc('week', now() at time zone 'America/Lima'),
           interval '1 week'
         )::date as week_start
  from inventory_movements
  group by branch_uuid
)
select w.branch_uuid,
       w.week_start,
       count(e.batch_uuid) as expired_batches,
       count(distinct e.product_uuid) as expired_products,
       coalesce(sum(e.units), 0)::bigint as expired_units
from weeks w
left join expired e on e.branch_uuid = w.branch_uuid and e.week_start = w.week_start
group by w.branch_uuid, w.week_start;

-- OE.3: SALE REGISTRATION TIME PER WEEK -----------------------------------------------

-- Same average as 001. Only the week changes: Lima's calendar, so a Sunday-night sale
-- belongs to that Sunday and not to the next week (UTC is five hours ahead). Matches
-- weekly_gross_margin (018) and weekly_payments (019).
create or replace view avg_sale_registration_time with (security_invoker = true) as
select branch_uuid,
       date_trunc('week', started_at at time zone 'America/Lima')::date as week_start,
       avg(extract(epoch from (finished_at - started_at))) as avg_seconds,
       count(*) as sales_count
from sales
group by branch_uuid, date_trunc('week', started_at at time zone 'America/Lima');

revoke all on weekly_expired_products, avg_sale_registration_time from anon;
