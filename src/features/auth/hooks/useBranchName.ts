import { useQuery } from '@powersync/react';
import { getBranchByUuidQuery, mapBranchRow } from '../repository';

// null until the branch row has synced/loaded — callers render nothing meanwhile.
export function useBranchName(branchUuid: string | undefined): string | null {
  const { sql, parameters } = getBranchByUuidQuery(branchUuid ?? '');
  const { data } = useQuery(sql, parameters);
  const branches = data.map(mapBranchRow);
  return branches[0]?.name ?? null;
}
