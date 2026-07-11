import { createClient } from '@supabase/supabase-js';

// Supabase client for Auth + direct Postgres access (admin dashboard, auth flows).
// Business data (products, batches, movements, sales) lives ONLY in PowerSync/SQLite
// on the client — see src/lib/powersync. This module must never be used to read or
// write business tables directly from feature code; only Auth-related repositories
// (src/features/auth/repository.ts) and the PowerSync uploadData connector may import it.

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// Fail fast at module load time: a missing env var means the app cannot
// authenticate at all, so there is no useful degraded mode to fall back to.
if (!supabaseUrl) {
  throw new Error('Missing required environment variable: VITE_SUPABASE_URL');
}
if (!supabaseAnonKey) {
  throw new Error('Missing required environment variable: VITE_SUPABASE_ANON_KEY');
}

// NOTE on the project-wide "no localStorage for business data" rule
// (PROJECT_SPEC.md section 3): that rule targets business/domain data, which
// must live exclusively in PowerSync's local SQLite store. It does NOT apply
// to supabase-js's own internal auth session token. We deliberately keep the
// client's DEFAULT session persistence (localStorage-backed) so a logged-in
// user's session survives a page reload while offline — otherwise every
// reload would force a re-login, which is impossible without connectivity.
// This is the one sanctioned exception to the "no localStorage" rule.
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
});
