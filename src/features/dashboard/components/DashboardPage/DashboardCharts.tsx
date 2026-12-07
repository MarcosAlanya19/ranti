import type { ReactNode } from 'react';
import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  type TooltipValueType,
  XAxis,
  YAxis,
} from 'recharts';
import {
  aggregateExpiredByWeek,
  aggregatePaymentsByMethod,
  aggregateProfitByWeek,
  aggregateSaleTimeByWeek,
  aggregateValorizadoByBranch,
  formatSeconds,
} from '@/features/dashboard/domain';
import { DASHBOARD_VIEW } from '@/features/dashboard/hooks';
import type {
  DashboardView,
  ExpiredDisplayRow,
  MarginDisplayRow,
  PaymentDisplayRow,
  SaleTimeDisplayRow,
  StockDisplayRow,
} from '@/features/dashboard/hooks';
import { Text } from '@/shared/components/ui';
import { formatDate, formatMmSs } from '@/shared/datetime';
import { formatPEN } from '@/shared/money';

const AXIS_TICK_STYLE = { fill: 'var(--color-text-2)', fontSize: 12 };
const TOOLTIP_STYLE = {
  backgroundColor: 'var(--color-surface)',
  border: '1px solid var(--color-border)',
  borderRadius: 8,
  color: 'var(--color-text)',
};

function toRoundedNumber(value: TooltipValueType | undefined): number {
  return Math.round(Number(value ?? 0));
}

interface ChartCardProps {
  title: string;
  children: ReactNode;
}

function ChartCard({ title, children }: ChartCardProps) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 shadow-sm">
      <Text as="h2" variant="subheading">
        {title}
      </Text>
      {children}
    </div>
  );
}

interface StockChartProps {
  rows: StockDisplayRow[];
}

