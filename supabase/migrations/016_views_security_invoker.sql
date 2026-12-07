-- Closes public read access to the three indicator views.
--
-- A view without security_invoker runs with its owner's permissions, so the
-- RLS of batches / inventory_movements / sales was never applied to whoever
-- queried it. Verified on 2026-12-07: all three were readable over the REST
-- API with only the public anon key, including current_stock.unit_cost/value.
--
-- Independent of 014 and 015 (neither touches these views): it was run by hand
-- in the remote SQL Editor on 2026-12-07, BEFORE 014 and 015. Safe to re-run.
--
-- Any later migration that drops and recreates one of these views must repeat
-- both statements for it.

alter view current_stock set (security_invoker = true);
alter view weekly_expired_products set (security_invoker = true);
alter view avg_sale_registration_time set (security_invoker = true);

revoke all on current_stock, weekly_expired_products, avg_sale_registration_time from anon;
