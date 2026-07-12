import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { PRODUCT_STATUS, productSchema } from '@/features/products/domain';
import type { ProductFormValues } from '@/features/products/domain';
import { useCategoryOptions, useProducts } from '@/features/products/hooks';
import type { Product } from '@/features/products/repository';
import { Pagination } from '@/shared/components/Pagination';
import { SearchField } from '@/shared/components/SearchField';
import { Select } from '@/shared/components/Select';
import { Skeleton } from '@/shared/components/Skeleton';
import { Table } from '@/shared/components/Table';
import { Button, Text } from '@/shared/components/ui';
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
  [PRODUCT_STATUS.Inactive]: 'bg-slate-100 text-slate-600',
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
    deleteProduct,
    isCreating,
    isUpdating,
    isTogglingStatus,
    isDeleting,
  } = useProducts();
  const categoryOptions = useCategoryOptions();
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  const form = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema),
    mode: 'onTouched',
    defaultValues: EMPTY_VALUES,
  });

  function startEdit(product: Product) {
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
  }

  function cancelEdit() {
    setEditingProduct(null);
    form.reset(EMPTY_VALUES);
  }

  async function handleSubmit(values: ProductFormValues) {
    const result = editingProduct
      ? await updateProduct(editingProduct.uuid, values)
      : await createProduct(values);
    if (result === undefined) return;
    cancelEdit();
  }

  function toggleStatus(product: Product) {
    const nextStatus =
      product.status === PRODUCT_STATUS.Active ? PRODUCT_STATUS.Inactive : PRODUCT_STATUS.Active;
    void setProductStatus(product.uuid, nextStatus);
  }

  const categoryFilterOptions = [
    { value: '', label: 'Todas las categorías' },
    ...categoryOptions.map((category) => ({ value: category.uuid, label: category.name })),
  ];

  return (
    <div className="flex flex-1 flex-col gap-6 p-6">
      <Text as="h1" variant="heading">
        Productos
      </Text>

      <ProductForm
        form={form}
        categoryOptions={categoryOptions}
        onSubmit={handleSubmit}
        onCancel={cancelEdit}
        isEditing={editingProduct !== null}
        isLoading={isCreating || isUpdating}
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
        <Table<Product>
          columns={[
            {
              key: 'name',
              header: 'Producto',
              render: (product) => (
                <div className="flex flex-col">
                  <span>{product.name}</span>
                  <span className="text-xs text-slate-500">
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
              render: (product) => (
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" size="sm" onClick={() => startEdit(product)}>
                    Editar
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    isLoading={isTogglingStatus}
                    onClick={() => toggleStatus(product)}
                  >
                    {product.status === PRODUCT_STATUS.Active ? 'Desactivar' : 'Activar'}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    isLoading={isDeleting}
                    onClick={() => void deleteProduct(product.uuid)}
                  >
                    Eliminar
                  </Button>
                </div>
              ),
            },
          ]}
          rows={products}
          getRowKey={(product) => product.uuid}
          emptyMessage="Todavía no se registraron productos."
        />
      )}

      <Pagination page={page} pageCount={pageCount} onPageChange={setPage} totalLabel={totalLabel(totalCount)} />
    </div>
  );
}
