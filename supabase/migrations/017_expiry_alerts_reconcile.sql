-- Expiry alerts: from "insert only" to a reconciler, plus the permissions 002
-- left open. Run in the SQL Editor after 014, 015 and 016. Safe to re-run.
--
-- THE DEFECT: 002's generator only ever inserted or refreshed rows. A batch that
-- sold out, was soft-deleted or had its expiry date corrected kept its alert
-- forever, so the pending count could only grow.

-- Same name and signature as 002 on purpose: the existing pg_cron job calls
-- `select generate_expiry_alerts()` and picks this version up unchanged.
create or replace function generate_expiry_alerts() returns void
language plpgsql security definer set search_path = public as $$
begin
  -- 1) Drop alerts whose batch no longer qualifies. A hard delete is right here:
  --    the row is derived data, rebuilt below if the batch qualifies again (and
  --    then correctly starts unacknowledged).
  delete from expiry_alerts a
  where not exists (
    select 1
    from batches b
    join products p on p.uuid = b.product_uuid
    where b.uuid = a.batch_uuid
      and b.deleted_at is null
      and p.deleted_at is null
      and b.expiry_date <= current_date + 90
      and (select coalesce(sum(m.quantity), 0) from inventory_movements m where m.batch_uuid = b.uuid) > 0
  );

  -- 2) Insert or refresh the rest. `acknowledged` is left alone on update: a
  --    daily run must not reopen an alert someone already dismissed (002).
  --    90 days, not interval '3 months': the client's severity scale ends at 90.
  insert into expiry_alerts (batch_uuid, branch_uuid, days_remaining)
  select b.uuid, b.branch_uuid, b.expiry_date - current_date
  from batches b
  join products p on p.uuid = b.product_uuid
  where b.deleted_at is null
    and p.deleted_at is null
    and b.expiry_date <= current_date + 90
    and (select coalesce(sum(m.quantity), 0) from inventory_movements m where m.batch_uuid = b.uuid) > 0
  on conflict (batch_uuid) do update
    set days_remaining = excluded.days_remaining;
end;
$$;

-- A SECURITY DEFINER function in `public` is callable over /rest/v1/rpc by anyone
-- holding the public anon key. Only the scheduled job (its owner) needs it.
revoke all on function generate_expiry_alerts() from public, anon, authenticated;

-- The client only ever writes `acknowledged`. The expiry_alerts_ack policy limits
-- WHICH rows a user may update; this limits WHICH column.
revoke update on expiry_alerts from anon, authenticated;
grant update (acknowledged) on expiry_alerts to authenticated;

-- Clean up now instead of waiting for tonight's run.
select generate_expiry_alerts();
