import { useCallback, useEffect, useState } from 'react';
import { useAsyncAction } from '@/shared/hooks';
import { notify } from '@/shared/services/toast';
import type { BranchValues } from '../domain';
import * as repository from '../repository';
import type { Branch } from '../repository';

export function useBranches() {
  const [branches, setBranches] = useState<Branch[]>([]);

  const fetchAll = useCallback(async () => setBranches(await repository.fetchBranches()), []);
  const { execute: load, isLoading, error } = useAsyncAction(fetchAll);

  // External-system sync (Supabase), same as useWorkers.
  useEffect(() => {
    void load();
  }, [load]);

  const save = useCallback(
    async (uuid: string | null, values: BranchValues) => {
      await repository.saveBranch(uuid, values);
      notify.success(uuid ? 'Sede actualizada correctamente.' : 'Sede creada. Ya puedes asignarla en Trabajadores.');
      await load();
    },
    [load],
  );
  const { execute: saveBranch, isLoading: isSaving } = useAsyncAction(save);

  return { branches, isLoading, error, reload: load, saveBranch, isSaving };
}
