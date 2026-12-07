import { WarningTriangleIcon } from '@/app/icons';
import { ALERT_SEVERITY, alertSeverity } from '@/features/alerts/domain';
import type { AlertSeverity } from '@/features/alerts/domain';
import type { BatchPick, CartLine } from '@/features/sales/domain';
import type { PosProduct } from '@/features/sales/repository';
import { daysUntil, formatDate, todayIsoDate } from '@/shared/datetime';
import { BASE_UNITS, formatQuantity } from '@/shared/units';

// Same thresholds as the Stock semáforo: red up to 30 days, amber up to 60.
const SEVERITY_CLASSES: Record<AlertSeverity, string> = {
  [ALERT_SEVERITY.Danger]: 'font-medium text-danger',
  [ALERT_SEVERITY.Warning]: 'font-medium text-warning-strong',
  [ALERT_SEVERITY.Success]: 'text-text-3',
  [ALERT_SEVERITY.None]: 'text-text-3',
};

function expirySeverity(expiryDate: string): AlertSeverity {
  return alertSeverity(daysUntil(expiryDate, todayIsoDate()));
}

// The batch the seller must hand over, on the product card. With a single batch there is
// nothing to choose, so it only names it.
export function NextBatchHint({ product }: { product: PosProduct }) {
  const batch = product.nextBatch;
  if (!batch) return null;

  const severity = expirySeverity(batch.expiryDate);
  const hasOtherBatches = batch.stock < product.stock;
  return (
    <p className={`flex items-start gap-1 text-xs ${SEVERITY_CLASSES[severity]}`}>
      {(severity === ALERT_SEVERITY.Danger || severity === ALERT_SEVERITY.Warning) && (
        <span className="mt-0.5 flex-none">
          <WarningTriangleIcon size={12} />
        </span>
      )}
      <span className="min-w-0 wrap-anywhere">
        {hasOtherBatches ? 'Entregar primero: lote' : 'Lote'} {batch.batchNumber}, vence {formatDate(batch.expiryDate)}
        {hasOtherBatches && ` (${formatQuantity(batch.stock, product.baseUnit)})`}
      </span>
    </p>
  );
}

// Counted as it is sold when the batch covers whole boxes, in base units otherwise.
function pickQuantity(quantity: number, line: CartLine): string {
  const packages = line.packaging ? quantity / line.packaging.factor : 0;
  if (line.packaging && Number.isInteger(packages)) return `${packages} × ${line.packaging.label}`;
  return formatQuantity(quantity, line.baseUnit ?? BASE_UNITS.Unidad);
}

// What to take from each batch for one cart line: exactly what the sale will discount.
export function LinePicks({ line, picks }: { line: CartLine; picks: BatchPick[] }) {
  if (picks.length === 0) return null;

  return (
    <ul aria-label={`Lotes de ${line.productName}`} className="flex flex-col gap-0.5 text-xs">
      {picks.map(({ batch, quantity }) => (
        <li key={batch.batchUuid} className={`wrap-anywhere ${SEVERITY_CLASSES[expirySeverity(batch.expiryDate)]}`}>
          Saca {pickQuantity(quantity, line)} del lote {batch.batchNumber} (vence {formatDate(batch.expiryDate)})
        </li>
      ))}
    </ul>
  );
}
