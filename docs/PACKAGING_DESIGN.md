# Product Packaging — Technical Design

Design for `packaging_units` + `product_packagings`: a catalog-backed,
multi-level packaging model usable for **both** purchase and sale. It replaces
the free-text `products.purchase_unit` from migration 011 and, as §2 argues,
absorbs most of what `docs/VARIANTS_DESIGN.md` was written to solve. Decisions
here are final.

**Scope note.** The thesis (quasi-experimental pretest/postest, 2 branches in
Huanta) measures OE.1/OE.2/OE.3 from this same database. §9 states which slices
may land before the defense. The gate is not code correctness — a
pretest/postest design requires the measurement instrument to stay constant
across both measurements.

---

## 1. Problem and evidence

**Defect 1 — the unit is free text.** `011_product_purchase_unit.sql:15` adds
`purchase_unit text` with no catalog and no constraint; `ProductForm.tsx:62-66`
renders it as a `TextField` placeholdered `"Ej.: caja, blíster, saco"`. "caja",
"Caja", "cajita" and "CJA" become four distinct values — no grouping, no report,
no cross-product comparison.

**Defect 2 — exactly one level.** 011 allows one `(purchase_unit,
purchase_factor)` pair per product, all-or-nothing via
`products_purchase_unit_pair` (011:26-27). A pharmacy in Huanta sells **caja →
blíster → pastilla** and often buys at a fourth level. One pair cannot express
that.

| Reference | Shape | Property copied here |
|---|---|---|
| Odoo `product.packaging` | N rows per product | Contained quantity **always in the product's base UoM**; independent Sales / Purchase flags; optional barcode |
| ERPNext `UOM` + `UOM Conversion Detail` | Global master doctype + per-item child rows | The catalog is global; the **stock ledger always posts in the item's stock UoM**, whatever UoM the transaction used |

Both properties already hold in Ranti: `010_product_base_unit.sql` fixes a
closed set of base units, and `inventory_movements.quantity` is `integer not
null` in the product's base unit (`001:61`).

---

## 2. Packaging vs. variants — and what this does to `VARIANTS_DESIGN.md`

### 2.1 The boundary

> **Packaging** = one physical stock pool, several groupings of it.
> **Variant** = physically distinct items, each with its own lots, expiries and
> unit costs.

100 tablets inside a sealed box **are** 100 tablets from the same pool. Selling
"1 caja" posts `-100` in base units against the same batches FEFO would have
picked for 100 loose tablets. Packaging therefore **never touches `batches`,
FEFO, or the kardex**.

- Paracetamol caja x100 / blíster x10 / pastilla → **packaging**. One lot, one
  expiry, one unit cost; the box is a wrapper, not a different object.
- Alcohol 250 ml vs. Alcohol 1 L → **variant**. Two manufactured goods, two lot
  codes, two expiries, two costs; neither is a grouping of the other.
- Café chico / mediano / grande → **packaging**. One pool of brewed coffee
  measured in `ml`; the sizes are draws from it, priced independently.

### 2.2 Review of `VARIANTS_DESIGN.md`

`VARIANTS_DESIGN.md:68-76` justifies moving `batches.product_uuid` →
`variant_uuid` with exactly the case this boundary reclassifies: *"a box of
'Paracetamol caja x 100' is a different physical object from a blister of
'Paracetamol x 10'"*. It is not — it is the same lot in different wrapping, and
splitting batches by wrapping fragments one physical pool into
non-interchangeable buckets, the opposite of correct FEFO.

| `VARIANTS_DESIGN.md` decision | Status under packaging |
|---|---|
| §1 `purchase_unit` / `purchase_factor` on variants | **Superseded.** Both die with 011 (§4). |
| §1 `unit_price` on variants | **Narrowed.** Price lives on the packaging row for every grouping case; variant price survives only for genuinely distinct goods. |
| §1 "one product, one `base_unit`" | **Intact, reinforced.** Packaging quantities are expressed in that unit; the rule now carries two features. |
| §1 `presentation` → `label` | **Narrowed.** For pharmacy rows, `presentation` ("caja x 100 tabletas") is superseded by rendered packaging, not by a variant label. |
| §2 `batches.product_uuid` → `variant_uuid` | **Superseded for the box case.** Still correct for true variants, no longer urgent. |
| §7 owner requirement 2026-07-31 (boxes at proportional *and* discounted price) | **Superseded.** `product_packagings.unit_price` (§3.3) covers both; §7's interim "discounted box pricing stays off-system" rule retires with Phase D. |
| §7 flattened POS grid, one card per sellable thing | **Intact, adopted verbatim** by §6, for the same OE.3 reason. |
| §8 death of `products.unit_price` | **Intact but re-scoped.** It must survive as the base-unit price: proportional packaging pricing multiplies it. |
| §3 migration number 012 / §9 phasing | **Superseded.** 012 is claimed by packaging (§4); variants renumber and re-slice. |
| §10 cafeteria fit | **Superseded.** §10 below shows chico/mediano/grande is packaging. |