function StockChart({ rows }: StockChartProps) {
  const title = 'Valorizado por sede';
  const data = useMemo(() => aggregateValorizadoByBranch(rows), [rows]);

  if (data.length === 0) {
    return (
      <ChartCard title={title}>
        <Text variant="body" className="text-text-2">
          No hay datos de stock para mostrar.
        </Text>
      </ChartCard>
    );
  }

  return (
    <ChartCard title={title}>
      <div role="img" aria-label={title} className="h-72 w-full text-primary">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 4 }}>
            <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" horizontal={false} />
            <XAxis type="number" tickFormatter={(value: number) => formatPEN(value)} tick={AXIS_TICK_STYLE} />
            <YAxis type="category" dataKey="branchName" width={110} tick={AXIS_TICK_STYLE} />
            <Tooltip
              contentStyle={TOOLTIP_STYLE}
              labelStyle={{ color: 'var(--color-text)' }}
              formatter={(value) => [formatPEN(toRoundedNumber(value)), 'Valorizado']}
            />
            <Bar maxBarSize={56} dataKey="valorizado" fill="currentColor" radius={[0, 4, 4, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

interface ExpiredChartProps {
  rows: ExpiredDisplayRow[];
}

// Lotes vencidos por semana (OE.2) — danger tone because expiries are a
// warning metric.
function ExpiredChart({ rows }: ExpiredChartProps) {
  const title = 'Lotes vencidos por semana';
  const data = useMemo(() => aggregateExpiredByWeek(rows), [rows]);

  if (data.length === 0) {
    return (
      <ChartCard title={title}>
        <Text variant="body" className="text-text-2">
          No se registraron vencimientos en el período.
        </Text>
      </ChartCard>
    );
  }

  return (
    <ChartCard title={title}>
      <div role="img" aria-label={title} className="h-64 w-full text-danger">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 16, bottom: 4, left: 4 }}>
            <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="weekStart" tickFormatter={formatDate} tick={AXIS_TICK_STYLE} />
            <YAxis allowDecimals={false} tick={AXIS_TICK_STYLE} width={40} />
            <Tooltip
              contentStyle={TOOLTIP_STYLE}
              labelStyle={{ color: 'var(--color-text)' }}
              labelFormatter={(value) => formatDate(String(value))}
              formatter={(value) => [toRoundedNumber(value), 'Lotes vencidos']}
            />
            <Bar maxBarSize={56} dataKey="expiredBatches" fill="currentColor" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

interface MarginChartProps {
  rows: MarginDisplayRow[];
}

// The zero line is drawn explicitly: a week sold below cost hangs under it.
function MarginChart({ rows }: MarginChartProps) {
  const title = 'Utilidad bruta por semana';
  const data = useMemo(() => aggregateProfitByWeek(rows), [rows]);

  if (data.length === 0) {
    return (
      <ChartCard title={title}>
        <Text variant="body" className="text-text-2">
          Aún no hay utilidad que mostrar.
        </Text>
      </ChartCard>
    );
  }

  return (
    <ChartCard title={title}>
      <div role="img" aria-label={title} className="h-64 w-full text-primary">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 16, bottom: 4, left: 4 }}>
            <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="weekStart" tickFormatter={formatDate} tick={AXIS_TICK_STYLE} />
            <YAxis tickFormatter={(value: number) => formatPEN(value)} tick={AXIS_TICK_STYLE} width={92} />
            <ReferenceLine y={0} stroke="var(--color-text-3)" />
            <Tooltip
              contentStyle={TOOLTIP_STYLE}
              labelStyle={{ color: 'var(--color-text)' }}
              itemStyle={{ color: 'var(--color-text)' }}
              cursor={{ fill: 'var(--color-surface-2)' }}
              labelFormatter={(value) => `Semana del ${formatDate(String(value))}`}
              formatter={(value) => [formatPEN(Number(value ?? 0)), 'Utilidad bruta']}
            />
            <Bar dataKey="grossProfit" fill="currentColor" radius={[4, 4, 0, 0]} maxBarSize={48} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

interface PaymentsChartProps {
  rows: PaymentDisplayRow[];
}

function PaymentsChart({ rows }: PaymentsChartProps) {
  const title = 'Cobrado por método de pago';
  const data = useMemo(() => aggregatePaymentsByMethod(rows), [rows]);

  if (data.length === 0) {
    return (
      <ChartCard title={title}>
        <Text variant="body" className="text-text-2">
          Se llenará con las próximas ventas.
        </Text>
      </ChartCard>
    );
  }

  return (
    <ChartCard title={title}>
      <div role="img" aria-label={title} className="h-64 w-full text-primary">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 4 }}>
            <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" horizontal={false} />
            <XAxis type="number" tickFormatter={(value: number) => formatPEN(value)} tick={AXIS_TICK_STYLE} />
            <YAxis type="category" dataKey="methodName" width={110} tick={AXIS_TICK_STYLE} />
            <Tooltip
              contentStyle={TOOLTIP_STYLE}
              labelStyle={{ color: 'var(--color-text)' }}
              itemStyle={{ color: 'var(--color-text)' }}
              cursor={{ fill: 'var(--color-surface-2)' }}
              formatter={(value) => [formatPEN(Number(value ?? 0)), 'Cobrado']}
            />
            <Bar dataKey="amount" fill="currentColor" radius={[0, 4, 4, 0]} maxBarSize={28} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

interface SaleTimeChartProps {
  rows: SaleTimeDisplayRow[];
}

interface SaleTimeDotProps {
  cx?: number;
  cy?: number;
  index?: number;
}

function renderLastPointDot(lastIndex: number) {
  return function SaleTimeDot({ cx, cy, index }: SaleTimeDotProps) {
    const isLast = index === lastIndex;
    return (
      <circle
        cx={cx ?? 0}
        cy={cy ?? 0}
        r={isLast ? 5 : 3}
        fill="currentColor"
        stroke="var(--color-surface)"
        strokeWidth={isLast ? 2 : 1}
      />
    );
  };
}

// Tiempo promedio de venta por semana (OE.3, the thesis trend) — teal
// line + area fill, with the latest week emphasized as a bigger dot.
function SaleTimeChart({ rows }: SaleTimeChartProps) {
  const title = 'Tiempo promedio de registro de venta por semana';
  const data = useMemo(() => aggregateSaleTimeByWeek(rows), [rows]);

  if (data.length === 0) {
    return (
      <ChartCard title={title}>
        <Text variant="body" className="text-text-2">
          No hay ventas registradas en el período.
        </Text>
      </ChartCard>
    );
  }

  return (
    <ChartCard title={title}>
      <div role="img" aria-label={title} className="h-64 w-full text-primary">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 4, right: 16, bottom: 4, left: 4 }}>
            <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="weekStart" tickFormatter={formatDate} tick={AXIS_TICK_STYLE} />
            <YAxis tickFormatter={(value: number) => formatMmSs(value)} width={56} tick={AXIS_TICK_STYLE} />
            <Tooltip
              contentStyle={TOOLTIP_STYLE}
              labelStyle={{ color: 'var(--color-text)' }}
              labelFormatter={(value) => formatDate(String(value))}
              formatter={(value) => [formatSeconds(toRoundedNumber(value)), 'Tiempo promedio']}
            />
            <Area
              type="monotone"
              dataKey="avgSeconds"
              stroke="currentColor"
              fill="currentColor"
              fillOpacity={0.15}
              strokeWidth={2}
              dot={renderLastPointDot(data.length - 1)}
              activeDot={{ r: 5 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

interface DashboardChartsProps {
  view: DashboardView;
  stockRows: StockDisplayRow[];
  expiredRows: ExpiredDisplayRow[];
  saleTimeRows: SaleTimeDisplayRow[];
  marginRows: MarginDisplayRow[];
  paymentRows: PaymentDisplayRow[];
}

// Lazy-loaded from DashboardPage (see React.lazy + Suspense there) so
// recharts stays out of the main/offline bundle for this online-only view.
export default function DashboardCharts({
  view,
  stockRows,
  expiredRows,
  saleTimeRows,
  marginRows,
  paymentRows,
}: DashboardChartsProps) {
  if (view === DASHBOARD_VIEW.Stock) return <StockChart rows={stockRows} />;
  if (view === DASHBOARD_VIEW.Expired) return <ExpiredChart rows={expiredRows} />;
  if (view === DASHBOARD_VIEW.Margin) return <MarginChart rows={marginRows} />;
  if (view === DASHBOARD_VIEW.Payments) return <PaymentsChart rows={paymentRows} />;
  return <SaleTimeChart rows={saleTimeRows} />;
}
