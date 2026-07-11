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

## `src/shared/datetime/` — centralized "now" and formatting

No date library: the client only captures the current instant (`nowIso`) and
formats it for display (`formatDateTime`/`formatDate`, es-PE, America/Lima
explicit) — all date arithmetic (FEFO windows, reporting) lives in Postgres,
not the client. `new Date()` is banned everywhere else via ESLint
`no-restricted-syntax` so this stays the single seam; if that changes, a
Temporal-polyfill or `dayjs` swap only touches this one module.
