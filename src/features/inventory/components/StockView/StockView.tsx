import { CheckIcon } from '@/app/icons';
import { ALERT_SEVERITY, ALERT_STAGE } from '@/features/alerts/domain';
import type { AlertSeverity, AlertStage } from '@/features/alerts/domain';
import { acknowledgeAlert } from '@/features/alerts/hooks';
import { STOCK_ALERT_FILTER, useStockOverview } from '@/features/inventory/hooks';
import type { StockAlertFilter, StockOverviewRow } from '@/features/inventory/hooks';
import { PageLayout } from '@/shared/components/PageLayout';
import { SearchField } from '@/shared/components/SearchField';
import { Skeleton } from '@/shared/components/Skeleton';
import { Table } from '@/shared/components/Table';
import { Button, IconButton } from '@/shared/components/ui';
import { formatDate } from '@/shared/datetime';
import { useAsyncAction } from '@/shared/hooks';
import { notify } from '@/shared/services/toast';
import { formatQuantity } from '@/shared/units';

// Component-layer mapping (domain/alerts severity stays color-free, see DESIGN_NOTES.md).
const SEVERITY_BADGE_CLASSES: Record<AlertSeverity, string> = {
  [ALERT_SEVERITY.Danger]: 'bg-danger/10 text-danger',
  [ALERT_SEVERITY.Warning]: 'bg-warning/10 text-warning-strong',
  [ALERT_SEVERITY.Success]: 'bg-success/10 text-success-strong',
  [ALERT_SEVERITY.None]: 'bg-surface-2 text-text-2',
};

const ALERT_FILTER_LABEL: Record<StockAlertFilter, string> = {
  [STOCK_ALERT_FILTER.PorVencer]: 'Por vencer',
  [STOCK_ALERT_FILTER.Todos]: 'Todos',
};

const ALERT_FILTER_ORDER: StockAlertFilter[] = [STOCK_ALERT_FILTER.PorVencer, STOCK_ALERT_FILTER.Todos];

function daysRemainingLabel(daysRemaining: number): string {
  return daysRemaining < 0 ? `Vencido hace ${Math.abs(daysRemaining)} días` : `${daysRemaining} días`;
}

function stockCellClassName(row: StockOverviewRow): string {
  return row.stock <= 0 ? 'text-danger font-medium tabular-nums' : 'tabular-nums';
}

function rowClassName(row: StockOverviewRow): string {
  return row.severity === ALERT_SEVERITY.Danger ? 'bg-danger/5' : '';
}

const STAGE_LABEL: Record<AlertStage, string> = {
  [ALERT_STAGE.Expired]: 'Ya venció: retíralo',
  [ALERT_STAGE.Days30]: 'Faltan 30 días o menos',
  [ALERT_STAGE.Days60]: 'Faltan 60 días o menos',
  [ALERT_STAGE.Days90]: 'Faltan 90 días o menos',
};

const ATTENDED_LABEL: Record<AlertStage, string> = {
  [ALERT_STAGE.Expired]: 'Ya venció: retíralo',
  [ALERT_STAGE.Days30]: 'Avisará otra vez al vencer',
  [ALERT_STAGE.Days60]: 'Avisará otra vez a los 30 días',
  [ALERT_STAGE.Days90]: 'Avisará otra vez a los 60 días',
};

function alertCell(row: StockOverviewRow) {
  // A red date with a dash beside it would read as a missing alert.
  if (row.stock <= 0) return <span className="text-xs text-text-3">Sin stock</span>;
  if (!row.alertStage) return <span className="text-text-3">—</span>;
  return (
    <div className="flex flex-col items-start gap-0.5">
      <span
        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
          row.alertAcknowledged ? 'bg-surface-2 text-text-2' : SEVERITY_BADGE_CLASSES[row.severity]
        }`}
      >
        {row.alertAcknowledged ? 'Atendida' : 'Pendiente'}
      </span>
      <span className="text-xs text-text-3">
        {(row.alertAcknowledged ? ATTENDED_LABEL : STAGE_LABEL)[row.alertStage]}
      </span>
    </div>
  );
}

async function acknowledge(alertUuid: string): Promise<void> {
  await acknowledgeAlert(alertUuid);
  notify.success('Alerta marcada como atendida.');
}

export function StockView() {
  const { rows, isLoading, search, setSearch, alertFilter, setAlertFilter } = useStockOverview();
  const { execute: handleAcknowledge, isLoading: isAcknowledging } = useAsyncAction(acknowledge);

  return (
    <PageLayout title="Stock" description="Lotes con semáforo de vencimiento">
      <div className="flex flex-wrap items-center gap-3">
        <div className="w-64">
          <SearchField
            value={search}
            onSearch={setSearch}
            placeholder="Buscar por nombre o código"
            ariaLabel="Buscar productos"
          />
        </div>
        <div className="flex gap-1.5" role="group" aria-label="Filtrar por vencimiento">
          {ALERT_FILTER_ORDER.map((option) => (
            <Button
              key={option}
              size="sm"
              variant={alertFilter === option ? 'primary' : 'secondary'}
              onClick={() => setAlertFilter(option)}
            >
              {ALERT_FILTER_LABEL[option]}
            </Button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <Skeleton lines={4} className="h-10 w-full" />
      ) : (
        <Table<StockOverviewRow>
          columns={[
            {
              key: 'productName',
              header: 'Producto',
              render: (row) => (
                <div className="flex flex-col">
                  <span>{row.productName}</span>
                  <span className="text-xs text-text-3">{row.productCode}</span>
                </div>
              ),
            },
            { key: 'batchNumber', header: 'Lote' },
            {
              key: 'expiryDate',
              header: 'Vencimiento',
              render: (row) => formatDate(row.expiryDate),
            },
            {
              key: 'daysRemaining',
              header: 'Días',
              render: (row) => (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${SEVERITY_BADGE_CLASSES[row.severity]}`}
                >
                  {daysRemainingLabel(row.daysRemaining)}
                </span>
              ),
            },
            {
              key: 'stock',
              header: 'Stock',
              align: 'right',
              cellClassName: stockCellClassName,
              render: (row) => formatQuantity(row.stock, row.baseUnit),
            },
            {
              key: 'alert',
              header: 'Alerta',
              render: alertCell,
            },
            {
              key: 'action',
              header: '',
              render: (row) => {
                // The row to mark comes from the server, a moment after the purchase syncs.
                if (!row.alertStage || !row.alertUuid || row.alertAcknowledged) return null;
                const alertUuid = row.alertUuid;
                const label = `Marcar atendida ${row.productName}`;
                return (
                  <IconButton
                    icon={<CheckIcon />}
                    label={label}
                    isLoading={isAcknowledging}
                    onClick={() => void handleAcknowledge(alertUuid)}
                  />
                );
              },
            },
          ]}
          rows={rows}
          getRowKey={(row) => row.batchUuid}
          rowClassName={rowClassName}
          emptyMessage="No hay lotes en esta sede todavía."
        />
      )}
    </PageLayout>
  );
}
