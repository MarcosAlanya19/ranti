import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { BoxIcon, PencilIcon, TrashIcon } from '@/app/icons';
import { brandSchema } from '@/features/brands/domain';
import type { BrandFormValues } from '@/features/brands/domain';
import { useBrands } from '@/features/brands/hooks';
import type { Brand } from '@/features/brands/repository';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { EmptyState } from '@/shared/components/EmptyState';
import { Form, TextField } from '@/shared/components/form';
import { Modal } from '@/shared/components/Modal';
import { PageLayout } from '@/shared/components/PageLayout';
import { Skeleton } from '@/shared/components/Skeleton';
import { Table } from '@/shared/components/Table';
import { Button, IconButton } from '@/shared/components/ui';

const EMPTY_VALUES: BrandFormValues = { name: '' };

export function BrandsPage() {
  const { brands, isLoading, saveBrand, deleteBrand, isSaving, isDeleting } = useBrands();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBrand, setEditingBrand] = useState<Brand | null>(null);
  const [deletingBrand, setDeletingBrand] = useState<Brand | null>(null);

  const form = useForm<BrandFormValues>({
    resolver: zodResolver(brandSchema),
    mode: 'onTouched',
    defaultValues: EMPTY_VALUES,
  });

  function openModal(brand: Brand | null) {
    setEditingBrand(brand);
    form.reset(brand ? { name: brand.name } : EMPTY_VALUES);
    setIsModalOpen(true);
  }

  async function handleSubmit(values: BrandFormValues) {
    const result = await saveBrand(editingBrand?.uuid ?? null, values);
    if (!result.ok) {
      form.setError('name', { message: result.error.message });
      return;
    }
    setIsModalOpen(false);
  }

  async function confirmDelete() {
    if (!deletingBrand) return;
    const result = await deleteBrand(deletingBrand.uuid);
    if (result.ok) setDeletingBrand(null);
  }

  return (
    <PageLayout
      title="Marcas"
      description="Laboratorios y marcas del catálogo"
      actions={<Button onClick={() => openModal(null)}>Nueva marca</Button>}
    >
      <Modal
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingBrand ? 'Editar marca' : 'Nueva marca'}
      >
        <Form form={form} onSubmit={handleSubmit} className="grid grid-cols-1 gap-4">
          <TextField name="name" label="Nombre" />
          <div className="flex gap-2">
            <Button type="submit" disabled={!form.formState.isValid} isLoading={isSaving}>
              {editingBrand ? 'Guardar cambios' : 'Crear marca'}
            </Button>
            <Button type="button" variant="secondary" onClick={() => setIsModalOpen(false)}>
              Cancelar
            </Button>
          </div>
        </Form>
      </Modal>

      <ConfirmDialog
        open={deletingBrand !== null}
        variant="danger"
        title="Eliminar marca"
        message={`¿Eliminar la marca «${deletingBrand?.name ?? ''}»? Los productos asociados quedarán sin marca.`}
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeletingBrand(null)}
        isLoading={isDeleting}
      />

      {isLoading ? (
        <Skeleton lines={4} className="h-10 w-full" />
      ) : (
        <Table<Brand>
          columns={[
            { key: 'name', header: 'Marca' },
            { key: 'productCount', header: 'Productos', align: 'right' },
            {
              key: 'actions',
              header: '',
              align: 'right',
              render: (brand) => (
                <div className="flex justify-end gap-2">
                  <IconButton icon={<PencilIcon />} label={`Editar ${brand.name}`} onClick={() => openModal(brand)} />
                  <IconButton
                    icon={<TrashIcon />}
                    label={`Eliminar ${brand.name}`}
                    onClick={() => setDeletingBrand(brand)}
                  />
                </div>
              ),
            },
          ]}
          rows={brands}
          getRowKey={(brand) => brand.uuid}
          emptyMessage={
            <EmptyState
              icon={<BoxIcon size={24} />}
              title="Aún no hay marcas"
              description="Crea la primera para asignarla a tus productos."
            />
          }
        />
      )}
    </PageLayout>
  );
}
