-- DELETES the test data before the first real use (or before the thesis pretest).
-- IT CANNOT BE UNDONE. Make a backup first (docs/OPERACION.md).
--
-- Deletes: sales, payments, batches, stock movements, audits and alerts.
-- Keeps:   the business, branches, workers and, unless asked, the catalog.
--
-- Before running it, on EVERY device: wait until the app says it is synced and the
-- "Datos no enviados" page is empty. A device that still had test sales to send would
-- upload them afterwards, and they would be mixed with the real ones.
--
-- To run it, change the confirmation below. As it is, the file does nothing.

create or replace function pg_temp.reset_operational_data()
returns table (tabla text, filas_borradas bigint)
language plpgsql as $$
declare
  v_confirmacion text    := 'NO';      -- escribe BORRAR para ejecutarlo
  v_catalogo     boolean := false;     -- true: borra también productos, categorías y marcas

  t text;
  n bigint;
begin
  if v_confirmacion is distinct from 'BORRAR' then
    raise exception 'No se borró nada. Lee el archivo y cambia v_confirmacion a BORRAR.';
  end if;

  -- Children before parents.
  foreach t in array array[
      'sale_payments', 'sale_items', 'sales', 'expiry_alerts', 'inventory_audits', 'inventory_movements', 'batches'
    ] || case when v_catalogo
      then array['branch_product_settings', 'product_packagings', 'products', 'categories', 'brands']
      else '{}'::text[] end
  loop
    execute format('delete from public.%I', t);
    get diagnostics n = row_count;
    tabla := t;
    filas_borradas := n;
    return next;
  end loop;
end;
$$;

select * from pg_temp.reset_operational_data();