### 2.3 Verdict

**Packaging wins and ships first.** The caja/blíster/pastilla case does **not**
need variants; neither does the flagship cafeteria example. Afterwards the
residual justification for `product_variants` is a small set of genuinely
distinct goods, and for those the remaining value is *grouping sibling SKUs
under one family name* — not pricing (packaging has it), not stock (products
have it). That is a weak case for a new table plus a `batches` FK re-plumb plus
a five-slice migration. **Before resuming variants, evaluate a
`products.family_uuid` self-FK instead.**

Sections of `VARIANTS_DESIGN.md` needing amendment (not edited here): §1
field-placement rows `unit_price`, `presentation`, `purchase_unit`/
`purchase_factor`; §2 opening rationale; §3 migration number and the two
`purchase_*` columns in the step-2 backfill; §7 owner-requirement paragraph and
the products/POS impact rows; §8 rows 1–3; §9 slice contents; §10 in full.

---

## 3. Schema

### 3.1 `packaging_units` — global catalog

Modeled on `roles` (`008_roles_catalog.sql`), not on `categories`: text `code`
primary key, idempotent seed, **no `deleted_at`**, no per-row user ownership.

```sql
create table if not exists packaging_units (
  code         text primary key,
  display_name text not null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
```

`code` is the stable ASCII value referenced by FK (`blister`, not `blíster`) —
the same split 008:1-5 makes for role codes; `display_name` is the Spanish word
shown in selects and cards. No `deleted_at`, for the reason `roles` has none: an
FK-referenced code cannot be hidden without orphaning readers.

### 3.2 `product_packagings`

```sql
create table if not exists product_packagings (
  uuid           uuid primary key default gen_random_uuid(),
  product_uuid   uuid not null references products (uuid),
  packaging_unit text not null references packaging_units (code),
  quantity       numeric(12,3) not null check (quantity > 0),
  for_purchase   boolean not null default true,
  for_sale       boolean not null default false,
  unit_price     numeric(10,2) check (unit_price >= 0),
  sort_order     integer not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  deleted_at     timestamptz,
  constraint product_packagings_usable check (for_purchase or for_sale),
  unique (product_uuid, packaging_unit, quantity)
);
```

| Column | Why |
|---|---|
| `product_uuid` | Several rows per product — defect 2. |
| `packaging_unit` | FK replacing free text; same FK-replaces-free-value move as `profiles_role_fkey` (008:41-42). |
| `quantity` | **Always in the product's `base_unit`** (Odoo's rule). `numeric(12,3)`, matching 011's `purchase_factor numeric(10,3)`: a `frasco` of 0.25 l needs decimals. |
| `for_purchase` / `for_sale` | Independent flags, as in `product.packaging`. `for_sale` defaults **false**: a packaging visible in the POS changes the OE.3 flow, so it is opt-in. |
| `unit_price` | NULL ⇒ proportional (`quantity × products.unit_price`); set ⇒ its own price. §3.3. |
| `sort_order` | POS card and editor row order — same rationale as `VARIANTS_DESIGN.md:39-40`. |
| `deleted_at` | `sale_items.packaging_uuid` (§6) will reference these rows; a hard delete would orphan history. Same reason as `softDeleteProduct`. |
| `unique (product, unit, quantity)` | Not `(product, unit)`: "caja x 100" and "caja x 500" of one molecule are both real. |
| **no `barcode`** | Deliberate: no scanner in the pilot, no reader in the client, and this codebase rejects columns with no reader (`VARIANTS_DESIGN.md:83`). One additive migration the day hardware ships. |

**Flat, not nested.** caja → blíster → pastilla is **two rows plus the base
unit**: `pastilla` *is* `base_unit = 'unidad'`; `blister` `quantity = 10`;
`caja` `quantity = 100`. No packaging references another. Odoo does not nest
either, and nesting would force recursive factor resolution into every
conversion site.

### 3.3 The single nullable price column

