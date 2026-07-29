-- Profile self-service: lets a signed-in user edit their OWN full_name
-- (the Profile screen's "Datos personales" section) without being able to
-- escalate privileges or move themselves to another branch.
--
-- ADDITIVE migration. Run manually in the Supabase SQL Editor after
-- 006_category_description.sql.
--
-- Gap being closed: 001_initial_schema.sql only ships profiles_read (own row
-- or admin) and profiles_admin_write (admin only, for all). There was no
-- policy letting a non-admin UPDATE their own row at all.
--
-- Postgres RLS note: multiple permissive policies for the same command are
-- OR'd together. This policy is additive to profiles_admin_write — an admin
-- still matches profiles_admin_write (my_role() = 'admin') and keeps
-- unrestricted write access; this policy only widens access for the row
-- owner. Both my_role() and my_branch() (defined in 001_initial_schema.sql)
-- are STABLE, so within this UPDATE statement they evaluate once against the
-- pre-update snapshot — meaning the WITH CHECK below compares the proposed
-- new role/branch_uuid against the row's value BEFORE this statement, which
-- is exactly what pins them: a seller can rename themselves but any attempt
-- to also change role or branch_uuid in the same UPDATE fails the check.
create policy profiles_self_update on profiles
  for update to authenticated
  using (uuid = auth.uid())
  with check (uuid = auth.uid() and role = my_role() and branch_uuid = my_branch());
