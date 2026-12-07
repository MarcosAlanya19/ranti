import type { ComponentType } from 'react';
import { Suspense, lazy } from 'react';
import { BellIcon, BoxIcon, ChartIcon, TagIcon, TrashIcon, WarningTriangleIcon } from '@/app/icons';
import { usePendingAlertsCount } from '@/features/alerts/hooks';
import { buildCsv, formatPct, formatSeconds, summarizeMargin } from '@/features/dashboard/domain';
import { ALL_BRANCHES_VALUE, DASHBOARD_VIEW, useDashboard } from '@/features/dashboard/hooks';
import type {
  DashboardView,
  ExpiredDisplayRow,
  MarginDisplayRow,
  PaymentDisplayRow,
  SaleTimeDisplayRow,
  StockDisplayRow,
  UnreconciledDisplayRow,
  UnreconciledSummary,
} from '@/features/dashboard/hooks';
import { useActiveProductsCount } from '@/features/inventory/hooks';
import { saleReference } from '@/features/sales/domain';
import { useTodaySalesTotal } from '@/features/sales/hooks';
import { PageLayout } from '@/shared/components/PageLayout';
import { Select } from '@/shared/components/Select';
import { Skeleton } from '@/shared/components/Skeleton';
import { Table } from '@/shared/components/Table';
import { Button, Text } from '@/shared/components/ui';
import { formatDate, formatDateTime, nowIso } from '@/shared/datetime';
import { formatPEN } from '@/shared/money';

// Code-split: recharts only loads for this admin, online-only route, never
// into the main/offline bundle.
const DashboardCharts = lazy(() => import('./DashboardCharts'));

const VIEW_LABEL: Record<DashboardView, string> = {
  [DASHBOARD_VIEW.Stock]: 'Stock actual',
  [DASHBOARD_VIEW.Expired]: 'Vencidos por semana',
  [DASHBOARD_VIEW.SaleTime]: 'Tiempo de venta',
  [DASHBOARD_VIEW.Margin]: 'Margen',
  [DASHBOARD_VIEW.Payments]: 'Pagos',
};

const VIEW_ORDER: DashboardView[] = [
  DASHBOARD_VIEW.Stock,
  DASHBOARD_VIEW.Margin,
  DASHBOARD_VIEW.Payments,
  DASHBOARD_VIEW.Expired,
  DASHBOARD_VIEW.SaleTime,
];

const EMPTY_MESSAGE: Record<DashboardView, string> = {
  [DASHBOARD_VIEW.Stock]: 'No hay datos de stock para mostrar.',
  [DASHBOARD_VIEW.Expired]: 'No se registraron vencimientos en el período.',
  [DASHBOARD_VIEW.SaleTime]: 'No hay ventas registradas en el período.',
  [DASHBOARD_VIEW.Margin]: 'No hay ventas ni mermas registradas.',
  [DASHBOARD_VIEW.Payments]: 'Aún no hay pagos registrados.',
};

function buildStockCsv(rows: StockDisplayRow[]): string {
  return buildCsv(
    ['Sede', 'Producto', 'Lotes', 'Stock', 'Valorizado'],
    rows.map((row) => [row.branchName, row.productName, row.lotes, row.stock, row.valorizado]),
  );
}

function buildExpiredCsv(rows: ExpiredDisplayRow[]): string {
  return buildCsv(
    ['Semana', 'Sede', 'Productos vencidos', 'Lotes vencidos', 'Unidades vencidas'],
    rows.map((row) => [row.weekStart, row.branchName, row.expiredProducts, row.expiredBatches, row.expiredUnits]),
  );
}

function buildSaleTimeCsv(rows: SaleTimeDisplayRow[]): string {
  return buildCsv(
    ['Semana', 'Sede', 'Tiempo promedio (s)', 'Ventas'],
    rows.map((row) => [row.weekStart, row.branchName, row.avgSeconds, row.salesCount]),
  );
}

function buildMarginCsv(rows: MarginDisplayRow[]): string {
  return buildCsv(
    ['Semana', 'Sede', 'Ventas', 'Ventas sin costo', 'Costo', 'Utilidad bruta', 'Margen bruto (%)', 'Mermas'],
    rows.map((row) => [
      row.weekStart,
      row.branchName,
      row.revenue,
      row.uncostedRevenue,
      row.cost,
      row.grossProfit,
      row.marginPct === null ? null : Number(row.marginPct.toFixed(2)),
      row.shrinkageCost,
    ]),
  );
}

