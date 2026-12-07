-- Who can do what, proven against the real policies and not against the screens.
--
-- Paste the whole file in the Supabase SQL Editor and run it, after any migration that
-- touches a policy. It answers with a table: every row must say OK. The rows that do not
-- come first.
--
-- It leaves NO TRACE. Everything happens inside a plpgsql block that ends by raising an
-- exception: Postgres undoes the block's changes, while the results, kept in a variable,
-- survive. It brings its own organizations, so it does not depend on the existing data.
--
-- Each case runs one statement as one person:
--   permitido  it worked and touched at least one row
--   bloqueado  RLS or a grant refused it (42501), a function refused it (P0001), or it
--              found no row to touch
-- Any other error fails the case: blocked for the wrong reason proves nothing.

create or replace function pg_temp.check_permissions()
returns table (resultado text, quien text, prueba text, esperado text, obtenido text)
language plpgsql as $fn$
declare
  o1 uuid := gen_random_uuid(); o2 uuid := gen_random_uuid();
  b1 uuid := gen_random_uuid(); b2 uuid := gen_random_uuid(); b3 uuid := gen_random_uuid();
  w1 uuid := gen_random_uuid(); w2 uuid := gen_random_uuid();
  seller uuid := gen_random_uuid(); boss uuid := gen_random_uuid();
  gone uuid := gen_random_uuid(); rival uuid := gen_random_uuid();
  prod uuid := gen_random_uuid(); lot1 uuid := gen_random_uuid(); lot2 uuid := gen_random_uuid();
  mine uuid := gen_random_uuid(); theirs uuid := gen_random_uuid();
  cases text[][];
  rows_out jsonb := '[]'::jsonb;
  i int; n bigint; got text; who uuid;
