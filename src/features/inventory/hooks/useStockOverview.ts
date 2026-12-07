import { useQuery } from '@powersync/react';
import { useMemo } from 'react';
import { alertSeverity, alertStage } from '@/features/alerts/domain';
import type { AlertSeverity, AlertStage } from '@/features/alerts/domain';
import { useAuth } from '@/features/auth/hooks';
import { daysUntil, startOfTodayIso } from '@/shared/datetime';
import { useSearchParamState } from '@/shared/hooks';
import { STOCK_ALERT_FILTER } from '../constants';
import type { StockAlertFilter } from '../constants';
import { mapStockOverviewRow, stockOverviewQuery } from '../repository';
import type { StockOverviewLine } from '../repository';

export interface StockOverviewRow extends StockOverviewLine {
  daysRemaining: number;
  severity: AlertSeverity;
  // null: no alert for this batch.
  alertStage: AlertStage | null;
}

const DEFAULT_ALERT_FILTER: StockAlertFilter = STOCK_ALERT_FILTER.PorVencer;
const VALID_ALERT_FILTERS: string[] = Object.values(STOCK_ALERT_FILTER);

function isStockAlertFilter(value: string): value is StockAlertFilter {
  return VALID_ALERT_FILTERS.includes(value);
}

export function useStockOverview() {
  const { profile } = useAuth();
  const [search, setSearch] = useSearchParamState('q');
  const [alertFilterParam, setAlertFilter] = useSearchParamState('estado', DEFAULT_ALERT_FILTER);
  const alertFilter = isStockAlertFilter(alertFilterParam) ? alertFilterParam : DEFAULT_ALERT_FILTER;

  const branchUuid = profile?.branchUuid ?? '';
  const { sql, parameters } = stockOverviewQuery({ branchUuid, search });
  const { data, isLoading } = useQuery(sql, parameters);

  // Read once per render, not per row — startOfTodayIso() uses the Lima
  // calendar day (see shared/datetime), which daysUntil expects as todayIso.
  const today = startOfTodayIso();
  const rows: StockOverviewRow[] = useMemo(
    () =>
      data.map(mapStockOverviewRow).map((line) => {
        const daysRemaining = daysUntil(line.expiryDate, today);
        return {
          ...line,
          daysRemaining,
          severity: alertSeverity(daysRemaining),
          alertStage: alertStage(daysRemaining, line.stock),
        };
      }),
    [data, today],
  );

  const filteredRows =
    alertFilter === STOCK_ALERT_FILTER.PorVencer
      ? rows.filter((row) => row.alertStage !== null)
      : rows;

  return { rows: filteredRows, isLoading, search, setSearch, alertFilter, setAlertFilter };
}
