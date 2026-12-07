-- Workers: an admin manages names, roles, branches and access from the app.
--
-- Run in the SQL Editor after 022, then deploy supabase/functions/workers. The sync
-- rules do not change. Safe to re-run.

-- ACCESS --------------------------------------------------------------------------

-- A worker who leaves is deactivated, never deleted: their sales and movements keep
-- pointing at them.
alter table profiles add column if not exists is_active boolean not null default true;

-- Every policy asks these helpers who the caller is. Answering "nobody" for an
-- inactive profile closes all of them at once, including for a session that is still
-- open. The workers function also bans the account, which stops new sessions and the
-- sync. Bodies are otherwise unchanged from 001 and 015.
create or replace function my_branch() returns uuid
language sql stable security definer set search_path = public as $$
  select branch_uuid from profiles where uuid = auth.uid() and is_active
$$;

create or replace function my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from profiles where uuid = auth.uid() and is_active
$$;

create or replace function my_org() returns uuid
language sql stable security definer set search_path = public as $$
  select organization_uuid from profiles where uuid = auth.uid() and is_active
$$;

create or replace function my_branches() returns setof uuid
language sql stable security definer set search_path = public as $$
  select pb.branch_uuid
  from profile_branches pb
  join profiles p on p.uuid = pb.profile_uuid
  where pb.profile_uuid = auth.uid() and p.is_active
$$;

create or replace function my_org_branches() returns setof uuid
language sql stable security definer set search_path = public as $$
  select uuid from branches where organization_uuid = (
    select organization_uuid from profiles where uuid = auth.uid() and is_active
  )
$$;

-- SAVE A WORKER -------------------------------------------------------------------

-- Profile and branch assignments in one transaction: a worker must never be left with
-- a role and no branch. SECURITY INVOKER, so RLS (profiles_admin_write and
-- profile_branches_admin_write, 015) still decides; the checks here only turn a bad
-- request into a message a person can read.
create or replace function save_worker(p_uuid uuid, p_full_name text, p_role text, p_branches uuid[])
returns void
language plpgsql security invoker set search_path = public as $$
begin
  if my_role() is distinct from 'admin' then
    raise exception 'Solo un administrador puede gestionar trabajadores.' using errcode = '42501';
  end if;
  if btrim(coalesce(p_full_name, '')) = '' then
    raise exception 'El nombre es obligatorio.';
  end if;
  if coalesce(cardinality(p_branches), 0) = 0 then
    raise exception 'Asigna al menos una sede.';
  end if;
  if exists (select 1 from unnest(p_branches) as b where b is null or b not in (select my_org_branches())) then
    raise exception 'Una de las sedes no existe.';
  end if;
  -- Nobody can remove their own admin role, so there is always at least one admin.
  if p_uuid = auth.uid() and p_role is distinct from 'admin' then
    raise exception 'No puedes quitarte el rol de administrador.';
  end if;

  insert into profiles as p (uuid, organization_uuid, branch_uuid, role, full_name)
  values (p_uuid, my_org(), p_branches[1], p_role, btrim(p_full_name))
  on conflict (uuid) do update
    set full_name   = excluded.full_name,
        role        = excluded.role,
        -- The default branch stays while it is still assigned.
        branch_uuid = case when p.branch_uuid = any (p_branches) then p.branch_uuid else excluded.branch_uuid end;

  delete from profile_branches where profile_uuid = p_uuid and branch_uuid <> all (p_branches);

  insert into profile_branches (profile_uuid, branch_uuid)
  select distinct p_uuid, b from unnest(p_branches) as b
  on conflict (profile_uuid, branch_uuid) do nothing;
end;
$$;

-- Called by the workers function, which also bans or unbans the account.
create or replace function set_worker_active(p_uuid uuid, p_active boolean)
returns void
language plpgsql security invoker set search_path = public as $$
begin
  if my_role() is distinct from 'admin' then
    raise exception 'Solo un administrador puede gestionar trabajadores.' using errcode = '42501';
  end if;
  if p_uuid = auth.uid() then
    raise exception 'No puedes desactivar tu propia cuenta.';
  end if;
  update profiles set is_active = p_active where uuid = p_uuid;
  if not found then
    raise exception 'Ese trabajador no existe.';
  end if;
end;
$$;

revoke all on function save_worker(uuid, text, text, uuid[]) from public, anon;
revoke all on function set_worker_active(uuid, boolean) from public, anon;
grant execute on function save_worker(uuid, text, text, uuid[]) to authenticated;
grant execute on function set_worker_active(uuid, boolean) to authenticated;
