import { useQuery } from '@powersync/react';
import { useAuth } from '@/features/auth/hooks';
import { todayIsoDate } from '@/shared/datetime';
import { mapAlertRow, recentPendingAlertsQuery } from '../repository';
import type { Alert } from '../repository';

const PREVIEW_LIMIT = 5;

// Exported via the feature barrel so app/AppLayout.tsx can render the bell
// dropdown (app/ may import features, PROJECT_SPEC.md section 6).
export function usePendingAlertsPreview(): Alert[] {
  const { profile } = useAuth();
  const today = todayIsoDate();
  const { sql, parameters } = recentPendingAlertsQuery({ branchUuid: profile?.branchUuid ?? '', today }, PREVIEW_LIMIT);
  const { data } = useQuery(sql, parameters);
  return data.map((row) => mapAlertRow(row, today));
}
