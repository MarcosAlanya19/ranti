import { useQuery } from '@powersync/react';
import { assignedBranchesQuery, mapBranchRow } from '../repository';
import type { Branch } from '../repository';

export function useAssignedBranches(userUuid: string | undefined): Branch[] {
  const { sql, parameters } = assignedBranchesQuery(userUuid ?? '');
  const { data } = useQuery(sql, parameters);
  return data.map(mapBranchRow);
}