function buildPaymentsCsv(rows: PaymentDisplayRow[]): string {
  return buildCsv(
    ['Semana', 'Sede', 'Método', 'Monto', 'Ventas'],
    rows.map((row) => [row.weekStart, row.branchName, row.methodName, row.amount, row.salesCount]),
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

type IconComponent = ComponentType<{ size?: number }>;
type KpiTone = 'primary' | 'warning' | 'neutral';

const KPI_TONE_CLASSES: Record<KpiTone, { iconBg: string; iconFg: string; value: string }> = {
  primary: { iconBg: 'bg-primary-tint', iconFg: 'text-primary', value: 'text-text' },
  warning: { iconBg: 'bg-warning/10', iconFg: 'text-warning', value: 'text-warning-strong' },
  neutral: { iconBg: 'bg-surface-2', iconFg: 'text-text-2', value: 'text-text' },
};

interface KpiTileProps {
  label: string;
  value: string;
  Icon: IconComponent;
  tone: KpiTone;
}

function KpiTile({ label, value, Icon, tone }: KpiTileProps) {
  const toneClasses = KPI_TONE_CLASSES[tone];

  return (
    <div className="flex items-center gap-3.5 rounded-xl border border-border bg-surface p-4 shadow-sm">
      <span
        className={`flex h-9 w-9 flex-none items-center justify-center rounded-lg ${toneClasses.iconBg} ${toneClasses.iconFg}`}
      >
        <Icon size={18} />
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <Text as="span" variant="label" className="font-normal text-text-2">
          {label}
        </Text>
        <span className={`text-2xl font-semibold tabular-nums ${toneClasses.value}`}>{value}</span>
      </div>
    </div>
  );
}

interface MarginSummaryTilesProps {
  rows: MarginDisplayRow[];
  expiredValue: number;
}

function MarginSummaryTiles({ rows, expiredValue }: MarginSummaryTilesProps) {
  const summary = summarizeMargin(rows);

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <KpiTile label="Utilidad bruta" value={formatPEN(summary.grossProfit)} Icon={ChartIcon} tone="primary" />
        <KpiTile label="Margen bruto" value={formatPct(summary.marginPct)} Icon={TagIcon} tone="primary" />
        <KpiTile label="Mermas" value={formatPEN(summary.shrinkageCost)} Icon={TrashIcon} tone="neutral" />
        <KpiTile
          label="Vencido en stock"
          value={formatPEN(expiredValue)}
          Icon={WarningTriangleIcon}
          tone={expiredValue > 0 ? 'warning' : 'neutral'}
        />
      </div>
      <Text variant="body" className="text-text-2">
        Utilidad bruta: ventas menos el costo de los lotes vendidos. Las mermas y lo vencido van aparte y no se restan.
      </Text>
      {summary.uncostedRevenue > 0 && (
        <Text variant="body" className="text-warning-strong">
          {formatPEN(summary.uncostedRevenue)} en ventas no tienen costo registrado y no entran en el margen.
        </Text>
      )}
    </div>
  );
}

// Normally absent: the client makes payments add up. A row here means a payment did
// not reach the server, or that a device still runs a version without payments.
function UnreconciledSales({ rows, totalCount }: UnreconciledSummary) {
  if (totalCount === 0) return null;

  return (
    <div className="flex flex-col gap-3">
      <Text as="h2" variant="subheading">
        Ventas cuyos pagos no cuadran: {totalCount}
      </Text>
      {totalCount > rows.length && (
        <Text variant="body" className="text-text-2">
          Se muestran las {rows.length} más recientes.
        </Text>
      )}
      <Table<UnreconciledDisplayRow>
        columns={[
          { key: 'saleUuid', header: 'Venta', render: (row) => saleReference(row.saleUuid) },
          { key: 'startedAt', header: 'Fecha', render: (row) => formatDateTime(row.startedAt) },
          { key: 'branchName', header: 'Sede' },
          { key: 'totalAmount', header: 'Total', align: 'right', render: (row) => formatPEN(row.totalAmount) },
          { key: 'paidAmount', header: 'Pagado', align: 'right', render: (row) => formatPEN(row.paidAmount) },
        ]}
        rows={rows}
        getRowKey={(row) => row.key}
        emptyMessage=""
      />
    </div>
  );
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
    marginRows,
    expiredValue,
    paymentRows,
    unreconciled,
    isLoading,
    error,
    reload,
  } = useDashboard();
  const pendingAlertsCount = usePendingAlertsCount();
  const todaySalesTotal = useTodaySalesTotal();
  const activeProductsCount = useActiveProductsCount();

  function handleExport() {
    const datePart = nowIso().slice(0, 10);
    const filename = `indicador-${view}-${datePart}.csv`;
    const csv =
      view === DASHBOARD_VIEW.Stock
        ? buildStockCsv(stockRows)
        : view === DASHBOARD_VIEW.Expired
          ? buildExpiredCsv(expiredRows)
          : view === DASHBOARD_VIEW.Margin
            ? buildMarginCsv(marginRows)
            : view === DASHBOARD_VIEW.Payments
              ? buildPaymentsCsv(paymentRows)
              : buildSaleTimeCsv(saleTimeRows);
    downloadCsv(filename, csv);
  }

  return (
    <PageLayout
      title="Dashboard"
      actions={
        <>
          <Button variant="secondary" size="sm" isLoading={isLoading} onClick={() => void reload()}>
            Actualizar
          </Button>
          <Button size="sm" onClick={handleExport}>
            Exportar CSV
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Text
          as="span"
          variant="label"
          className="text-[11px] font-semibold uppercase tracking-wider text-text-3"
        >
          Resumen del día
        </Text>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <KpiTile
            label="Ventas de hoy"
            value={formatPEN(todaySalesTotal)}
            Icon={ChartIcon}
            tone="primary"
          />
          <KpiTile
            label="Alertas pendientes"
            value={String(pendingAlertsCount)}
            Icon={BellIcon}
            tone={pendingAlertsCount > 0 ? 'warning' : 'neutral'}
          />
          <KpiTile
            label="Productos activos"
            value={String(activeProductsCount)}
            Icon={BoxIcon}
            tone="neutral"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2 border-b border-border pb-2">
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

        <Select
          aria-label="Filtrar por sede"
          value={branchUuid}
          onChange={(event) => setBranchUuid(event.target.value)}
          options={[
            { value: ALL_BRANCHES_VALUE, label: 'Todas las sedes' },
            ...branches.map((branch) => ({ value: branch.uuid, label: branch.name })),
          ]}
        />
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
          {view === DASHBOARD_VIEW.Margin && <MarginSummaryTiles rows={marginRows} expiredValue={expiredValue} />}

          <Suspense fallback={<Skeleton className="h-72 w-full" />}>
            <DashboardCharts
              view={view}
              stockRows={stockRows}
              expiredRows={expiredRows}
              saleTimeRows={saleTimeRows}
              marginRows={marginRows}
              paymentRows={paymentRows}
            />
          </Suspense>

          {view === DASHBOARD_VIEW.Stock && (
            <Table<StockDisplayRow>
              columns={[
                { key: 'branchName', header: 'Sede' },
                { key: 'productName', header: 'Producto' },
                { key: 'lotes', header: 'Lotes', align: 'right' },
                { key: 'stock', header: 'Stock', align: 'right' },
                {
                  key: 'valorizado',
                  header: 'Valorizado',
                  align: 'right',
                  render: (row) => formatPEN(row.valorizado),
                },
              ]}
              rows={stockRows}
              getRowKey={(row) => row.key}
              emptyMessage={EMPTY_MESSAGE[DASHBOARD_VIEW.Stock]}
            />
          )}

          {view === DASHBOARD_VIEW.Margin && (
            <Table<MarginDisplayRow>
              columns={[
                { key: 'weekStart', header: 'Semana', render: (row) => formatDate(row.weekStart) },
                { key: 'branchName', header: 'Sede' },
                { key: 'revenue', header: 'Ventas', align: 'right', render: (row) => formatPEN(row.revenue) },
                { key: 'cost', header: 'Costo', align: 'right', render: (row) => formatPEN(row.cost) },
                {
                  key: 'grossProfit',
                  header: 'Utilidad bruta',
                  align: 'right',
                  render: (row) => formatPEN(row.grossProfit),
                },
                { key: 'marginPct', header: 'Margen bruto', align: 'right', render: (row) => formatPct(row.marginPct) },
                { key: 'shrinkageCost', header: 'Mermas', align: 'right', render: (row) => formatPEN(row.shrinkageCost) },
              ]}
              rows={marginRows}
              getRowKey={(row) => row.key}
              emptyMessage={EMPTY_MESSAGE[DASHBOARD_VIEW.Margin]}
            />
          )}

          {view === DASHBOARD_VIEW.Payments && (
            <>
              <UnreconciledSales {...unreconciled} />
              <Table<PaymentDisplayRow>
                columns={[
                  { key: 'weekStart', header: 'Semana', render: (row) => formatDate(row.weekStart) },
                  { key: 'branchName', header: 'Sede' },
                  { key: 'methodName', header: 'Método' },
                  { key: 'amount', header: 'Monto', align: 'right', render: (row) => formatPEN(row.amount) },
                  { key: 'salesCount', header: 'Ventas', align: 'right' },
                ]}
                rows={paymentRows}
                getRowKey={(row) => row.key}
                emptyMessage={EMPTY_MESSAGE[DASHBOARD_VIEW.Payments]}
              />
            </>
          )}

          {view === DASHBOARD_VIEW.Expired && (
            <Table<ExpiredDisplayRow>
              columns={[
                { key: 'weekStart', header: 'Semana', render: (row) => formatDate(row.weekStart) },
                { key: 'branchName', header: 'Sede' },
                { key: 'expiredProducts', header: 'Productos vencidos', align: 'right' },
                { key: 'expiredBatches', header: 'Lotes vencidos', align: 'right' },
                { key: 'expiredUnits', header: 'Unidades vencidas', align: 'right' },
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
    </PageLayout>
  );
}
