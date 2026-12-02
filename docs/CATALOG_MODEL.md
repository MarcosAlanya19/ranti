# Catalog Model — Templates, Variants, Packaging and Units

The authoritative design for how Ranti represents *what is sold*. **Supersedes
`docs/VARIANTS_DESIGN.md` and `docs/PACKAGING_DESIGN.md` in full** — each was
written against a partial view and reclassified the other's flagship case. What
survives from either is restated here with its origin cited; the appendix lists
what is rejected. Decisions here are final.

**Scope note.** The thesis measures OE.1/OE.2/OE.3 from this database
(`PROJECT_SPEC.md:17-21`). Both superseded documents phase their work around
"safe before the defense". That constraint does not bind: migrations 010/011/012
report `remote: ""` — **nothing here is deployed** (`PACKAGING_DESIGN.md:219-221`)
— the 13 catalog rows are synthetic (`thesis_dataset.sql:47-59`), and no
measurement window has opened. The real gate is *pretest start*: everything in
§9 lands before it, and correctness, not schedule, orders the phases.

---

## 1. Problem statement

### 1.1 The six cases

| # | Case | Today |
|---|---|---|
| 1 | Paracetamol tabletas as caja x100 / blíster x10 / pastilla suelta, each priced separately (sometimes proportional, sometimes a volume discount) | Impossible. `products.unit_price` is one scalar and the seed makes the **box** atomic (`thesis_dataset.sql:47`) — a loose tablet is unsellable |
| 2 | Paracetamol jarabe 250 ml / 500 ml / 1 L — three sealed goods, own lots/expiries/costs, one commercial identity | Three unrelated `products` rows, or one row that lies |
| 3 | Paracetamol tabletas vs. jarabe — same molecule, different pharmaceutical form, one family | No grouping above `products` except a name-prefix coincidence |
| 4 | Alcohol Medicinal 70° 250 ml vs 1 L | Case 2's shape. Seeded as one row, `'frasco x 250ml'` (`thesis_dataset.sql:55`) |
| 5 | Cafetería: café chico/mediano/grande; azúcar bought in sacks, stocked by weight | Three unrelated products; no purchase conversion (011 undeployed) |
| 6 | A product with no variants and no packaging | Works — and **must stay trivial** |

### 1.2 The opening test

> **Can you obtain the smaller by opening the larger?**
>
> **Yes** ⇒ one physical pool, several *groupings* of it ⇒ **packaging**. A box
> of 100 tablets *is* 100 tablets; selling "1 caja" posts `-100` base units
> against exactly the batches FEFO would pick for 100 loose ones.
> **No** ⇒ physically distinct goods with their own lots, expiries and costs ⇒
> **variants**. A 1 L bottle cannot be opened into four 250 ml bottles.

Case 1 → packaging. Cases 2 and 4 → variants. Case 5 → packaging over one `ml`
and one `g` pool. Case 3 → neither: a grouping *above* both. Case 6 → neither.

The model encodes this **structurally**: packaging rows never touch `batches`,
FEFO or the kardex; variants are exactly the rows `batches` points at. The
boundary statement is carried verbatim from `PACKAGING_DESIGN.md:46-48` — that
document's best idea. What is new is that it now sits beside a variant level
instead of arguing the variant level away (`PACKAGING_DESIGN.md:86-93`).

### 1.3 What is broken today

- **Free-text unit.** `011:15` adds `purchase_unit text`, no catalog;
  `ProductForm.tsx:63-66` placeholders it `"Ej.: caja, blíster, saco"`.
- **One packaging level.** 011 permits one `(purchase_unit, purchase_factor)`
  pair, all-or-nothing (`011:22-29`). caja→blíster→pastilla needs two.
- **One price per product.** `products.unit_price` (`001:34`, widened to
  `numeric(18,8)` by `012:38`).
- **No identity above the SKU.** `products.code` is `unique not null` (`001:31`)
  and is what the POS lists; nowhere to say "these are one product in two sizes".
- **`presentation` is prose.** `'caja x 100 tabletas'`, `'sobre x 27.9g'`
  (`thesis_dataset.sql:47,56`) — real structure, unparseable.

---

## 2. Reference models

### 2.1 Odoo — the baseline

