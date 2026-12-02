import { useFailedUploadsCount } from '@/shared/hooks';
import { WarningTriangleIcon } from './icons';

// Risk-state-only, like StoragePersistenceWarning: renders nothing when the
// count is zero. Uses the danger token rather than warning because a discarded
// transaction is data the server will never receive — the device shows stock or
// sales that do not exist remotely, and only a person can reconcile it.
export function FailedUploadsWarning() {
  const failedCount = useFailedUploadsCount();

  if (failedCount === 0) return null;

  const label =
    failedCount === 1
      ? 'Un registro no se pudo enviar al servidor y fue descartado. Revisa con soporte antes de confiar en el stock.'
      : `${failedCount} registros no se pudieron enviar al servidor y fueron descartados. Revisa con soporte antes de confiar en el stock.`;

  return (
    <span
      className="flex h-9 flex-none items-center gap-1 rounded-md px-2 text-danger"
      title={label}
      aria-label={label}
    >
      <WarningTriangleIcon size={16} />
      <span className="text-xs font-medium tabular-nums">{failedCount}</span>
    </span>
  );
}
