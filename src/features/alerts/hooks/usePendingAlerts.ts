import { useQuery } from '@powersync/react';
import { useAuth } from '@/features/auth/hooks';
import { todayIsoDate } from '@/shared/datetime';
import { mapAlertRow, pendingAlertsQuery } from '../repository';
import type { Alert } from '../repository';

// Every pending alert of the branch; the bell only previews a few.
export function usePendingAlerts(): { alerts: Alert[]; isLoading: boolean } {
  const { profile } = useAuth();
  const today = todayIsoDate();
  const { sql, parameters } = pendingAlertsQuery({ branchUuid: profile?.branchUuid ?? '', today });
  const { data, isLoading } = useQuery(sql, parameters);
  return { alerts: data.map((row) => mapAlertRow(row, today)), isLoading };
}