| Concept | Odoo | Verified |
|---|---|---|
| Identity vs SKU | `product.template` ↔ `product.product` | A template with zero attributes still gets exactly one variant — `_create_variant_ids`, [product_template.py 17.0](https://github.com/odoo/odoo/blob/17.0/addons/product/models/product_template.py) |
| Variant axes | `product.attribute` → `.value` → `product.template.attribute.line` (ptal) → `.value` (ptav) | Four levels; ptal declares which values join *this* template's matrix, ptav materializes one row per template+value — [source](https://github.com/odoo/odoo/blob/17.0/addons/product/models/product_template_attribute_value.py) |
| Generation | `create_variant` ∈ `always`/`dynamic`/`no_variant`; `display_type` radio/pills/select/color | Mode cannot change once assigned — [Product variants 17.0](https://www.odoo.com/documentation/17.0/applications/sales/sales/products_prices/products/variants.html) |
| Price | template `list_price` + Σ ptav `price_extra` | `product.product.price_extra` = "sum of the extra price of all attributes"; `lst_price = list_price + price_extra` |
| Stock | **per variant** (`stock.quant`); template `qty_available` is the **SUM** | `_compute_quantities` depends on `product_variant_ids.qty_available` — [stock/models/product.py](https://github.com/odoo/odoo/blob/17.0/addons/stock/models/product.py) |
| SKU / barcode | **per variant**; on the template both are compute/inverse proxies to the single variant | `product.product.barcode` is the stored field, unique per company and cross-checked against packaging barcodes |
| Packaging | `product.packaging`: `product_id` → **`product.product`**, `qty` in the product's UoM, `barcode`, independent `sales`/`purchase` flags | Multiple per product; **no stock per packaging** — scanning it "adds the number of units in the packaging to the internal count" ([Packaging 18.0](https://www.odoo.com/documentation/18.0/applications/inventory_and_mrp/inventory/product_management/configure/packaging.html)) |
| Units | `uom.uom` (`factor`, `factor_inv`, `uom_type`, `rounding`) inside a `uom.category`; conversion only within a category | `_compute_quantity` always routes through the category's reference unit (`qty / factor * to.factor`) — the classic rounding-drift source |
| Purchase unit | `uom_id` (stock/sales) vs `uom_po_id`, same category required | [Purchase UoM 17.0](https://www.odoo.com/documentation/17.0/applications/inventory_and_mrp/purchase/products/uom.html) |
| Precision | `decimal.precision` rows; `'Product Price'` drives `list_price` **and** `standard_price`; `currency.rounding` separate | **No ORM constraint** ties Product Price digits to currency rounding in 17.0 — [decimal_precision.py](https://github.com/odoo/odoo/blob/17.0/odoo/addons/base/models/decimal_precision.py). The "≥ currency decimals" rule is community guidance, not enforcement |
| Derived pack availability | **Not offered** | No such display across the 14.0/18.0/19.0 packaging docs |

**Heavier than Ranti needs.** (a) ptal/ptav exist to feed a combinatorial
*generator*; with 2–4 hand-made variants they are two tables of ceremony.
(b) `price_extra` keeps a 300-variant matrix maintainable from one price; a
pharmacy's price list is a list of absolute prices. (c) `uom.category` buys
cross-unit conversion (gallons↔litres) neither vertical needs, at the cost of
the reference-unit drift. (d) **Odoo 19 removed `product.packaging` entirely** —
the [19.0 tree](https://github.com/odoo/odoo/tree/19.0/addons/product/models) has
no `product_packaging.py`; a new `product.uom` links product→UoM+barcode. Read
as signal: Odoo itself now treats a packaging as *a unit with a factor attached
to a variant*, which is §4's shape.

### 2.2 ERPNext, Shopify, Medusa

**ERPNext** — the closest analogue: one ledger, conversion at the boundary.
`Item.has_variants` marks a template Item; variants are ordinary Items pointing
back via `variant_of`, axes from `Item Attribute` + `Item Attribute Value`
([docs](https://docs.frappe.io/erpnext/v13/user/manual/en/stock/item-variants)).
`UOM Conversion Detail` is a per-Item child table of `(uom, conversion_factor)`
relative to the Stock UOM, and stock is tracked in exactly **one** UOM — *"stock
ledger posting will be done in the Default UoM of an item"*
([docs](https://docs.erpnext.com/docs/v12/user/manual/en/buying/articles/purchasing-in-different-unit));
the global `UOM Conversion Factor` doctype is only a default-filler
([frappe/erpnext#12706](https://github.com/frappe/erpnext/issues/12706)).
Decisively: **box → loose needs an explicit `Stock Entry` of type Repack between
two different Item codes** ([Repack](https://docs.frappe.io/erpnext/user/manual/en/repack-entry)).
ERPNext converts units but cannot say "the box and the tablet are the same
stock" — selling both means two Item balances reconciled by hand-posted entries.
§1.2's test exists to avoid exactly that, and the single-ledger invariant it
needs already holds (`001:61`, restated `010:9-12`).

**Shopify** reaches Odoo's shape independently — `Product → ProductOption →
ProductOptionValue → ProductVariant`, with `sku`, `barcode`, `price` and
inventory on the variant ([ProductVariant](https://shopify.dev/docs/api/admin-graphql/latest/objects/ProductVariant)),
stock per variant per location via `InventoryItem` → `InventoryLevel`. The
2024-04 API raised variants per product 100 → **2048**
([changelog](https://shopify.dev/changelog/new-graphql-product-apis-that-support-up-to-2000-variants-now-available-in-2024-04))
but the **three-option cap still stands**
([confirmation](https://community.shopify.dev/t/more-than-3-options-per-product/5148)) —
a sanity check on §3.2's refusal to build a matrix. Its warning: **no UoM or
packaging concept at all**, so a box and a loose unit can only be two variants
with two pools ([community](https://community.shopify.com/t/selling-products-in-multiples-or-in-a-box-carton/17187)) —
§1.2's fragmentation, in the most deployed catalog model in the world.
**Medusa v2** adds one architectural point: catalog, pricing and inventory are
separate bounded-context modules, so the variant carries `sku`/`barcode`/`ean`
but no price and no quantity ([model](https://docs.medusajs.com/resources/references/product/models/ProductVariant),
[Pricing](https://docs.medusajs.com/resources/commerce-modules/pricing)). Ranti
already does the inventory half (`PROJECT_SPEC.md:49-51`), and deliberately not
the pricing half (§11).

### 2.3 Adopt / reject

| Odoo property | Ranti | Rationale |
|---|---|---|
| Template ↔ variant split | **Adopt** | The only structure making cases 2/4 and case 6 the same model |
| One variant always exists | **Adopt** | Makes case 6 free: a plain product is a template with one variant |
| Stock per variant, template sums | **Adopt** — already true (`001:42`) | Zero migration |
| SKU/barcode per variant | **Adopt** — already true (`001:31`) | Zero migration |
| Attribute + value catalogs | **Adopt** (2 of 4 tables) | Kills free text on variant labels |
| ptal (`product.template.attribute.line`) | **Reject** | Its only reader is the generator Ranti does not have |
| ptav + `price_extra` | **Reject** | `products.unit_price` states an absolute price: strictly more expressive, one fewer resolution step |
| Generation modes, `display_type`, configurator | **Reject** | 2–4 hand-made variants; the admin picks the combination once, in the catalog |
| `product.packaging` (multi-row, qty in base UoM, independent flags, no per-packaging stock) | **Adopt wholesale** | §4; already designed at `PACKAGING_DESIGN.md:126-141` |
| Packaging attached to the **variant** | **Adopt** | Odoo's `product_id` → `product.product`; and two syrup sizes arrive in different cases |
| `uom.uom` / `uom.category` graph | **Reject** | One base unit per template + packaging factors has equal expressive power here, with no reference-unit indirection |
| `uom_id` vs `uom_po_id` | **Reject** | Superseded by `for_purchase`/`for_sale` flags, which allow N purchase units instead of one |
| Price-vs-currency precision split | **Adopt, and enforce** | 012 splits rate `numeric(18,8)` from money `numeric(10,2)` as a *type*, not a settings row (§5.2) |
| Derived pack availability | **Extend beyond every system surveyed** | §4.3. Odoo, Shopify, ERPNext and Zoho lack it; Cin7 and Dynamics approximate it with posted transactions |

---

## 3. The Ranti model

```
product_families        optional grouping: "Paracetamol"
  └─ product_templates  commercial identity + base_unit: "Paracetamol jarabe"
       └─ products      VARIANT = SKU, price, what stock hangs off: "… 250 ml"
            ├─ product_variant_values → product_attribute_values → product_attributes
            ├─ product_packagings → packaging_units     groupings of one pool
            └─ batches                                  lot: expiry, unit_cost, branch
                 └─ inventory_movements                 signed qty, base units
```

### 3.1 `products` **is** the variant table

It already has everything Odoo puts on `product.product`: unique non-null `code`
(`001:31`), `unit_price` (`001:34`), `status` (`003:26`), `base_unit` (`010:17`),
and it is the FK target of `batches` (`001:42`). It is `product.product` under
another name, so the template is added **above** it.

`VARIANTS_DESIGN.md:68-76` proposed the opposite — a `product_variants` child
with `batches.product_uuid` re-plumbed to `variant_uuid`. **Rejected.** That
re-points the FK the entire kardex, FEFO, `current_stock`,
`generate_expiry_alerts()` and the alerts join chain hang off; it needs a
compatibility trigger to survive (`VARIANTS_DESIGN.md:130-134`) and five slices,
three of them rollback-unsafe (`:335-337`) — all to add a level that exists.

Adding the parent is **purely additive**: one table plus one nullable FK,
backfilled then locked. Nothing reading `batches.product_uuid` changes. That is
what §7 buys: *all four* thesis instruments untouched, not three of four.

Deterministic backfill uuids (`md5('template:' || p.uuid)::uuid`) carried from
`VARIANTS_DESIGN.md:99-103` — idempotent, no join table. Not a spec-compliant
v4; acceptable because only this migration produces them, and client-created
rows use `crypto.randomUUID()` (`PROJECT_SPEC.md:50-52`).

### 3.2 How variants are differentiated

A **simplified attribute mechanism**: Odoo's four-level chain flattened to the
levels that have readers.

```
product_attributes(code PK, display_name, sequence)   -- axis: volumen, sabor, tamano
product_attribute_values(uuid, attribute_code, value, sort_order)  -- "250 ml", "1 L"
product_variant_values(uuid, product_uuid, attribute_value_uuid)   -- variant ↔ value
```

- **No ptal.** It tells the generator which values join the cross-product; Ranti
  generates nothing, and this codebase does not build tables without readers
  (`VARIANTS_DESIGN.md:83,154`).
- **No ptav, no `price_extra`.** `products.unit_price` exists, is `not null` and
  is absolute — every base+extra list is representable as absolutes, not vice
  versa, and it removes a resolution step from the hottest query (§8.3).
- **A global value catalog, not free text.** Where the extra table earns itself:
  `250 ml` written three ways is `PACKAGING_DESIGN.md:19-24`'s defect 1 in a new
  column. Values are global per attribute, as in Odoo, so `volumen → 250 ml` is
  shared by jarabe and alcohol.
- **Zero values is legal.** Case 6's variant carries none and no editor asks.

Label rendering: `GROUP_CONCAT` over the join ordered by
`product_attributes.sequence, product_attribute_values.sort_order`. SQLite does
not guarantee `GROUP_CONCAT` order without an ordered inner subquery — the reason
§8.1's read paths wrap the join instead of concatenating inline.

### 3.3 Field placement

| Field | Lives on | Rationale |
|---|---|---|
| `name`, `description` | template | One identity, one name. Display name = `template.name + ' ' + label` |
| `category_uuid` | template | Taxonomy is a property of the identity, not the size. `categories` (003) unchanged |
| `family_uuid` | template | Case 3. Nullable, display-only |
| `base_unit` | **template** (authority) + `products` (trigger-maintained mirror) | The mirror removes a join from five hot read paths and makes the one-base-unit invariant true by construction. Denormalization precedent: `sale_items.branch_uuid` (`001:78-79`) |
| `status` | **both** | Template status retires the family (a discontinued molecule); variant status retires one size. Sellable = both `'active'`. From `VARIANTS_DESIGN.md:49` |
| `code` (SKU) | **variant** (unchanged) | Odoo puts `default_code`/`barcode` per variant; the POS scans a size, not a family |
| template code | **nowhere** | No reader. Templates are addressed by name and uuid |
| `unit_price` | **variant**, a *rate* per base unit | §5. `numeric(18,8)` since `012:38` |
| `sort_order` | variant | chico/mediano/grande must not sort alphabetically (`VARIANTS_DESIGN.md:39-40`) |
| `sell_base_unit` | variant, `boolean default true` | You sell coffee by the cup, never by the millilitre. Suppresses the base POS card. Odoo has no equivalent — it always sells in the UoM |
| attribute values | `product_variant_values` | §3.2 |
| packaging rows | **variant** | §4.2 |
| `unit_cost` | batch, unchanged | Cost varies per purchase, not per SKU. `numeric(18,8)` since `012:39` |
| stock | derived per (variant, batch), never stored | `PROJECT_SPEC.md:49-51`. Unchanged |
| `presentation` | **dies** | Packaging role → `product_packagings`; identity role → template name + label. Dropped in 016 |
| `purchase_unit`, `purchase_factor` | **die with 011** | §6.4 |

**Rule 1 — one template, one `base_unit`.** Carried and reinforced from
`VARIANTS_DESIGN.md:55-62`: movement quantities are always in the base unit
(`010:9-12`), roll up per product in `current_stock` (`001:101-109`) and feed
`calculateStockAccuracy`'s weighted metric (`stockAccuracy.ts:38-48`) — mixing
`ml` and `unidad` under one identity sums incommensurable numbers and corrupts
OE.1. This is what forces case 3 to a family: tabletas (`unidad`) and jarabe
(`ml`) cannot share a template.

**Rule 2 — a family carries nothing but a name.** No price, unit, stock or
enforced status. It replaces today's name-prefix coincidence with a queryable
fact. `PACKAGING_DESIGN.md:93` floated a `products.family_uuid` self-FK;
rejected, because a self-FK makes one row both family head and sellable thing —
ERPNext's `has_variants` problem, where half the table is not a product.

### 3.4 The six cases resolved

| # | Resolution |
|---|---|
| 1 | Template *Paracetamol 500 mg tabletas* (`unidad`), **one** variant `MED-001`, `unit_price = 0.085`. Packagings: `caja` q=100 @ 8.50; `blister` q=10, price NULL → derived 0.85; `unidad` q=1 @ 0.10 (the loose-tablet premium). One pool, one FEFO queue |
| 2 | Template *Paracetamol jarabe* (`ml`), **three** variants on `volumen` = 250 ml / 500 ml / 1 L — three SKUs, three prices, three independent batch/expiry/cost streams, each with its own `caja x 12` purchase packaging |
| 3 | Both templates carry `family_uuid` → *Paracetamol*. Search and the product list group by it; nothing else reads it |
| 4 | Case 2 exactly. Template *Alcohol Medicinal 70°* (`ml`), variants 250 ml and 1 L |
| 5 | *Café*: `ml`, one variant, `sell_base_unit = false`, three `for_sale` packagings 240/350/480 ml with their own prices. *Azúcar*: `g`, one variant, one `saco` q=50000 `for_purchase`. §10.1 |
| 6 | Template + one variant, zero attribute values, zero packaging rows. The form asks five questions (§8.2) |

---

## 4. Packaging

### 4.1 Carried forward from `PACKAGING_DESIGN.md`

Adopted essentially as written: the global `packaging_units` catalog modelled on
`roles` (`008:22`) with a text `code` PK and no `deleted_at` (`:110-122`);
per-entity `product_packagings` rows (`:126-141`); `quantity` always in the base
unit; independent `for_purchase`/`for_sale` with `for_sale` defaulting false; the
single nullable `unit_price` meaning "NULL ⇒ proportional" (`:162-173`); **flat,
never nested** — caja→blíster→pastilla is two rows plus the base unit, and no
packaging references another (`:157-160`); no `barcode` until scanner hardware
exists (`:154`); no admin CRUD for the unit catalog, since a CRUD page lets users
invent "cajita" as a row instead of as a string (`:387-393`).

Changed: `product_uuid` now means *variant* (§4.2); the seed gains
`('unidad','Unidad')` so a quantity-1 sale unit can be priced (§5.1); and the
`sale_items` scale problem it flagged as unsolved (`:336-344`) is already solved
by 012 (§5.2).

### 4.2 It attaches to the variant

`product_packagings.product_uuid` → `products.uuid`. Three reasons: Odoo does the
same (`product.packaging.product_id` is `Many2one('product.product')`);
`quantity` is denominated in the base unit and `unit_price` is compared against
the variant's rate, both variant-scoped; and two sizes of one syrup are genuinely
bought in different cases (1 L in a `caja x 6`, 250 ml in a `caja x 12`).
Attaching to the template would force one packing rule on every size — the
argument `VARIANTS_DESIGN.md:52` made for `purchase_unit`, now with a second axis
to be wrong about.

**The kardex never learns packaging exists**, permanently: the quantity is
already fully specified in base units (`001:61`), so a packaging column would
redundantly re-describe it and be the first thing to drift. Conversion happens at
the form boundary inbound (§5.3) and the presentation boundary outbound (§4.3).

`sale_items` **does** get one nullable `packaging_uuid`, in phase H only. Its
reader is `saleDetailQuery` (`sales/repository.ts:165`), backing an existing
screen: without it a reprint shows "Paracetamol — 100 unidades" to someone who
bought one box. `quantity` stays in base units; packages sold is
`quantity / product_packagings.quantity`, still correct when FEFO splits one box
across two batches.

### 4.3 Derived availability — the deviation no surveyed system offers

Odoo shows `qty_available` in the UoM and stops; ERPNext needs a posted Repack
between two Item codes (§2.2); Shopify has no unit concept; Zoho Inventory has
conversion groups plus a long-open request for a "case break" feature
([thread](https://help.zoho.com/portal/en-gb/community/topic/no-way-to-sell-individual-and-case-units-smoothly-in-zoho?page=27));
Dynamics 365 SCM has a real pallet→box→piece hierarchy but anchors on-hand math
to one base unit ([unit sequence groups](https://learn.microsoft.com/en-us/dynamics365/supply-chain/warehousing/unit-measure-stocking-policies));
Cin7 Core comes closest — additional UoMs with auto-assembly/disassembly and a
cross-UoM availability report ([docs](https://help.core.cin7.com/hc/en-us/articles/9034463961231-Additional-Units-of-Measure)) —
but transaction-triggered, not computed. Each either fakes packaging with
separate SKUs or requires an explicit conversion entry.

Ranti renders the pool statelessly, from the number the kardex already derives:

```
describePackaging(342, [{caja,100},{blister,10}]) -> "3 cajas + 4 blísters + 2 unidades"
```

Greedy over `quantity DESC`, `floor(pool / factor)` per level, remainder in base
units. A **pure function** in `products/domain/`, React-free and lib-free per
`PROJECT_SPEC.md:404-405`. Nothing stored, no query changed.

Why it earns its place: the pharmacist counts shelves in boxes and the ledger
counts tablets, and a physical count (OE.1) that forces mental arithmetic is a
count that produces wrong numbers.

Constraint: the *stored* audit line stays in base units.
`calculateStockAccuracy`'s inputs (`stockAccuracy.ts:3-7`) are unchanged; if the
count screen accepts "3 cajas", the multiplication happens in the component
before `physicalCountLineSchema` (`inventory/domain/schemas.ts:54-60`) sees it —
the containment `PurchaseEntryForm.tsx:64-66` already uses.

---

## 5. Pricing and cost

### 5.1 Resolving a price for a (variant, packaging) pair

```
price(variant, NULL)      = round(variant.unit_price, 2)                       -- one base unit
price(variant, packaging) = packaging.unit_price                               -- own price
                         ?? round(packaging.quantity * variant.unit_price, 2)  -- proportional
```

One SQL expression covers both owner cases:
`COALESCE(pk.unit_price, ROUND(pk.quantity * p.unit_price, 2))`.

The owner confirmed (2026-07-31, recorded at `VARIANTS_DESIGN.md:279-286`) that
the pilot pharmacies sell sealed boxes both proportionally and at their own
discounted price, case by case, on the same shelf. One nullable column covers
both: "volume discount" and "no discount" are the same question asked of the same
entity, and NULL is exactly "no answer given" (`PACKAGING_DESIGN.md:162-173`). No
pricelist — it adds a date/tier rule engine for a requirement with neither. No
POS-side override — it puts the price in the operator's hands per sale,
destroying the audit trail `sale_items.line_total` provides and confounding
OE.3's timing with a manual price step.

**The quantity-1 packaging row.** A rate of 0.085 cannot be charged as 0.085;
`round()` gives 0.09. Where the pharmacy prices a loose tablet differently — and
it does, a broken box carries a premium — that is a `for_sale` packaging with
`packaging_unit = 'unidad'`, `quantity = 1` and an explicit price, which the
uniqueness constraint permits. The loose price becomes an explicit catalog fact
rather than a rounding artefact.

### 5.2 Interaction with migration 012 — already solved

`PACKAGING_DESIGN.md:336-344` flagged this as blocking: a box at S/ 8.50 holding
100 tablets has a per-base-unit price of 0.085, which does not fit
`numeric(10,2)`; writing 0.09 makes the line total 9.00 against a
`sales.total_amount` of 8.50. Migration 012 fixed it before this design existed:

| Column | Type after 012 | Meaning here |
|---|---|---|
| `products.unit_price` | `numeric(18,8)` (`012:38`) | **Rate** per base unit — 0.085 exact |
| `batches.unit_cost` | `numeric(18,8)` (`012:39`) | **Rate** per base unit — 0.055 exact |
| `sale_items.unit_price` | `numeric(18,8)` (`012:40`) | Derived rate, never accumulated |
| `sale_items.line_total` | `numeric(10,2)` (`012:64`) | **Money paid**, authoritative, summed directly |
| `sales.total_amount` | `numeric(10,2)` (`012:56`) | Money paid |
| `product_packagings.unit_price` | `numeric(10,2)` (new) | Money paid for one package |

Where Odoo splits precision through a `decimal.precision` row the ORM does not
validate against `currency.rounding` (§2.1), Ranti splits it in the column type —
an unrepresentable value fails at write time instead of rounding silently.

Client side, nothing new: `cartLineTotal` (`cart.ts:51`) computes at package
level with `multiplyMoney`, and `splitCartLineTotal` (`cart.ts:65`) already
distributes a line's money across FEFO splits so the shares sum back exactly —
written for this exact reconstruction bug. `deriveUnitRate` (`money.ts:38`) is
the 8-decimal helper.

### 5.3 The cost side — the packaging-factor valuation bug

A purchase invoice priced per package **must** convert to a per-base-unit cost
before it reaches `batches.unit_cost`. Otherwise
`current_stock.value = stock * unit_cost` (`005:20`, recreated `012:50`) — read by
`fetchCurrentStock` (`dashboard/repository.ts:99`) and
`aggregateStockValueByProduct` (`aggregation.ts:31`) — inflates by the packaging
factor: "2 cajas, S/ 550 each" against 200 tablets reports **S/ 110 000** of
inventory instead of S/ 1 100.

The fix mirrors the quantity conversion already at `PurchaseEntryForm.tsx:64-66`,
in the same `onSubmit`, before `submit()`:

```
baseQuantity = enteredQuantity * packaging.quantity
baseUnitCost = deriveUnitRate(enteredCostPerPackage, packaging.quantity)
```

Both invariants from `PACKAGING_DESIGN.md:283-292` hold: conversion stays
contained in the form (`inventory/repository.ts` and `domain/batch.ts` never
learn packaging exists), and the integer guard at `PurchaseEntryForm.tsx:68-75`
stays verbatim — a non-integer converted quantity is a form error, not a rounded
write (`001:61`). `buildBatch`'s `unitCost` check (`domain/batch.ts:24-26`) needs
no change: a converted rate is still a non-negative number.

---

## 6. Schema and migrations

Convention for every table below, omitted from the DDL: `created_at`/`updated_at`
`timestamptz not null default now()`, a `trg_*_touch` trigger reusing
`touch_updated_at()` (`001:222-227`), and `deleted_at timestamptz` where noted.
Catalogs with a text `code` PK follow `roles` (`008:22-33`) and have **no**
`deleted_at` — an FK-referenced code cannot be hidden without orphaning readers.

### 6.1 New tables

`uuid` PKs are `uuid primary key default gen_random_uuid()`. Composite PKs are
never used: PowerSync needs one PK aliased to `id` (`PROJECT_SPEC.md:65-69`).

| Table (mig.) | Columns | Constraints |
|---|---|---|
| `product_templates` (013) + `deleted_at` | `uuid`; `name text not null`; `description text`; `category_uuid uuid`; `family_uuid uuid` (added 015); `base_unit text not null default 'unidad'`; `status text not null default 'active'` | FK → `categories`, `product_families`; `check base_unit in ('unidad','g','kg','ml','l')`; `check status in ('active','inactive')` |
| `packaging_units` (014) | `code text primary key`; `display_name text not null` | — |
| `product_packagings` (014) + `deleted_at` | `uuid`; `product_uuid uuid not null` (**the variant**); `packaging_unit text not null`; `quantity numeric(12,3) not null` (**in base units**); `for_purchase boolean not null default true`; `for_sale boolean not null default false`; `unit_price numeric(10,2)` (**NULL ⇒ proportional**); `sort_order integer not null default 0` | FK → `products`, `packaging_units`; `check quantity > 0`; `check unit_price >= 0`; `constraint product_packagings_usable check (for_purchase or for_sale)`; `unique (product_uuid, packaging_unit, quantity)` |
| `product_families` (015) + `deleted_at` | `uuid`; `name text not null` | — |
| `product_attributes` (015) | `code text primary key`; `display_name text not null`; `sequence integer not null default 10` | — |
| `product_attribute_values` (015) | `uuid`; `attribute_code text not null`; `value text not null`; `sort_order integer not null default 0` | FK → `product_attributes`; `unique (attribute_code, value)` |
| `product_variant_values` (015) | `uuid`; `product_uuid uuid not null`; `attribute_value_uuid uuid not null` | FK → `products`, `product_attribute_values`; `unique (product_uuid, attribute_value_uuid)` |

`unique (product_uuid, packaging_unit, quantity)` and not `(product, unit)`:
"caja x 100" and "caja x 500" of one molecule are both real
(`PACKAGING_DESIGN.md:153`).

### 6.2 Altered tables

| Mig. | Change |
|---|---|
| 013 | `products add template_uuid uuid references product_templates (uuid)` — nullable → backfilled → `set not null` |
| 013 | `products add sort_order integer not null default 0` |
| 013 | trigger `trg_products_base_unit` `before insert or update`: `new.base_unit := (select base_unit from product_templates where uuid = new.template_uuid)` |
| 014 | `products add sell_base_unit boolean not null default true` |
| 014 | drop `products_purchase_unit_pair`, then `products drop column purchase_unit, purchase_factor` — a no-op in production, where 011 never ran |
| 015 | `product_templates add family_uuid uuid references product_families (uuid)` |
| 016 | `products drop column presentation`; `sale_items add packaging_uuid uuid references product_packagings (uuid)` |

`batches`, `inventory_movements`, `sales`, `expiry_alerts`, `inventory_audits`,
`categories`, `roles`, `profiles`, `branches`: **untouched, all four migrations.**

### 6.3 RLS and indexes

Every new table is global catalog data; each gets
`enable row level security` plus the pair `<t>_read` (`for select to
authenticated using (true)`) and `<t>_admin_write` (`for all to authenticated
using (my_role() = 'admin') with check (my_role() = 'admin')`) — mirroring
`products_read`/`products_admin_write` (`001:157-161`) verbatim, which
`categories` (`003:31-36`) and `roles` (`008:47-53`) already copy.

Soft delete rides the `for all` policy as a plain `UPDATE` → PATCH, exactly like
`softDeleteProduct` (`products/repository.ts:239`, rationale
`DESIGN_NOTES.md:301-315`). `batches_insert`/`batches_update` (`001:175-179`)
check only `branch_uuid = my_branch()` and never reference `product_uuid`, so
**no `batches` policy changes**; the kardex's append-only posture (`001:201-208`)
and 009's admin-only adjustment gate are untouched.

New indexes: `products (template_uuid)`, `product_templates (category_uuid)`,
`product_templates (family_uuid)`, `product_packagings (product_uuid)`,
`product_variant_values (product_uuid)`. Every 001 index stays as-is.

### 6.4 The fate of migration 011 — delete it

Delete the file and its client plumbing in the commit that adds 014. From
`PACKAGING_DESIGN.md:216-231`, extended:

1. `supabase migration list` reports 010 and 011 with `remote: ""` — **neither is
   in production**. No `purchase_unit` value exists anywhere.
2. The OE.1 guard it provides (`PurchaseEntryForm.tsx:64-75`) protects nothing,
   because it is not deployed.
3. Shipping it as an interim measure deploys a free-text column that must then be
   dropped, plus a backfill of invented strings into the catalog — manufacturing
   §1.3's dirty-data defect in order to launder it later.
4. **New.** Purchase packaging is now `product_packagings` rows with
   `for_purchase = true`, several per variant. 011's single pair has no residual
   role, and its product-level placement is doubly wrong (it belongs to the
   variant).

Removed with it: the two columns from both sync YAMLs (`sync_rules.yaml:22-28`,
`sync-config.yaml:11-18`) and `schema.ts:25-26`; `purchaseUnit`/`purchaseFactor`
from `products/repository.ts` (`ProductRow`, `Product`, `PRODUCTS_SELECT:39`,
`purchaseFactorOrNull:182`, the column lists at `:186` and `:208`) and
`inventory/repository.ts` (`PRODUCT_COLUMNS:37`, `ProductRow:12`, `Product:23`);
`purchaseFactorField` + `superRefine` from `products/domain/schemas.ts:11-48`;
the two fields from `ProductForm.tsx:62-74`.

**010 stays.** `base_unit` is the denominator every packaging quantity, price
rate and ledger row uses; 013 copies it up to `product_templates` and makes
`products.base_unit` a trigger-maintained mirror, column and check unchanged.

### 6.5 Ordered migration steps

Numbers 013–016, in 003/008's idempotent style (`if not exists` guards, `do`
blocks against `pg_constraint`/`pg_publication_tables`) — there is no runner.

**`013_product_templates.sql`** — (1) `create table if not exists
product_templates` (without `family_uuid`); (2) RLS pair, touch trigger,
publication `do`-block in 008's shape (`008:63-71`); (3) `products add column if
not exists template_uuid` (nullable) and `sort_order`; (4) backfill one template
per product — **including soft-deleted ones**, copying `deleted_at`, or step 7's
`not null` breaks for their lots:

```sql
insert into product_templates
  (uuid, name, description, category_uuid, base_unit, status, deleted_at)
select md5('template:' || p.uuid::text)::uuid, p.name, p.description,
       p.category_uuid, p.base_unit, p.status, p.deleted_at
from products p on conflict (uuid) do nothing;

update products set template_uuid = md5('template:' || uuid::text)::uuid
where template_uuid is null;                        -- (5) total by construction
```

(6) **verification gate** — §7.2, do not continue if any query returns rows;
(7) `alter table products alter column template_uuid set not null;`;
(8) create `trg_products_base_unit` (ordering against `trg_products_touch` is
irrelevant — different columns); (9) the three new indexes (§6.3).

**`014_product_packagings.sql`** — (1) `packaging_units` + seed in 008's
`on conflict do update` shape: `caja`, `blister`, `frasco`, `saco`, `bolsa`,
`docena`, `bandeja`, `paquete`, `unidad`; (2) `product_packagings` + index;
(3) `products add sell_base_unit`; (4) RLS, triggers, publication blocks;
(5) drop the pair constraint, then both 011 columns.

**`015_product_attributes.sql`** — (1) `product_families` + RLS/trigger/
publication; (2) `product_templates add family_uuid` + index; (3)
`product_attributes` + seed `volumen`/`concentracion`/`sabor`/`tamano`/
`presentacion`; (4) `product_attribute_values`, `product_variant_values`,
indexes; (5) RLS, triggers, publication blocks for all three.

**`016_catalog_cleanup.sql`** — one-way, only after phase G deploys.
(1) `sale_items add packaging_uuid`; (2) `products drop column presentation`.

Drop order is load-bearing (from `VARIANTS_DESIGN.md:316-323`): **(1)** remove
the column from *both* sync YAMLs, **(2)** remove it from `schema.ts` and deploy
that bundle, **(3)** only then `drop column`. Dropping in Postgres while a sync
rule still selects the column breaks replication for every client at once.

**Rollback.** 013 and 015 are additive end to end — drop trigger, column, tables
in reverse. 014 is additive except its last step, which restores two nullable
columns that never held data. No migration reads or writes a `batches`,
`inventory_movements`, `sales`, `sale_items` or `inventory_audits` row, so
rollback cannot lose transactional data — only the regenerable catalog. 016 is
irreversible by design and ships last.

### 6.6 Reinterpreting the seeded data — box-as-unit → tablet-as-unit

`Paracetamol 500mg` is seeded `presentation = 'caja x 100 tabletas'`,
`unit_price = 8.50`, batch `unit_cost = 5.50` (`thesis_dataset.sql:47,71`) — the
atomic unit is the **box**, which is why case 1 is impossible today.

**This is a seed-file edit, not a data migration.** Nothing is deployed, so the
"live" data *is* `supabase/seed/thesis_dataset.sql`, a dev/reset instrument, so
patching it is a code change — the argument `VARIANTS_DESIGN.md:150-153` and
`PACKAGING_DESIGN.md:253-262` both made, now with the deployment fact confirming
it. Per seeded product whose `presentation` names a container:

1. Parse container and factor **by hand, in the file** — never in SQL.
   `'sobre x 27.9g'` has no matching catalog unit and one bad regex writes a
   wrong factor into the flow OE.1 depends on (`PACKAGING_DESIGN.md:255-259`).
   `MED-010` becomes `base_unit = 'g'`, quantity 27.9; `MED-008`
   (`'frasco x 30 tabletas efervescentes'`) a `frasco` of 30.
2. `unit_price := round(old / factor, 8)`; likewise `unit_cost`.
3. Multiply every movement quantity for that product's batches by the factor —
   always safe, `integer × integer` into an `integer` column (`001:61`).
4. Add the packaging row: old container, `quantity = factor`, both flags,
   `unit_price = old_unit_price` — preserving the box price exactly is what keeps
   the seed's sale totals unchanged.
5. Drop `presentation` from the insert (016 drops the column anyway).

Products with no container keep `factor = 1` and get no packaging row — case 6.

**Had a deployment already happened**, none of this would be legal: the kardex is
append-only by RLS design (read/insert policies, deliberately no update/delete —
`001:201-208`), so quantities cannot be rewritten. The only sound path would be a
new variant row plus a closing `adjustment` zeroing the old one — visible,
auditable, admin-gated by `009:14-21`. Recorded so it is never improvised.

### 6.7 Sync registration — four places, five for booleans

A table or column does not exist for the app until it is in all four
(`DESIGN_NOTES.md:270-274`); a boolean needs a fifth
(`PACKAGING_DESIGN.md:203-210`). (1) the migration incl. the
`alter publication powersync add table` `do`-block (`008:63-71`); (2)
`sync_rules.yaml` **and** `powersync/sync-config.yaml`, kept byte-identical;
(3) `src/lib/powersync/schema.ts` (+ `deleted_at: column.text` where the table
soft-deletes, client-write-only per `schema.ts:13-15`); (4)
`src/lib/powersync/tables.ts`; (5) `BOOLEAN_COLUMNS` in `uploadMapping.ts:28-30`.

| Table | Sync select (bucket `global`) | Place 5 |
|---|---|---|
| `product_templates` | `uuid AS id, name, description, category_uuid, family_uuid, base_unit, status` + `deleted_at IS NULL` | — |
| `product_families` | `uuid AS id, name` + `deleted_at IS NULL` | — |
| `packaging_units` | `code AS id, code, display_name` (mirrors the roles line, `sync-config.yaml:21`) | — |
| `product_packagings` | `uuid AS id, product_uuid, packaging_unit, quantity, for_purchase, for_sale, unit_price, sort_order` + `deleted_at IS NULL` | **`['for_purchase','for_sale']`** |
| `product_attributes` | `code AS id, code, display_name, sequence` | — |
| `product_attribute_values` | `uuid AS id, attribute_code, value, sort_order` | — |
| `product_variant_values` | `uuid AS id, product_uuid, attribute_value_uuid` | — |
| `products` (altered) | add `template_uuid, sort_order, sell_base_unit`; remove `purchase_unit, purchase_factor`, later `presentation` | **`['sell_base_unit']`** |

Everything is `global`, never `by_branch`: the catalog is not branch-scoped —
every seller's SQLite must hold every sellable thing.

**Transition windows.** *Old client, new server*: an old bundle has no
`product_templates` in its `AppSchema`, so the extra bucket data is not
materialized locally, and it keeps reading `products.unit_price`, `presentation`
and `base_unit` — all of which survive through phase G. That is why 016 is last.
*New client, stale local DB*: new tables are locally empty until the bucket
re-syncs, handled at the repository boundary with `toBaseUnit`'s technique
(`units.ts:65-69`) — `LEFT JOIN product_templates t ON t.id = p.template_uuid`
with `COALESCE(t.name, p.name)` renders pre-template values, not blanks.

---

## 7. Thesis instruments

### 7.1 Impact

| Instrument | Indicator | Change |
|---|---|---|
| `current_stock` (`001:101-109`, `005:12-22`, `012:44-54`) | OE.1 | **None.** Keyed on `batches.product_uuid`, still the variant. `template_uuid` can be appended later via `create or replace` (additive) |
| `weekly_expired_products` (`001:111-117`) | OE.2 | **None.** Reads only `batches.branch_uuid/expiry_date/deleted_at` |
| `generate_expiry_alerts()` + pg_cron (`002:22-41`) | OE.2 | **None.** Reads only `batches` and `inventory_movements`, both batch-keyed |
| `avg_sale_registration_time` (`001:119-125`) | OE.3 | **None.** Reads only `sales` |
| `calculateStockAccuracy` (`stockAccuracy.ts:25`) | OE.1 | **None.** Batch-keyed; both percentages are bit-identical across the migration by construction |
| `buildAuditSnapshot` (`domain/auditSnapshot.ts`) | OE.1 | **None.** Reuses the above; `inventory_audits` carries no product reference |
| `aggregateStockValueByProduct` (`aggregation.ts:31`) | OE.1 presentation | **The only change.** Keyed `[branchName, productName]`; two syrup sizes would merge. Becomes `[branchName, templateName + variantLabel]`. Numbers unchanged — a finer partition; `aggregateValorizadoByBranch` (`:54`) totals are identical |

This is §3.1's payoff. Under the child-table plan `current_stock` had to be
rebuilt and OE.1's dashboard figures travelled a new join
(`VARIANTS_DESIGN.md:167,334`). Here they do not move.

### 7.2 Equivalence gate

A hard gate, not a warning — before step 7 of 013 and again after each phase
deploys. Any returned row blocks. Shape from `VARIANTS_DESIGN.md:177-199`; 012
already sets the precedent of a `do $$ … raise exception … $$` abort (`012:75-92`).

```sql
create table _stock_baseline as                                        -- BEFORE
select branch_uuid, product_uuid, sum(stock) stock, sum(value) value
from current_stock group by 1, 2;

select * from (                                       -- AFTER: must return 0 rows
  select branch_uuid, product_uuid, sum(stock) stock, sum(value) value
  from current_stock group by 1, 2) post
full outer join _stock_baseline base using (branch_uuid, product_uuid)
where base.stock is distinct from post.stock or base.value is distinct from post.value;

-- Structural invariants: each must return 0
select count(*) from products where template_uuid is null;
select count(*) from products p join product_templates t on t.uuid = p.template_uuid
  where p.base_unit <> t.base_unit;                            -- the trigger holds
select count(*) from product_templates t
  where not exists (select 1 from products p where p.template_uuid = t.uuid);
select count(*) from (select template_uuid from products
  group by template_uuid having count(distinct base_unit) > 1) x;      -- rule 1
select count(*) from product_packagings
  where quantity <= 0 or not (for_purchase or for_sale);
```

Also re-run the three indicator views pre/post and diff row-for-row: per §7.1
they must be byte-identical, since none of their inputs change.

---

## 8. Client architecture

Layer rules (`PROJECT_SPEC.md:404-405`) are unaffected: SQL stays in each
feature's `repository.ts`, `domain/` stays React- and lib-free, and the
duplicated-SELECT precedent (`DESIGN_NOTES.md:146-149`) means each feature keeps
its own catalog query rather than widening another's barrel.

### 8.1 Per-module impact

| Module | Files | Change | Size | Phase |
|---|---|---|---|---|
| products | `repository.ts`, `useProducts.ts`, `ProductsPage`, `ProductForm`, `domain/schemas.ts`, new `VariantsEditor` / `PackagingsEditor` / `domain/packagingDisplay.ts` / `hooks/usePackagingUnitOptions.ts` | `PRODUCTS_SELECT` (`:39`) joins templates; list groups by template with variants nested; form splits into template fields + variants array + packagings array; three-level CRUD and soft delete. `productStockByBranchQuery` (`:159`) unchanged — already per variant | L | D |
| inventory — entradas | `repository.ts`, `PurchaseEntryForm`, `usePurchaseEntry`, `domain/schemas.ts` | `PRODUCT_COLUMNS` (`:37`) drops the 011 columns and joins the template for `name`; N+1 packaging `<Select>` replaces the two-option one (`PurchaseEntryForm.tsx:146-157`); **cost conversion** added beside the quantity conversion (§5.3); `searchProductsQuery` (`:39`) matches template name, variant code and attribute values | M | E |
| inventory — stock / conteo | `stockOverviewQuery` (`:214`), `getAllStockByBatch` (`:155`), `StockView`, `PhysicalCountView` | Template join + `variant_label`; `presentation` (`:224`) replaced by the derived packaging string (§4.3). `domain/stockAccuracy.ts`, `domain/auditSnapshot.ts` unchanged | S–M | F |
| inventory — kardex | `getKardex` (`:337`), `KardexView` | Header shows template name + variant label; join gains one hop | S | F |
| alerts | `ALERT_SELECT` (`:30-38`) | Chain becomes `expiry_alerts → batches → products → product_templates`; row gains `variant_label`. `domain/severity.ts` unchanged | S | F |
| dashboard | `repository.ts`, `useDashboard.ts`, `domain/aggregation.ts` | A templates+variants fetch feeds the name map; `aggregateStockValueByProduct` (`:31`) re-keyed per §7.1 | S–M | F |
| sales / POS | `repository.ts`, `domain/cart.ts`, `hooks/useSale.ts`, `NewSaleModal`, `SaleTicket` | `posProductListQuery` (`:34-62`) returns one row per sellable thing, price via `COALESCE`; `CartLine` (`cart.ts:4-9`) gains `packagingUuid` + `baseUnitsPerPackage`, merge key becomes `productUuid + packagingUuid`; `confirmSale` (`useSale.ts:90`) calls `pickBatchesFEFO(batches, quantity * baseUnitsPerPackage)`; `saleDetailQuery` (`:165`) reads `packaging_uuid` | L | G |
| sales — FEFO | `domain/fefo.ts`, `getAvailableBatches` (`:197`) | **Unchanged.** FEFO never sees packaging or templates; it is keyed on the variant, which is what `batches.product_uuid` already is | — | — |

### 8.2 Product-creation UX

**The trivial case must not pay for the complex one.** One modal, progressive
disclosure. *Default state*: Nombre, Código, Categoría, Unidad de medida, Precio
— nothing else. Saving creates one template and one variant behind the scenes;
the user never learns the word "variante". Odoo's "a template always has at least
one variant" rule turned into a UX guarantee. Two collapsed buttons below:

- **`+ Agregar presentaciones`** → `VariantsEditor`, a `useFieldArray` of rows:
  attribute `SelectField`, value `SelectField` with free entry that creates a
  catalog row, Código, Precio, Orden, Estado. Opening it converts the implicit
  variant into row 1, pre-filled.
- **`+ Agregar empaques`** → `PackagingsEditor`, carried from
  `PACKAGING_DESIGN.md:350-381`: Empaque `SelectField`, numeric Contenido
  suffixed with `unitLabel(baseUnit)`, "Se compra"/"Se vende" checkboxes, and
  "Precio del empaque (opcional)" placeholdered with the computed proportional
  price so blank is visibly a *choice*. With variants present, packagings are
  edited per variant, because they attach to the variant (§4.2).

Placement per `PROJECT_SPEC.md:404-405`:
`src/features/products/components/{VariantsEditor,PackagingsEditor}/` —
presentational, no `lib/` import; options via `usePackagingUnitOptions.ts` /
`useAttributeOptions.ts`, mirroring `useCategoryOptions.ts`.

**One save, one transaction**: template, variant, attribute-value and packaging
writes in a single `writeTransaction` — precedent `createSale`
(`sales/repository.ts:264`). Rows with a uuid UPDATE, rows without INSERT with
`crypto.randomUUID()`, removed rows get `deleted_at = nowIso()` — never a hard
DELETE (`DESIGN_NOTES.md:301-309`). Empty state: one `variant="label"` line,
*"Sin empaques, este producto se compra y se vende en {unidad}."*

### 8.3 The POS grid

**Flattened: one card per sellable thing.** Adopted from
`VARIANTS_DESIGN.md:269-277` and `PACKAGING_DESIGN.md:301-306` for their reason:
`NewSaleModal.tsx:112` is already a flat `auto-fill minmax(260px,1fr)` grid,
"add to cart" is one click, and a nested expand-then-pick step adds an
interaction to every sale — **sale duration is OE.3**, so extra taps degrade the
measured indicator directly.

A sellable thing = each active variant of an active template where
`sell_base_unit = true`, plus one per `for_sale` packaging of that variant.
Order `template.name, products.sort_order, pk.sort_order`. Price
`COALESCE(pk.unit_price, ROUND(pk.quantity * p.unit_price, 2))`. Stock: the
variant's pool rendered per §4.3 — every card of one variant shows the **same**
pool, because that is what it is.

The honest risk: jarabe with 3 variants × 2 sellable packagings + 3 base rows is
9 cards for one molecule. Three decided mitigations — `for_sale` defaults
**false** (`PACKAGING_DESIGN.md:149`), so card count grows only on opt-in;
`sell_base_unit = false` removes nonsense base cards; and cards render under a
template-name subheading *inside* the same flat grid — a visual grouping, not an
interaction step, so clicks per sale stay at one. Search matches template name,
variant code and attribute values.

---

## 9. Phasing

Ordered by dependency and risk. Each phase leaves the app working and is
independently shippable.

| # | Phase | Contents | Size | Risk |
|---|---|---|---|---|
| A | Templates | 013 end to end; four-place registration; §7.2 gate. **No UI change** | M | Lowest. Purely additive; every existing query and deployed bundle keeps working; one reverse migration undoes it losslessly |
| B | Packaging schema, 011 deleted | 014; five-place registration; delete `011_*.sql` + its client plumbing (§6.4). No UI change | S | Low. The removed columns were never in production |
| C | Attributes schema | 015; families; seeds. No UI change | S | Low. Additive, zero rows created |
| D | Catalog write path | `VariantsEditor`, `PackagingsEditor`, three-level CRUD, `ProductForm` split (§8.2); seed reinterpretation (§6.6) | L | Medium. First phase where a price exists only in the new tables; the seed rewrite changes every number in the dev dataset |
| E | Purchase side | Packaging `<Select>`, quantity conversion, **cost conversion** (§5.3), `usePackagings` | M | Medium. §5.3 is why this is not "S": a wrong cost conversion inflates the Valorizado by the packaging factor |
| F | Read paths | Variant label + derived availability across stock, conteo, kardex, alerts, dashboard; `aggregateStockValueByProduct` re-key | M | Low. Display-only. Re-run §7.2 after deploy — OE.1's figures now travel a new join |
| G | Sale side | POS cards per sellable thing, price resolution, `CartLine` keys, ticket and sale-detail rendering | L | Highest. Rewires the OE.3 flow end to end |
| H | Cleanup | 016: `sale_items.packaging_uuid`, drop `products.presentation`; drop order per §6.5 | S | Irreversible. Ships last, after G is stable |

**The measurement gate.** All eight phases land **before the pretest begins**. A
pretest/postest design requires the instrument to be constant across both
measurements; the freeze point is the first measured day, not the defense. Both
superseded documents phase around "safe before the defense" and mark their
sale-side slices unsafe — obsolete framing, because the window has not opened and
there is nothing yet to keep constant. If a window *has* opened by the time this
is read, the rule inverts: nothing past phase C ships until the postest closes.

Deferred with no phase: `product_packagings.barcode` + scanner-driven POS
selection (`PACKAGING_DESIGN.md:154`) — one additive migration plus the five-place
checklist, the day hardware arrives.

---

## 10. Vertical fit

### 10.1 Cafetería, end to end

| Step | Model |
|---|---|
| Catalog — café | Template *Café*, `base_unit = 'ml'`, one variant `CAF-001`, `unit_price = 0.01041667` (a rate — §5.2's `numeric(18,8)` is what makes it storable), `sell_base_unit = false`. Three `for_sale` packagings: `vaso` 240 ml @ 3.00, 350 ml @ 4.00, 480 ml @ 5.00, `sort_order` 1/2/3 |
| Catalog — azúcar | Template *Azúcar*, `base_unit = 'g'`, one variant, one `saco` `quantity = 50000`, `for_purchase`, price NULL |
| Purchase | "2 saco, S/ 180 c/u" → ledger `+100000` g, `unit_cost = deriveUnitRate(180, 50000) = 0.0036`/g. Without §5.3 the Valorizado reads S/ 360 000 |
| POS | Three café cards (base suppressed), one click each. A grande posts `-480` ml against FEFO batches |
| Stock screen | A 4 800 ml pool renders "10 vasos grandes" via §4.3 |
| Price shape | A grande is not 2× a chico — the nullable price column is exactly what makes that expressible without a pricelist |

**Where it strains, honestly.** (1) **No bill of materials**: café is *produced*
from coffee, milk and water, and Ranti has no manufacturing concept, so the pool
behind the sizes must be a nominal "brewed coffee" stock the barista tops up
(`PACKAGING_DESIGN.md:425-429`). A Ranti gap, not a catalog gap — variants would
have hit it identically. (2) **Integer ledger**: `inventory_movements.quantity`
is `integer` (`001:61`), so 0.35 kg is unrepresentable. The model's own answer is
to **choose the smallest practical base unit** — `g` not `kg`, `ml` not `l` —
which makes the limitation disappear for both verticals with no schema change.
Widening to `numeric` remains the eventual fix and is out of scope (it touches
the kardex, `schema.ts:66` `column.integer`, and every accuracy calculation).
(3) **`batches.expiry_date date not null`** — non-perishables need a sentinel
far-future date. Named at `VARIANTS_DESIGN.md:353-362`, orthogonal; this design
reads no expiry field at all.

### 10.2 Ferretería — the stress test

Chosen because it exercises **both** branches of §1.2's test plus one thing Ranti
deliberately does not build.

| Item | Test | Model |
|---|---|---|
| Pintura látex, 1 gal / 1 qt | **No** — sealed cans, own lot codes | Template `base_unit = 'unidad'`, two variants on `volumen` |
| Cable 14 AWG sold by the metre from a 100 m roll | **Yes** | Template `base_unit = 'm'` — **and here the model bends**: 010's set is `unidad/g/kg/ml/l` (`010:17`, `units.ts:4-10`). Adding `'m'` is a two-line additive migration plus one `BASE_UNITS` entry; the closed set guards against dosage forms creeping in, it is not a ceiling. One variant, one `rollo` packaging q=100, `for_purchase` |
| Tornillos sueltos y bolsa x 100 | **Yes** | One variant, `unidad`, one `bolsa` q=100 `for_sale` with its own price. Case 1 exactly |
| Taladro con número de serie | Neither | **Not supported.** §11 |
| Brocas: juego de 5 vs sueltas | **Yes** if 5 loose bits in a box; **No** if a moulded case sold as one good | The test decides per item. That one *category* can land on both sides is why it is a per-item question, not a category setting |

The vertical fits with one additive base unit and no structural change. The
genuine miss is serial tracking — a stock-identity feature, not a catalog one.

---

## 11. What we deliberately do not build

| Not built | Equivalent | Trigger that changes the answer |
|---|---|---|
| Pricelists | `product.pricelist` | A second customer tier, a date-boxed promotion, or quantity breaks not expressible as a packaging row |
| Variant generation from an attribute matrix | `create_variant = always/dynamic` | A template needing more than ~20 variants, i.e. two axes with real cross-products |
| `price_extra` on attribute values | ptav `price_extra` | Same trigger — extras only pay off when variant count makes absolute prices unmaintainable |
| Attribute `display_type` + product configurator | `product.attribute.display_type` | A vertical where the customer picks a combination at the counter. Ranti's admin picks it once, in the catalog |
| Unit-of-measure conversion graph | `uom.uom` + `uom.category` | Buying in one metrological unit and selling in a different one (kg → lb), which packaging factors cannot express |
| Nested packaging | Odoo does not nest either | Never, on current evidence: flat rows plus the base unit express caja→blíster→pastilla, and nesting forces recursive factor resolution into every conversion site (`PACKAGING_DESIGN.md:157-160`) |
| Packaging barcodes + scanner POS | `product.packaging.barcode` | Scanner hardware in a pilot branch. One additive migration + the five-place checklist |
| Multi-warehouse / locations | `stock.location` | A branch needing an internal split (almacén vs mostrador). The branch partition (`PROJECT_SPEC.md:53`) is currently the whole location model |
| Serial / unique-item tracking | `tracking = 'serial'` | A vertical selling serialized goods. Needs a per-unit table below `batches`, not a catalog change |
| Bill of materials / manufacturing | `mrp.bom` | A vertical where selling an output must decrement inputs. The cafetería's real gap (§10.1) |
| `tracks_expiry` / nullable `expiry_date` | `product.template.tracking` | Non-perishable verticals at scale. Orthogonal — touches `batches` and the expiry job only (`VARIANTS_DESIGN.md:353-362`) |
| Per-packaging stock | Shopify's variant-per-box; ERPNext's Repack between two Item codes | Never. It is the exact fragmentation §1.2's test prevents, and every system doing it pays in hand-reconciled balances (§2.2) |

---

## Appendix — superseded documents

`docs/VARIANTS_DESIGN.md` and `docs/PACKAGING_DESIGN.md` are superseded in full
and should be deleted or moved to `docs/archive/`. What each contributed:

- **From `VARIANTS_DESIGN.md`**: the one-product-one-`base_unit` rule (§3.3);
  deterministic backfill uuids (§3.1); the equivalence-gate shape (§7.2); the
  three-step column-drop order (§6.5); the flattened POS grid and its OE.3
  argument (§8.3); the owner's proportional-vs-discounted requirement (§5.1); the
  expiry-sentinel gap (§10.1). **Rejected**: `product_variants` as a child of
  `products` and the `batches.variant_uuid` re-plumb (§3.1); its "pre-defense
  safe" phasing (§9).
- **From `PACKAGING_DESIGN.md`**: the packaging/variant boundary statement
  (§1.2); the whole `packaging_units` + `product_packagings` schema (§4.1); the
  single nullable price column (§5.1); flat-not-nested (§4.1); the five-place
  sync rule (§6.7); the case against migration 011 (§6.4); the no-backfill,
  no-regex rule (§6.6); the `PackagingsEditor` design (§8.2). **Rejected**: its
  §2.3 verdict that variants are unnecessary — cases 2 and 4 *are* variants and
  no packaging row can represent them; and its unsolved money-scale problem
  (§5.2), which 012 had already fixed.