begin
  begin
    -- FIXTURES ---------------------------------------------------------------------
    insert into auth.users (id, instance_id, aud, role, email)
    select u, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', u || '@rls.test'
    from unnest(array[seller, boss, gone, rival]) as u;

    insert into organizations (uuid, name) values (o1, 'RLS uno'), (o2, 'RLS dos');
    insert into branches (uuid, organization_uuid, name)
    values (b1, o1, 'RLS sede 1'), (b2, o1, 'RLS sede 2'), (b3, o2, 'RLS ajena');
    insert into warehouses (uuid, branch_uuid, name) values (w1, b1, 'Principal'), (w2, b2, 'Principal');
    insert into profiles (uuid, organization_uuid, branch_uuid, role, full_name, is_active) values
      (seller, o1, b1, 'seller', 'Vendedor', true), (boss, o1, b1, 'admin', 'Admin', true),
      (gone, o1, b1, 'seller', 'Inactivo', false), (rival, o2, b3, 'admin', 'Admin ajeno', true);
    insert into profile_branches (profile_uuid, branch_uuid) values (seller, b1), (boss, b1), (gone, b1), (rival, b3);
    insert into products (uuid, organization_uuid, code, name, unit_price) values (prod, o1, 'RLS-1', 'Producto', 2);
    insert into batches (uuid, product_uuid, branch_uuid, warehouse_uuid, batch_number, expiry_date, unit_cost)
    values (lot1, prod, b1, w1, 'RLS-1', current_date + 90, 1), (lot2, prod, b2, w2, 'RLS-2', current_date + 90, 1);
    insert into inventory_movements (uuid, batch_uuid, branch_uuid, movement_type, quantity, user_uuid, unit_cost)
    values (gen_random_uuid(), lot1, b1, 'purchase_entry', 50, boss, 1), (gen_random_uuid(), lot2, b2, 'purchase_entry', 50, boss, 1);
    insert into sales (uuid, branch_uuid, user_uuid, started_at, finished_at, total_amount)
    values (mine, b1, seller, now(), now(), 2), (theirs, b1, boss, now(), now(), 2);
    insert into sale_items (uuid, sale_uuid, batch_uuid, branch_uuid, quantity, unit_price, line_total, unit_cost)
    values (gen_random_uuid(), mine, lot1, b1, 1, 2, 2, 1);

    -- CASES: who, what, expected, statement --------------------------------------------
    cases := array[
      ['vendedor', 'registra una venta en su sede', 'permitido', format('insert into sales (uuid, branch_uuid, user_uuid, started_at, finished_at, total_amount) values (gen_random_uuid(), %L, %L, now(), now(), 1)', b1, seller)],
      ['vendedor', 'descuenta el stock vendido', 'permitido', format('insert into inventory_movements (uuid, batch_uuid, branch_uuid, movement_type, quantity, user_uuid) values (gen_random_uuid(), %L, %L, ''sale'', -1, %L)', lot1, b1, seller)],
      ['vendedor', 'registra el pago de su venta', 'permitido', format('insert into sale_payments (uuid, sale_uuid, branch_uuid, payment_method, amount) values (gen_random_uuid(), %L, %L, ''efectivo'', 2)', mine, b1)],
      ['vendedor', 'recibe mercadería', 'permitido', format('insert into batches (uuid, product_uuid, branch_uuid, warehouse_uuid, batch_number, expiry_date, unit_cost) values (gen_random_uuid(), %L, %L, %L, ''RLS-9'', current_date + 90, 1)', prod, b1, w1)],
      ['vendedor', 've los productos', 'permitido', format('select 1 from products where uuid = %L', prod)],
      ['vendedor', 'cambia su propio nombre', 'permitido', format('update profiles set full_name = ''Otro'' where uuid = %L', seller)],

      ['vendedor', 'vende en otra sede', 'bloqueado', format('insert into sales (uuid, branch_uuid, user_uuid, started_at, finished_at, total_amount) values (gen_random_uuid(), %L, %L, now(), now(), 1)', b2, seller)],
      ['vendedor', 'vende a nombre de otra persona', 'bloqueado', format('insert into sales (uuid, branch_uuid, user_uuid, started_at, finished_at, total_amount) values (gen_random_uuid(), %L, %L, now(), now(), 1)', b1, boss)],
      ['vendedor', 'registra un pago en una venta ajena', 'bloqueado', format('insert into sale_payments (uuid, sale_uuid, branch_uuid, payment_method, amount) values (gen_random_uuid(), %L, %L, ''efectivo'', 2)', theirs, b1)],
      ['vendedor', 'cambia una venta', 'bloqueado', format('update sales set total_amount = 0 where uuid = %L', mine)],
      ['vendedor', 'borra una venta', 'bloqueado', format('delete from sales where uuid = %L', mine)],
      ['vendedor', 'cambia el kardex', 'bloqueado', format('update inventory_movements set quantity = 1 where batch_uuid = %L', lot1)],
      ['vendedor', 'registra un ajuste', 'bloqueado', format('insert into inventory_movements (uuid, batch_uuid, branch_uuid, movement_type, quantity, user_uuid) values (gen_random_uuid(), %L, %L, ''adjustment'', 5, %L)', lot1, b1, seller)],
      ['vendedor', 'registra una merma', 'bloqueado', format('insert into inventory_movements (uuid, batch_uuid, branch_uuid, movement_type, quantity, user_uuid) values (gen_random_uuid(), %L, %L, ''shrinkage'', -5, %L)', lot1, b1, seller)],
      ['vendedor', 'guarda una auditoría', 'bloqueado', format('insert into inventory_audits (uuid, branch_uuid, user_uuid, counted_batches, line_accuracy, quantity_accuracy, differences) values (gen_random_uuid(), %L, %L, 1, 100, 100, 0)', b1, seller)],
      ['vendedor', 'cambia el costo de un lote', 'bloqueado', format('update batches set unit_cost = 0 where uuid = %L', lot1)],
      ['vendedor', 'cambia un precio', 'bloqueado', format('update products set unit_price = 0 where uuid = %L', prod)],
      ['vendedor', 'pone un precio por sede', 'bloqueado', format('insert into branch_product_settings (uuid, branch_uuid, product_uuid, unit_price) values (gen_random_uuid(), %L, %L, 0)', b1, prod)],
      ['vendedor', 'crea un producto', 'bloqueado', 'insert into products (uuid, code, name, unit_price) values (gen_random_uuid(), ''RLS-X'', ''X'', 1)'],
      ['vendedor', 'crea una marca', 'bloqueado', 'insert into brands (uuid, name) values (gen_random_uuid(), ''RLS-X'')'],
      ['vendedor', 've los lotes de otra sede', 'bloqueado', format('select 1 from batches where branch_uuid = %L', b2)],
      ['vendedor', 've el stock valorizado de otra sede', 'bloqueado', format('select 1 from current_stock where branch_uuid = %L', b2)],
      ['vendedor', 've el margen', 'bloqueado', 'select 1 from weekly_gross_margin'],
      ['vendedor', 'se hace administrador', 'bloqueado', format('update profiles set role = ''admin'' where uuid = %L', seller)],
      ['vendedor', 'se cambia de sede', 'bloqueado', format('insert into profile_branches (profile_uuid, branch_uuid) values (%L, %L)', seller, b2)],
      ['vendedor', 'gestiona trabajadores', 'bloqueado', format('select save_worker(%L, ''X'', ''admin'', array[%L]::uuid[])', seller, b1)],
      ['vendedor', 'crea una sede', 'bloqueado', 'select save_branch(null, ''RLS nueva'', null)'],
      ['vendedor', 'ejecuta el generador de alertas', 'bloqueado', 'select generate_expiry_alerts()'],

      ['inactivo', 'registra una venta', 'bloqueado', format('insert into sales (uuid, branch_uuid, user_uuid, started_at, finished_at, total_amount) values (gen_random_uuid(), %L, %L, now(), now(), 1)', b1, gone)],
      ['inactivo', 've los productos', 'bloqueado', format('select 1 from products where uuid = %L', prod)],
      ['inactivo', 'se reactiva', 'bloqueado', format('update profiles set is_active = true where uuid = %L', gone)],

      ['administrador', 'registra un ajuste', 'permitido', format('insert into inventory_movements (uuid, batch_uuid, branch_uuid, movement_type, quantity, user_uuid) values (gen_random_uuid(), %L, %L, ''adjustment'', 5, %L)', lot1, b1, boss)],
      ['administrador', 'cambia un precio', 'permitido', format('update products set unit_price = 3 where uuid = %L', prod)],
      ['administrador', 'pone un precio por sede', 'permitido', format('insert into branch_product_settings (uuid, branch_uuid, product_uuid, unit_price) values (gen_random_uuid(), %L, %L, 3)', b2, prod)],
      ['administrador', 've el stock de todas sus sedes', 'permitido', format('select 1 from current_stock where branch_uuid = %L', b2)],
      ['administrador', 've el margen', 'permitido', format('select 1 from weekly_gross_margin where branch_uuid = %L', b1)],
      ['administrador', 'cambia de sede a un trabajador', 'permitido', format('select save_worker(%L, ''Vendedor'', ''seller'', array[%L]::uuid[])', seller, b2)],
      ['administrador', 'crea una sede', 'permitido', 'select save_branch(null, ''RLS nueva'', null)'],
      ['administrador', 'borra el kardex', 'bloqueado', format('delete from inventory_movements where batch_uuid = %L', lot1)],
      ['administrador', 'se quita su propio rol', 'bloqueado', format('select save_worker(%L, ''Admin'', ''seller'', array[%L]::uuid[])', boss, b1)],
      ['administrador', 'se desactiva', 'bloqueado', format('select set_worker_active(%L, false)', boss)],

      ['otra organización', 've los productos', 'bloqueado', format('select 1 from products where uuid = %L', prod)],
      ['otra organización', 've las ventas', 'bloqueado', format('select 1 from sales where uuid = %L', mine)],
      ['otra organización', 'cambia a un trabajador', 'bloqueado', format('select save_worker(%L, ''X'', ''seller'', array[%L]::uuid[])', seller, b3)],
      ['otra organización', 'desactiva a un trabajador', 'bloqueado', format('select set_worker_active(%L, false)', seller)],

      ['sin sesión', 've los productos', 'bloqueado', format('select 1 from products where uuid = %L', prod)],
      ['sin sesión', 've el stock valorizado', 'bloqueado', 'select 1 from current_stock'],
      ['sin sesión', 've los trabajadores', 'bloqueado', 'select 1 from profiles']
    ];

    for i in 1 .. array_length(cases, 1) loop
      who := case cases[i][1] when 'vendedor' then seller when 'inactivo' then gone
                              when 'administrador' then boss when 'otra organización' then rival end;
      begin
        perform set_config('request.jwt.claims', case when who is null then '' else
          json_build_object('sub', who, 'role', 'authenticated')::text end, true);
        execute case when who is null then 'set local role anon' else 'set local role authenticated' end;
        execute cases[i][4];
        get diagnostics n = row_count;
        got := case when n > 0 then 'permitido' else 'bloqueado' end;
        raise exception using errcode = 'RB002';  -- undo this case, role included
      exception
        when sqlstate 'RB002' then null;
        when insufficient_privilege or raise_exception then got := 'bloqueado';
        when others then got := 'ERROR ' || sqlstate || ': ' || sqlerrm;
      end;
      rows_out := rows_out || jsonb_build_object('r', case when got = cases[i][3] then 'OK' else 'FALLA' end,
        'q', cases[i][1], 'p', cases[i][2], 'e', cases[i][3], 'o', got);
    end loop;

    raise exception using errcode = 'RB001';  -- undo the fixtures
  exception when sqlstate 'RB001' then null;
  end;

  return query
  select x->>'r', x->>'q', x->>'p', x->>'e', x->>'o'
  from jsonb_array_elements(rows_out) with ordinality as t(x, pos)
  order by (x->>'r') = 'OK', pos;
end;
$fn$;

select * from pg_temp.check_permissions();
