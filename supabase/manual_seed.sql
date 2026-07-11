-- Manual seed for Ranti (run in the Supabase SQL Editor AFTER creating auth users).
-- Not an automatic migration: profile rows depend on auth.users UUIDs created by hand.

-- 1) Branches (adjust names/addresses to the real ones)
insert into branches (uuid, name, address) values
  (gen_random_uuid(), 'Sede Centro', 'Jr. ejemplo 123, Huanta'),
  (gen_random_uuid(), 'Sede Mercado', 'Av. ejemplo 456, Huanta');

-- See the generated branch uuids:
select uuid, name from branches;

-- 2) Profiles: one row per auth user.
-- Get each user's UUID from Dashboard > Authentication > Users (or: select id, email from auth.users;)
-- Replace the placeholders below before running.
insert into profiles (uuid, branch_uuid, role, full_name) values
  ('AUTH_USER_UUID_ADMIN',  'BRANCH_UUID', 'admin',  'Nombre Apellido'),
  ('AUTH_USER_UUID_SELLER', 'BRANCH_UUID', 'seller', 'Nombre Apellido');
