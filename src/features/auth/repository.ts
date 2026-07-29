import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { getPowerSync } from '@/lib/powersync';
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

// Reads the LOCAL (already-synced) row instead of hitting Supabase — used to
// refresh the in-memory profile after a local write (e.g. a name change)
// without requiring connectivity.
export async function fetchLocalProfile(userUuid: string): Promise<Profile> {
  const rows = await getPowerSync().getAll<{
    uuid: string;
    branch_uuid: string;
    role: string;
    full_name: string;
  }>(`SELECT id AS uuid, branch_uuid, role, full_name FROM ${TABLES.PROFILES} WHERE id = ?`, [
    userUuid,
  ]);

  const row = rows[0];
  if (!row) {
    throw new Error(`No local profile found for user ${userUuid}`);
  }
  return parseProfile(row);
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

interface RoleRow {
  id: string;
  display_name: string;
}

export interface RoleLabel {
  code: string;
  displayName: string;
}

export function getRoleByCodeQuery(code: string): { sql: string; parameters: string[] } {
  return {
    sql: `SELECT id, display_name FROM ${TABLES.ROLES} WHERE id = ?`,
    parameters: [code],
  };
}

export function mapRoleRow(row: RoleRow): RoleLabel {
  return { code: row.id, displayName: row.display_name };
}
