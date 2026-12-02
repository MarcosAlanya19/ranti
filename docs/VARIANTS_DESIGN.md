# Product Variants — Technical Design

Design for introducing `product_variants` (one product, many sellable SKUs at
different prices) so Ranti generalizes beyond the pharmacy vertical (cafeterias:
`Café` → chico/mediano/grande). Decisions here are final; implementation is a
mechanical execution of sections 3 and 9.

**Scope note.** The thesis (quasi-experimental pretest/postest, 2 branches in
Huanta) measures OE.1/OE.2/OE.3 from this same database. Section 9 states which
slices may land before the defense and which may not. The gating criterion is
not code correctness — it is that a pretest/postest design requires the
measurement instrument to stay constant across both measurements.

---

## 1. Model

```sql
create table product_variants (
  uuid            uuid primary key default gen_random_uuid(),
  product_uuid    uuid not null references products (uuid),
  code            text not null unique,      -- sellable SKU / barcode
  label           text not null,             -- "caja x 100 tabletas", "grande"
  unit_price      numeric(10,2) not null check (unit_price >= 0),
  purchase_unit   text,                      -- packaging for buying (from 011)
  purchase_factor numeric(10,3) check (purchase_factor > 0),
  status          text not null default 'active' check (status in ('active','inactive')),
  sort_order      integer not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz,
  unique (product_uuid, label)
);
```

Soft delete (`deleted_at`) is kept: `batches.variant_uuid` will be a `not null`
FK, so a hard delete would orphan lots — the same reason
`softDeleteProduct`/`softDeleteCategory` exist (DESIGN_NOTES, R1b).
`sort_order` exists so chico/mediano/grande render in that order, not
alphabetically.

### Field placement

| Field | Lives on | Why |
|---|---|---|
| `name`, `description`, `category_uuid` | product | One family, one name and one taxonomy node. |
| `base_unit` | **product** | See rule below. |
| `code` | **both** | `products.code` is `unique not null` in 001 and is searched by 4 repositories; it stays as the family code. `product_variants.code` is the SKU the POS actually scans. Search matches either. |
| `status` | **both** | Product status retires the whole family (a discontinued molecule); variant status retires one size (cafeteria drops "grande", keeps the rest). Effective sellability = `p.status = 'active' AND v.status = 'active'`. |
| `unit_price` | **variant** | A variant *is* a price point — this is the whole feature. |
| `presentation` | **variant**, renamed `label` | Same semantic field, better name; see §8. |
| `purchase_unit`, `purchase_factor` | **variant** | These describe how one SKU is bought. Two variants of one product are bought in different packs almost by definition; product-level would force one packing rule on every size. Migration 011 lands them on `products` (correct in a one-variant world) and slice 1 moves them to variants in the same backfill. |
| `unit_cost` | batch (unchanged) | Already per-lot; cost varies per purchase, not per SKU. |

**Rule: one product, one `base_unit`.** Two variants of the same product may
**not** differ in `base_unit`. Rejected because `inventory_movements.quantity`
is always expressed in the product's `base_unit` (migration 010) and movements
roll up per product in `current_stock` and in `calculateStockAccuracy`'s
quantity-weighted metric — mixing `ml` and `unidad` under one product would sum
incommensurable numbers and silently corrupt OE.1. Apparent unit differences
("frasco 250 ml" vs "frasco 500 ml") are expressed as `purchase_factor` over
one shared base unit.

---

## 2. FK re-plumbing

**`batches.product_uuid` → `batches.variant_uuid`. Batches move to variant
level.** The argument is FEFO correctness: a lot is a physical object with one
expiry date and one unit cost, and a box of "Paracetamol caja x 100" is a
different physical object from a blister of "Paracetamol x 10".
`getAvailableBatches` feeds `pickBatchesFEFO` for one cart line = one thing the
customer buys at one price; if batches stayed product-level, FEFO would allocate
across sizes and decrement the wrong physical stock. Secondary: 001's
`unique (product_uuid, branch_uuid, batch_number)` would collide across sizes
sharing a manufacturer lot code.

Everything else is untouched:

| Table | Change | Why |
|---|---|---|
| `inventory_movements` | none | Batch-keyed. Reaches the variant transitively. |
| `sale_items` | none | Already `batch_uuid` → variant. `branch_uuid` is denormalized there only because sync-rule queries cannot JOIN; no sync rule or RLS policy needs `variant_uuid`, so adding it would be denormalization with no reader. |
| `expiry_alerts` | none | Batch-scoped by definition (unique index on `batch_uuid`, 002). |
| `inventory_audits` | none | Stores aggregate accuracy per branch snapshot; carries no product reference at all. |

