import { Link } from 'react-router-dom';
import { ROUTES } from '@/shared/constants';
import { useFailedUploadsCount } from '@/shared/hooks';
import { WarningTriangleIcon } from './icons';

// Risk-state-only, like StoragePersistenceWarning: renders nothing when the
// count is zero. Uses the danger token rather than warning because the server does
// not have these records: until someone opens the page and recovers them, stock and
// reports are missing something that happened.
export function FailedUploadsWarning() {
  const failedCount = useFailedUploadsCount();

  if (failedCount === 0) return null;

  const label =
    failedCount === 1
      ? 'Un registro no se pudo enviar al servidor. Ábrelo para recuperarlo.'
      : `${failedCount} registros no se pudieron enviar al servidor. Ábrelos para recuperarlos.`;

  return (
    <Link
      to={ROUTES.FAILED_UPLOADS}
      className="flex h-9 flex-none items-center gap-1 rounded-md px-2 text-nav-danger hover:bg-nav-active"
      title={label}
      aria-label={label}
    >
      <WarningTriangleIcon size={16} />
      <span className="text-xs font-medium tabular-nums">{failedCount}</span>
    </Link>
  );
}
