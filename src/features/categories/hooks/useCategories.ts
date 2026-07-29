import { useQuery } from '@powersync/react';
import { useMemo } from 'react';
import { useAsyncAction } from '@/shared/hooks';
import { notify } from '@/shared/services/toast';
import type { CategoryFormValues } from '../domain';
import {
  categoriesQuery,
  categoryProductCountsQuery,
  createCategory as createCategoryInRepository,
  mapCategoryProductCountRow,
  mapCategoryRow,
  softDeleteCategory as softDeleteCategoryInRepository,
  updateCategory as updateCategoryInRepository,
} from '../repository';
import type { Category } from '../repository';

export interface CategoryWithProductCount extends Category {
  productCount: number;
}

export function useCategories() {
  const { sql, parameters } = categoriesQuery();
  const { data, isLoading } = useQuery(sql, parameters);
  const { sql: countsSql, parameters: countsParameters } = categoryProductCountsQuery();
  const { data: countsData } = useQuery(countsSql, countsParameters);

  const categories: CategoryWithProductCount[] = useMemo(() => {
    const countByCategory = new Map(
      countsData.map(mapCategoryProductCountRow).map((row) => [row.categoryUuid, row.productCount]),
    );
    return data
      .map(mapCategoryRow)
      .map((category) => ({ ...category, productCount: countByCategory.get(category.uuid) ?? 0 }));
  }, [data, countsData]);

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
