-- Restrict stock-correcting writes to admins: this is the database-side half
-- of the Ajustes/Auditoría admin-only feature (the UI half hides the routes
-- and nav items — this migration is what makes hiding them a real security
-- boundary rather than decoration). Control-internal rationale: whoever sells
-- and receives stock must not also be able to silently correct or shrink it
-- without a second role checking in — otherwise the kardex stops being a
-- trustworthy audit trail.
--
-- ADDITIVE migration. Run manually in the Supabase SQL Editor after
-- 008_roles_catalog.sql.

-- KARDEX: sellers keep selling + receiving stock; adjustment/shrinkage
-- require admin. Append-only is preserved — no update/delete policies added.
drop policy if exists movements_insert on inventory_movements;
create policy movements_insert on inventory_movements
  for insert to authenticated
  with check (
    branch_uuid = my_branch() and user_uuid = auth.uid()
    and (movement_type in ('sale', 'purchase_entry') or my_role() = 'admin')
  );

-- INVENTORY AUDITS (physical counts): restrict inserts to admins. Read policy
-- is untouched so sellers keep seeing audit history for their branch.
drop policy if exists inventory_audits_insert on inventory_audits;
create policy inventory_audits_insert on inventory_audits
  for insert to authenticated
  with check (
    branch_uuid = my_branch() and user_uuid = auth.uid() and my_role() = 'admin'
  );
