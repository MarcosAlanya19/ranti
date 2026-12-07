import { useState } from 'react';
import { ArrowDownTrayIcon, CheckIcon, TrashIcon } from '@/app/icons';
import { describeOperations, explainError } from '@/features/uploads/domain';
import type { FailedUpload } from '@/features/uploads/domain';
import { useFailedUploads } from '@/features/uploads/hooks';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { EmptyState } from '@/shared/components/EmptyState';
import { PageLayout } from '@/shared/components/PageLayout';
import { Skeleton } from '@/shared/components/Skeleton';
import { Table } from '@/shared/components/Table';
import { Button, IconButton, Text } from '@/shared/components/ui';
import { formatDateTime, nowIso } from '@/shared/datetime';

// Everything support needs to fix it by hand, in one file.
function downloadCopy(uploads: FailedUpload[]): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(uploads, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `datos-no-enviados-${nowIso().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

// Open to every role: the rows exist only on the device that failed to send them, which
// is usually a seller's.
export function FailedUploadsPage() {
  const { uploads, isLoading, retryUploads, isRetrying, discardUpload, isDiscarding } = useFailedUploads();
  const [discarding, setDiscarding] = useState<FailedUpload | null>(null);

  async function confirmDiscard() {
    if (!discarding) return;
    const result = await discardUpload(discarding.uuid);
    if (result.ok) setDiscarding(null);
  }

  return (
    <PageLayout
      title="Datos no enviados"
      description="Registros de este equipo que el servidor rechazó"
      actions={
        uploads.length > 0 && (
          <>
            <Button variant="secondary" size="sm" onClick={() => downloadCopy(uploads)}>
              <ArrowDownTrayIcon />
              Descargar copia
            </Button>
            <Button size="sm" isLoading={isRetrying} onClick={() => void retryUploads(uploads)}>
              Reintentar todos
            </Button>
          </>
        )
      }
    >
      <ConfirmDialog
        open={discarding !== null}
        variant="danger"
        title="Descartar registro"
        message={`¿Descartar «${discarding ? describeOperations(discarding.operations) : ''}»? No se podrá recuperar, y el stock y los reportes quedarán como si nunca hubiera ocurrido.`}
        onConfirm={() => void confirmDiscard()}
        onClose={() => setDiscarding(null)}
        isLoading={isDiscarding}
      />

      {isLoading ? (
        <Skeleton lines={3} className="h-10 w-full" />
      ) : uploads.length === 0 ? (
        <EmptyState
          icon={<CheckIcon size={24} />}
          title="Todo está en orden"
          description="El servidor no ha rechazado nada de este equipo."
        />
      ) : (
        <>
          <Text variant="body" className="text-text-2">
            Estos registros todavía no cuentan en el stock ni en los reportes. No borres los datos del navegador hasta
            resolverlos: solo existen en este equipo.
          </Text>
          <Table<FailedUpload>
            columns={[
              { key: 'createdAt', header: 'Fecha', render: (upload) => formatDateTime(upload.createdAt) },
              {
                key: 'operations',
                header: 'Registro',
                render: (upload) => <span className="font-medium">{describeOperations(upload.operations)}</span>,
              },
              {
                key: 'errorCode',
                header: 'Motivo',
                render: (upload) => (
                  <div className="flex flex-col">
                    <span>{explainError(upload.errorCode)}</span>
                    <span className="text-xs text-text-3">
                      {[upload.errorCode, upload.errorMessage].filter(Boolean).join(': ')}
                    </span>
                  </div>
                ),
              },
              {
                key: 'actions',
                header: '',
                align: 'right',
                render: (upload) => (
                  <div className="flex items-center justify-end gap-2">
                    <Button size="sm" variant="secondary" disabled={isRetrying} onClick={() => void retryUploads([upload])}>
                      Reintentar
                    </Button>
                    <IconButton
                      icon={<TrashIcon />}
                      variant="danger"
                      label={`Descartar ${describeOperations(upload.operations)}`}
                      onClick={() => setDiscarding(upload)}
                    />
                  </div>
                ),
              },
            ]}
            rows={uploads}
            getRowKey={(upload) => upload.uuid}
            emptyMessage=""
          />
        </>
      )}
    </PageLayout>
  );
}
