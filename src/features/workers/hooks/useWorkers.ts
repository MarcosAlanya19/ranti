import { useCallback, useEffect, useState } from 'react';
import { useAsyncAction } from '@/shared/hooks';
import { notify } from '@/shared/services/toast';
import type { NewWorkerValues, WorkerValues } from '../domain';
import * as repository from '../repository';
import type { Branch, Worker } from '../repository';

// Each action reloads the list, so the screen shows what the server kept.
export function useWorkers() {
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);

  const fetchAll = useCallback(async () => {
    const [loadedWorkers, loadedBranches] = await Promise.all([repository.fetchWorkers(), repository.fetchBranches()]);
    setWorkers(loadedWorkers);
    setBranches(loadedBranches);
  }, []);
  const { execute: load, isLoading, error } = useAsyncAction(fetchAll);

  // External-system sync (Supabase), same as useDashboard.
  useEffect(() => {
    void load();
  }, [load]);

  const runAction = useCallback(
    async (action: () => Promise<void>, successMessage: string) => {
      await action();
      notify.success(successMessage);
      await load();
    },
    [load],
  );
  const { execute, isLoading: isSaving, error: actionError, reset: clearActionError } = useAsyncAction(runAction);

  return {
    workers,
    branches,
    isLoading,
    error,
    reload: load,
    isSaving,
    actionError,
    clearActionError,
    createWorker: (values: NewWorkerValues) =>
      execute(() => repository.createWorker(values), 'Trabajador creado correctamente.'),
    updateWorker: (uuid: string, values: WorkerValues) =>
      execute(() => repository.updateWorker(uuid, values), 'Trabajador actualizado correctamente.'),
    setWorkerActive: (uuid: string, active: boolean) =>
      execute(
        () => repository.setWorkerActive(uuid, active),
        active ? 'Trabajador activado correctamente.' : 'Trabajador desactivado correctamente.',
      ),
    setWorkerPassword: (uuid: string, password: string) =>
      execute(() => repository.setWorkerPassword(uuid, password), 'Contraseña cambiada correctamente.'),
  };
}
