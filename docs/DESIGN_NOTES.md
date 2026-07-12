# Design Notes

Rationale extracted from code comments during the comment-pruning pass. This is the
place for "why", not "what" — code should be read for behavior, this file for the
tradeoffs behind it.

## PowerSync connector (`src/lib/powersync/connector.ts`)

**`getNextCrudTransaction()` over `getCrudBatch()`**
`getNextCrudTransaction()` returns exactly one local `db.writeTransaction()`'s worth
of CRUD entries (e.g. one sale + its sale_items + its inventory_movements — see
`features/sales/repository.ts`), and `.complete()` is only called once every entry
in that group has been applied or classified as an idempotent no-op.
`getCrudBatch()` instead groups multiple independent local transactions under one
`.complete()`, which would let one sale's upload get entangled with unrelated ones
and breaks the "one write transaction = one upload unit" invariant
`docs/PROJECT_SPEC.md` requires for `createSale`.

**Error policy: fatal vs. retryable, and the queue-wedging tradeoff**
- A duplicate-key error (Postgres code `23505`) on insert means a previous upload
  attempt already applied that row (PowerSync retries the same client-generated
  uuid after a connection cut) — treat it as success, not failure.
- Class `22` (data exception), class `23` other than duplicate key (integrity
  violation), and `42501` (RLS / insufficient privilege) are permanent: retrying
  can never make a malformed payload or a permissions bug succeed. These are
  classified as `FatalUploadError` and the transaction is `.complete()`-d anyway —
  discarding it — because leaving a permanently-failing transaction queued would
  wedge every subsequent upload behind it.
- Any other error (network, timeout, unknown) is retryable: it must be rethrown
  *without* calling `.complete()`, so PowerSync retries the whole transaction
  later. Calling `.complete()` on a retryable error would silently drop data.

