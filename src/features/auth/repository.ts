import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { TABLES } from '@/shared/constants';
import type { Profile } from './domain/profile';
import { parseProfile } from './domain/profile';

// Only module in this feature allowed to import src/lib/supabase — hooks must go through here.

export async function signInWithPassword(email: string, password: string): Promise<Session> {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    throw new Error(`Sign-in failed: ${error.message}`);
  }
  if (!data.session) {
    throw new Error('Sign-in failed: no session returned');
  }
  return data.session;
}

export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) {
    throw new Error(`Sign-out failed: ${error.message}`);
  }
}

export async function getSession(): Promise<Session | null> {
  const { data, error } = await supabase.auth.getSession();
  if (error) {
    throw new Error(`Failed to read session: ${error.message}`);
  }
  return data.session;
}

export function onAuthStateChange(
  callback: (event: AuthChangeEvent, session: Session | null) => void,
): { unsubscribe: () => void } {
  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange(callback);
  return { unsubscribe: () => subscription.unsubscribe() };
}

export async function fetchProfile(userUuid: string): Promise<Profile> {
  const { data, error } = await supabase
    .from(TABLES.PROFILES)
    .select('uuid, branch_uuid, role, full_name')
    .eq('uuid', userUuid)
    .single();

  if (error) {
    throw new Error(`Failed to fetch profile for user ${userUuid}: ${error.message}`);
  }
  if (!data) {
    throw new Error(`No profile found for user ${userUuid}`);
  }

  return parseProfile(data);
}

interface BranchRow {
  id: string;
  name: string;
}

export interface Branch {
  uuid: string;
  name: string;
}

export function getBranchByUuidQuery(branchUuid: string): { sql: string; parameters: string[] } {
  return {
    sql: `SELECT id, name FROM ${TABLES.BRANCHES} WHERE id = ?`,
    parameters: [branchUuid],
  };
}

export function mapBranchRow(row: BranchRow): Branch {
  return { uuid: row.id, name: row.name };
}
