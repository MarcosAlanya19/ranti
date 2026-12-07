import { useQuery } from '@powersync/react';
import { useCallback } from 'react';
import { useAsyncAction } from '@/shared/hooks';
import { notify } from '@/shared/services/toast';
import type { BranchSettingWrites } from '../domain';
import { branchSettingsQuery, mapBranchSettingRow, saveBranchSettings } from '../repository';

export function useBranchSettings(productUuid: string) {
  const { sql, parameters } = branchSettingsQuery(productUuid);
  const { data, isLoading } = useQuery(sql, parameters);

  const save = useCallback(
    async (writes: BranchSettingWrites) => {
      await saveBranchSettings(productUuid, writes);
      notify.success('Precios por sede guardados correctamente.');
    },
    [productUuid],
  );
  const { execute, isLoading: isSaving, error } = useAsyncAction(save);

  return { settings: data.map(mapBranchSettingRow), isLoading, save: execute, isSaving, error };
}
