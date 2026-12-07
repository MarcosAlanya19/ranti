import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { ALERT_SEVERITY, alertSeverity } from '@/features/alerts/domain';
import type { AlertSeverity } from '@/features/alerts/domain';
import type { Alert } from '@/features/alerts/hooks';
import { LOW_STOCK_SEARCH } from '@/features/products/hooks';
import type { LowStockProduct } from '@/features/products/hooks';
import { Text } from '@/shared/components/ui';
import { ROUTES } from '@/shared/constants';
import { daysRemainingLabel, lowStockLabel, lowStockSeverity } from './alertLabels';

const SEVERITY_CLASSES: Record<AlertSeverity, string> = {
  [ALERT_SEVERITY.Danger]: 'bg-nav-danger/15 text-nav-danger',
  [ALERT_SEVERITY.Warning]: 'bg-nav-warning/15 text-nav-warning',
  [ALERT_SEVERITY.Success]: 'bg-nav-success/15 text-nav-success',
  [ALERT_SEVERITY.None]: 'bg-nav-active text-nav-text-2',
};

const LINK_CLASSES =
  'block border-t border-nav-border px-3 py-2 text-center text-sm font-medium text-nav-text hover:bg-nav-active';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-0.5">
      <Text as="h2" variant="label" className="px-2.5 pt-1.5 text-nav-text-2!">
        {title}
      </Text>
      {children}
    </section>
  );
}

function Item({ name, badge, severity }: { name: string; badge: string; severity: AlertSeverity }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2">
      <span className="min-w-0 flex-1 truncate text-sm text-nav-text">{name}</span>
      <span className={`flex-none rounded-full px-2 py-0.5 text-xs font-medium ${SEVERITY_CLASSES[severity]}`}>
        {badge}
      </span>
    </div>
  );
}

interface BellMenuProps {
  expiryAlerts: Alert[];
  lowStock: LowStockProduct[];
  // Productos is admin-only. A seller reads the whole list here.
  canOpenProducts: boolean;
  onNavigate: () => void;
}

export function BellMenu({ expiryAlerts, lowStock, canOpenProducts, onNavigate }: BellMenuProps) {
  return (
    <div className="fixed inset-x-4 top-14 z-10 origin-top-right sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-80 animate-dropdown-in overflow-hidden rounded-xl border border-nav-border bg-nav-2 shadow-lg motion-reduce:animate-none">
      <div className="flex max-h-[60vh] flex-col gap-1.5 overflow-y-auto p-1.5">
        {expiryAlerts.length === 0 && lowStock.length === 0 && (
          <Text as="p" variant="label" className="px-2.5 py-3 text-center font-normal text-nav-text-2!">
            No hay alertas pendientes
          </Text>
        )}
        {lowStock.length > 0 && (
          <Section title="Por reponer">
            {lowStock.map((product) => (
              <Item
                key={product.uuid}
                name={product.name}
                badge={lowStockLabel(product)}
                severity={lowStockSeverity(product)}
              />
            ))}
          </Section>
        )}
        {expiryAlerts.length > 0 && (
          <Section title="Por vencer">
            {expiryAlerts.map((alert) => (
              <Item
                key={alert.batchUuid}
                name={alert.productName}
                badge={daysRemainingLabel(alert.daysRemaining)}
                severity={alertSeverity(alert.daysRemaining)}
              />
            ))}
          </Section>
        )}
      </div>
      {canOpenProducts && lowStock.length > 0 && (
        <NavLink to={{ pathname: ROUTES.PRODUCTS, search: LOW_STOCK_SEARCH }} onClick={onNavigate} className={LINK_CLASSES}>
          Ver productos por reponer
        </NavLink>
      )}
      <NavLink to={ROUTES.STOCK} onClick={onNavigate} className={LINK_CLASSES}>
        Ver lotes por vencer
      </NavLink>
    </div>
  );
}