`unit_price NULL` means *derive* (`quantity × products.unit_price`); a value
means *use this*. The owner confirmed both cases occur in the pilot pharmacies,
case by case, on the same shelf. One nullable column covers both because "volume
discount" and "no discount" are the same question asked of the same entity, and
NULL is exactly "no answer given". A pricelist table (Odoo `product.pricelist`)
would add a second entity, a date/quantity rule engine and a resolution order
for a requirement that has no date and no tier; a POS-side override would put
the price in the operator's hands per sale, destroying the audit trail
`sale_items.unit_price` provides and confounding OE.3's timing with a manual
price step. **Neither is introduced.**

### 3.4 RLS

Both tables are global catalog data. Policies mirror `products_read` /
`products_admin_write` (`001:157-161`) verbatim — the same pair `categories`
(003:32-36) and `roles` (008:49-53) already copy.

```sql
-- identical pair for each of packaging_units and product_packagings
alter table <t> enable row level security;
create policy <t>_read on <t> for select to authenticated using (true);
create policy <t>_admin_write on <t> for all to authenticated
  using (my_role() = 'admin') with check (my_role() = 'admin');
```

Soft delete rides the `for all` policy as a plain UPDATE → PATCH, exactly like
`softDeleteCategory` (`features/categories/repository.ts:54-59`).

### 3.5 Sync — the four-place rule, plus a fifth

Bucket: **`global`**, beside `branches` / `products` / `categories` / `roles`.
Packaging is not branch-scoped; every seller's SQLite needs every grouping.

| # | Place | `packaging_units` | `product_packagings` |
|---|---|---|---|
| 1 | `supabase/migrations/012_*.sql` | table + seed + RLS + `trg_*_touch` + publication do-block (008:63-71) | same, plus `product_uuid` index |
| 2 | `sync_rules.yaml` **and** `powersync/sync-config.yaml`, kept identical | `SELECT code AS id, code, display_name FROM packaging_units` (mirrors the `roles` line, sync-config.yaml:21-22) | `SELECT uuid AS id, product_uuid, packaging_unit, quantity, for_purchase, for_sale, unit_price, sort_order FROM product_packagings WHERE deleted_at IS NULL` |
| 3 | `src/lib/powersync/schema.ts` | `code`, `display_name` as text | the columns above as text/real/integer + `deleted_at: column.text` (client-write-only, same note as `products`, schema.ts:13-15); `product_uuid` index |
| 4 | `src/lib/powersync/tables.ts` | `PACKAGING_UNITS` | `PRODUCT_PACKAGINGS` |
| **5** | `src/lib/powersync/uploadMapping.ts` | — | **`BOOLEAN_COLUMNS[PRODUCT_PACKAGINGS] = ['for_purchase','for_sale']`** |

Place 5 is new: every prior migration could skip `uploadMapping.ts` because no
synced table had a boolean besides `expiry_alerts.acknowledged`
(uploadMapping.ts:28-30). `for_purchase`/`for_sale` are SQLite integers and
**must** be coerced back on upload, or the PATCH sends `1` into a `boolean`
column. `DESIGN_NOTES.md` and `VARIANTS_DESIGN.md:245` both say "no
uploadMapping change needed"; that does not extend to this table.

---

## 4. Migration plan

**Fate of 011: delete it — file and client plumbing — in the same commit that
adds 012.** Reasoning:

- `supabase migration list` reports 010 and 011 with `remote: ""`: **neither is
  in the production database**. No `purchase_unit` data exists anywhere.
- The OE.1 protection 011 provides (the "clerk types 1 box, ledger expects 100"
  guard at `PurchaseEntryForm.tsx:64-74`) is **not currently protecting
  anything**, because it is not deployed. Deleting it removes a safeguard that
  exists only in the repository.
- Shipping 011 as an interim measure would deploy a free-text column that must
  then be dropped, plus a hand-written backfill of invented strings into the
  catalog — manufacturing exactly the dirty data defect 1 describes in order to
  launder it two weeks later.
- The exposure window is one slice wide: Phase C (§9) is purchase-side, S–M and
  pre-defense safe.

Migration 010 **stays** — `base_unit` is the denominator every packaging
quantity is expressed in. 011's number is retired, not reused; the new file is
`012_product_packagings.sql`. `VARIANTS_DESIGN.md:93` also claims 012; variants
renumber (§2.3).

Ordered steps for `012_product_packagings.sql`, in 003/008's idempotent style:

