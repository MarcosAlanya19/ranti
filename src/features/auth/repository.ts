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

export function assignedBranchesQuery(userUuid: string): { sql: string; parameters: string[] } {
  return {
    sql: `SELECT b.id AS id, b.name AS name
          FROM ${TABLES.PROFILE_BRANCHES} pb
          JOIN ${TABLES.BRANCHES} b ON b.id = pb.branch_uuid
          WHERE pb.profile_uuid = ?
          ORDER BY b.name ASC`,
    parameters: [userUuid],
  };
}

const SELECTED_BRANCH_KEY = 'ranti:branch:';

// A per-device preference, like the theme: not business data, so web storage is fine.
export function saveSelectedBranch(userUuid: string, branchUuid: string): void {
  try {
    localStorage.setItem(SELECTED_BRANCH_KEY + userUuid, branchUuid);
  } catch {
    // Storage blocked: the choice simply does not survive a reload.
  }
}

// The remembered branch, only while the user is still assigned to it. Writing to a
// branch they lost would be rejected by RLS after the fact.
export async function loadSelectedBranch(userUuid: string): Promise<string | null> {
  const saved = localStorage.getItem(SELECTED_BRANCH_KEY + userUuid);
  if (!saved) return null;
  const { sql, parameters } = assignedBranchesQuery(userUuid);
  const rows = await getPowerSync().getAll<BranchRow>(sql, parameters);
  return rows.some((row) => row.id === saved) ? saved : null;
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
