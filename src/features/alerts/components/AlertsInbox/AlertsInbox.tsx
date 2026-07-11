import { ALERT_SEVERITY, alertSeverity } from '@/features/alerts/domain';
import type { AlertSeverity } from '@/features/alerts/domain';
import { ALERTS_FILTER, useAlerts } from '@/features/alerts/hooks';
import type { AlertsFilter } from '@/features/alerts/hooks';
import type { Alert } from '@/features/alerts/repository';
import { Skeleton } from '@/shared/components/Skeleton';
import { Table } from '@/shared/components/Table';
import { Button, Text } from '@/shared/components/ui';
import { formatDate } from '@/shared/datetime';

const FILTER_LABEL: Record<AlertsFilter, string> = {
  [ALERTS_FILTER.Pending]: 'Pendientes',
  [ALERTS_FILTER.All]: 'Todas',
};

const FILTER_ORDER: AlertsFilter[] = [ALERTS_FILTER.Pending, ALERTS_FILTER.All];

// Component-layer mapping (domain stays color-free, see DESIGN_NOTES.md):
// semantic tokens carry the traffic light this screen exists to show.
const SEVERITY_BADGE_CLASSES: Record<AlertSeverity, string> = {
  [ALERT_SEVERITY.Danger]: 'bg-danger/10 text-danger',
  [ALERT_SEVERITY.Warning]: 'bg-warning/10 text-warning',
  [ALERT_SEVERITY.Success]: 'bg-success/10 text-success',
  [ALERT_SEVERITY.None]: 'bg-slate-100 text-slate-600',
};

const EMPTY_MESSAGE: Record<AlertsFilter, string> = {
  [ALERTS_FILTER.Pending]: 'No hay alertas pendientes. Todo al día.',
  [ALERTS_FILTER.All]: 'Todavía no se generaron alertas de vencimiento.',
};

function daysRemainingLabel(daysRemaining: number): string {
  return daysRemaining < 0 ? `Vencido hace ${Math.abs(daysRemaining)} días` : `${daysRemaining} días`;
}

export function AlertsInbox() {
  const { alerts, isLoading, filter, setFilter, acknowledgeAlert, isAcknowledging } = useAlerts();

  return (
    <div className="flex flex-1 flex-col gap-6 p-6">
      <Text as="h1" variant="heading">
        Alertas de vencimiento
      </Text>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {FILTER_ORDER.map((option) => (
          <Button
            key={option}
            size="sm"
            variant={filter === option ? 'primary' : 'secondary'}
            onClick={() => setFilter(option)}
          >
            {FILTER_LABEL[option]}
          </Button>
        ))}
      </div>

      {isLoading ? (
        <Skeleton lines={4} className="h-10 w-full" />
      ) : (
        <Table<Alert>
          columns={[
            {
              key: 'productName',
              header: 'Producto',
              render: (alert) => (
                <div className="flex flex-col">
                  <span>{alert.productName}</span>
                  <span className="text-xs text-slate-500">{alert.productCode}</span>
                </div>
              ),
            },
            { key: 'batchNumber', header: 'Lote' },
            {
              key: 'expiryDate',
              header: 'Vencimiento',
              render: (alert) => formatDate(alert.expiryDate),
            },
            {
              key: 'daysRemaining',
              header: 'Días restantes',
              render: (alert) => (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${SEVERITY_BADGE_CLASSES[alertSeverity(alert.daysRemaining)]}`}
                >
                  {daysRemainingLabel(alert.daysRemaining)}
                </span>
              ),
            },
            {
              key: 'acknowledged',
              header: 'Estado',
              render: (alert) => (alert.acknowledged ? 'Atendida' : 'Pendiente'),
            },
            {
              key: 'action',
              header: '',
              render: (alert) =>
                alert.acknowledged ? null : (
                  <Button
                    variant="ghost"
                    size="sm"
                    isLoading={isAcknowledging}
                    onClick={() => void acknowledgeAlert(alert.uuid)}
                  >
                    Marcar atendida
                  </Button>
                ),
            },
          ]}
          rows={alerts}
          getRowKey={(alert) => alert.uuid}
          emptyMessage={EMPTY_MESSAGE[filter]}
        />
      )}
    </div>
  );
}
