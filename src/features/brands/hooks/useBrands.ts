import { useQuery } from '@powersync/react';
import { useAsyncAction } from '@/shared/hooks';
import { notify } from '@/shared/services/toast';
import { isBrandNameTaken } from '../domain';
import type { BrandFormValues } from '../domain';
import * as repository from '../repository';

const DUPLICATE_MESSAGE = 'Ya existe una marca con ese nombre';

export function useBrands() {
  const { sql, parameters } = repository.brandsQuery();
  const { data, isLoading } = useQuery(sql, parameters);
  const brands = data.map(repository.mapBrandRow);

  // One action for both: `uuid` is null when creating.
  async function save(uuid: string | null, values: BrandFormValues) {
    if (isBrandNameTaken(brands, values.name, uuid ?? undefined)) throw new Error(DUPLICATE_MESSAGE);
    if (uuid) {
      await repository.updateBrand(uuid, values);
      notify.success('Marca actualizada correctamente.');
    } else {
      await repository.createBrand(values);
      notify.success('Marca creada correctamente.');
    }
  }

  async function remove(uuid: string) {
    await repository.softDeleteBrand(uuid);
    notify.success('Marca eliminada correctamente.');
  }

  const { execute: saveBrand, isLoading: isSaving } = useAsyncAction(save);
  const { execute: deleteBrand, isLoading: isDeleting } = useAsyncAction(remove);

  return { brands, isLoading, saveBrand, deleteBrand, isSaving, isDeleting };
}
