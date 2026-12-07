import { useStatus } from '@powersync/react';
import { Text } from '@/shared/components/ui';
import { formatDateTime } from '@/shared/datetime';

const DOT_CLASSES = 'h-2 w-2 rounded-full';

export function SyncStatus() {
  const status = useStatus();

  if (!status.connected) {
    return (
      <div className="flex items-center gap-2">
        <span className={`${DOT_CLASSES} bg-nav-warning`} />
        <Text as="span" variant="label" className="text-nav-warning!">
          Sin conexión · local
        </Text>
      </div>
    );
  }

  if (status.dataFlowStatus.uploading || status.dataFlowStatus.downloading) {
    return (
      <div className="flex items-center gap-2">
        <span className={`${DOT_CLASSES} animate-pulse bg-nav-text-2`} />
        <Text as="span" variant="label" className="text-nav-text-2!">
          Sincronizando…
        </Text>
      </div>
    );
  }

  // The timestamp moves to the tooltip: while connected and idle it reads as
  // "now", so showing it spends topbar space on a value that never surprises.
  return (
    <div
      className="flex items-center gap-2"
      title={
        status.lastSyncedAt
          ? `Última sincronización: ${formatDateTime(status.lastSyncedAt.toISOString())}`
          : undefined
      }
    >
      <span className={`${DOT_CLASSES} bg-nav-success`} />
      <Text as="span" variant="label" className="text-nav-success!">
        Sincronizado
      </Text>
    </div>
  );
}
