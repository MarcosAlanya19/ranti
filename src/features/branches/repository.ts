import { supabase } from '@/lib/supabase';
import { TABLES } from '@/shared/constants';
import type { BranchValues } from './domain';

// Only module in this feature allowed to import lib/. ONLINE ONLY, like workers:
// creating a branch also creates its warehouse and assignment on the server.

export interface Branch {
  uuid: string;
  name: string;
  address: string | null;
  // Active workers assigned to it.
  workerCount: number;
}

interface BranchRow {
  uuid: string;
  name: string;
  address: string | null;
}

const GENERIC = 'No se pudo guardar la sede. Revisa tu internet e inténtalo de nuevo.';

export async function fetchBranches(): Promise<Branch[]> {
  const [branches, assignments, workers] = await Promise.all([
    supabase
      .from(TABLES.BRANCHES)
      .select('uuid, name, address')
      .is('deleted_at', null)
      .order('name', { ascending: true }),
    supabase.from(TABLES.PROFILE_BRANCHES).select('profile_uuid, branch_uuid'),
    supabase.from(TABLES.PROFILES).select('uuid').eq('is_active', true),
  ]);
  const error = branches.error ?? assignments.error ?? workers.error;
  if (error) throw new Error(`Failed to fetch branches: ${error.message}`);

  const active = new Set((workers.data as { uuid: string }[]).map((worker) => worker.uuid));
  const assigned = (assignments.data as { profile_uuid: string; branch_uuid: string }[]).filter((row) =>
    active.has(row.profile_uuid),
  );
  return (branches.data as BranchRow[]).map((branch) => ({
    ...branch,
    workerCount: assigned.filter((row) => row.branch_uuid === branch.uuid).length,
  }));
}

// `uuid` null creates (024_branches.sql).
export async function saveBranch(uuid: string | null, values: BranchValues): Promise<void> {
  const { error } = await supabase.rpc('save_branch', {
    p_uuid: uuid,
    p_name: values.name,
    p_address: values.address,
  });
  // P0001: a message written in the migration for the admin to read.
  if (error) throw new Error(error.code === 'P0001' ? error.message : GENERIC);
}
