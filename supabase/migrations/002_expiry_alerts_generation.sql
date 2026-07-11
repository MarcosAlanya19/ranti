-- Server-side generation of expiry_alerts (OE.2 indicator, PROJECT_SPEC.md
-- section 9 item 7). Run in the Supabase SQL Editor after 001_initial_schema.sql.
--
-- ADDITIVE SCHEMA CHANGE — flagged prominently per instructions: 001's
-- `expiry_alerts` table has no unique constraint on `batch_uuid`, which the
-- upsert below needs as its conflict target. This migration adds
-- `expiry_alerts_batch_uuid_key` (a unique index) to make that upsert sound.
-- This does not alter or reverse any closed decision from PROJECT_SPEC.md
-- section 2/4 — it only tightens a constraint the original schema omitted.

create unique index if not exists expiry_alerts_batch_uuid_key on expiry_alerts (batch_uuid);

-- Upserts one expiry_alerts row per batch that is not soft-deleted, expires
-- within 90 days (or already expired), and has positive CURRENT stock —
-- current_stock is never a stored column, it's derived from
-- inventory_movements (PROJECT_SPEC.md section 2, principle 1), exactly like
-- the `current_stock` view in 001. acknowledged is intentionally left alone
-- on update: a re-run must not un-acknowledge an alert the user already saw.
create function generate_expiry_alerts() returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into expiry_alerts (batch_uuid, branch_uuid, days_remaining)
  select
    b.uuid,
    b.branch_uuid,
    (b.expiry_date - current_date) as days_remaining
  from batches b
  where b.deleted_at is null
    and b.expiry_date <= current_date + 90
    and coalesce((
      select sum(m.quantity) from inventory_movements m where m.batch_uuid = b.uuid
    ), 0) > 0
  on conflict (batch_uuid) do update
    set days_remaining = excluded.days_remaining;
  -- acknowledged is NOT reset above on purpose (see header comment). updated_at
  -- is bumped by the existing trg_alerts_touch trigger (001).
end;
$$;

-- Daily schedule (06:00 UTC). Supabase's free tier supports pg_cron; if
-- `create extension` below fails, enable "pg_cron" from the dashboard's
-- Database > Extensions page and re-run just the cron.schedule() call.
create extension if not exists pg_cron;

select cron.schedule('generate-expiry-alerts-daily', '0 6 * * *', $$select generate_expiry_alerts()$$);
