import { buildCsv, formatSeconds } from '@/features/dashboard/domain';
import { ALL_BRANCHES_VALUE, DASHBOARD_VIEW, useDashboard } from '@/features/dashboard/hooks';
import type { DashboardView, ExpiredDisplayRow, SaleTimeDisplayRow, StockDisplayRow } from '@/features/dashboard/hooks';
import { Select } from '@/shared/components/Select';
import { Skeleton } from '@/shared/components/Skeleton';
import { Table } from '@/shared/components/Table';
import { Button, Text } from '@/shared/components/ui';
import { formatDate, nowIso } from '@/shared/datetime';

const VIEW_LABEL: Record<DashboardView, string> = {
  [DASHBOARD_VIEW.Stock]: 'Stock actual',
  [DASHBOARD_VIEW.Expired]: 'Vencidos por semana',
  [DASHBOARD_VIEW.SaleTime]: 'Tiempo de venta',
};

const VIEW_ORDER: DashboardView[] = [DASHBOARD_VIEW.Stock, DASHBOARD_VIEW.Expired, DASHBOARD_VIEW.SaleTime];

const EMPTY_MESSAGE: Record<DashboardView, string> = {
  [DASHBOARD_VIEW.Stock]: 'No hay datos de stock para mostrar.',
  [DASHBOARD_VIEW.Expired]: 'No se registraron vencimientos en el período.',
  [DASHBOARD_VIEW.SaleTime]: 'No hay ventas registradas en el período.',
};

function buildStockCsv(rows: StockDisplayRow[]): string {
  return buildCsv(
    ['Sede', 'Producto', 'Lote', 'Vencimiento', 'Stock'],
    rows.map((row) => [row.branchName, row.productName, row.batchNumber, row.expiryDate, row.stock]),
  );
}

function buildExpiredCsv(rows: ExpiredDisplayRow[]): string {
  return buildCsv(
    ['Semana', 'Sede', 'Lotes vencidos'],
    rows.map((row) => [row.weekStart, row.branchName, row.expiredBatches]),
  );
}

function buildSaleTimeCsv(rows: SaleTimeDisplayRow[]): string {
  return buildCsv(
    ['Semana', 'Sede', 'Tiempo promedio (s)', 'Ventas'],
    rows.map((row) => [row.weekStart, row.branchName, row.avgSeconds, row.salesCount]),
  );
}

function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function DashboardPage() {
  const {
    view,
    setView,
    branchUuid,
    setBranchUuid,
    branches,
    stockRows,
    expiredRows,
    saleTimeRows,
    isLoading,
    error,
    reload,
  } = useDashboard();

  function handleExport() {
    const datePart = nowIso().slice(0, 10);
    const filename = `indicador-${view}-${datePart}.csv`;
    const csv =
      view === DASHBOARD_VIEW.Stock
        ? buildStockCsv(stockRows)
        : view === DASHBOARD_VIEW.Expired
          ? buildExpiredCsv(expiredRows)
          : buildSaleTimeCsv(saleTimeRows);
    downloadCsv(filename, csv);
  }

  return (
    <div className="flex flex-1 flex-col gap-6 p-6">
      <Text as="h1" variant="heading">
        Dashboard
      </Text>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
          {VIEW_ORDER.map((option) => (
            <Button
              key={option}
              size="sm"
              variant={view === option ? 'primary' : 'secondary'}
              onClick={() => setView(option)}
            >
              {VIEW_LABEL[option]}
            </Button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            aria-label="Filtrar por sede"
            value={branchUuid}
            onChange={(event) => setBranchUuid(event.target.value)}
            options={[
              { value: ALL_BRANCHES_VALUE, label: 'Todas las sedes' },
              ...branches.map((branch) => ({ value: branch.uuid, label: branch.name })),
            ]}
          />
          <Button variant="secondary" size="sm" isLoading={isLoading} onClick={() => void reload()}>
            Actualizar
          </Button>
          <Button size="sm" onClick={handleExport}>
            Exportar CSV
          </Button>
        </div>
      </div>

      {error ? (
        <div className="flex flex-col items-start gap-3 rounded-md border border-danger/40 bg-danger/10 p-4">
          <Text variant="body">El dashboard requiere conexión a internet.</Text>
          <Button size="sm" onClick={() => void reload()}>
            Reintentar
          </Button>
        </div>
      ) : isLoading ? (
        <Skeleton lines={4} className="h-10 w-full" />
      ) : (
        <>
          {view === DASHBOARD_VIEW.Stock && (
            <Table<StockDisplayRow>
              columns={[
                { key: 'branchName', header: 'Sede' },
                { key: 'productName', header: 'Producto' },
                { key: 'batchNumber', header: 'Lote' },
                { key: 'expiryDate', header: 'Vencimiento', render: (row) => formatDate(row.expiryDate) },
                { key: 'stock', header: 'Stock', align: 'right' },
              ]}
              rows={stockRows}
              getRowKey={(row) => row.key}
              emptyMessage={EMPTY_MESSAGE[DASHBOARD_VIEW.Stock]}
            />
          )}

          {view === DASHBOARD_VIEW.Expired && (
            <Table<ExpiredDisplayRow>
              columns={[
                { key: 'weekStart', header: 'Semana', render: (row) => formatDate(row.weekStart) },
                { key: 'branchName', header: 'Sede' },
                { key: 'expiredBatches', header: 'Lotes vencidos', align: 'right' },
              ]}
              rows={expiredRows}
              getRowKey={(row) => row.key}
              emptyMessage={EMPTY_MESSAGE[DASHBOARD_VIEW.Expired]}
            />
          )}

          {view === DASHBOARD_VIEW.SaleTime && (
            <Table<SaleTimeDisplayRow>
              columns={[
                { key: 'weekStart', header: 'Semana', render: (row) => formatDate(row.weekStart) },
                { key: 'branchName', header: 'Sede' },
                {
                  key: 'avgSeconds',
                  header: 'Tiempo promedio',
                  align: 'right',
                  render: (row) => formatSeconds(row.avgSeconds),
                },
                { key: 'salesCount', header: 'Ventas', align: 'right' },
              ]}
              rows={saleTimeRows}
              getRowKey={(row) => row.key}
              emptyMessage={EMPTY_MESSAGE[DASHBOARD_VIEW.SaleTime]}
            />
          )}
        </>
      )}
    </div>
  );
}
