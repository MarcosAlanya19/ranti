-- Catalog cleanup: retire product_families and products.presentation, add
-- products.attributes, and rename the packaging catalog to say what it holds.
--
-- ORDERING IS DELIBERATE. This migration sits BETWEEN 013 (which created the
-- catalog) and 015 (multi-tenancy) because 015 must not add organization_uuid,
-- two policies and an index to a table that this migration deletes. 015 was
-- renumbered from 014 for exactly that reason: it had never reached any
-- database (`supabase migration list` reported an empty remote for it), so
-- reordering it cost nothing and keeps the chain readable end to end.
--
-- Re-run safety: every statement is guarded (if exists / if not exists / a
-- do-block that checks the catalog first), so a partial apply can be resumed
-- by re-running the whole file.

-- PRODUCT_FAMILIES REMOVAL --------------------------------------------------

-- Families never earned their keep. The grouping they were meant to express
-- ("all the sizes of Paracetamol jarabe") is already carried by the product
-- name plus a full-text search, and the ONE case that genuinely needed a
-- shared parent -- several package sizes of the same physical good -- is
-- modelled by product_packagings instead. A dimension nobody filters by is
-- just another column to keep in sync.
--
-- Dropping the column also drops its foreign key and idx_products_family:
-- Postgres removes every object that depends on a dropped column.
alter table products drop column if exists family_uuid;

-- Dropping the table takes its policies, its touch trigger and its membership
-- in the `powersync` publication with it -- publications track relations by
-- OID, so nothing has to be detached by name first.
drop table if exists product_families;

-- PRODUCTS.PRESENTATION REMOVAL ---------------------------------------------

-- `presentation` was free text ("Caja x 100", "Frasco 120ml") doing three
-- jobs at once: identity, packaging and size. 013 gave each of those a real
-- home -- identity to `name`, packaging to product_packagings, size to
-- base_unit + conversion_factor. Keeping the label as well would leave a
-- second, unvalidated source of truth for facts the schema already knows.
alter table products drop column if exists presentation;

-- PRODUCTS.ATTRIBUTES -------------------------------------------------------

-- Vertical-specific fields live here instead of as columns on the core
-- catalog: pharmacy needs concentración / vía de administración / registro
-- sanitario, a cafetería needs allergens and none of the above. Without this
-- bag, every new vertical means an ALTER TABLE on the table every other
-- vertical shares.
--
-- NOT NULL DEFAULT '{}' rather than nullable on purpose: readers should branch
-- on "this key is absent", never on "the whole bag is null".
alter table products add column if not exists attributes jsonb not null default '{}'::jsonb;

-- A jsonb column accepts arrays, strings and numbers too. Attributes are a
-- key/value bag, so anything else is corrupt data and is refused here rather
-- than crashing whichever reader dereferences it first.
alter table products drop constraint if exists products_attributes_is_object;
alter table products add constraint products_attributes_is_object
  check (jsonb_typeof(attributes) = 'object');

-- PACKAGING CATALOG RENAME --------------------------------------------------

-- `packaging_units` collided head-on with `products.base_unit`. One is the
-- metrological unit stock is counted in (unidad, ml, g -- a closed enum fixed
-- by SUNAT catálogo 03); the other is the KIND of grouping the goods are
-- handled in (caja, blíster, frasco -- an open, user-extensible catalog).
-- Two unrelated concepts both spelled "unit" is how someone eventually joins
-- the wrong one. `packaging_types` says what the table actually contains.
--
-- product_packagings.quantity -> conversion_factor for the same reason:
-- everywhere else in this schema `quantity` means "how many are moving"
-- (sale_items, inventory_movements). Here it meant "how many base units are
-- inside one of these", which is a conversion factor -- the name Odoo also
-- gives it, on uom.uom.factor.
--
-- Done NOW because right now it is free: product_packagings has no rows and
-- no UI writes to it yet. Once the packaging editor ships, the same rename
-- becomes a data migration with a client that must be deployed in lockstep.
--
-- POWERSYNC: renaming a replicated table requires redeploying the sync rules,
-- and the affected buckets then re-sync from scratch on every client. The
-- publication membership itself survives the rename untouched.

