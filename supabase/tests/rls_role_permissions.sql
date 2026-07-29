-- RLS role-permission proof. Run in the Supabase SQL Editor (or via
-- `supabase db query --linked --file ...`). Everything happens inside a
-- transaction that ROLLS BACK, so it leaves no trace in the database.
--
-- What it proves, against the real policies (not the UI):
--   1. a seller CAN insert a 'sale' movement in their own branch
--   2. a seller CANNOT insert an 'adjustment'  -> blocked by RLS
--   3. a seller CANNOT insert a 'shrinkage'    -> blocked by RLS
--   4. a seller CANNOT insert an inventory_audit snapshot -> blocked by RLS
--   5. an admin CAN insert an 'adjustment'
--   6. a seller CANNOT escalate their own role to admin -> blocked by RLS

begin;

-- Fixtures (rolled back at the end).
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at)
values ('11111111-1111-1111-1111-111111111111',
        '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
        'rls-test-seller@example.test', '', now(), now(), now());

insert into profiles (uuid, branch_uuid, role, full_name)
select '11111111-1111-1111-1111-111111111111', b.uuid, 'seller', 'RLS Test Seller'
from branches b order by b.created_at limit 1;

insert into products (uuid, code, name, unit_price)
values ('22222222-2222-2222-2222-222222222222', 'RLS-TEST-001', 'Producto de prueba RLS', 1.00);

insert into batches (uuid, product_uuid, branch_uuid, batch_number, expiry_date, unit_cost)
select '33333333-3333-3333-3333-333333333333',
       '22222222-2222-2222-2222-222222222222', p.branch_uuid, 'RLS-TEST-LOT',
       current_date + 90, 1.00
from profiles p where p.uuid = '11111111-1111-1111-1111-111111111111';

-- Impersonate the seller: RLS applies to the `authenticated` role, and
-- auth.uid() reads the JWT claims injected below.
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';

do $$
declare
  seller uuid := '11111111-1111-1111-1111-111111111111';
  batch  uuid := '33333333-3333-3333-3333-333333333333';
  branch uuid;
  blocked boolean;
begin
  select branch_uuid into branch from profiles where uuid = seller;

  -- 1. seller CAN sell
  insert into inventory_movements (uuid, batch_uuid, branch_uuid, movement_type, quantity, user_uuid)
  values (gen_random_uuid(), batch, branch, 'sale', -1, seller);
  raise notice 'PASS 1/6 — seller CAN insert a sale movement';

  -- 2. seller CANNOT adjust
  blocked := false;
  begin
    insert into inventory_movements (uuid, batch_uuid, branch_uuid, movement_type, quantity, user_uuid)
    values (gen_random_uuid(), batch, branch, 'adjustment', 10, seller);
  exception when insufficient_privilege then blocked := true;
  end;
  if not blocked then raise exception 'FAIL 2/6 — seller was able to insert an adjustment'; end if;
  raise notice 'PASS 2/6 — seller CANNOT insert an adjustment (RLS blocked it)';

  -- 3. seller CANNOT record shrinkage
  blocked := false;
  begin
    insert into inventory_movements (uuid, batch_uuid, branch_uuid, movement_type, quantity, user_uuid)
    values (gen_random_uuid(), batch, branch, 'shrinkage', -5, seller);
  exception when insufficient_privilege then blocked := true;
  end;
  if not blocked then raise exception 'FAIL 3/6 — seller was able to insert a shrinkage'; end if;
  raise notice 'PASS 3/6 — seller CANNOT insert a shrinkage (RLS blocked it)';

  -- 4. seller CANNOT save an audit snapshot
  blocked := false;
  begin
    insert into inventory_audits (uuid, branch_uuid, user_uuid, counted_batches,
                                  line_accuracy, quantity_accuracy, differences)
    values (gen_random_uuid(), branch, seller, 1, 100, 100, 0);
  exception when insufficient_privilege then blocked := true;
  end;
  if not blocked then raise exception 'FAIL 4/6 — seller was able to save an audit snapshot'; end if;
  raise notice 'PASS 4/6 — seller CANNOT save an audit snapshot (RLS blocked it)';

  -- 6. seller CANNOT escalate their own role (profiles_self_update pins role/branch)
  blocked := false;
  begin
    update profiles set role = 'admin' where uuid = seller;
    if not found then blocked := true; end if;
  exception when insufficient_privilege then blocked := true;
  end;
  if not blocked then raise exception 'FAIL 6/6 — seller was able to escalate to admin'; end if;
  raise notice 'PASS 6/6 — seller CANNOT escalate their own role (RLS blocked it)';
end $$;

-- 5. the same adjustment succeeds for an admin. set_config() is used instead of
-- SET because it takes an expression (SET only accepts literals).
do $$
declare
  admin_id uuid;
  batch uuid := '33333333-3333-3333-3333-333333333333';
begin
  select uuid into admin_id from profiles where role = 'admin' order by created_at limit 1;
  perform set_config('request.jwt.claims',
                     json_build_object('sub', admin_id, 'role', 'authenticated')::text,
                     true);
  insert into inventory_movements (uuid, batch_uuid, branch_uuid, movement_type, quantity, user_uuid)
  select gen_random_uuid(), batch, p.branch_uuid, 'adjustment', 10, admin_id
  from profiles p where p.uuid = admin_id;
  raise notice 'PASS 5/6 — admin CAN insert an adjustment';
end $$;

reset role;
rollback;
