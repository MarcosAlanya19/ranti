-- Universal unit of measure for products.
--
-- ADDITIVE migration. Run manually in the Supabase SQL Editor after
-- 009_restrict_adjustments.sql. Written idempotent-friendly (if not exists
-- guard) since there is no migration runner here.
--
-- base_unit holds a real metrological unit only (closed set below) — NOT a
-- pharmaceutical dosage form ("tableta"/"cápsula") or serving vessel
-- ("taza"). Dosage form is deferred to a per-vertical JSONB attributes
-- column (out of scope here). inventory_movements.quantity is ALWAYS
-- expressed in the product's base_unit — no purchase-unit conversion yet
-- (that's the deferred ERPNext-style purchase_unit + factor).
--
-- All 13 existing products sell as countable units, so default 'unidad' is
-- correct for backfill.

alter table products add column if not exists base_unit text not null default 'unidad'
  check (base_unit in ('unidad', 'g', 'kg', 'ml', 'l'));
