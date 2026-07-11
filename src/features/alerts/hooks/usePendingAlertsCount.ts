import { useQuery } from '@powersync/react';
import { useAuth } from '@/features/auth/hooks';
import { mapAlertsCountRow, pendingAlertsCountQuery } from '../repository';

// Exported via the feature barrel so app/AppLayout.tsx can render the nav badge
// (app/ may import features, PROJECT_SPEC.md section 6).
export function usePendingAlertsCount(): number {
  const { profile } = useAuth();
  const { sql, parameters } = pendingAlertsCountQuery(profile?.branchUuid ?? '');
  const { data } = useQuery(sql, parameters);
  return data.map(mapAlertsCountRow)[0] ?? 0;
}
