-- Expiry alerts at 90, 60 and 30 days, at once. Run in the SQL Editor after 025.
-- Safe to re-run. It needs no change in the PowerSync rules.
--
-- THE DEFECTS: an alert was only created by the nightly job, so a batch registered today
-- had none until tomorrow. And there was one alert per batch for its whole life: once
-- marked as attended at 85 days, nothing was said at 60, at 30 or when it expired.

-- 3: up to 90 days, 2: up to 60, 1: up to 30, 0: expired. Same limits as the colors of
-- the app (features/alerts/domain/severity.ts).
create or replace function expiry_alert_stage(p_days integer) returns integer
language sql immutable set search_path = public as $$
  select case when p_days < 0 then 0 when p_days <= 30 then 1 when p_days <= 60 then 2 else 3 end;
$$;

-- What 017's generator did, for one batch or for all of them (null).
create or replace function refresh_expiry_alerts(p_batch uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  -- current_date is UTC: after 7 p. m. in Lima it is already tomorrow.
  v_today date := (now() at time zone 'America/Lima')::date;
begin
  delete from expiry_alerts a
  where (p_batch is null or a.batch_uuid = p_batch)
    and not exists (
      select 1
      from batches b
      join products p on p.uuid = b.product_uuid
      where b.uuid = a.batch_uuid
        and b.deleted_at is null
        and p.deleted_at is null
        and b.expiry_date <= v_today + 90
        and (select coalesce(sum(m.quantity), 0) from inventory_movements m where m.batch_uuid = b.uuid) > 0
    );

  -- An attended alert opens again only when the batch enters a more urgent stage.
  insert into expiry_alerts as a (batch_uuid, branch_uuid, days_remaining)
  select b.uuid, b.branch_uuid, b.expiry_date - v_today
  from batches b
  join products p on p.uuid = b.product_uuid
  where (p_batch is null or b.uuid = p_batch)
    and b.deleted_at is null
    and p.deleted_at is null
    and b.expiry_date <= v_today + 90
    and (select coalesce(sum(m.quantity), 0) from inventory_movements m where m.batch_uuid = b.uuid) > 0
  on conflict (batch_uuid) do update
    set days_remaining = excluded.days_remaining,
        acknowledged = a.acknowledged
          and expiry_alert_stage(excluded.days_remaining) >= expiry_alert_stage(a.days_remaining)
    -- A sale of the same batch changes nothing here: do not sync the row again.
    where a.days_remaining <> excluded.days_remaining;
end;
$$;

-- Same name as before: the nightly job keeps calling it. It is what moves the days.
create or replace function generate_expiry_alerts() returns void
language sql security definer set search_path = public as $$
  select refresh_expiry_alerts(null);
$$;

create or replace function refresh_expiry_alert_of_movement() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform refresh_expiry_alerts(new.batch_uuid);
  return null;
end;
$$;

create or replace function refresh_expiry_alert_of_batch() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform refresh_expiry_alerts(new.uuid);
  return null;
end;
$$;

-- A purchase creates the alert and selling out removes it. The kardex is append-only.
drop trigger if exists trg_movements_expiry_alert on inventory_movements;
create trigger trg_movements_expiry_alert after insert on inventory_movements
  for each row execute function refresh_expiry_alert_of_movement();

drop trigger if exists trg_batches_expiry_alert on batches;
create trigger trg_batches_expiry_alert after update of expiry_date, deleted_at on batches
  for each row execute function refresh_expiry_alert_of_batch();

-- Only the job and the triggers run them, as their owner (see 017).
revoke all on function refresh_expiry_alerts(uuid) from public, anon, authenticated;
revoke all on function generate_expiry_alerts() from public, anon, authenticated;
revoke all on function refresh_expiry_alert_of_movement() from public, anon, authenticated;
revoke all on function refresh_expiry_alert_of_batch() from public, anon, authenticated;

-- The batches registered today, without waiting for tonight.
select generate_expiry_alerts();

select count(*) as alertas, count(*) filter (where not acknowledged) as pendientes from expiry_alerts;
