import { useQuery } from '@powersync/react';
import { getRoleByCodeQuery, mapRoleRow } from '../repository';

// Falls back to the raw role code when the `roles` catalog hasn't synced
// down yet, so a role chip/row renders the code instead of blank or crashing.
export function useRoleLabel(roleCode: string | undefined): string {
  const { sql, parameters } = getRoleByCodeQuery(roleCode ?? '');
  const { data } = useQuery(sql, parameters);
  const roles = data.map(mapRoleRow);
  return roles[0]?.displayName ?? roleCode ?? '';
}
