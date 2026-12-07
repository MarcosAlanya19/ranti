import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { BanIcon, BoxIcon, CheckIcon, CopyIcon, LayersIcon, MapPinIcon, PencilIcon } from '@/app/icons';
import { PRODUCT_STATUS, productSchema } from '@/features/products/domain';
import type { ProductFormValues } from '@/features/products/domain';
import {
  useBrandOptions,
  useCategoryOptions,
  usePackagingTypeOptions,
  useProducts,
  useSaleAdvisoryOptions,
} from '@/features/products/hooks';
import type { ProductWithStock } from '@/features/products/hooks';
import type { PackagingUpsertRow } from '@/features/products/repository';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { EmptyState } from '@/shared/components/EmptyState';
import { PageLayout } from '@/shared/components/PageLayout';
import { Pagination } from '@/shared/components/Pagination';
import { SearchField } from '@/shared/components/SearchField';
import { Select } from '@/shared/components/Select';
import { Skeleton } from '@/shared/components/Skeleton';
import { Table } from '@/shared/components/Table';
import { Button, IconButton } from '@/shared/components/ui';
import { isLowStock, PRODUCT_TYPES } from '@/shared/constants';
import { formatPEN } from '@/shared/money';
import { BASE_UNITS, formatQuantity, quantityUnitLabel } from '@/shared/units';
import { BranchPricesPanel } from '../BranchPrices';
import { ProductPanel } from '../ProductForm';

const EMPTY_VALUES: ProductFormValues = {
  code: '',
  name: '',
  description: '',
  unitPrice: 0,
  categoryUuid: '',
  status: PRODUCT_STATUS.Active,
  baseUnit: BASE_UNITS.Unidad,
  productType: PRODUCT_TYPES.Good,
  saleAdvisory: '',
  brandUuid: '',
  minStock: '',
};

// Component-layer mapping (domain stays label/color-free, see DESIGN_NOTES.md).
const STATUS_BADGE_CLASSES: Record<string, string> = {
  [PRODUCT_STATUS.Active]: 'bg-success/10 text-success-strong',
  [PRODUCT_STATUS.Inactive]: 'bg-surface-2 text-text-2',
};

const STATUS_LABEL: Record<string, string> = {
  [PRODUCT_STATUS.Active]: 'Activo',
  [PRODUCT_STATUS.Inactive]: 'Inactivo',
};

function totalLabel(totalCount: number): string {
  return `${totalCount} producto${totalCount === 1 ? '' : 's'}`;
}

// Same three tiers the POS product list uses, so a quantity that reads as
// "running low" behind the counter reads the same way in the catalog.
function stockClassName({ stock, minStock, branchMinStock, isHandled }: ProductWithStock): string {
  if (!isHandled) return '';
  if (stock <= 0) return 'font-medium text-danger';
  if (isLowStock(stock, branchMinStock ?? minStock)) return 'font-medium text-warning-strong';
  return '';
}

// Shrink-to-content: without this the four trailing columns split the table's
// slack evenly and the numbers drift far from the row they describe.
const TIGHT_COLUMN = 'w-px whitespace-nowrap';

