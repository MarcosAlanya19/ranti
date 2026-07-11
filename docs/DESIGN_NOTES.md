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

## `src/shared/hooks/useMediaQuery` vs. Tailwind breakpoints

Use Tailwind's `sm:`/`md:`/`lg:` classes for styling — that's CSS-first and free.
Reach for `useMediaQuery`/`useIsDesktop` only when structure or behavior must
differ per breakpoint (different components/markup), not just their appearance.
