import { useQuery } from '@powersync/react';
import { useAuth } from '@/features/auth/hooks';
import { mapPurchaseEntryRow, purchaseEntriesQuery } from '../repository';

export function useEntriesHistory() {
  const { profile } = useAuth();
  const { sql, parameters } = purchaseEntriesQuery(profile?.branchUuid ?? '');
  const { data, isLoading } = useQuery(sql, parameters);

  return { entries: data.map(mapPurchaseEntryRow), isLoading };
}