export function ProductsPage() {
  const {
    products,
    isLoading,
    search,
    setSearch,
    categoryUuid,
    setCategoryFilter,
    lowStockOnly,
    setLowStockOnly,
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
  const packagingTypeOptions = usePackagingTypeOptions();
  const saleAdvisoryOptions = useSaleAdvisoryOptions();
  const brandOptions = useBrandOptions();
  const [editingProduct, setEditingProduct] = useState<ProductWithStock | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [pricingProduct, setPricingProduct] = useState<ProductWithStock | null>(null);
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
      unitPrice: product.unitPrice,
      categoryUuid: product.categoryUuid ?? '',
      status: product.status,
      baseUnit: product.baseUnit,
      productType: product.productType,
      saleAdvisory: product.saleAdvisory ?? '',
      brandUuid: product.brandUuid ?? '',
      minStock: product.minStock === null ? '' : String(product.minStock),
    });
    setIsModalOpen(true);
  }

  // Creating the 2nd and 3rd size of the same product otherwise means retyping
  // every shared field — the ergonomic cost of not having Odoo's
  // attribute-combination generator. Name and code are left empty on
  // purpose: they must stay unique and product-specific.
  function duplicateProduct(product: ProductWithStock) {
    setEditingProduct(null);
    form.reset({
      ...EMPTY_VALUES,
      description: product.description ?? '',
      unitPrice: product.unitPrice,
      categoryUuid: product.categoryUuid ?? '',
      baseUnit: product.baseUnit,
      productType: product.productType,
      saleAdvisory: product.saleAdvisory ?? '',
      brandUuid: product.brandUuid ?? '',
      minStock: product.minStock === null ? '' : String(product.minStock),
    });
    setIsModalOpen(true);
  }

  function closeModal() {
    setIsModalOpen(false);
    setEditingProduct(null);
    form.reset(EMPTY_VALUES);
  }

  async function handleSubmit(
    values: ProductFormValues,
    packagings: PackagingUpsertRow[],
    removedIds: string[],
  ) {
    const result = editingProduct
      ? await updateProduct(editingProduct.uuid, values, packagings, removedIds)
      : await createProduct(values, packagings);
    if (!result.ok) return;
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
    if (!result.ok) return;
    setDeactivatingProduct(null);
  }

  const categoryFilterOptions = [
    { value: '', label: 'Todas las categorías' },
    ...categoryOptions.map((category) => ({ value: category.uuid, label: category.name })),
  ];

  // An empty catalog and an over-filtered one are different situations: the
  // first is a first-run state that should teach, the second must keep the
  // table frame so the active filters above stay the obvious explanation.
  const hasActiveFilters = search !== '' || categoryUuid !== '' || lowStockOnly;
  const showFirstRunEmptyState = !isLoading && products.length === 0 && !hasActiveFilters;

  return (
    <PageLayout
      title="Productos"
      description="Catálogo y precios de venta"
      actions={<Button onClick={openCreateModal}>Nuevo producto</Button>}
      footer={
        <Pagination page={page} pageCount={pageCount} onPageChange={setPage} totalLabel={totalLabel(totalCount)} />
      }
    >
      <ProductPanel
        product={editingProduct}
        open={isModalOpen}
        onClose={closeModal}
        form={form}
        categoryOptions={categoryOptions}
        packagingTypeOptions={packagingTypeOptions}
        saleAdvisoryOptions={saleAdvisoryOptions}
        brandOptions={brandOptions}
        onSubmit={handleSubmit}
        isLoading={isCreating || isUpdating}
      />

      {pricingProduct && (
        <BranchPricesPanel
          key={pricingProduct.uuid}
          product={pricingProduct}
          onClose={() => setPricingProduct(null)}
        />
      )}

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
        <Button
          variant={lowStockOnly ? 'primary' : 'secondary'}
          aria-pressed={lowStockOnly}
          onClick={() => setLowStockOnly(!lowStockOnly)}
        >
          Stock bajo
        </Button>
      </div>

      {isLoading ? (
        <Skeleton lines={4} className="h-10 w-full" />
      ) : showFirstRunEmptyState ? (
        <EmptyState
          icon={<BoxIcon size={22} />}
          title="Todavía no hay productos"
          description="Usa «Nuevo producto» para registrar el primero y poder venderlo en el punto de venta."
        />
      ) : (
        <Table<ProductWithStock>
          columns={[
            {
              key: 'name',
              header: 'Producto',
              render: (product) => (
                <div className="flex flex-col">
                  <span className="font-medium">{product.name}</span>
                  <span className="text-xs text-text-3">
                    {product.brandName ? `${product.code} · ${product.brandName}` : product.code}
                  </span>
                  {product.saleAdvisoryName && (
                    <span className="text-xs text-warning-strong">{product.saleAdvisoryName}</span>
                  )}
                </div>
              ),
            },
            {
              key: 'categoryName',
              header: 'Categoría',
              headerClassName: TIGHT_COLUMN,
              cellClassName: 'whitespace-nowrap',
              render: (product) => product.categoryName ?? '—',
            },
            {
              key: 'unitPrice',
              header: 'Precio',
              align: 'right',
              headerClassName: TIGHT_COLUMN,
              // The price this branch charges; the general one only when it differs.
              render: (product) =>
                product.branchUnitPrice === null ? (
                  formatPEN(product.unitPrice)
                ) : (
                  <div className="flex flex-col">
                    <span>{formatPEN(product.branchUnitPrice)}</span>
                    <span className="text-xs text-text-3">General {formatPEN(product.unitPrice)}</span>
                  </div>
                ),
            },
            {
              key: 'stock',
              header: 'Stock',
              align: 'right',
              headerClassName: TIGHT_COLUMN,
              cellClassName: stockClassName,
              // Quantity carries the signal; the unit is context, so it recedes
              // instead of competing on every row.
              // The separator is a real space, not a margin: an accessible name
              // built from adjacent text nodes would otherwise read "42unidades".
              render: (product) =>
                product.isHandled ? (
                  <>
                    {product.stock}{' '}
                    <span className="text-xs font-normal text-text-3">
                      {quantityUnitLabel(product.stock, product.baseUnit)}
                    </span>
                    {product.expiredStock > 0 && (
                      <span className="block text-xs font-normal text-danger">
                        + {formatQuantity(product.expiredStock, product.baseUnit)} por retirar (vencido)
                      </span>
                    )}
                  </>
                ) : (
                  <span className="text-xs text-text-3">No se maneja en esta sede</span>
                ),
            },
            {
              key: 'status',
              header: 'Estado',
              headerClassName: TIGHT_COLUMN,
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
              headerClassName: TIGHT_COLUMN,
              render: (product) => {
                // Opposite actions need opposite glyphs: a single ban icon for
                // both read as "blocked" even on the row that would re-enable
                // the product.
                const isActive = product.status === PRODUCT_STATUS.Active;
                return (
                  <div className="flex justify-end gap-2">
                    <IconButton
                      icon={<PencilIcon />}
                      label={`Editar ${product.name}`}
                      variant="outline"
                      onClick={() => startEdit(product)}
                    />
                    <IconButton
                      icon={<LayersIcon />}
                      label={`Presentaciones de ${product.name}`}
                      variant="outline"
                      onClick={() => startEdit(product)}
                    />
                    <IconButton
                      icon={<MapPinIcon size={16} />}
                      label={`Precios por sede de ${product.name}`}
                      variant="outline"
                      onClick={() => setPricingProduct(product)}
                    />
                    <IconButton
                      icon={<CopyIcon />}
                      label={`Duplicar ${product.name}`}
                      variant="outline"
                      onClick={() => duplicateProduct(product)}
                    />
                    <IconButton
                      icon={isActive ? <BanIcon /> : <CheckIcon />}
                      label={`${isActive ? 'Desactivar' : 'Activar'} ${product.name}`}
                      variant="outline"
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
          rowClassName={(product) => (product.status === PRODUCT_STATUS.Active ? '' : 'text-text-2')}
          emptyMessage={
            lowStockOnly
              ? 'Ningún producto con stock bajo.'
              : 'Ningún producto coincide con la búsqueda o la categoría.'
          }
        />
      )}
    </PageLayout>
  );
}
