-- Branches: an admin creates and edits them from the app.
--
-- Run in the SQL Editor after 023. The sync rules do not change. Safe to re-run.

-- Creating a branch is three rows that only make sense together: the branch, its
-- "Principal" warehouse (batches.warehouse_uuid is NOT NULL since 013, so without one
-- no purchase can be registered there) and the admin's own assignment (without it they
-- could not work in the branch they just created).
--
-- SECURITY INVOKER: branches_admin_write, warehouses_admin_write and
-- profile_branches_admin_write (015) still decide. The checks here only produce
-- messages a person can read.
--
-- p_uuid NULL creates, otherwise it edits. Returns the branch.
create or replace function save_branch(p_uuid uuid, p_name text, p_address text)
returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  v_uuid    uuid := coalesce(p_uuid, gen_random_uuid());
  v_name    text := btrim(coalesce(p_name, ''));
  v_address text := nullif(btrim(coalesce(p_address, '')), '');
begin
  if my_role() is distinct from 'admin' then
    raise exception 'Solo un administrador puede gestionar sedes.' using errcode = '42501';
  end if;
  if v_name = '' then
    raise exception 'El nombre es obligatorio.';
  end if;
  -- Two branches with the same name would be impossible to tell apart in the selector.
  if exists (
    select 1 from branches
    where organization_uuid = my_org() and deleted_at is null
      and uuid <> v_uuid and lower(btrim(name)) = lower(v_name)
  ) then
    raise exception 'Ya existe una sede con ese nombre.';
  end if;

  if p_uuid is not null then
    update branches set name = v_name, address = v_address where uuid = p_uuid and deleted_at is null;
    if not found then
      raise exception 'Esa sede no existe.';
    end if;
    return p_uuid;
  end if;

  insert into branches (uuid, organization_uuid, name, address) values (v_uuid, my_org(), v_name, v_address);
  -- Same name and same deterministic uuid as the warehouses 013 created.
  insert into warehouses (uuid, branch_uuid, name)
  values (md5('warehouse:' || v_uuid::text)::uuid, v_uuid, 'Principal');
  insert into profile_branches (profile_uuid, branch_uuid) values (auth.uid(), v_uuid);
  return v_uuid;
end;
$$;

revoke all on function save_branch(uuid, text, text) from public, anon;
grant execute on function save_branch(uuid, text, text) to authenticated;
