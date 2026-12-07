-- EMPTIES THE SYSTEM and leaves the admins you name, with one empty branch.
-- IT CANNOT BE UNDONE.
--
-- Deletes: every sale, payment, batch, stock movement, audit and alert; every product,
-- presentation, price, brand and category; every branch; and every OTHER account,
-- including admins that are not in the list.
-- Keeps: the admins listed below, with their passwords; the business; and the system lists
-- (roles, kinds of presentation, payment methods, advisories).
--
-- A branch is created because a worker cannot exist without one. Its name can be changed
-- later in the app, in Sedes.
--
-- As it is, the file deletes nothing. With the emails filled in and no confirmation it
-- tells what it would delete, and who would lose their account.

create or replace function pg_temp.reset_everything()
returns table (paso text, filas bigint)
language plpgsql as $$
declare
  -- Los administradores que se conservan. Agrega o quita correos, separados por comas.
  v_admins text[] := array[
    'CORREO_DEL_ADMIN_1',
    'CORREO_DEL_ADMIN_2'
  ];
  v_sede         text := 'Sede Principal';     -- la sede vacía que se creará
  v_confirmacion text := 'NO';                 -- escribe BORRAR TODO para ejecutarlo

  v_keep    uuid[];
  v_missing text;
  v_org     uuid;
  v_new     uuid := gen_random_uuid();
  t         text;
begin
  -- Every email must match: a typo would delete the account it was meant to keep.
  select array_agg(u.id) filter (where u.id is not null),
         string_agg(a.email, ', ') filter (where u.id is null)
  into v_keep, v_missing
  from (select distinct lower(btrim(e)) as email from unnest(v_admins) as e) a
  left join (
    select u.id, lower(u.email) as email
    from auth.users u
    join profiles p on p.uuid = u.id
    where p.role = 'admin' and p.is_active
  ) u on u.email = a.email;
  if v_missing is not null then
    raise exception 'No se borró nada. No hay un administrador activo con estos correos: %. Corrígelos o quítalos de la lista.', v_missing;
  end if;
  if v_keep is null then
    raise exception 'No se borró nada. Escribe al menos un correo en v_admins.';
  end if;
  if (select count(*) from organizations) <> 1 then
    raise exception 'No se borró nada. Hay más de un negocio en esta base, y este archivo los borraría a todos.';
  end if;
  if btrim(v_sede) = '' then
    raise exception 'No se borró nada. Escribe un nombre para la sede en v_sede.';
  end if;
  if v_confirmacion is distinct from 'BORRAR TODO' then
    raise exception 'No se borró nada. Se borrarían % ventas, % lotes, % productos, % sedes y estas cuentas: %. Se conservarían: %. Si es correcto, cambia v_confirmacion a BORRAR TODO.',
      (select count(*) from sales), (select count(*) from batches), (select count(*) from products), (select count(*) from branches),
      coalesce((select string_agg(coalesce(u.email, u.id::text), ', ' order by u.email) from auth.users u where u.id <> all (v_keep)), 'ninguna'),
      (select string_agg(u.email, ', ' order by u.email) from auth.users u where u.id = any (v_keep));
  end if;
  select uuid into strict v_org from organizations;

  -- The new branch first: an admin must always have one.
  insert into branches (uuid, organization_uuid, name) values (v_new, v_org, btrim(v_sede));
  insert into warehouses (uuid, branch_uuid, name) values (md5('warehouse:' || v_new::text)::uuid, v_new, 'Principal');
  insert into profile_branches (profile_uuid, branch_uuid) select k, v_new from unnest(v_keep) as k;
  update profiles set branch_uuid = v_new where uuid = any (v_keep);

  -- Children before parents.
  foreach t in array array[
    'sale_payments', 'sale_items', 'sales', 'expiry_alerts', 'inventory_audits', 'inventory_movements', 'batches',
    'branch_product_settings', 'product_packagings', 'products', 'categories', 'brands'
  ] loop
    execute format('delete from public.%I', t);
    get diagnostics filas = row_count;
    paso := t;
    return next;
  end loop;

  delete from profile_branches where branch_uuid <> v_new;
  delete from profiles where uuid <> all (v_keep);
  delete from auth.users where id <> all (v_keep);
  get diagnostics filas = row_count;
  paso := 'cuentas';
  return next;

  delete from warehouses where branch_uuid <> v_new;
  delete from branches where uuid <> v_new;
  get diagnostics filas = row_count;
  paso := 'sedes';
  return next;

  paso := 'quedan en ' || btrim(v_sede) || ': ' || (select string_agg(u.email, ', ' order by u.email) from auth.users u);
  filas := cardinality(v_keep);
  return next;
end;
$$;

select * from pg_temp.reset_everything();