**Per-row HTTP is not atomic**
`uploadData()` applies each CRUD entry with its own Supabase/PostgREST HTTP call —
this is not a single Postgres transaction. A partial failure partway through a
group (e.g. the sale row succeeds but a sale_item fails) is possible. True
all-or-nothing server-side application would require an RPC/Edge Function; that
was out of scope for this phase (see the Phase 4 report's "remaining risks").

## SystemProvider (`src/app/SystemProvider.tsx`)

Connect/disconnect is driven entirely by auth status: authenticated → connect;
unauthenticated → disconnect. Sign-out disconnects the sync stream only — it
never clears local SQLite data, so the app keeps working offline with whatever
it last synced (`docs/PROJECT_SPEC.md` section 2). Using `disconnectAndClear()`
here would be a data-loss bug, not a cleanup.

## `useAsyncAction` contract (`src/shared/hooks/useAsyncAction.ts`)

Wraps a client-triggered async mutation (form submit, button click) with loading
and error state. Not for lifecycle/bootstrap state (e.g. session restore on
mount) — that should keep its own `useEffect`, since it isn't a single
user-triggered action with a clear start/success/failure boundary.

Behavior:
- `execute` sets `isLoading` true and clears any previous `error` at the *start*
  of every call, so a stale failure from an earlier attempt never lingers during
  a new in-flight call.
- On failure, the caught value is normalized into an `Error` (non-Error throwables
  are wrapped via `new Error(String(caught))`), stored in `error`, and `execute`
  resolves with `undefined`.
- `execute` **never rethrows** — callers must inspect the returned `error` state
  rather than wrapping `execute()` in try/catch.
- `isLoading` is always reset to `false` in a `finally` block.

## ESLint `app/` may import `lib/` directly (`eslint.config.js`)

The `no-restricted-paths` zone that bans components/hooks from importing
`src/lib/**` directly (they must go through a feature's `repository.ts`)
deliberately excludes `src/app/**`. `app/` is the composition root, not a
feature — there's no `repository.ts` equivalent at that layer, and inventing one
just to satisfy the rule would add indirection with no benefit. This is how
`SystemProvider.tsx` is allowed to wire the PowerSync context/connector directly
(`docs/PROJECT_SPEC.md` section 8). The rule targets feature components/hooks
bypassing their repository, not the app shell.

## `features/sales/repository.ts`

**`searchProductsQuery` below `MIN_SEARCH_TERM_LENGTH`**
Returns a `WHERE 0` query (matches nothing) instead of a `LIKE '%%'` full-table scan.
This keeps the search box's live-typing behavior a pure function of `sql`/`parameters`
passed into `useQuery` — no debounce `useEffect` needed, since `useQuery` already only
re-subscribes when the SQL/parameters actually change.

**`getAvailableBatches` and `createSale` are the two non-negotiable points from
PROJECT_SPEC.md section 7.2**: batch stock is always derived via `GROUP BY` +
`HAVING stock > 0` over the local kardex (never an `UPDATE`), and `createSale` is the
one `db.writeTransaction()` per sale (sale + sale_items + one inventory_movements row
per allocated item) — this is also the unit `connector.ts`'s `getNextCrudTransaction()`
uploads as a single group (see the PowerSync connector note above).

## `src/shared/money/` — centralized PEN arithmetic

`currency.js` replaces the hand-rolled `roundMoney` epsilon hack: it stores
amounts as integer cents internally, so PEN's 2-decimal arithmetic (add,
multiply, sum) never hits IEEE-754 float drift. `src/shared/money/money.ts` is
the only file allowed to import it (ESLint `no-restricted-imports`, mirroring
the `sonner`/`toast.ts` pattern) — every other layer imports `@/shared/money`
instead, so the money engine can be swapped later without touching call sites.
The domain zone in `eslint.config.js` was widened to let `features/*/domain/**`
import `shared/money/**` alongside `shared/constants/**`, since rounding a
sale's total is business logic that belongs in `domain/`, not in components.

## `features/inventory/domain/stockAccuracy.ts` — OE.1, two metrics on purpose

The thesis's "% de precisión de inventario" is ambiguous between two readings, so
`calculateStockAccuracy` exposes both and lets the researcher pick:
- `lineAccuracyPercent` — a strict, binary per-batch reading: `accurateLines / totalLines
  * 100`. A batch off by 1 unit counts exactly the same as one off by 1000.
- `quantityPrecisionPercent` — a magnitude-weighted reading:
  `(1 - Σ|counted − calculated| / Σcalculated) * 100`, bounded at 0. One badly-off batch
  can't push this below 0, and it can't exceed 100.

Edge cases: empty input reports 100% on both (nothing to be wrong about — vacuously
accurate). When total calculated stock is 0, the ratio in `quantityPrecisionPercent` is
undefined by division; it resolves to 100 if every counted line is also 0 (a genuine
match) and 0 otherwise (any discrepancy against a zero baseline is total imprecision).

## `features/inventory/domain/schemas.ts` — no `z.coerce`, no `.optional().default()`

`purchaseEntrySchema`/`adjustmentSchema`/`shrinkageSchema` are wired into
`useForm({ resolver: zodResolver(schema) })` in the form components, and the shared
`Form` component (`src/shared/components/form/Form/Form.tsx`) types both its `form`
and `onSubmit` props with a single generic (`UseFormReturn<TFieldValues>` /
`(values: TFieldValues) => void`) — it assumes a schema's parsed Input and Output
shapes are identical. `z.coerce.number()` breaks that (its Input type is `unknown`
pre-coercion), and so does `.optional().default(...)` (Input has the key optional,
Output has it required after the default fills in) — both produced
`Resolver<Input, ...>` not assignable to `Resolver<Output, ...>` build errors.

The fix: every field is a plain, required `z.number()`/`z.string()` (Input ===
Output), and the numeric form inputs (`PurchaseEntryForm`'s `unitCost`/`quantity`,
`AdjustmentForm`'s `quantity`) register with `rules={{ valueAsNumber: true }}` so
the DOM already produces a real `number` before validation ever sees it.
`purchaseEntrySchema` uses `superRefine` instead of `z.discriminatedUnion` for the
same reason: a union would give the component a polymorphic values type that can't
be bound with one flat set of `register()` calls.

`physicalCountLineSchema` is the one exception — it's never passed through
`zodResolver`/`useForm` (`PhysicalCountView` calls `.shape.countedStock.safeParse()`
by hand against a raw `<input>`'s string value), so `z.coerce.number()` there is
safe and appropriate.

## `features/inventory/repository.ts`

**Product search duplicates `features/sales/repository.ts`'s `searchProductsQuery`** —
the ESLint cross-feature zone bans reaching into another feature's internals except
through its `index.ts` barrel, and sales doesn't export this as part of its public API.
Rather than widen sales' barrel for a few lines of SQL, each feature keeps its own copy.

**`getBatchesWithStock` and `getAllStockByBatch` omit the `HAVING stock > 0` that
`sales/repository.ts`'s `getAvailableBatches` uses.** Sales only cares about sellable
(positive-stock) batches; inventory's adjustment/entry pickers and the physical count
view must show zero and negative-stock batches too — you can't reconcile a discrepancy
you can't see, and a batch with no movements yet must still appear (as 0, via
`COALESCE(SUM(...), 0)` over a `LEFT JOIN`).

**`createPurchaseEntry`'s `batch: null` is the existing-batch variant** — the caller
(domain `buildBatch` output) only builds a new batch row when the user picked
"new batch" in the form; entering stock into an already-known batch is movement-only.

## `src/shared/datetime/` — centralized "now" and formatting

No date library: the client only captures the current instant (`nowIso`) and
formats it for display (`formatDateTime`/`formatDate`, es-PE, America/Lima
explicit) — all date arithmetic (FEFO windows, reporting) lives in Postgres,
not the client. `new Date()` is banned everywhere else via ESLint
`no-restricted-syntax` so this stays the single seam; if that changes, a
Temporal-polyfill or `dayjs` swap only touches this one module.

## `features/alerts/domain/severity.ts` — color-free, presentation owns the mapping

`alertSeverity(daysRemaining)` returns only the enum (`ALERT_SEVERITY.Danger/Warning/
Success/None`) — no colors, no CSS. Mapping severity to semantic token classes
(`bg-danger/10 text-danger`, etc.) lives in `components/AlertsInbox/AlertsInbox.tsx`,
mirroring `features/inventory/components/KardexView/KardexView.tsx`'s
`MOVEMENT_BADGE_CLASSES` pattern. Thresholds: ≤30 days Danger, ≤60 Warning, ≤90
Success, >90 None; a negative `daysRemaining` (already expired) also lands in
Danger since it's `<= 30`.

## `supabase/migrations/002_expiry_alerts_generation.sql` — server-side alert generation

`generate_expiry_alerts()` is a `security definer` Postgres function, scheduled daily
at 06:00 UTC via `pg_cron` (Supabase's free tier supports this extension). For every
non-deleted batch expiring within 90 days (or already expired) **with positive
current stock**, it upserts an `expiry_alerts` row. Design points:

- **Stock filter uses a live `SUM(inventory_movements.quantity)`, never a stored
  column** — same "stock is derived, never stored" rule as the `current_stock` view
  in `001_initial_schema.sql` (PROJECT_SPEC.md section 2, principle 1). A fully
  sold-out or zeroed-out batch stops generating alerts even if it's still expiring
  soon — there's nothing left to protect.
- **`acknowledged` is never reset on the upsert's `do update`** — only
  `days_remaining` is refreshed. Re-running the daily job must not un-acknowledge an
  alert a pharmacist already dismissed; `updated_at` still advances via the existing
  `trg_alerts_touch` trigger from 001.
- **ADDITIVE schema change, flagged prominently**: 001's `expiry_alerts` table has no
  unique constraint on `batch_uuid`, which an upsert needs as its conflict target.
  This migration adds `create unique index if not exists expiry_alerts_batch_uuid_key
  on expiry_alerts (batch_uuid)` — this only tightens a constraint the original
  schema omitted; it does not reopen or alter any closed decision from
  PROJECT_SPEC.md section 2/4.

## `features/alerts/repository.ts` — ack is a local UPDATE, uploaded as PATCH

`acknowledgeAlert(alertUuid)` is a plain local `UPDATE expiry_alerts SET
acknowledged = 1 WHERE id = ?`. PowerSync's `uploadData()` (`connector.ts`) turns
that into a PATCH against Supabase's `expiry_alerts` row (mapping local `id` back to
Postgres `uuid`, per `uploadMapping.ts`); the `expiry_alerts_ack` RLS policy
(branch-scoped `update`) is what actually authorizes the write server-side — the
client never needs its own permission check beyond that.

## Phase 8 — `vite.config.ts`'s `VitePWA({ workbox: ... })` block

**`globPatterns` is spelled out instead of left to Workbox's default.** Workbox's
own `generateSW` default (`**/*.{js,wasm,css,html}`) already happens to cover the
PowerSync worker/WASM bundles, and `manifest.webmanifest` + the icon files are
separately precached via `includeManifestIcons` (a `vite-plugin-pwa` default, not
a `globPatterns` match). Writing `['**/*.{js,css,html,wasm,svg,png,webmanifest}']`
explicitly means precache coverage doesn't silently depend on defaults from a
third-party dependency that could change between `vite-plugin-pwa`/`workbox-build`
versions — confirmed against the actual `dist/` output (see the Phase 8 report).

**`navigateFallback: 'index.html'` has no `navigateFallbackDenylist`.** Supabase
and PowerSync are both cross-origin from the app's own hosting origin (Cloudflare
Pages); `navigateFallback` only intercepts same-origin navigation requests, so
there is nothing cross-origin for a denylist to exclude here.

**`runtimeCaching` is `NetworkOnly` for Supabase and PowerSync, matched by
hostname regex, not the literal `VITE_POWERSYNC_URL` value.** The env var isn't
available as a plain string inside the Workbox-generated service worker (it's a
build-time Vite value, not a runtime one), and hostname pattern matching
(`supabase.co` suffix, `powersync` substring) is deployment-independent — it
doesn't need updating if the PowerSync Cloud instance URL changes. `NetworkOnly`
(rather than just "don't add a runtime route") is the explicit statement that
auth/sync must never be served a stale cached response.

**No Google Fonts runtime caching** — the app has no external font import
(`src/index.css` only has `@import 'tailwindcss'`, `index.html` has no font
`<link>`), so there's nothing to cache.

## Manifest icons — one 512px PNG serves both `any` and `maskable`

`public/pwa-192x192.png`/`pwa-512x512.png` are Phase 1 placeholders (1×1 PNGs);
regenerating real artwork needs an image tool this phase doesn't install, so the
`maskable` icon entry in `vite.config.ts`'s manifest reuses the same
`pwa-512x512.png` file with `purpose: 'maskable'` instead of a new asset. This
is a placeholder-fidelity gap, not a manifest-shape gap — swapping in real
artwork later is a file replacement, no manifest changes needed.

## `src/app/SyncStatus.tsx` — PowerSync's `useStatus()`, not `navigator.onLine`

`navigator.onLine` reports network-interface presence, not whether the
PowerSync sync stream is actually connected (a network interface can be "up"
while the sync service is unreachable, or WiFi captive portals report `online`
falsely) — `useStatus().connected` is the fact this indicator needs, so no
`online`/`offline` event listeners are added. The three visual states map
directly to `SyncStatus` fields from `@powersync/react`: `!connected` → the
warning state; `connected && (dataFlowStatus.uploading || .downloading)` → the
pulsing "Sincronizando…" state; otherwise → the green synced state, showing
`lastSyncedAt` (a `Date`, converted via `.toISOString()` — not `new Date()` —
through the existing `formatDateTime` from `shared/datetime`).

## Catalog expansion (`supabase/migrations/003_catalog_expansion.sql`) — R1a

Adds `categories` (a shared catalog table, same shape as `branches`/`products`)
and three `products` columns: `category_uuid`, `presentation`, `status`.

**The four-place offline rule**: a table/column doesn't exist for the app
until it's in all of (1) the Postgres migration, (2) `sync_rules.yaml`, (3)
the client schema (`src/lib/powersync/schema.ts`), (4) the connector's
`TABLES` const (`src/lib/powersync/tables.ts`, re-exported by
`shared/constants/tables.ts`) so `uploadData()`/`assertKnownTable` accept it.
This migration touches all four: `categories` table + RLS mirroring
`products_read`/`products_admin_write` and reusing 001's `touch_updated_at()`
trigger; `global` bucket in `sync_rules.yaml` gains a `categories` select and
the 3 new `products` columns; `schema.ts` gains a `categories` table and the 3
new `products` columns; `tables.ts` gains `CATEGORIES`. No `uploadMapping.ts`
code change was needed — `category_uuid`/`presentation`/`status` are plain
TEXT, not the SQLite-integer-boolean case `BOOLEAN_COLUMNS` exists for (only
`expiry_alerts.acknowledged` needs that coercion) — but tests were added
confirming a `categories` PUT and a `products` PATCH with these columns pass
through unchanged.

`category_uuid` is nullable (not `not null`) because existing `products` rows
predate categories and can't retroactively get one assigned automatically —
forcing a value would need a synthetic "uncategorized" row, which isn't in
scope for R1a (data foundation only, no feature UI). `status` defaults to
`'active'` so every pre-existing row (and any insert that doesn't set it
explicitly) stays sellable/visible with no backfill migration required.

## `src/shared/hooks/useMediaQuery` vs. Tailwind breakpoints

Use Tailwind's `sm:`/`md:`/`lg:` classes for styling — that's CSS-first and free.
Reach for `useMediaQuery`/`useIsDesktop` only when structure or behavior must
differ per breakpoint (different components/markup), not just their appearance.

## `features/categories` and `features/products` — R1b CRUD

**Soft delete is a plain local `UPDATE ... SET deleted_at = ?`, uploaded as a PATCH
— no connector.ts change.** `softDeleteCategory`/`softDeleteProduct` follow the
exact same shape as `acknowledgeAlert` (`features/alerts/repository.ts`): a local
`UPDATE`, turned into a Supabase PATCH by the existing `connector.ts`/`uploadMapping.ts`
pipeline. `categories_admin_write`/`products_admin_write`'s RLS `for all` policy
already permits a hard `DELETE` too, but the PROJECT_SPEC.md section 3 convention
("soft delete with `deleted_at`") rules that out — a hard delete would also orphan
any `products.category_uuid` / `batches.product_uuid` foreign keys pointing at the
deleted row. This required one additive change to `src/lib/powersync/schema.ts`:
`deleted_at: column.text` on the client `categories`/`products` tables, so a local
write to that column is possible at all (it wasn't part of either table's local
schema before, since `sync_rules.yaml` never downsyncs it — the "global" bucket
already filters `WHERE deleted_at IS NULL`). No `sync_rules.yaml` change was
needed: the column only needs to exist for outgoing writes, never for the
download side.

**Local list queries filter `deleted_at IS NULL` themselves, not just the sync
bucket.** Before this phase, `deleted_at` was never written from the client, so
`features/inventory/repository.ts`'s `activeProductsCountQuery` comment ("Sync
Rules only sync products WHERE deleted_at IS NULL... no extra filter needed
client-side") was accurate. Now that an admin can soft-delete a product locally,
that row sits in local SQLite with `deleted_at` set until the next successful
sync round-trip removes it from the bucket — so `categoriesQuery`,
`productsPageQuery`, `productsCountQuery`, and `categoryOptionsQuery` all filter
`deleted_at IS NULL` explicitly, and `activeProductsCountQuery` was updated to
match (otherwise the HomePage "Productos activos" KPI could overcount a
just-deleted product for one sync cycle).

**`features/products/repository.ts`'s `categoryOptionsQuery` duplicates a
categories SELECT** rather than importing `features/categories/hooks` — same
reasoning as inventory's duplicated `searchProductsQuery` above: the ESLint
cross-feature zone only exempts a feature's barrel (`index.ts`) files, and
widening `categories`' hooks barrel for a two-column SELECT isn't worth the
coupling.

**Create/edit forms lift `useForm` to the page component, not `useEffect` in the
form.** `CategoriesPage`/`ProductsPage` own the single `useForm` instance;
clicking a row's "Editar" calls `form.reset(...)` imperatively inside the click
handler, exactly like `PurchaseEntryForm`'s `selectProduct` calling `setValue(...)`
on click. This keeps `CategoryForm`/`ProductForm` purely presentational and avoids
a `useEffect` reacting to a changed prop, which the project's "useEffect only for
external-system sync" rule would forbid for a user-triggered edit action.
