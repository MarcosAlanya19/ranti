import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { categorySchema } from '@/features/categories/domain';
import type { CategoryFormValues } from '@/features/categories/domain';
import { useCategories } from '@/features/categories/hooks';
import type { Category } from '@/features/categories/repository';
import { Skeleton } from '@/shared/components/Skeleton';
import { Table } from '@/shared/components/Table';
import { Button, Text } from '@/shared/components/ui';
import { CategoryForm } from '../CategoryForm';

const EMPTY_VALUES: CategoryFormValues = { name: '' };

export function CategoriesPage() {
  const {
    categories,
    isLoading,
    createCategory,
    updateCategory,
    deleteCategory,
    isCreating,
    isUpdating,
    isDeleting,
  } = useCategories();
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);

  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(categorySchema),
    mode: 'onTouched',
    defaultValues: EMPTY_VALUES,
  });

  function startEdit(category: Category) {
    setEditingCategory(category);
    form.reset({ name: category.name });
  }

  function cancelEdit() {
    setEditingCategory(null);
    form.reset(EMPTY_VALUES);
  }

  async function handleSubmit(values: CategoryFormValues) {
    const result = editingCategory
      ? await updateCategory(editingCategory.uuid, values)
      : await createCategory(values);
    if (result === undefined) return;
    cancelEdit();
  }

  return (
    <div className="flex flex-1 flex-col gap-6 p-6">
      <Text as="h1" variant="heading">
        Categorías
      </Text>

      <CategoryForm
        form={form}
        onSubmit={handleSubmit}
        onCancel={cancelEdit}
        isEditing={editingCategory !== null}
        isLoading={isCreating || isUpdating}
      />

      {isLoading ? (
        <Skeleton lines={4} className="h-10 w-full" />
      ) : (
        <Table<Category>
          columns={[
            { key: 'name', header: 'Nombre' },
            {
              key: 'actions',
              header: '',
              align: 'right',
              render: (category) => (
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" size="sm" onClick={() => startEdit(category)}>
                    Editar
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    isLoading={isDeleting}
                    onClick={() => void deleteCategory(category.uuid)}
                  >
                    Eliminar
                  </Button>
                </div>
              ),
            },
          ]}
          rows={categories}
          getRowKey={(category) => category.uuid}
          emptyMessage="Todavía no se registraron categorías."
        />
      )}
    </div>
  );
}
