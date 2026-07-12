import { useQuery } from '@powersync/react';
import { useAsyncAction } from '@/shared/hooks';
import { notify } from '@/shared/services/toast';
import type { CategoryFormValues } from '../domain';
import {
  categoriesQuery,
  createCategory as createCategoryInRepository,
  mapCategoryRow,
  softDeleteCategory as softDeleteCategoryInRepository,
  updateCategory as updateCategoryInRepository,
} from '../repository';

export function useCategories() {
  const { sql, parameters } = categoriesQuery();
  const { data, isLoading } = useQuery(sql, parameters);
  const categories = data.map(mapCategoryRow);

  async function create(values: CategoryFormValues) {
    await createCategoryInRepository(values);
    notify.success('Categoría creada correctamente.');
  }

  async function update(uuid: string, values: CategoryFormValues) {
    await updateCategoryInRepository(uuid, values);
    notify.success('Categoría actualizada correctamente.');
  }

  async function remove(uuid: string) {
    await softDeleteCategoryInRepository(uuid);
    notify.success('Categoría eliminada correctamente.');
  }

  const { execute: createCategory, isLoading: isCreating } = useAsyncAction(create);
  const { execute: updateCategory, isLoading: isUpdating } = useAsyncAction(update);
  const { execute: deleteCategory, isLoading: isDeleting } = useAsyncAction(remove);

  return {
    categories,
    isLoading,
    createCategory,
    updateCategory,
    deleteCategory,
    isCreating,
    isUpdating,
    isDeleting,
  };
}
