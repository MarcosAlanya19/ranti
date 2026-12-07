import { ALERT_SEVERITY } from '@/features/alerts/domain';
import type { AlertSeverity } from '@/features/alerts/domain';
import type { LowStockProduct } from '@/features/products/hooks';
import { formatQuantity } from '@/shared/units';

// One wording for the bell and for the notice shown on entering.
export function daysRemainingLabel(daysRemaining: number): string {
  const days = Math.abs(daysRemaining);
  const label = `${days} ${days === 1 ? 'día' : 'días'}`;
  if (daysRemaining === 0) return 'Vence hoy';
  return daysRemaining < 0 ? `Vencido hace ${label}` : label;
}

export function lowStockLabel({ stock, baseUnit }: LowStockProduct): string {
  return stock <= 0 ? 'Agotado' : `Stock: ${formatQuantity(stock, baseUnit)}`;
}

export function lowStockSeverity({ stock }: LowStockProduct): AlertSeverity {
  return stock <= 0 ? ALERT_SEVERITY.Danger : ALERT_SEVERITY.Warning;
}
