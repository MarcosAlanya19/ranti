import { useStatus } from '@powersync/react';
import { Text } from '@/shared/components/ui';
import { formatDateTime } from '@/shared/datetime';

const DOT_CLASSES = 'h-2 w-2 rounded-full';

export function SyncStatus() {
  const status = useStatus();

  if (!status.connected) {
    return (
      <div className="flex items-center gap-2">
        <span className={`${DOT_CLASSES} bg-warning`} />
        <Text as="span" variant="label" className="text-warning">
          Sin conexión — trabajando localmente
        </Text>
      </div>
    );
  }

  if (status.dataFlowStatus.uploading || status.dataFlowStatus.downloading) {
    return (
      <div className="flex items-center gap-2">
        <span className={`${DOT_CLASSES} animate-pulse bg-primary-600`} />
        <Text as="span" variant="label" className="text-primary-700">
          Sincronizando…
        </Text>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <span className={`${DOT_CLASSES} bg-success`} />
      <Text as="span" variant="label" className="text-success">
        Sincronizado
        {status.lastSyncedAt && ` · ${formatDateTime(status.lastSyncedAt.toISOString())}`}
      </Text>
    </div>
  );
}
