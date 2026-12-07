import type { UseFormReturn } from 'react-hook-form';
import type { ProductFormValues } from '@/features/products/domain';
import type { ProductWithStock } from '@/features/products/hooks';
import { toDraftRow, useProductPackagings } from '@/features/products/hooks';
import type {
  BrandOption,
  CategoryOption,
  PackagingTypeOption,
  PackagingUpsertRow,
  SaleAdvisoryOption,
} from '@/features/products/repository';
import { Drawer } from '@/shared/components/Drawer';
import { Skeleton } from '@/shared/components/Skeleton';
import { ProductForm } from './ProductForm';

interface ProductPanelProps {
  product: ProductWithStock | null;
  open: boolean;
  onClose: () => void;
  form: UseFormReturn<ProductFormValues>;
  categoryOptions: CategoryOption[];
  packagingTypeOptions: PackagingTypeOption[];
  saleAdvisoryOptions: SaleAdvisoryOption[];
  brandOptions: BrandOption[];
  onSubmit: (
    values: ProductFormValues,
    packagings: PackagingUpsertRow[],
    removedIds: string[],
  ) => void;
  isLoading: boolean;
}

// Entry point for BOTH "Nuevo producto" and "Editar", in one wide Drawer.
// This component only decides WHAT to show (nothing selected yet / existing
// presentations still loading / ready to edit); all the reading happens in
// useProductPackagings, a plain useQuery-backed hook with no local state.
// Keeping the gate and the stateful form apart is what lets the form seed its
// draft rows once, from a lazy useState, instead of syncing them in an effect.
export function ProductPanel({
  product,
  open,
  onClose,
  form,
  categoryOptions,
  packagingTypeOptions,
  saleAdvisoryOptions,
  brandOptions,
  onSubmit,
  isLoading,
}: ProductPanelProps) {
  const isEditing = product !== null;
  const title = isEditing ? 'Editar producto' : 'Nuevo producto';
  const { rows: existingRows, isLoading: isLoadingExisting } = useProductPackagings(
    product?.uuid ?? '',
  );

  // Creating has nothing to load (initialPackagingRows is always []), so only
  // an in-progress EDIT read ever shows this skeleton.
  if (isEditing && isLoadingExisting) {
    return (
      <Drawer open={open} onClose={onClose} title={title} size="lg">
        <Skeleton lines={4} className="h-10 w-full" />
      </Drawer>
    );
  }

  return (
    <ProductForm
      // Remounts (discarding any local edit) whenever a different product is
      // targeted, or when switching from editing to creating — see
      // usePackagingDraftEditor's lazy-initializer comment. The Drawer itself
      // also renders nothing while closed, so a fresh mount happens on every
      // open regardless.
      key={product?.uuid ?? 'create'}
      open={open}
      onClose={onClose}
      title={title}
      isEditing={isEditing}
      form={form}
      categoryOptions={categoryOptions}
      packagingTypeOptions={packagingTypeOptions}
      saleAdvisoryOptions={saleAdvisoryOptions}
      brandOptions={brandOptions}
      initialPackagingRows={isEditing ? existingRows.map(toDraftRow) : []}
      onSubmit={onSubmit}
      isLoading={isLoading}
    />
  );
}
