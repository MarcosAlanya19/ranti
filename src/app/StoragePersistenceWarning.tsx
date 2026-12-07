import { usePersistentStorage } from '@/shared/hooks';
import { WarningTriangleIcon } from './icons';

// Risk-state-only indicator: the granted/pending cases render nothing, this
// only surfaces when the browser refused persistent storage (see docs/DEPLOY.md).
export function StoragePersistenceWarning() {
  const granted = usePersistentStorage();

  if (granted !== false) return null;

  return (
    <span
      className="flex h-9 w-9 flex-none items-center justify-center text-nav-warning"
      title="Almacenamiento sin persistencia: datos locales sin sincronizar podrían perderse"
    >
      <WarningTriangleIcon size={16} />
    </span>
  );
}