do $$
begin
  if to_regclass('public.packaging_units') is not null
     and to_regclass('public.packaging_types') is null then
    alter table packaging_units rename to packaging_types;
    -- Auto-generated names keep the old table's spelling after a rename;
    -- carrying them forward would leave `\d packaging_types` reading like a
    -- table that used to be something else.
    alter index packaging_units_pkey rename to packaging_types_pkey;
    alter policy packaging_units_read on packaging_types rename to packaging_types_read;
    alter policy packaging_units_admin_write on packaging_types rename to packaging_types_admin_write;
  end if;
end $$;

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'product_packagings'
      and column_name = 'packaging_unit'
  ) then
    alter table product_packagings rename column packaging_unit to packaging_type;
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'product_packagings'
      and column_name = 'quantity'
  ) then
    alter table product_packagings rename column quantity to conversion_factor;
  end if;
end $$;

-- Constraint names are generated from the column names at creation time and
-- do NOT follow a rename, so they are corrected here too. Cosmetic until an
-- error message quotes one of them at a user.
do $$
begin
  if exists (select 1 from pg_constraint
             where conname = 'product_packagings_product_uuid_packaging_unit_quantity_key') then
    alter table product_packagings
      rename constraint product_packagings_product_uuid_packaging_unit_quantity_key
      to product_packagings_product_type_factor_key;
  end if;

  if exists (select 1 from pg_constraint where conname = 'product_packagings_quantity_check') then
    alter table product_packagings
      rename constraint product_packagings_quantity_check
      to product_packagings_conversion_factor_check;
  end if;

  if exists (select 1 from pg_constraint where conname = 'product_packagings_packaging_unit_fkey') then
    alter table product_packagings
      rename constraint product_packagings_packaging_unit_fkey
      to product_packagings_packaging_type_fkey;
  end if;
end $$;

-- BASE UNIT FREEZE ----------------------------------------------------------

-- products.base_unit is the unit every conversion_factor is expressed in
-- (013_catalog_model.sql). Changing it once a packaging exists does not
-- change any factor -- it silently REDEFINES all of them. A product created
-- in `unidad` with "caja = 100" reads as "caja = 100 ml" the moment someone
-- edits the unit: no factor was touched, no error is shown, and the stock
-- starts lying. It is the same failure the packaging model already refuses
-- one level down, where redefining "blister = 10" must not redefine "caja".
--
-- Enforced with a COMPOSITE FOREIGN KEY -- the mechanism 013 already used for
-- the service guard, for the same reasons: a CHECK cannot reach another table,
-- and a trigger would hide a business rule in imperative code the app layer
-- never sees. It shows up in \d product_packagings and the FK engine enforces
-- it in BOTH directions:
--   * a packaging whose base_unit disagrees with its product finds no parent;
--   * changing products.base_unit orphans the parent key of every packaging
--     that product has, which NO ACTION refuses.
-- The unit is frozen for exactly as long as a packaging references it, and
-- thaws when the last one is gone -- which is what "frozen" should mean.
--
-- KNOWN LIMIT: packagings are soft-deleted (deleted_at), so the row survives a
-- delete in the UI and keeps the unit frozen. Deliberate for now; the
-- alternative is a hard delete, which costs the audit trail.
--
-- REQUIRED OF THE CLIENT: the packaging editor MUST write base_unit on insert,
-- copied from the product it attaches to. NOT NULL with no default is chosen
-- so a client that forgets fails on its first insert, rather than quietly
-- writing packagings that disagree with their own product.
--
-- The editor must ALSO block the unit field on a product that already has
-- packagings. This FK is a backstop, not a user interface: an UPDATE it
-- rejects returns 23503, which the upload connector classifies as permanent
-- and discards, so the edit would appear to succeed locally and then vanish.

-- The FK goes first: on a re-run it depends on the unique key dropped below.
alter table product_packagings drop constraint if exists product_packagings_base_unit_fkey;
alter table products drop constraint if exists products_uuid_base_unit_key;
alter table products add constraint products_uuid_base_unit_key unique (uuid, base_unit);

alter table product_packagings add column if not exists base_unit text;

-- No-op today (product_packagings has no rows); present so the file stays
-- re-runnable against a database that already has packagings.
update product_packagings pp
set base_unit = p.base_unit
from products p
where p.uuid = pp.product_uuid
  and pp.base_unit is null;

alter table product_packagings alter column base_unit set not null;

