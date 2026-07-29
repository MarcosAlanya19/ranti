import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { BanIcon, PencilIcon } from '@/app/icons';
import { PRODUCT_STATUS, productSchema } from '@/features/products/domain';
import type { ProductFormValues } from '@/features/products/domain';
import { useCategoryOptions, useProducts } from '@/features/products/hooks';
import type { ProductWithStock } from '@/features/products/hooks';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { Modal } from '@/shared/components/Modal';
import { PageLayout } from '@/shared/components/PageLayout';
import { Pagination } from '@/shared/components/Pagination';
import { SearchField } from '@/shared/components/SearchField';
import { Select } from '@/shared/components/Select';
import { Skeleton } from '@/shared/components/Skeleton';
import { Table } from '@/shared/components/Table';
import { Button, IconButton } from '@/shared/components/ui';
import { formatPEN } from '@/shared/money';
import { ProductForm } from '../ProductForm';

const EMPTY_VALUES: ProductFormValues = {
  code: '',
  name: '',
  description: '',
  presentation: '',
  unitPrice: 0,
  categoryUuid: '',
  status: PRODUCT_STATUS.Active,
};

// Component-layer mapping (domain stays label/color-free, see DESIGN_NOTES.md).
const STATUS_BADGE_CLASSES: Record<string, string> = {
  [PRODUCT_STATUS.Active]: 'bg-success/10 text-success',
  [PRODUCT_STATUS.Inactive]: 'bg-surface-2 text-text-2',
};

const STATUS_LABEL: Record<string, string> = {
  [PRODUCT_STATUS.Active]: 'Activo',
  [PRODUCT_STATUS.Inactive]: 'Inactivo',
};

function totalLabel(totalCount: number): string {
  return `${totalCount} producto${totalCount === 1 ? '' : 's'}`;
}

export function ProductsPage() {
  const {
    products,
    isLoading,
    search,
    setSearch,
    categoryUuid,
    setCategoryFilter,
    page,
    setPage,
    pageCount,
    totalCount,
    createProduct,
    updateProduct,
    setProductStatus,
    isCreating,
    isUpdating,
    isTogglingStatus,
  } = useProducts();
  const categoryOptions = useCategoryOptions();
  const [editingProduct, setEditingProduct] = useState<ProductWithStock | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [deactivatingProduct, setDeactivatingProduct] = useState<ProductWithStock | null>(null);

  const form = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema),
    mode: 'onTouched',
    defaultValues: EMPTY_VALUES,
  });

  function openCreateModal() {
    setEditingProduct(null);
    form.reset(EMPTY_VALUES);
    setIsModalOpen(true);
  }

  function startEdit(product: ProductWithStock) {
    setEditingProduct(product);
    form.reset({
      code: product.code,
      name: product.name,
      description: product.description ?? '',
      presentation: product.presentation ?? '',
      unitPrice: product.unitPrice,
      categoryUuid: product.categoryUuid ?? '',
      status: product.status,
    });
    setIsModalOpen(true);
  }

  function closeModal() {
    setIsModalOpen(false);
    setEditingProduct(null);
    form.reset(EMPTY_VALUES);
  }

  async function handleSubmit(values: ProductFormValues) {
    const result = editingProduct
      ? await updateProduct(editingProduct.uuid, values)
      : await createProduct(values);
    if (result === undefined) return;
    closeModal();
  }

  // Deactivation is destructive (hides the product from the point of sale),
  // so it routes through ConfirmDialog; activation stays immediate below.
  function toggleStatus(product: ProductWithStock) {
    if (product.status === PRODUCT_STATUS.Active) {
      setDeactivatingProduct(product);
      return;
    }
    void setProductStatus(product.uuid, PRODUCT_STATUS.Active);
  }

  async function confirmDeactivate() {
    if (!deactivatingProduct) return;
    const result = await setProductStatus(deactivatingProduct.uuid, PRODUCT_STATUS.Inactive);
    if (result === undefined) return;
    setDeactivatingProduct(null);
  }

  const categoryFilterOptions = [
    { value: '', label: 'Todas las categorías' },
    ...categoryOptions.map((category) => ({ value: category.uuid, label: category.name })),
  ];

  return (
    <PageLayout
      title="Productos"
      description="Catálogo y precios de venta"
      actions={<Button onClick={openCreateModal}>Nuevo producto</Button>}
      footer={
        <Pagination page={page} pageCount={pageCount} onPageChange={setPage} totalLabel={totalLabel(totalCount)} />
      }
    >
      <Modal
        open={isModalOpen}
        onClose={closeModal}
        title={editingProduct ? 'Editar producto' : 'Nuevo producto'}
      >
        <ProductForm
          form={form}
          categoryOptions={categoryOptions}
          onSubmit={handleSubmit}
          onCancel={closeModal}
          isEditing={editingProduct !== null}
          isLoading={isCreating || isUpdating}
        />
      </Modal>

      <ConfirmDialog
        open={deactivatingProduct !== null}
        variant="danger"
        title="Desactivar producto"
        message={`¿Desactivar «${deactivatingProduct?.name ?? ''}»? No aparecerá en el punto de venta.`}
        onConfirm={() => void confirmDeactivate()}
        onClose={() => setDeactivatingProduct(null)}
        isLoading={isTogglingStatus}
      />

      <div className="flex flex-wrap gap-3">
        <div className="w-64">
          <SearchField
            value={search}
            onSearch={setSearch}
            placeholder="Buscar por nombre o código"
            ariaLabel="Buscar productos"
          />
        </div>
        <Select
          aria-label="Filtrar por categoría"
          options={categoryFilterOptions}
          value={categoryUuid}
          onChange={(event) => setCategoryFilter(event.target.value)}
        />
      </div>

      {isLoading ? (
        <Skeleton lines={4} className="h-10 w-full" />
      ) : (
        <Table<ProductWithStock>
          columns={[
            {
              key: 'name',
              header: 'Producto',
              render: (product) => (
                <div className="flex flex-col">
                  <span>{product.name}</span>
                  <span className="text-xs text-text-3">
                    {product.code}
                    {product.presentation ? ` · ${product.presentation}` : ''}
                  </span>
                </div>
              ),
            },
            {
              key: 'categoryName',
              header: 'Categoría',
              render: (product) => product.categoryName ?? '—',
            },
            {
              key: 'unitPrice',
              header: 'Precio',
              render: (product) => formatPEN(product.unitPrice),
            },
            {
              key: 'stock',
              header: 'Stock',
              align: 'right',
              render: (product) => product.stock,
            },
            {
              key: 'status',
              header: 'Estado',
              render: (product) => (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_BADGE_CLASSES[product.status]}`}
                >
                  {STATUS_LABEL[product.status]}
                </span>
              ),
            },
            {
              key: 'actions',
              header: '',
              align: 'right',
              render: (product) => {
                const toggleLabel =
                  product.status === PRODUCT_STATUS.Active
                    ? `Desactivar ${product.name}`
                    : `Activar ${product.name}`;
                return (
                  <div className="flex justify-end gap-2">
                    <IconButton
                      icon={<PencilIcon />}
                      label={`Editar ${product.name}`}
                      onClick={() => startEdit(product)}
                    />
                    <IconButton
                      icon={<BanIcon />}
                      label={toggleLabel}
                      isLoading={isTogglingStatus}
                      onClick={() => toggleStatus(product)}
                    />
                  </div>
                );
              },
            },
          ]}
          rows={products}
          getRowKey={(product) => product.uuid}
          emptyMessage="Todavía no se registraron productos."
        />
      )}
    </PageLayout>
  );
}
