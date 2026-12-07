-- DELETES one branch and EVERYTHING that happened in it: sales, payments, batches, stock
-- movements, audits, alerts and its own prices. IT CANNOT BE UNDONE.
--
-- For test branches only. To give a branch another name, do not delete it: edit it in the
-- app, in Sedes. A real branch that closes must keep its history, so never delete it here.
--
-- 1. Find the id. Run only this line:
--
--      select uuid, name, address, created_at from branches order by created_at;
--
-- 2. Paste the id and write the confirmation below, then run the whole file.
--
-- Before that, on every device that used the branch: the app synced and the "Datos no
-- enviados" page empty. Whatever they had left to send would be rejected afterwards.

create or replace function pg_temp.delete_branch()
returns table (paso text, filas bigint)
language plpgsql as $$
declare
  v_sede         text := 'PEGA_AQUI_EL_ID';   -- el uuid de la sede
  v_confirmacion text := 'NO';                -- escribe BORRAR para ejecutarlo

  b      uuid;
  v_name text;
  v_org  uuid;
  v_who  text;
  t      text;
begin
  if v_sede !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
    raise exception 'No se borró nada. Pega en v_sede el id (uuid) de la sede, no su nombre.';
  end if;
  b := v_sede::uuid;
  select name, organization_uuid into v_name, v_org from branches where uuid = b;
  if not found then
    raise exception 'No se borró nada. No existe una sede con el id %.', v_sede;
  end if;
  if not exists (select 1 from branches where organization_uuid = v_org and uuid <> b and deleted_at is null) then
    raise exception 'No se borró nada. «%» es la única sede. Crea primero la otra, o cámbiale el nombre en la app.', v_name;
  end if;

  -- Nobody can be left without a branch: they would sign in and see nothing.
  select string_agg(p.full_name, ', ' order by p.full_name) into v_who
  from profiles p
  where (p.branch_uuid = b or exists (select 1 from profile_branches x where x.profile_uuid = p.uuid and x.branch_uuid = b))
    and not exists (select 1 from profile_branches x where x.profile_uuid = p.uuid and x.branch_uuid <> b);
  if v_who is not null then
    raise exception 'No se borró nada. Solo trabajan en «%»: %. Asígnales otra sede en Trabajadores y vuelve a intentarlo.', v_name, v_who;
  end if;

  if v_confirmacion is distinct from 'BORRAR' then
    raise exception 'No se borró nada. Se borraría la sede «%», con % ventas y % lotes. Si es la correcta, cambia v_confirmacion a BORRAR.',
      v_name, (select count(*) from sales where branch_uuid = b), (select count(*) from batches where branch_uuid = b);
  end if;

  update profiles p
  set branch_uuid = (select x.branch_uuid from profile_branches x
                     where x.profile_uuid = p.uuid and x.branch_uuid <> b order by x.created_at limit 1)
  where p.branch_uuid = b;
  get diagnostics filas = row_count;
  paso := 'trabajadores con otra sede principal';
  return next;

  -- Children before parents.
  foreach t in array array[
    'sale_payments', 'sale_items', 'sales', 'expiry_alerts', 'inventory_audits', 'inventory_movements',
    'batches', 'branch_product_settings', 'warehouses', 'profile_branches'
  ] loop
    execute format('delete from public.%I where branch_uuid = $1', t) using b;
    get diagnostics filas = row_count;
    paso := t;
    return next;
  end loop;

  delete from branches where uuid = b;
  get diagnostics filas = row_count;
  paso := 'sede borrada: ' || v_name;
  return next;
end;
$$;

select * from pg_temp.delete_branch();
