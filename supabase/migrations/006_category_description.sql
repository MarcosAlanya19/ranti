-- Category description: a free-text field shown alongside the product count
-- on the Categorías page.
--
-- ADDITIVE migration. Run manually in the Supabase SQL Editor after
-- 005_current_stock_value.sql. Nullable: existing categories predate this
-- column and have no description assigned yet.
--
-- Rationale (four-place offline rule): see docs/DESIGN_NOTES.md.

alter table categories add column if not exists description text;
