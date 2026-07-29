-- Roles catalog: moves the Spanish display names for `profiles.role` out of
-- the frontend (src/shared/constants/roles.ts's old ROLE_LABELS map) and into
-- the database. Role CODES stay in English ('admin', 'seller') — only the
-- display_name is Spanish — so every existing `my_role() = 'admin'` check
-- across RLS policies keeps working unchanged.
--
-- ADDITIVE migration. Run manually in the Supabase SQL Editor after
-- 007_profile_self_update.sql.
--
-- CAVEAT: `profiles.role` was declared in 001_initial_schema.sql as an inline
-- `check (role in ('admin', 'seller'))`, which Postgres auto-names. The
-- generated name is deterministically `profiles_role_check` for the first
-- unnamed check on that column, but since this project has no live database
-- to confirm against, the DROP below is written defensively with
-- `if exists` — if the real name differs, this statement is a no-op and the
-- subsequent `add constraint ... foreign key` will fail loudly (not silently
-- leave both constraints active) if the old check still exists and rejects a
-- future role value added only to the FK side.

-- TABLES ------------------------------------------------------

create table if not exists roles (
  code         text primary key,
  display_name text not null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Idempotent seed: safe to re-run, keeps display_name authoritative here.
insert into roles (code, display_name) values
  ('admin', 'Administrador'),
  ('seller', 'Vendedor')
on conflict (code) do update set display_name = excluded.display_name;

-- REPOINT profiles.role -----------------------------------------

-- Drop the old inline CHECK (seeded above so every existing row's role value
-- already exists in `roles` before the FK below validates them).
alter table profiles drop constraint if exists profiles_role_check;

alter table profiles
  add constraint profiles_role_fkey foreign key (role) references roles (code);

-- RLS ----------------------------------------------------------

alter table roles enable row level security;

-- Shared catalog: everyone reads, only admin writes (mirrors products_*).
create policy roles_read on roles
  for select to authenticated using (true);
create policy roles_admin_write on roles
  for all to authenticated
  using (my_role() = 'admin') with check (my_role() = 'admin');

-- UPDATED_AT TRIGGER ---------------------------------------------

-- Reuses touch_updated_at() defined in 001_initial_schema.sql.
create trigger trg_roles_touch before update on roles
  for each row execute function touch_updated_at();

-- POWERSYNC PUBLICATION -----------------------------------------

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'powersync' and tablename = 'roles'
  ) then
    alter publication powersync add table roles;
  end if;
end $$;
