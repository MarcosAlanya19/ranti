import { useState } from 'react';
import { BanIcon, CheckIcon, KeyIcon, PencilIcon } from '@/app/icons';
import { useAuth } from '@/features/auth/hooks';
import { ROLE_LABELS } from '@/features/workers/constants';
import type { NewWorkerValues } from '@/features/workers/domain';
import { useWorkers } from '@/features/workers/hooks';
import type { Worker } from '@/features/workers/repository';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { Modal } from '@/shared/components/Modal';
import { PageLayout } from '@/shared/components/PageLayout';
import { Skeleton } from '@/shared/components/Skeleton';
import { Table } from '@/shared/components/Table';
import { Button, IconButton, Text } from '@/shared/components/ui';
import { PasswordForm, WorkerForm } from '../WorkerForm';

type Dialog =
  | { kind: 'create' }
  | { kind: 'edit'; worker: Worker }
  | { kind: 'password'; worker: Worker }
  | { kind: 'deactivate'; worker: Worker };

export function WorkersPage() {
  const { profile } = useAuth();
  const {
    workers,
    branches,
    isLoading,
    error,
    reload,
    isSaving,
    actionError,
    clearActionError,
    createWorker,
    updateWorker,
    setWorkerActive,
    setWorkerPassword,
  } = useWorkers();
  const [dialog, setDialog] = useState<Dialog | null>(null);

  function openDialog(next: Dialog) {
    clearActionError();
    setDialog(next);
  }

  function closeDialog() {
    clearActionError();
    setDialog(null);
  }

  // Closes on success; on failure the dialog stays open with the reason.
  async function run(action: Promise<{ ok: boolean }>) {
    if ((await action).ok) setDialog(null);
  }

  function saveWorker({ email, password, ...values }: NewWorkerValues) {
    if (dialog?.kind === 'edit') void run(updateWorker(dialog.worker.uuid, values));
    else void run(createWorker({ ...values, email, password }));
  }

  function branchNames(worker: Worker): string {
    const names = branches.filter((branch) => worker.branchUuids.includes(branch.uuid)).map((branch) => branch.name);
    return names.length > 0 ? names.join(', ') : 'Sin sede';
  }

  const isFormOpen = dialog?.kind === 'create' || dialog?.kind === 'edit';
  const editedWorker = dialog?.kind === 'edit' ? dialog.worker : null;
  const hasRows = workers.length > 0;

  return (
    <PageLayout
      title="Trabajadores"
      description="Quién usa el sistema, con qué rol y en qué sedes"
      actions={
        <Button onClick={() => openDialog({ kind: 'create' })} disabled={branches.length === 0}>
          Nuevo trabajador
        </Button>
      }
    >
      <Modal
        open={isFormOpen}
        onClose={closeDialog}
        title={editedWorker ? 'Editar trabajador' : 'Nuevo trabajador'}
      >
        <WorkerForm
          key={editedWorker?.uuid ?? 'create'}
          worker={editedWorker}
          isSelf={editedWorker !== null && editedWorker.uuid === profile?.uuid}
          branches={branches}
          onSubmit={saveWorker}
          isLoading={isSaving}
          errorMessage={actionError?.message}
        />
      </Modal>

      <Modal
        open={dialog?.kind === 'password'}
        onClose={closeDialog}
        title={dialog?.kind === 'password' ? `Contraseña de ${dialog.worker.fullName}` : ''}
      >
        {dialog?.kind === 'password' && (
          <PasswordForm
            onSubmit={(password) => void run(setWorkerPassword(dialog.worker.uuid, password))}
            isLoading={isSaving}
            errorMessage={actionError?.message}
          />
        )}
      </Modal>

      <ConfirmDialog
        open={dialog?.kind === 'deactivate'}
        variant="danger"
        title="Desactivar trabajador"
        message={
          dialog?.kind === 'deactivate'
            ? `«${dialog.worker.fullName}» ya no podrá entrar ni registrar nada. Sus ventas se conservan. Antes, revisa que su equipo esté sincronizado: lo que no haya subido se perderá.`
            : ''
        }
        onConfirm={() => {
          if (dialog?.kind === 'deactivate') void run(setWorkerActive(dialog.worker.uuid, false));
        }}
        onClose={closeDialog}
        isLoading={isSaving}
      />

      {actionError && (!dialog || dialog.kind === 'deactivate') && (
        <Text variant="error" role="alert">
          {actionError.message}
        </Text>
      )}

      {error ? (
        <div className="flex flex-col items-start gap-3 rounded-md border border-danger/40 bg-danger/10 p-4">
          <Text variant="body">No se pudo cargar la lista. Esta página necesita internet.</Text>
          <Button size="sm" onClick={() => void reload()}>
            Reintentar
          </Button>
        </div>
      ) : isLoading && !hasRows ? (
        <Skeleton lines={4} className="h-10 w-full" />
      ) : (
        <Table<Worker>
          columns={[
            {
              key: 'fullName',
              header: 'Trabajador',
              render: (worker) => (
                <div className="flex flex-col">
                  <span className="font-medium">
                    {worker.fullName}
                    {worker.uuid === profile?.uuid ? ' (tú)' : ''}
                  </span>
                  {worker.email && <span className="text-xs text-text-3">{worker.email}</span>}
                </div>
              ),
            },
            { key: 'role', header: 'Rol', render: (worker) => ROLE_LABELS[worker.role] },
            { key: 'branches', header: 'Sedes', render: branchNames },
            {
              key: 'isActive',
              header: 'Estado',
              render: (worker) => (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                    worker.isActive ? 'bg-success/10 text-success-strong' : 'bg-surface-2 text-text-2'
                  }`}
                >
                  {worker.isActive ? 'Activo' : 'Inactivo'}
                </span>
              ),
            },
            {
              key: 'actions',
              header: '',
              align: 'right',
              render: (worker) => (
                <div className="flex justify-end gap-2">
                  <IconButton
                    icon={<PencilIcon />}
                    label={`Editar a ${worker.fullName}`}
                    variant="outline"
                    onClick={() => openDialog({ kind: 'edit', worker })}
                  />
                  {worker.uuid !== profile?.uuid && (
                    <>
                      <IconButton
                        icon={<KeyIcon />}
                        label={`Cambiar la contraseña de ${worker.fullName}`}
                        variant="outline"
                        onClick={() => openDialog({ kind: 'password', worker })}
                      />
                      <IconButton
                        icon={worker.isActive ? <BanIcon /> : <CheckIcon />}
                        label={`${worker.isActive ? 'Desactivar' : 'Activar'} a ${worker.fullName}`}
                        variant="outline"
                        onClick={() =>
                          worker.isActive
                            ? openDialog({ kind: 'deactivate', worker })
                            : void run(setWorkerActive(worker.uuid, true))
                        }
                      />
                    </>
                  )}
                </div>
              ),
            },
          ]}
          rows={workers}
          getRowKey={(worker) => worker.uuid}
          rowClassName={(worker) => (worker.isActive ? '' : 'text-text-2')}
          emptyMessage="No hay trabajadores."
        />
      )}
    </PageLayout>
  );
}
