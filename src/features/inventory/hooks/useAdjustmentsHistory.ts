import { useQuery } from '@powersync/react';
import { useAuth } from '@/features/auth/hooks';
import { adjustmentsQuery, mapAdjustmentRow } from '../repository';

export function useAdjustmentsHistory() {
  const { profile } = useAuth();
  const { sql, parameters } = adjustmentsQuery(profile?.branchUuid ?? '');
  const { data, isLoading } = useQuery(sql, parameters);

  return { adjustments: data.map(mapAdjustmentRow), isLoading };
}
