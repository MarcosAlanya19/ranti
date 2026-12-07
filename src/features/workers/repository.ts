import { supabase } from '@/lib/supabase';
import { TABLES } from '@/shared/constants';
import type { Role } from '@/shared/constants';
import type { NewWorkerValues, WorkerValues } from './domain';

// Only module in this feature allowed to import lib/. ONLINE ONLY, like the dashboard:
// other people's profiles are never synced to a device.

export interface Worker {
  uuid: string;
  fullName: string;
  role: Role;
  isActive: boolean;
  branchUuids: string[];
  // Null when the workers function is not reachable: the rest still works.
  email: string | null;
}

export interface Branch {
  uuid: string;
  name: string;
}

interface ProfileRow {
  uuid: string;
  full_name: string;
  role: Role;
  is_active: boolean;
}

interface AssignmentRow {
  profile_uuid: string;
  branch_uuid: string;
}

const FUNCTION_NAME = 'workers';
const NOT_DEPLOYED = 'Falta desplegar la función «workers» en Supabase.';
const UNREACHABLE = `No se pudo conectar. Revisa tu internet. Si funciona, ${NOT_DEPLOYED.toLowerCase()}`;
const GENERIC = 'No se pudo completar la operación. Inténtalo de nuevo.';

// The function answers { error: "..." } in Spanish; anything else is a platform failure.
async function callWorkersFunction(body: Record<string, unknown>): Promise<unknown> {
  const { data, error } = (await supabase.functions.invoke(FUNCTION_NAME, { body })) as {
    data: unknown;
    error: { context?: unknown } | null;
  };
  if (!error) return data;

  const response = error.context;
  if (!(response instanceof Response)) throw new Error(UNREACHABLE);
  let message: unknown;
  try {
    message = ((await response.json()) as { error?: unknown }).error;
  } catch {
    message = undefined;
  }
  if (typeof message === 'string') throw new Error(message);
  throw new Error(response.status === 404 ? NOT_DEPLOYED : GENERIC);
}

export async function fetchBranches(): Promise<Branch[]> {
  const { data, error } = await supabase
    .from(TABLES.BRANCHES)
    .select('uuid, name')
    .is('deleted_at', null)
    .order('name', { ascending: true });
  if (error) throw new Error(`Failed to fetch branches: ${error.message}`);
  return data as Branch[];
}

async function fetchEmails(): Promise<Record<string, string>> {
  try {
    return ((await callWorkersFunction({ action: 'list_emails' })) as { emails: Record<string, string> }).emails;
  } catch {
    return {};
  }
}

export async function fetchWorkers(): Promise<Worker[]> {
  const [profiles, assignments, emails] = await Promise.all([
    supabase
      .from(TABLES.PROFILES)
      .select('uuid, full_name, role, is_active')
      .order('is_active', { ascending: false })
      .order('full_name', { ascending: true }),
    supabase.from(TABLES.PROFILE_BRANCHES).select('profile_uuid, branch_uuid'),
    fetchEmails(),
  ]);
  if (profiles.error) throw new Error(`Failed to fetch workers: ${profiles.error.message}`);
  if (assignments.error) throw new Error(`Failed to fetch branch assignments: ${assignments.error.message}`);

  return (profiles.data as ProfileRow[]).map((row) => ({
    uuid: row.uuid,
    fullName: row.full_name,
    role: row.role,
    isActive: row.is_active,
    branchUuids: (assignments.data as AssignmentRow[])
      .filter((assignment) => assignment.profile_uuid === row.uuid)
      .map((assignment) => assignment.branch_uuid),
    email: emails[row.uuid] ?? null,
  }));
}

export async function createWorker(values: NewWorkerValues): Promise<void> {
  await callWorkersFunction({ action: 'create', ...values });
}

// Straight to the database, with the admin's own permissions (023_workers.sql).
export async function updateWorker(uuid: string, values: WorkerValues): Promise<void> {
  const { error } = await supabase.rpc('save_worker', {
    p_uuid: uuid,
    p_full_name: values.fullName,
    p_role: values.role,
    p_branches: values.branchUuids,
  });
  // P0001: a message written in the migration for the admin to read.
  if (error) throw new Error(error.code === 'P0001' ? error.message : GENERIC);
}

export async function setWorkerActive(uuid: string, active: boolean): Promise<void> {
  await callWorkersFunction({ action: 'set_active', uuid, active });
}

export async function setWorkerPassword(uuid: string, password: string): Promise<void> {
  await callWorkersFunction({ action: 'set_password', uuid, password });
}