alter table product_packagings drop constraint if exists product_packagings_base_unit_fkey;
alter table product_packagings add constraint product_packagings_base_unit_fkey
  foreign key (product_uuid, base_unit) references products (uuid, base_unit);

-- PACKAGING MUST BE USABLE SOMEWHERE ----------------------------------------

-- 013 defaults both for_purchase and for_sale to false, which allows a
-- packaging that can be neither bought nor sold: a row that is invisible in
-- every screen of the app while still looking alive in the database. There is
-- no use for it, so it is refused here rather than debugged later.
--
-- Turning a packaging off is what `deleted_at` is for -- a soft delete keeps
-- the history and takes the row out of every query. Unchecking both boxes is
-- not a second, undocumented way to do the same thing.
alter table product_packagings drop constraint if exists product_packagings_usable_check;
alter table product_packagings add constraint product_packagings_usable_check
  check (for_purchase or for_sale);

-- PACKAGING LABEL -----------------------------------------------------------

-- An optional, human-written name for one packaging row: "Sixpack",
-- "Caja chica". Without it the UI can only DERIVE a label from the type and
-- the factor -- "Paquete x 6" -- which is not what anyone says at a counter,
-- and no derivation will ever produce "Sixpack".
--
-- This is NOT products.presentation coming back (dropped above). That was ONE
-- free-text column on the product standing in for its identity, carrying no
-- type, no factor and no price. This is a display alias ON a row that still
-- carries all three: the data stays structured and the label is additive.
-- Named `label`, not `name`, deliberately -- in this schema `name` means
-- identity (products.name, categories.name), and a packaging's identity is
-- still (packaging_type, conversion_factor). NULL means "derive it".
alter table product_packagings add column if not exists label text;

alter table product_packagings drop constraint if exists product_packagings_label_not_blank;
alter table product_packagings add constraint product_packagings_label_not_blank
  check (label is null or btrim(label) <> '');

-- PACKAGING CATALOG, TRIMMED TO THE BUSINESS --------------------------------

-- SUNAT Catálogo N.° 03 (Anexo N.° 8) lists 68 units. A botica MVP needs four,
-- and nothing is gained by seeding the other sixty-four: an unused catalog row
-- is a wrong answer waiting in a dropdown.
--
-- The four that survive are the ones that pass the packaging test — can I open
-- the big one and get the small one back?
--   caja    (BX)  open it, get pills or blisters
--   blister (U2)  open it, get pills          -- owner-verified against the
--                                                official catalogue
--   paquete (PK)  open it, get bottles or boxes; this is also how "un six" and
--                 "un 12" are expressed -- ('paquete', 6) and ('paquete', 12).
--                 The count lives in conversion_factor, not in the type name.
--   bolsa   (BG)  open it, get loose units (algodón, gasa)
--
-- REMOVED, and each for a reason:
--
--   frasco -- NOT a packaging at all. The owner counts frascos and never sells
--     millilitres ("es algo imposible medir mililitros"), so a frasco IS the
--     base unit, and its size belongs in the product's NAME the same way the
--     ml does. Leaving it here is worse than useless: it invites
--     ('frasco', 150) meaning 150 ml, which is the exact trap the base-unit
--     copy fix just closed, reopened one level down.
--
--   docena -- a QUANTITY (12), not a container, so ('paquete', 12) already
--     says it. This row was dropped once for that reason, restored when the
--     owner's demo showed a bodega selling by the dozen, and is now dropped
--     again because the scope is a pharmacy MVP. Recorded plainly rather than
--     tidied: the first removal was right for a botica, the restoration was
--     right for a different vertical, and this migration serves the botica.
--
--   saco -- no story in a pharmacy.
--
-- No INSERT is needed: all four keepers were already seeded by 013.

-- Fills the two codes 013 deliberately left NULL. Guarded on IS NULL so an
-- owner-corrected code is never overwritten here.
update packaging_types set sunat_code = 'PK' where code = 'paquete' and sunat_code is null;
update packaging_types set sunat_code = 'BG' where code = 'bolsa'   and sunat_code is null;

-- The NOT EXISTS guard keeps this safe against a database that already has
-- packagings: a referenced code is left alone instead of failing its FK.
delete from packaging_types
where code in ('frasco', 'docena', 'saco')
  and not exists (
    select 1 from product_packagings pp where pp.packaging_type = packaging_types.code
  );
