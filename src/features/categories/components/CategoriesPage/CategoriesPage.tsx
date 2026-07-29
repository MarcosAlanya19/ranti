import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { LayersIcon, PencilIcon, TrashIcon } from '@/app/icons';
import { categorySchema } from '@/features/categories/domain';
import type { CategoryFormValues } from '@/features/categories/domain';
import { useCategories } from '@/features/categories/hooks';
import type { CategoryWithProductCount } from '@/features/categories/hooks';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { EmptyState } from '@/shared/components/EmptyState';
import { Modal } from '@/shared/components/Modal';
import { PageLayout } from '@/shared/components/PageLayout';
import { Skeleton } from '@/shared/components/Skeleton';
import { Table } from '@/shared/components/Table';
import { Button, IconButton } from '@/shared/components/ui';
import { CategoryForm } from '../CategoryForm';

const EMPTY_VALUES: CategoryFormValues = { name: '', description: '' };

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
  const [editingCategory, setEditingCategory] = useState<CategoryWithProductCount | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [deletingCategory, setDeletingCategory] = useState<CategoryWithProductCount | null>(null);

  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(categorySchema),
    mode: 'onTouched',
    defaultValues: EMPTY_VALUES,
  });

  function openCreateModal() {
    setEditingCategory(null);
    form.reset(EMPTY_VALUES);
    setIsModalOpen(true);
  }

  function startEdit(category: CategoryWithProductCount) {
    setEditingCategory(category);
    form.reset({ name: category.name, description: category.description ?? '' });
    setIsModalOpen(true);
  }

  function closeModal() {
    setIsModalOpen(false);
    setEditingCategory(null);
    form.reset(EMPTY_VALUES);
  }

  async function handleSubmit(values: CategoryFormValues) {
    const result = editingCategory
      ? await updateCategory(editingCategory.uuid, values)
      : await createCategory(values);
    if (result === undefined) return;
    closeModal();
  }

  async function confirmDelete() {
    if (!deletingCategory) return;
    const result = await deleteCategory(deletingCategory.uuid);
    if (result === undefined) return;
    setDeletingCategory(null);
  }

  return (
    <PageLayout
      title="Categorías"
      description="Organizá el catálogo de productos"
      actions={<Button onClick={openCreateModal}>Nueva categoría</Button>}
    >
      <Modal
        open={isModalOpen}
        onClose={closeModal}
        title={editingCategory ? 'Editar categoría' : 'Nueva categoría'}
      >
        <CategoryForm
          form={form}
          onSubmit={handleSubmit}
          onCancel={closeModal}
          isEditing={editingCategory !== null}
          isLoading={isCreating || isUpdating}
        />
      </Modal>

      <ConfirmDialog
        open={deletingCategory !== null}
        variant="danger"
        title="Eliminar categoría"
        message={`¿Eliminar la categoría «${deletingCategory?.name ?? ''}»? Los productos asociados quedarán sin categoría.`}
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeletingCategory(null)}
        isLoading={isDeleting}
      />

      {isLoading ? (
        <Skeleton lines={4} className="h-10 w-full" />
      ) : (
        <Table<CategoryWithProductCount>
          columns={[
            { key: 'name', header: 'Categoría' },
            {
              key: 'description',
              header: 'Descripción',
              render: (category) => category.description ?? '—',
            },
            {
              key: 'productCount',
              header: 'Productos',
              align: 'right',
              render: (category) => category.productCount,
            },
            {
              key: 'actions',
              header: '',
              align: 'right',
              render: (category) => (
                <div className="flex justify-end gap-2">
                  <IconButton
                    icon={<PencilIcon />}
                    label={`Editar ${category.name}`}
                    onClick={() => startEdit(category)}
                  />
                  <IconButton
                    icon={<TrashIcon />}
                    label={`Eliminar ${category.name}`}
                    onClick={() => setDeletingCategory(category)}
                  />
                </div>
              ),
            },
          ]}
          rows={categories}
          getRowKey={(category) => category.uuid}
          emptyMessage={
            <EmptyState
              icon={<LayersIcon size={24} />}
              title="Aún no hay categorías"
              description="Creá tu primera categoría para organizar el catálogo."
              action={<Button onClick={openCreateModal}>Nueva categoría</Button>}
            />
          }
        />
      )}
    </PageLayout>
  );
}
