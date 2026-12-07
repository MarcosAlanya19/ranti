// @vitest-environment jsdom
import { zodResolver } from '@hookform/resolvers/zod';
import { render, screen } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { describe, expect, it, vi } from 'vitest';
import { ProductPanel } from '@/features/products/components/ProductForm';
import { PRODUCT_STATUS, productSchema } from '@/features/products/domain';
import type { ProductFormValues } from '@/features/products/domain';
import type * as ProductHooks from '@/features/products/hooks';
import type { ProductWithStock } from '@/features/products/hooks';
import { PRODUCT_TYPES } from '@/shared/constants';
import { BASE_UNITS } from '@/shared/units';

const mockUseProductPackagings = vi.fn();

// Only useProductPackagings is stubbed (PowerSync's useQuery, unavailable in
// this test) — usePackagingDraftEditor is left REAL so seeding can be proven
// end to end.
vi.mock('@/features/products/hooks', async (importOriginal) => {
  const actual = await importOriginal<typeof ProductHooks>();
  return {
    ...actual,
    useProductPackagings: (productUuid: string) => mockUseProductPackagings(productUuid),
  };
});

const PRODUCT: ProductWithStock = {
  uuid: 'p1',
  code: 'C1',
  name: 'Paracetamol',
  description: null,
  unitPrice: 10,
  categoryUuid: null,
  categoryName: null,
  status: 'active',
  baseUnit: 'unidad',
  productType: 'good',
  minStock: null,
  saleAdvisory: null,
  saleAdvisoryName: null,
  brandUuid: null,
  brandName: null,
  isHandled: true,
  branchUnitPrice: null,
  branchMinStock: null,
  stock: 0,
  expiredStock: 0,
};

function Harness({ product }: { product: ProductWithStock | null }) {
  const form = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema),
    mode: 'onTouched',
    defaultValues: {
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
    },
  });
  return (
    <ProductPanel
      product={product}
      open
      onClose={vi.fn()}
      form={form}
      categoryOptions={[]}
      packagingTypeOptions={[{ code: 'caja', label: 'Caja' }]}
      saleAdvisoryOptions={[]}
      brandOptions={[]}
      onSubmit={vi.fn()}
      isLoading={false}
    />
  );
}

describe('ProductPanel', () => {
  it('shows a loading skeleton while an existing product\'s packagings are still loading', () => {
    mockUseProductPackagings.mockReturnValue({ rows: [], isLoading: true });

    render(<Harness product={PRODUCT} />);

    expect(screen.getByRole('status', { name: 'Cargando' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Nombre')).not.toBeInTheDocument();
  });

  it('never shows the loading skeleton when creating, even though the always-mounted read hook reports isLoading', () => {
    mockUseProductPackagings.mockReturnValue({ rows: [], isLoading: true });

    render(<Harness product={null} />);

    expect(screen.queryByRole('status', { name: 'Cargando' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Nombre')).toBeInTheDocument();
  });

  it("seeds the inline editor with the product's existing packagings once loading resolves", () => {
    mockUseProductPackagings.mockReturnValue({
      rows: [
        {
          uuid: 'pp1',
          packagingType: 'caja',
          conversionFactor: 100,
          label: 'Sixpack',
          forPurchase: true,
          forSale: true,
          unitPrice: null,
          sortOrder: 0,
        },
      ],
      isLoading: false,
    });

    render(<Harness product={PRODUCT} />);

    expect(screen.getAllByLabelText('Presentación')).toHaveLength(1);
    // Proves toDraftRow actually carries the persisted label into the draft
    // (not just toUpsertRows resolving it back out on submit) — the row
    // starts expanded ("más opciones") precisely because it already has one.
    expect(screen.getByLabelText('Nombre de la presentación')).toHaveValue('Sixpack');
    // The seeded row also freezes the unit/productType question — proof the
    // SAME draft state that seeded the row is what the freeze reads from.
    expect(screen.queryByText('¿Cómo cuentas este producto?')).not.toBeInTheDocument();
  });

  it('opens an empty, unfrozen panel when creating, regardless of what the read hook returns', () => {
    mockUseProductPackagings.mockReturnValue({ rows: [], isLoading: false });

    render(<Harness product={null} />);

    expect(screen.getByRole('dialog', { name: 'Nuevo producto' })).toBeInTheDocument();
    expect(screen.getByText('¿Cómo cuentas este producto?')).toBeInTheDocument();
    expect(screen.queryByLabelText('Presentación')).not.toBeInTheDocument();
  });
});
