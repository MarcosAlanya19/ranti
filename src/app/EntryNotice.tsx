import { useStatus } from '@powersync/react';
import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import type { To } from 'react-router-dom';
import { ALERT_SEVERITY, alertSeverity } from '@/features/alerts/domain';
import type { AlertSeverity } from '@/features/alerts/domain';
import { usePendingAlerts } from '@/features/alerts/hooks';
import { LOW_STOCK_SEARCH, useLowStockProducts } from '@/features/products/hooks';
import { Modal } from '@/shared/components/Modal';
import { Button, Text } from '@/shared/components/ui';
import { ROUTES } from '@/shared/constants';
import { formatDate, todayIsoDate } from '@/shared/datetime';
import { daysRemainingLabel, lowStockLabel, lowStockSeverity } from './alertLabels';

// What other devices sold or bought arrives with the sync, a moment after the app opens. Past this time nothing pops up any
// more: the notice must not interrupt a sale because a product just ran low.
const ARRIVAL_WINDOW_MS = 15_000;

const SEVERITY_CLASSES: Record<AlertSeverity, string> = {
  [ALERT_SEVERITY.Danger]: 'bg-danger/10 text-danger',
  [ALERT_SEVERITY.Warning]: 'bg-warning/10 text-warning-strong',
  [ALERT_SEVERITY.Success]: 'bg-success/10 text-success-strong',
  [ALERT_SEVERITY.None]: 'bg-surface-2 text-text-2',
};

interface SectionProps {
  title: string;
  linkLabel?: string;
  onOpen?: () => void;
  children: ReactNode;
}

function Section({ title, linkLabel, onOpen, children }: SectionProps) {
  return (
    <section aria-label={title}>
      <div className="flex items-center justify-between gap-2">
        <Text as="h2" variant="label">
          {title}
        </Text>
        {onOpen && (
          <Button type="button" size="sm" variant="ghost" onClick={onOpen}>
            {linkLabel}
          </Button>
        )}
      </div>
      <ul className="divide-y divide-border">{children}</ul>
    </section>
  );
}

interface ItemProps {
  name: string;
  detail?: string;
  badge: string;
  severity: AlertSeverity;
}

function Item({ name, detail, badge, severity }: ItemProps) {
  return (
    <li className="flex items-center justify-between gap-3 py-2">
      <span className="min-w-0">
        <span className="block text-sm text-text">{name}</span>
        {detail && <span className="block text-xs text-text-3">{detail}</span>}
      </span>
      <span className={`flex-none rounded-full px-2 py-0.5 text-xs font-medium ${SEVERITY_CLASSES[severity]}`}>
        {badge}
      </span>
    </li>
  );
}

interface EntryNoticeProps {
  userUuid: string;
  branchUuid: string;
  branchName: string | null | undefined;
  // Productos is admin-only.
  canOpenProducts: boolean;
}

interface EntryNoticeDialogProps extends Pick<EntryNoticeProps, 'branchName' | 'canOpenProducts'> {
  // Read by the user, not to be shown again today.
  onRead: () => void;
  // The arrival window passed with nothing to tell.
  onNothing: () => void;
}

function EntryNoticeDialog({ branchName, canOpenProducts, onRead, onNothing }: EntryNoticeDialogProps) {
  const navigate = useNavigate();
  const { hasSynced } = useStatus();
  const { alerts, isLoading: alertsLoading } = usePendingAlerts();
  const { products, isLoading: productsLoading } = useLowStockProducts();

  // Before the first sync of a new device its data is incomplete.
  const isReady = Boolean(hasSynced) && !alertsLoading && !productsLoading;
  const isEmpty = alerts.length === 0 && products.length === 0;

  useEffect(() => {
    if (!isReady || !isEmpty) return;
    const timer = setTimeout(onNothing, ARRIVAL_WINDOW_MS);
    return () => clearTimeout(timer);
  }, [isReady, isEmpty, onNothing]);

  if (!isReady || isEmpty) return null;

  function open(to: To) {
    onRead();
    void navigate(to);
  }

  return (
    <Modal open onClose={onRead} title={branchName ? `Avisos de ${branchName}` : 'Avisos'}>
      <div className="flex max-h-[55vh] flex-col gap-5 overflow-y-auto">
        {products.length > 0 && (
          <Section
            title={`Por reponer (${products.length})`}
            linkLabel="Ver productos"
            onOpen={canOpenProducts ? () => open({ pathname: ROUTES.PRODUCTS, search: LOW_STOCK_SEARCH }) : undefined}
          >
            {products.map((product) => (
              <Item
                key={product.uuid}
                name={product.name}
                badge={lowStockLabel(product)}
                severity={lowStockSeverity(product)}
              />
            ))}
          </Section>
        )}
        {alerts.length > 0 && (
          <Section title={`Por vencer (${alerts.length})`} linkLabel="Ver lotes" onOpen={() => open(ROUTES.STOCK)}>
            {alerts.map((alert) => (
              <Item
                key={alert.batchUuid}
                name={alert.productName}
                detail={`Lote ${alert.batchNumber}, vence ${formatDate(alert.expiryDate)}`}
                badge={daysRemainingLabel(alert.daysRemaining)}
                severity={alertSeverity(alert.daysRemaining)}
              />
            ))}
          </Section>
        )}
      </div>
      <Button type="button" fullWidth className="mt-4" onClick={onRead}>
        Entendido
      </Button>
    </Modal>
  );
}

const READ_ON_KEY = 'ranti:entry-notice:';

// Storage can be blocked by the browser: the notice then shows on every entry, which is
// better than breaking the app.
function wasReadToday(key: string): boolean {
  try {
    return localStorage.getItem(key) === todayIsoDate();
  } catch {
    return false;
  }
}

function saveRead(key: string): void {
  try {
    localStorage.setItem(key, todayIsoDate());
  } catch {
    // See wasReadToday.
  }
}

// Once a day for each person and branch on this device. It counts as shown when it is
// closed, so reloading before reading it does not lose it. AppLayout mounts it with the
// branch as key. The bell keeps the same information all day.
export function EntryNotice({ userUuid, branchUuid, ...dialog }: EntryNoticeProps) {
  const key = `${READ_ON_KEY}${userUuid}:${branchUuid}`;
  const [isDone, setIsDone] = useState(() => wasReadToday(key));
  const finish = useCallback(() => setIsDone(true), []);
  if (isDone) return null;

  function markRead() {
    saveRead(key);
    finish();
  }
  return <EntryNoticeDialog {...dialog} onRead={markRead} onNothing={finish} />;
}
