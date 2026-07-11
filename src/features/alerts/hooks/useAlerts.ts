import { useQuery } from '@powersync/react';
import { useAuth } from '@/features/auth/hooks';
import { useAsyncAction, useSearchParamState } from '@/shared/hooks';
import { notify } from '@/shared/services/toast';
import { ALERTS_FILTER } from '../constants';
import type { AlertsFilter } from '../constants';
import { acknowledgeAlert as acknowledgeAlertInRepository, allAlertsQuery, mapAlertRow, pendingAlertsQuery } from '../repository';

const DEFAULT_FILTER: AlertsFilter = ALERTS_FILTER.Pending;
const VALID_FILTERS: string[] = Object.values(ALERTS_FILTER);

function isAlertsFilter(value: string): value is AlertsFilter {
  return VALID_FILTERS.includes(value);
}

export function useAlerts() {
  const { profile } = useAuth();
  const [filterParam, setFilter] = useSearchParamState('filter', DEFAULT_FILTER);
  const filter = isAlertsFilter(filterParam) ? filterParam : DEFAULT_FILTER;

  const branchUuid = profile?.branchUuid ?? '';
  const { sql, parameters } =
    filter === ALERTS_FILTER.All ? allAlertsQuery(branchUuid) : pendingAlertsQuery(branchUuid);
  const { data, isLoading } = useQuery(sql, parameters);
  const alerts = data.map(mapAlertRow);

  async function acknowledge(alertUuid: string) {
    await acknowledgeAlertInRepository(alertUuid);
    notify.success('Alerta marcada como atendida.');
  }
  const { execute: acknowledgeAlert, isLoading: isAcknowledging } = useAsyncAction(acknowledge);

  return { alerts, isLoading, filter, setFilter, acknowledgeAlert, isAcknowledging };
}
