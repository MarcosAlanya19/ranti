import { getPowerSync } from '@/lib/powersync';
import { supabase } from '@/lib/supabase';
import { TABLES } from '@/shared/constants';

// Only module in this feature allowed to import lib/ (PROJECT_SPEC.md section 6).

// Offline-capable: writes the local SQLite row, PowerSync uploads it as a
// PATCH (profiles_self_update RLS policy, 007_profile_self_update.sql,
// authorizes it as long as role/branch_uuid stay untouched).
export async function updateFullName(uuid: string, fullName: string): Promise<void> {
  await getPowerSync().execute(`UPDATE ${TABLES.PROFILES} SET full_name = ? WHERE id = ?`, [
    fullName,
    uuid,
  ]);
}

// Everything below is ONLINE ONLY (auth.users, never synced locally):
// updateEmail only sends a confirmation link — the change applies once the
// user opens it — and getSessionEmail is how the current address is read,
// since it lives in auth.users rather than in profiles.
export async function updateEmail(newEmail: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ email: newEmail });
  if (error) {
    throw new Error(`Failed to request email change: ${error.message}`);
  }
}

export async function updatePassword(newPassword: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) {
    throw new Error(`Failed to update password: ${error.message}`);
  }
}

export async function getSessionEmail(): Promise<string | null> {
  const { data, error } = await supabase.auth.getSession();
  if (error) {
    throw new Error(`Failed to read session: ${error.message}`);
  }
  return data.session?.user.email ?? null;
}
