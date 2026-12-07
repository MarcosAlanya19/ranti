import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { PencilIcon } from '@/app/icons';
import { branchSchema } from '@/features/branches/domain';
import type { BranchValues } from '@/features/branches/domain';
import { useBranches } from '@/features/branches/hooks';
import type { Branch } from '@/features/branches/repository';
import { Form, TextField } from '@/shared/components/form';
import { Modal } from '@/shared/components/Modal';
import { PageLayout } from '@/shared/components/PageLayout';
import { Skeleton } from '@/shared/components/Skeleton';
import { Table } from '@/shared/components/Table';
import { Button, IconButton, Text } from '@/shared/components/ui';

const EMPTY_VALUES: BranchValues = { name: '', address: '' };

// No delete on purpose: a branch owns sales and a kardex that must not disappear.
export function BranchesPage() {
  const { branches, isLoading, error, reload, saveBranch, isSaving } = useBranches();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);

  const form = useForm<BranchValues>({
    resolver: zodResolver(branchSchema),
    mode: 'onTouched',
    defaultValues: EMPTY_VALUES,
  });

  function openModal(branch: Branch | null) {
    setEditingBranch(branch);
    form.reset(branch ? { name: branch.name, address: branch.address ?? '' } : EMPTY_VALUES);
    setIsModalOpen(true);
  }

  async function handleSubmit(values: BranchValues) {
    const result = await saveBranch(editingBranch?.uuid ?? null, values);
    if (!result.ok) {
      form.setError('name', { message: result.error.message });
      return;
    }
    setIsModalOpen(false);
  }

  return (
    <PageLayout
      title="Sedes"
      description="Locales del negocio. Cada uno tiene su stock, sus ventas y sus alertas"
      actions={<Button onClick={() => openModal(null)}>Nueva sede</Button>}
    >
      <Modal
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingBranch ? 'Editar sede' : 'Nueva sede'}
      >
        <Form form={form} onSubmit={handleSubmit} className="flex flex-col gap-4">
          <TextField name="name" label="Nombre" />
          <TextField name="address" label="Dirección (opcional)" />
          {!editingBranch && (
            <Text variant="body" className="text-text-2">
              Empieza sin stock, con el mismo catálogo de productos. Quedarás asignado a ella.
            </Text>
          )}
          <Button type="submit" disabled={!form.formState.isValid} isLoading={isSaving}>
            {editingBranch ? 'Guardar cambios' : 'Crear sede'}
          </Button>
        </Form>
      </Modal>

      {error ? (
        <div className="flex flex-col items-start gap-3 rounded-md border border-danger/40 bg-danger/10 p-4">
          <Text variant="body">No se pudo cargar la lista. Esta página necesita internet.</Text>
          <Button size="sm" onClick={() => void reload()}>
            Reintentar
          </Button>
        </div>
      ) : isLoading && branches.length === 0 ? (
        <Skeleton lines={3} className="h-10 w-full" />
      ) : (
        <Table<Branch>
          columns={[
            { key: 'name', header: 'Sede', render: (branch) => <span className="font-medium">{branch.name}</span> },
            { key: 'address', header: 'Dirección', render: (branch) => branch.address ?? '—' },
            { key: 'workerCount', header: 'Trabajadores', align: 'right' },
            {
              key: 'actions',
              header: '',
              align: 'right',
              render: (branch) => (
                <IconButton
                  icon={<PencilIcon />}
                  label={`Editar ${branch.name}`}
                  variant="outline"
                  onClick={() => openModal(branch)}
                />
              ),
            },
          ]}
          rows={branches}
          getRowKey={(branch) => branch.uuid}
          emptyMessage="No hay sedes."
        />
      )}
    </PageLayout>
  );
}