1. `create table if not exists packaging_units` (§3.1).
2. Seed in 008:30-33's `on conflict do update` shape: `('caja','Caja')`,
   `('blister','Blíster')`, `('frasco','Frasco')`, `('saco','Saco')`,
   `('bolsa','Bolsa')`, `('docena','Docena')`, `('bandeja','Bandeja')`,
   `('paquete','Paquete')`.
3. `create table if not exists product_packagings` (§3.2), then
   `create index if not exists idx_product_packagings_product on product_packagings (product_uuid);`
4. RLS for both tables (§3.4).
5. `trg_packaging_units_touch` / `trg_product_packagings_touch`, reusing 001's
   `touch_updated_at()`; publication do-blocks for both (008:63-71).
6. Drop `products_purchase_unit_pair` `if exists`, then
   `alter table products drop column if exists purchase_unit, drop column if exists purchase_factor;`
   — a no-op against production, where 011 never ran.

**Backfill for the 13 existing products: none, deliberately.** That information
exists today only as prose in `products.presentation` — `'caja x 100 tabletas'`,
`'blíster x 10 cápsulas'`, `'frasco x 250ml'`, `'sobre x 27.9g'`
(`supabase/seed/thesis_dataset.sql:47-59`). Regex-parsing those *is* defect 1 in
migration form: `'sobre x 27.9g'` has no matching catalog unit, and one bad parse
writes a wrong conversion factor into the purchase flow OE.1 depends on. Zero
rows is a **correct** state — every product keeps buying and selling in its base
unit exactly as today — and an admin adds packagings in the Phase B editor, a
fifteen-minute pass by the person who knows the shelf. `products.presentation`
is untouched by 012.

**Rollback.** Every step is additive except 6. Reverse order: re-add the two
`products` columns (nullable, no data lost — there was none), drop the
publication entries, drop both tables. 012 reads and writes no `batches`,
`inventory_movements`, `sales` or `sale_items` row.

---

## 5. Purchase flow (Entradas)

`PurchaseEntryForm.tsx` already has the right shape; only its data source
changes.

| Today | After |
|---|---|
| `hasPackaging` from `selectedProduct.purchaseUnit != null && …purchaseFactor != null` (:50) | `packagings.length > 0`, from `usePackagings(productUuid, { forPurchase: true })` |
| Two-option `<Select>`: base unit or the one packaging (:146-156) | N+1 options: base unit plus one per row, `ORDER BY sort_order, quantity` |
| `values.quantity * (selectedProduct.purchaseFactor ?? 1)` (:64-66) | `values.quantity * (selectedPackaging?.quantity ?? 1)` |
| Preview `"3 caja = 300 unidades"` (:159-163) | Unchanged, reading `display_name` and `quantity` from the selected row |

Three invariants hold. **(1) Conversion happens at the form boundary**, inside
`onSubmit`, before `submit()`; `inventory/repository.ts` and `domain/batch.ts`
never learn that packaging exists — the containment the file's own comment
already claims (:24-26). **(2) The ledger is untouched**: `quantity` stays in
base units and no column is added anywhere in the kardex path. **(3) Integer
rule**: the guard at :68-74 stays verbatim — when `base_unit === 'unidad'`, a
converted quantity that is not an integer is a form error, not a rounded write.
Note `inventory_movements.quantity` is `integer` for *every* base unit
(`001:61`), so fractional kg/ml is already unrepresentable — a pre-existing
limitation this design neither widens nor fixes.

