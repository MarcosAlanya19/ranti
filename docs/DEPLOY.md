# Deploy — Vercel

Frontend hosting target is Vercel (supersedes the Cloudflare Pages plan in
`PROJECT_SPEC.md` section 2 / `DESIGN_NOTES.md`'s Phase 8 notes). Nothing else
in the architecture changes: PowerSync and Supabase stay as-is regardless of
where the static frontend is served from.

## 0. Prerequisite: push

`git push origin main` — Vercel imports from GitHub, so the branch must exist
on the remote before the import step below. Not something this doc automates.

## 1. Import the project

Vercel dashboard → **Add New… → Project** → import `MarcosAlanya19/ranti` from
GitHub. Framework preset: **Vite** (auto-detected). Leave build command/output
directory on their defaults unless auto-detection gets it wrong:

- Build command: `npm run build` (runs `tsc -b && vite build` — typecheck
  fails the build, not just lint)
- Output directory: `dist`

`vercel.json` at the repo root adds the SPA rewrite
(`"rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]`) so a
direct hit on a client-side route (e.g. `/inventory`) resolves to
`index.html` at the host level. This is needed because `vite-plugin-pwa`'s
`navigateFallback: 'index.html'` (`vite.config.ts`) only kicks in **after**
the service worker is installed — first visits and cache-cleared visits hit
Vercel's static file server directly, with no service worker yet to intercept
the navigation.

## 2. Environment variables

Exactly 3, in Vercel's project Settings → Environment Variables. No others
exist in this codebase (confirmed via `rg 'import\.meta\.env\.VITE_'`):

| Variable | Used in |
|---|---|
| `VITE_SUPABASE_URL` | `src/lib/supabase/index.ts` |
| `VITE_SUPABASE_ANON_KEY` | `src/lib/supabase/index.ts` |
| `VITE_POWERSYNC_URL` | `src/lib/powersync/connector.ts` |

**Why this matters more than a typical env var:** Vite bakes
`import.meta.env.VITE_*` into the JS bundle at **build time**, not runtime.
If a var is missing when Vercel runs `npm run build`, the bundle reproduces
the exact `Missing required environment variable: VITE_SUPABASE_URL` (or
`VITE_POWERSYNC_URL`) throw already seen locally — the app fails at boot for
every visitor, not just in dev. Changing a value later means triggering a
full redeploy; saving the env var alone does nothing to already-built static
files.

**Never add the Supabase `secret`/`service_role` key as a `VITE_*` var.**
Anything prefixed `VITE_` ships in the public JS bundle, readable by anyone.
Only the project URL and the anon/publishable key belong on the client —
that's what RLS policies are for.

## 3. Supabase Auth redirect URLs

Supabase dashboard → Authentication → URL Configuration → add the production
Vercel domain to the redirect URLs list. Without this, password-recovery
emails link back to `localhost`.

## 4. PowerSync — no change needed

`powersync/service.yaml`'s `client_auth.supabase: true` validates Supabase-issued
JWTs via JWKS, independent of whatever domain the frontend is served from.
Nothing in the PowerSync Cloud config references the frontend's hostname.

## 5. HTTPS is load-bearing, not a nice-to-have

No HTTPS → no service worker registration → no offline mode — which is the
entire point of this PWA (offline-first sales at branches with unreliable
internet). Vercel provisions HTTPS automatically; noted here only because
the reason it matters is architectural, not cosmetic.

## 6. Persistent storage request

`navigator.storage.persist()` is requested once at boot
(`src/main.tsx` → `src/shared/services/storagePersistence.ts`) and exposed to
components via `usePersistentStorage()` (`src/shared/hooks`). If the browser
grants it, nothing changes. If it doesn't, a small warning icon appears next
to the topbar's sync indicator (`src/app/StoragePersistenceWarning.tsx`,
`src/app/AppLayout.tsx`) and a `console.warn` is logged — deliberately quiet,
since an ungranted request is common default browser behavior, not always an
error.

This exists because local SQLite (PowerSync/wa-sqlite, backed by
IndexedDB/OPFS) is both the offline read store and the upload queue for
sales made while disconnected. The two pharmacy branches (Huanta, Ayacucho)
have unreliable internet by design constraint — a sale can sit unsynced in
that local queue for a while. Without persistent storage, the browser is free
to evict site data under disk pressure at any time, including that queue;
with it granted, eviction requires the user to clear site data manually. The
gap this leaves when *not* granted is real data loss, not just an
inconvenience — hence surfacing it, however quietly.
