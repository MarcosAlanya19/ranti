import type { ComponentType } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePendingAlertsCount } from '@/features/alerts/hooks';
import { useAuth, useBranchName } from '@/features/auth/hooks';
import { useActiveProductsCount } from '@/features/inventory/hooks';
import { useTodaySalesTotal } from '@/features/sales/hooks';
import { Text } from '@/shared/components/ui';
import { ROLES, ROUTES } from '@/shared/constants';
import { formatTodayLong, greetingPrefix } from '@/shared/datetime';
import { formatPEN } from '@/shared/money';
import { ArrowRightIcon, BellIcon, BoxIcon, CartIcon, ChartIcon, LayersIcon, TagIcon } from './icons';

type IconComponent = ComponentType<{ size?: number }>;

interface ModuleCard {
  to: string;
  title: string;
  description: string;
  Icon: IconComponent;
}

const MODULE_CARDS: ModuleCard[] = [
  {
    to: ROUTES.SALES,
    title: 'Punto de venta',
    description: 'Historial de ventas y venta nueva',
    Icon: CartIcon,
  },
  {
    to: ROUTES.INVENTORY,
    title: 'Inventario',
    description: 'Entradas, ajustes, kardex y conteo físico',
    Icon: BoxIcon,
  },
  { to: ROUTES.ALERTS, title: 'Alertas', description: 'Lotes por vencer', Icon: BellIcon },
];

const DASHBOARD_CARD: ModuleCard = {
  to: ROUTES.DASHBOARD,
  title: 'Dashboard',
  description: 'Indicadores por sede',
  Icon: ChartIcon,
};

const ADMIN_CARDS: ModuleCard[] = [
  {
    to: ROUTES.PRODUCTS,
    title: 'Productos',
    description: 'Catálogo, precios y estado',
    Icon: TagIcon,
  },
  {
    to: ROUTES.CATEGORIES,
    title: 'Categorías',
    description: 'Organización del catálogo',
    Icon: LayersIcon,
  },
];

type KpiTone = 'primary' | 'warning' | 'neutral';

const KPI_TONE_CLASSES: Record<KpiTone, { iconBg: string; iconFg: string; value: string }> = {
  primary: { iconBg: 'bg-primary-tint', iconFg: 'text-primary', value: 'text-text' },
  warning: { iconBg: 'bg-warning/10', iconFg: 'text-warning', value: 'text-warning' },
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

export function HomePage() {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const branchName = useBranchName(profile?.branchUuid);
  const pendingAlertsCount = usePendingAlertsCount();
  const todaySalesTotal = useTodaySalesTotal();
  const activeProductsCount = useActiveProductsCount();

  const firstName = profile?.fullName?.split(' ')[0] ?? '';
  const cards =
    profile?.role === ROLES.Admin ? [...MODULE_CARDS, ...ADMIN_CARDS, DASHBOARD_CARD] : MODULE_CARDS;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Text as="h1" variant="heading">
          {`${greetingPrefix()}, ${firstName}`}
        </Text>
        <Text as="p" variant="body" className="text-text-2">
          {branchName ? `${branchName} · ${formatTodayLong()}` : formatTodayLong()}
        </Text>
      </div>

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

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        {cards.map((card) => (
          <button
            key={card.to}
            type="button"
            onClick={() => navigate(card.to)}
            className="flex items-start gap-3.5 rounded-xl border border-border bg-surface p-5 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-border-strong"
          >
            <span className="flex h-10 w-10 flex-none items-center justify-center rounded-lg bg-primary-tint text-primary">
              <card.Icon size={20} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <Text as="span" variant="subheading">
                {card.title}
              </Text>
              <Text as="span" variant="label" className="font-normal text-text-2">
                {card.description}
              </Text>
            </span>
            <span className="self-center text-text-3">
              <ArrowRightIcon size={18} />
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
