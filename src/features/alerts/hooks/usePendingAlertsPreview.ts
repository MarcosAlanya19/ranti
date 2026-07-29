import { useQuery } from '@powersync/react';
import { useAuth } from '@/features/auth/hooks';
import { mapAlertRow, recentPendingAlertsQuery } from '../repository';
import type { Alert } from '../repository';

const PREVIEW_LIMIT = 5;

// Exported via the feature barrel so app/AppLayout.tsx can render the bell
// dropdown (app/ may import features, PROJECT_SPEC.md section 6).
export function usePendingAlertsPreview(): Alert[] {
  const { profile } = useAuth();
  const { sql, parameters } = recentPendingAlertsQuery(profile?.branchUuid ?? '', PREVIEW_LIMIT);
  const { data } = useQuery(sql, parameters);
  return data.map(mapAlertRow);
}
