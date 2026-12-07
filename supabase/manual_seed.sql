-- First admin of a NEW database. Run once, after every migration. From then on workers
-- and branches are managed in the app (Administración).
--
-- 1. In Supabase, Authentication > Users > Add user: the email and password of the admin,
--    with "Auto Confirm User" on.
-- 2. Change the four values below and run the whole file in the SQL Editor.

do $$
declare
  v_email    text := 'CORREO_DEL_ADMIN';
  v_name     text := 'Nombre Apellido';
  v_business text := 'Nombre del negocio';
  v_branch   text := 'Sede Centro';

  v_user uuid;
  v_org  uuid;
  v_new  uuid := gen_random_uuid();
begin
  select id into v_user from auth.users where lower(email) = lower(btrim(v_email));
  if v_user is null then
    raise exception 'No existe una cuenta con el correo %. Créala primero en Authentication.', v_email;
  end if;
  if exists (select 1 from profiles where role = 'admin') then
    raise exception 'Ya hay un administrador. Crea a los demás desde la app, en Trabajadores.';
  end if;

  -- 015 creates one organization, with a placeholder name.
  select uuid into strict v_org from organizations;
  update organizations set name = v_business where uuid = v_org;

  -- The same three rows save_branch creates (024), which needs an admin to call it.
  insert into branches (uuid, organization_uuid, name) values (v_new, v_org, v_branch);
  insert into warehouses (uuid, branch_uuid, name) values (md5('warehouse:' || v_new::text)::uuid, v_new, 'Principal');
  insert into profiles (uuid, organization_uuid, branch_uuid, role, full_name) values (v_user, v_org, v_new, 'admin', v_name);
  insert into profile_branches (profile_uuid, branch_uuid) values (v_user, v_new);
end $$;

select p.full_name, p.role, b.name as sede, o.name as negocio
from profiles p
join branches b on b.uuid = p.branch_uuid
join organizations o on o.uuid = p.organization_uuid;