`inventory/repository.ts`'s `PRODUCT_COLUMNS` (:37) loses `purchase_unit,
purchase_factor`; `Product` / `ProductRow` (:12-32) lose the two fields.

---

## 6. Sale flow (POS)

**One card per sellable thing.** A product with two `for_sale` packagings renders
three cards: the base unit plus one per packaging. Adopts
`VARIANTS_DESIGN.md:269-277` verbatim, for its reason: the grid is already a flat
`auto-fill minmax(260px)` list (`NewSaleModal.tsx:112`), "add to cart" is one
click, and a nested expand-then-pick step adds an interaction to every sale —
sale duration *is* OE.3.

| Layer | Change |
|---|---|
| `posProductListQuery` (`sales/repository.ts:35-63`) | One row per (product, sellable packaging) plus one base row per product. The stock subquery is unchanged and stays keyed on `bt.product_uuid` — every card of a product reads the **same** pool. `ORDER BY p.name, pk.sort_order`. |
| Price resolution | `COALESCE(pk.unit_price, pk.quantity * p.unit_price)` in SQL. One expression, both owner cases. |
| `CartLine` (`domain/cart.ts:4-9`) | Gains `packagingUuid: string \| null` and `baseUnitsPerPackage: number` (1 for a base line). `quantity` counts **packages**. Merge key becomes `productUuid + packagingUuid`, so "2 cajas" and "3 pastillas" are two lines of one product. |
| `addToCart` / `updateQuantity` | Stock check becomes `nextQuantity * baseUnitsPerPackage > availableStock`. Still pure, still React-free. |
| `useSale.confirmSale` (`hooks/useSale.ts:108-132`) | Calls `pickBatchesFEFO(batches, line.quantity * line.baseUnitsPerPackage)`. |
| `getAvailableBatches` (`repository.ts:197-220`) and `domain/fefo.ts` | **Unchanged.** FEFO never sees packaging. |

**`inventory_movements`: no packaging reference, permanently.** The kardex is
base-unit by construction (010's premise, restated in 011:7-9). A packaging
column there would redundantly re-describe a fully specified quantity, and be
the first thing to fall out of sync.

**`sale_items`: yes — one nullable column, landing with Phase D, not before.**

```sql
alter table sale_items add column packaging_uuid uuid references product_packagings (uuid);
```

Against this codebase's "no column without a reader" test, the reader is
`saleDetailQuery` (`sales/repository.ts:165-176`), backing an existing screen.
Without it, a reprint of yesterday's sale shows "Paracetamol — 100 unidades" for
a customer who bought one box, and the "one box" fact survives only in the
client's in-memory ticket. `quantity` stays in base units; `packaging_uuid` is
the *label*, and packages sold is derivable as `quantity /
product_packagings.quantity` — still correct when FEFO splits one box across two
batches.

**Money-scale problem Phase D must solve.** `sale_items.unit_price` is
`numeric(10,2)` (`001:86`). A box priced S/ 8.50 containing 100 tablets has a
per-base-unit price of 0.085, which does not fit; writing `0.09` makes the
persisted line total 9.00 against a `sales.total_amount` of 8.50. The cart total
must therefore be computed at package level with `multiplyMoney`/`sumMoney`
(`shared/money`), and the detail screen must render the line total via
`packaging_uuid` instead of re-deriving `unit_price × quantity` — a correctness
requirement of Phase D, and a further reason it is not pre-defense work.

---

## 7. Product form UX

`ProductForm.tsx:62-74` — the `"Se compra por (opcional)"` TextField and its
conditional factor field — **is removed**, along with `purchaseUnit` /
`purchaseFactor` / `purchaseFactorField` / the `superRefine` in
`products/domain/schemas.ts:11-48`, and `purchaseFactorOrNull` plus the two
column lists in `products/repository.ts:179-228`.

Replacement: **`PackagingsEditor`**, a repeated-rows editor inside the same
`Modal`. Each row: `SelectField` "Empaque" → `packaging_unit`; numeric
`TextField` "Contenido" suffixed with `unitLabel(baseUnit)` → `quantity`;
checkboxes "Se compra" / "Se vende" → the two flags; `TextField` "Precio del
empaque (opcional)" → `unit_price`, placeholdered with the computed proportional
price so blank is visibly a choice; a remove `IconButton` marking the row for
soft delete.

**Placement under PROJECT_SPEC §6** (`components → hooks → domain + repository
→ lib`): `src/features/products/components/PackagingsEditor/` —
presentational, no `lib/` import, driven by `useFieldArray` over a `packagings`
array added to `productSchema`. Catalog options come from
`products/hooks/usePackagingUnitOptions.ts`, mirroring `useCategoryOptions.ts`,
over a `packagingUnitOptionsQuery` in `products/repository.ts` (this feature
keeps its own SELECT, per the duplicated-SELECT precedent in `DESIGN_NOTES.md`).

**One save, one transaction.** `createProduct`/`updateProduct` wrap the product
write and the packaging writes in a single `writeTransaction`, precedent
`createSale` (`sales/repository.ts:269`). Diffing on update: rows carrying a
uuid are UPDATEd, rows without one INSERTed with `crypto.randomUUID()`, removed
rows get `deleted_at = nowIso()` — never a hard DELETE.

**Empty state.** No rows, one `Agregar empaque` button, one line of
`variant="label"` help text: *"Sin empaques, este producto se compra y se vende
en {unidad}."* Nothing else — this is dense catalog UI inside an already busy
modal, and zero packagings is the correct default for most products.

---

## 8. Catalog administration

**No admin page in v1.** `packaging_units` is seeded by migration and read-only
from the client, modeled on `roles` — also global, also FK-referenced, also
without a CRUD screen. The reason is the feature's own purpose: defect 1 is that
users invent words, and a CRUD page lets them invent "cajita" as a *row* instead
of a *string* — the same disease with a foreign key. Eight seeded units (§4 step
2) cover both verticals; a ninth arrives as an `insert … on conflict do update`
migration, three lines, reviewed, spelled once.

The §3.4 policies are nonetheless the admin-write pair, so adding a
`PackagingUnitsPage` later (route + `RequireAuth role={ROLES.Admin}`, exactly
like `ROUTES.CATEGORIES` in `App.tsx:78-80`) needs **no policy change**.
Revisit when a third vertical needs a unit the seed lacks.

---

## 9. Phasing

| # | Slice | Contents | Size | Pre-defense |
|---|---|---|---|---|
| A | Schema + sync + 011's removal | Migration 012 (§4); five-place registration (§3.5); delete `011_*.sql`; strip `purchase_unit`/`purchase_factor` from both sync YAMLs, `schema.ts`, and both feature repositories. No UI change | S | **Safe.** Purely additive in Postgres; the removed columns were never in production, so no deployed client loses a value it was reading. |
| B | Catalog write path | `PackagingsEditor` (§7); packaging CRUD + soft delete in `products/repository.ts`; `ProductForm` loses the free-text field; `productSchema` loses two fields | M | **Safe.** Product-catalog editing is not a measurement instrument. Neither OE.1's kardex derivation nor OE.3's sale flow is touched, and with zero packaging rows behavior is unchanged. |
| C | Purchase side | `PurchaseEntryForm` packaging select and conversion (§5); `usePackagings` hook | S–M | **Safe.** Conversion sits before the insert; the kardex receives the same integers a clerk would type by hand, in the same units, through the same repository call. Caveat: land it between complete measurement cycles, not mid-window — it changes data-entry ergonomics, a treatment variable even though the derivation is unchanged. |
| D | Sale side | POS cards per sellable packaging, price resolution, `CartLine` keys, `sale_items.packaging_uuid`, the §6 money-scale fix, ticket and sale-detail rendering | L | **Not safe.** Rewires the OE.3 sale-registration flow end to end and changes what a persisted sale line means. Changing the instrument between pretest and postest invalidates the comparison even if the code is correct. Hold until after the defense. |
| — | Deferred | `product_packagings.barcode` + scanner-driven POS selection | S | Not needed: no scanner in the pilot. One additive migration plus the five-place checklist, whenever hardware arrives. |

Three shippable purchase-side slices never touch a measurement instrument; the
single sale-side slice touches both. That asymmetry is the phasing.

---

## 10. Cafeteria fit

| Case | Model | Fit |
|---|---|---|
| Sugar bought in 50 kg sacks, used by the gram | `base_unit = 'kg'`; one `saco`, `quantity = 50`, `for_purchase`, `unit_price` NULL | **Clean.** Two sacks entered as `2 saco` post `+100` kg — ERPNext's UOM-conversion case exactly. |
| Café chico / mediano / grande | `base_unit = 'ml'`; three packagings, `quantity` 240/350/480, `for_sale`, each with its **own** `unit_price` | **Clean on price and menu.** A grande is not 2× a chico, and the nullable price column is what makes that expressible without a pricelist. `sort_order` 1/2/3. |
| Bottled drinks resold as-is | No packaging rows, or a `paquete` of 6 for purchase | **Clean.** The zero-row default is the common case. |

Where it strains, honestly. **(1) No bill of materials**: a cafeteria's café is
*produced* from coffee, milk and water, and Ranti has no manufacturing concept —
stock exists only where a `batches` row exists. Packaging models the menu sizes
and prices correctly, but the pool behind them must be a nominal "brewed coffee"
stock the barista tops up, not a derived one. A Ranti gap, not a packaging gap;
variants would have hit it identically. **(2) Integer ledger**:
`inventory_movements.quantity` is `integer` (`001:61`) — a 240 ml draw is fine,
0.35 kg of sugar is not. Pre-existing (§5), but far more visible once
non-`unidad` base units are actually used. **(3) `batches.expiry_date date not
null`**: non-perishables need a sentinel far-future date, already named in
`VARIANTS_DESIGN.md:353-362` and orthogonal here — this design reads no expiry
field at all.