Net schema delta: **one new table plus one new column on `batches`.** That the
append-only kardex never learns about variants is what makes rollback lossless
(§3).

---

## 3. Data migration — `012_product_variants.sql`

Default-variant strategy: every existing product gets exactly one variant
backfilled from its own current fields, so all pre-migration data becomes
one-variant data and nothing changes semantically.

Variant uuids are derived deterministically as `md5('variant:' || p.uuid)::uuid`
so the backfill is idempotent and re-runnable, and so the FK backfill on
`batches` needs no join table. (Not a spec-compliant v4 — acceptable because
it's only ever produced by this migration; client-created variants use
`crypto.randomUUID()` per PROJECT_SPEC section 2.)

1. `create table product_variants` (+ RLS, `trg_product_variants_touch`,
   `alter publication powersync add table` do-block, per 004/008's pattern).
2. Backfill one variant per product — **including soft-deleted products**,
   copying their `deleted_at`; skipping them would break step 6's `not null` FK
   for their existing lots:
   ```sql
   insert into product_variants
     (uuid, product_uuid, code, label, unit_price, purchase_unit,
      purchase_factor, status, deleted_at)
   select md5('variant:' || p.uuid::text)::uuid, p.uuid, p.code,
          coalesce(nullif(trim(p.presentation), ''), 'Estándar'),
          p.unit_price, p.purchase_unit, p.purchase_factor, p.status, p.deleted_at
   from products p
   on conflict (uuid) do nothing;
   ```
3. `alter table batches add column variant_uuid uuid references product_variants (uuid);`
   (nullable for now).
4. `update batches set variant_uuid = md5('variant:' || product_uuid::text)::uuid;`
   The map is total because step 2 produced exactly one variant per product.
5. **Verification gate** — run §4's queries. Do not continue if any returns rows.
6. `alter table batches alter column variant_uuid set not null;`
7. Swap the uniqueness rule and index:
   `drop constraint batches_product_uuid_branch_uuid_batch_number_key`,
   `add unique (variant_uuid, branch_uuid, batch_number)`,
   `create index idx_batches_variant on batches (variant_uuid)`.
8. Keep `batches.product_uuid`, and add a `before insert or update` trigger that
   sets it from the variant. New writers supply only `variant_uuid`; every
   pre-existing query and every not-yet-updated client keeps reading
   `product_uuid` correctly. This single step is what makes slice 1 shippable
   behind unchanged UI.
9. `alter table products alter column unit_price set default 0;` — the column is
   `not null` with no default, so the client cannot stop writing it (§8) until it
   has one.
10. `create or replace view current_stock` appending `variant_uuid` (§4).

**Rollback.** Every step is additive except 7. Reverse order: restore the old
unique constraint, drop the trigger, `drop column batches.variant_uuid`,
`create or replace view current_stock` back to 005's body, `drop table
product_variants`. No `inventory_movements`, `sale_items`, `sales` or
`inventory_audits` row is read or written by 012, so rollback cannot lose
transactional data — only the (regenerable) variant catalog.

**Live thesis data** needs no manual work: steps 2 and 4 are the whole
migration for it. **`supabase/seed/thesis_dataset.sql`** does need patching in
the same PR (its `batches` insert would violate step 6): add a
`product_variants` insert with fixed uuids in the file's existing style
(`d1a00000-…-0000000000NN`), and change the batches insert to `variant_uuid`.
That file is a dev/reset instrument, not the live database, so patching it is a
code change, not a data migration.

---

## 4. Views, jobs, and equivalence proof

These are the thesis's measurement instruments. Three of the four need **no
change at all**, which is the strongest property of this design:

| Instrument | Indicator | Change |
|---|---|---|
| `weekly_expired_products` | OE.2 | **None.** Reads only `batches.branch_uuid/expiry_date/deleted_at`. |
| `generate_expiry_alerts()` + pg_cron | OE.2 | **None.** Reads only `batches` and `inventory_movements`, both batch-keyed. |
| `avg_sale_registration_time` | OE.3 | **None.** Reads only `sales`. |
| `current_stock` | OE.1 | Additive only: append `b.variant_uuid` to the select list and the `group by`. `product_uuid` stays (the dashboard's `fetchCurrentStock` selects it by name), so `create or replace view` is legal — no column is removed or reordered until §8's cleanup migration, which must use `drop view` + `create view`. |

`calculateStockAccuracy` / `buildAuditSnapshot` (OE.1's client side) operate on
per-batch lines. Batches keep their uuids and their movements, so
`lineAccuracyPercent` and `quantityPrecisionPercent` are bit-identical across
the migration by construction.

**Equivalence verification.** Before step 5 of §3, snapshot per-product
aggregates; after, diff them. Any row returned blocks the migration.

```sql
-- BEFORE migration
create table _stock_baseline as
select branch_uuid, product_uuid, sum(stock) as stock, sum(value) as value
from current_stock group by 1, 2;

-- AFTER steps 1–4 (and after the view change): must return 0 rows
select *
from (select branch_uuid, product_uuid, sum(stock) stock, sum(value) value
      from current_stock group by 1, 2) post
full outer join _stock_baseline base using (branch_uuid, product_uuid)
where base.stock is distinct from post.stock
   or base.value is distinct from post.value;

-- Structural invariants: each must return 0
select count(*) from batches where variant_uuid is null;
select count(*) from batches b join product_variants v on v.uuid = b.variant_uuid
  where v.product_uuid <> b.product_uuid;
select count(*) from products p
  where not exists (select 1 from product_variants v where v.product_uuid = p.uuid);
select count(*) from product_variants v
  group by v.product_uuid having count(*) <> 1;  -- pre-slice-3 only
```

Also re-run the three indicator views pre/post and diff row-for-row; per the
table above they must be byte-identical, since none of their inputs change.

---

## 5. RLS

`product_variants` is global catalog data like `products` and `categories`, so
it mirrors `products_read` / `products_admin_write` **exactly** — read for every
authenticated user, write for admins only, via `for all`:

```sql
alter table product_variants enable row level security;

create policy product_variants_read on product_variants
  for select to authenticated using (true);
create policy product_variants_admin_write on product_variants
  for all to authenticated
  using (my_role() = 'admin') with check (my_role() = 'admin');
```

Soft delete rides the `for all` policy as a plain `UPDATE` → PATCH, exactly like
`softDeleteProduct` (DESIGN_NOTES, R1b). `batches_insert` / `batches_update`
check only `branch_uuid = my_branch()` and never reference `product_uuid`, so
adding `variant_uuid` requires **no policy change on `batches`**.

---

## 6. Sync

**Bucket: `global`**, beside `branches` / `products` / `categories` / `roles`.
Variants are not branch-scoped — every seller's SQLite must contain every
sellable SKU. Not `by_branch`.

Four-place checklist (DESIGN_NOTES, R1a) for `product_variants`:

| # | Place | Change |
|---|---|---|
| 1 | `supabase/migrations/012_*.sql` | table + RLS + trigger + publication; `batches.variant_uuid` |
| 2 | `sync_rules.yaml` **and** `powersync/sync-config.yaml` (kept identical) | `global`: `SELECT uuid AS id, product_uuid, code, label, unit_price, purchase_unit, purchase_factor, status, sort_order FROM product_variants WHERE deleted_at IS NULL`; `by_branch`: add `variant_uuid` to the `batches` select |
| 3 | `src/lib/powersync/schema.ts` | `productVariants` table (+ `deleted_at: column.text`, client-write-only, same rationale as `products`); `variant_uuid: column.text` and a `variant` index on `batches` |
| 4 | `src/lib/powersync/tables.ts` | `PRODUCT_VARIANTS: 'product_variants'` |

No `uploadMapping.ts` change: every new column is TEXT/REAL/INTEGER, not the
SQLite-boolean case `BOOLEAN_COLUMNS` exists for.

**Transition window, two directions.**

- *Old client, new server.* An old bundle has no `product_variants` in its
  `AppSchema`, so the extra bucket data is simply not materialized locally — it
  does not crash. The old bundle keeps reading `batches.product_uuid` (still
  present, kept in step 8's trigger) and `products.unit_price`/`presentation`
  (still present, still written by that bundle). Nothing breaks. This is the
  reason §8's columns are not dropped in 012.
- *New client, stale local DB.* `batches.variant_uuid` and the whole
  `product_variants` table are locally empty until the bucket re-syncs under the
  new sync rules. Handle it at the repository boundary, the same technique
  `toBaseUnit` used for the `base_unit` null-window: read queries use
  `LEFT JOIN product_variants v ON v.id = b.variant_uuid` with
  `COALESCE(v.label, p.presentation)` and `COALESCE(v.unit_price, p.unit_price)`,
  so a not-yet-synced client renders pre-variant values rather than blanks. The
  POS grid (slice 4) additionally renders an explicit "catálogo sincronizando"
  empty state when `product_variants` is empty, instead of a silently empty
  product list.

---

## 7. Client architecture — per-module impact

POS UX decision: **flattened, one card per variant.** The grid is already a flat
`auto-fill minmax(260px)` list keyed by `product.uuid`; one card per variant
keeps "add to cart" a single click. A nested expand-then-pick step would add an
interaction to every sale, and sale duration *is* OE.3 — extra taps degrade the
measured indicator directly. A variant is also exactly the entity that has a
price and a stock number, which is what the card already shows. Card title stays
the product name; the subtitle switches from `presentation` to `label`, so this
is a data-source swap, not a layout redesign. Ordering: `p.name, v.sort_order`.

Requirement confirmed by the owner (2026-07-31): the pilot pharmacies sell
sealed boxes both at proportional price (factor × unit price) and at their own
discounted price, case by case. Per-variant `unit_price` covers both with one
mechanism — which is why no interim `package_price` column or POS price
override should be built before this design lands. Until slice 4, the
operating rule is: proportional box sales are entered as quantity = factor;
discounted box pricing stays off-system during the thesis measurement window
(changing the priced offering mid-experiment would confound the sales data).

| Module | Files | Change | Size | Slice |
|---|---|---|---|---|
| products | `repository.ts`, `useProducts.ts`, `ProductsPage`, `ProductForm`, `domain/schemas.ts`, new `VariantsEditor` | `ProductForm` loses Precio/Presentación and gains a repeated-rows variant editor (label, code, price, purchase pack, status) inside the existing `Modal`; variant CRUD + soft delete in `repository.ts`; `productStockByBranchQuery` groups by `variant_uuid`, rolled up per product for the list's Stock column | L | 3 |
| sales / POS | `repository.ts`, `domain/cart.ts`, `domain/fefo.ts`, `hooks/useSale.ts`, `NewSaleModal`, `SaleTicket` | `posProductListQuery` → `posVariantListQuery` (row per variant, stock subquery on `bt.variant_uuid = v.id`); `CartLine.productUuid` → `variantUuid` + `variantLabel`; `BatchStock.productUuid` → `variantUuid`; `InsufficientStockError.productUuid` → `variantUuid`; `getAvailableBatches(variantUuid, branchUuid)`; `useSale`'s three cart keys; `saleDetailQuery` gains one join hop. Domain tests are pure renames | L | 4 |
| inventory — entradas/ajustes | `repository.ts`, `domain/batch.ts`, `domain/schemas.ts`, `PurchaseEntryForm`, `AdjustmentForm`, `usePurchaseEntry`, `useAdjustment` | `searchProductsQuery` searches variants (`v.code`/`p.name`/`p.code`); `productByUuidQuery` → `variantByUuidQuery`; `getBatchesWithStock(variantUuid, …)`; `NewBatchInput.productUuid` → `variantUuid`; `productUuid` field renamed in all three zod schemas; pickers show "Producto · label" | M | 4 |
| inventory — kardex | `getKardex`, `KardexView` | `getKardex(variantUuid, branchUuid)` (join on `b.variant_uuid`); header shows product + variant label | S | 4 |
| inventory — stock / conteo / auditoría | `stockOverviewQuery`, `getAllStockByBatch`, `StockView`, `PhysicalCountView` | Both queries gain the variants join and a `variant_label` column; count lines group by variant. `domain/stockAccuracy.ts` and `domain/auditSnapshot.ts` unchanged (batch-keyed) | S | 2 |
| alerts | `repository.ts` (`ALERT_SELECT`) | Join chain becomes `expiry_alerts → batches → product_variants → products`; row gains `variant_label`. `domain/severity.ts` unchanged | S | 2 |
| dashboard | `repository.ts`, `useDashboard.ts`, `domain/aggregation.ts` | `fetchCurrentStock` selects `variant_uuid`; a variants fetch feeds the name map; `productNameOf` → label-aware. **`aggregateStockValueByProduct` keeps rolling up per product**, appending the variant label only when a product has more than one variant — this keeps OE.1's reported figures comparable across the migration boundary | S–M | 2 |

Layer rules (PROJECT_SPEC §6) are unaffected: all SQL stays in each feature's
`repository.ts`, `domain/` stays React-free and lib-free, and the existing
duplicated-SELECT precedent (DESIGN_NOTES) means each feature keeps its own
variant search rather than widening another feature's barrel.

---

## 8. What dies

| Column | Superseded by | Path |
|---|---|---|
| `products.presentation` | `product_variants.label` | stop writing (slice 3) → drop (slice 5) |
| `products.unit_price` | `product_variants.unit_price` | needs `set default 0` first (§3 step 9) → stop writing (slice 3) → drop (slice 5) |
| `products.purchase_unit`, `products.purchase_factor` | variant-level equivalents | 011 lands them product-level; 012 copies them to variants; stop writing (slice 3) → drop (slice 5) |
| `batches.product_uuid` | `batches.variant_uuid` | trigger-maintained (§3 step 8) → drop (slice 5) |

`products.code` does **not** die — it stays as the family code (§1).

Drop order in slice 5 is load-bearing and one-way: **(1)** remove the column
from both sync YAMLs, **(2)** remove it from `schema.ts` and deploy that bundle,
**(3)** `alter table … drop column` in Postgres. Dropping in Postgres while a
sync rule still selects the column breaks the replication query for *every*
client at once. `current_stock` must be rebuilt with `drop view` +
`create view` in that migration (removing `product_uuid` is not a legal
`create or replace`), and the dashboard's `fetchCurrentStock` select list
updated in the same slice.

---

## 9. Phasing

Each slice leaves the app fully working and is independently shippable.

| # | Slice | Contents | Size | Pre-defense |
|---|---|---|---|---|
| 1 | Schema + backfill, UI unchanged | Migration 012 (§3) end to end, four-place registration (§6), verification queries (§4). Client reads nothing new yet | M | **Safe.** Purely additive; every existing query and every deployed bundle keeps working; single reverse migration rolls it back losslessly |
| 2 | Read paths | Variant label surfaced in stock, kardex, alerts, dashboard via `LEFT JOIN` + `COALESCE`; no write path changes | M | **Safe.** Display-only. Re-run §4's equivalence query after deploy since the dashboard's OE.1 numbers now travel through the new join |
| 3 | Write paths — catalog | Variants editor in `ProductsPage`; variant CRUD + soft delete; `createProduct`/`updateProduct` stop writing `presentation`/`unit_price`/`purchase_*` | L | **Not safe.** First slice where a row's price/label exists *only* in the new table. A rollback after this point leaves catalog rows the old bundle cannot price. Land after the postest window closes |
| 4 | Write paths — inventory + POS | `buildBatch`/entries/adjustments write `variant_uuid`; FEFO, cart and `useSale` keyed on variant; POS grid one card per variant | L | **Not safe.** Rewires the OE.3 sale-registration flow and the FEFO allocation OE.1's kardex derives from. Changing the instrument between pretest and postest invalidates the comparison even if the new code is correct |
| 5 | Cleanup | Stop syncing then drop the §8 columns; rebuild `current_stock` without `product_uuid` | S | **Not safe.** Irreversible, and it removes the compatibility columns that make slices 1–2 rollback-safe |

Rule: slices 1–2 are additive and instrument-preserving; slices 3–5 change what
the researcher writes and how a sale is registered. Ship 1–2 whenever; hold 3–5
until after the defense.

---

## 10. Cafeteria fit

`Café` as one product (`base_unit = 'unidad'`, one category) with three variants
— `chico` / `mediano` / `grande`, `sort_order` 1/2/3, three prices, three SKUs.
Per-variant pricing is the cafeteria's entire requirement, and it is exactly the
field §1 moves. The POS renders three cards; `pickBatchesFEFO` over a single
batch per variant returns one allocation and behaves identically.

The one rough edge is expiry, not variants. `batches.expiry_date` is
`date not null`, and stock only exists where a batch exists, so a
non-perishable variant needs one open-ended batch per (variant, branch) with a
sentinel far-future date. That is a workaround, and the intended fix is a later
`products.tracks_expiry boolean` that makes `expiry_date` nullable and lets
`generate_expiry_alerts()` and `weekly_expired_products` skip untracked
products. It is out of scope here, and it is **orthogonal**: that change touches
`batches` and the expiry job only, and requires no change to anything in this
document. Until it lands, sentinel dates degrade gracefully — a far-future
expiry produces no alert and never appears in `weekly_expired_products`.
