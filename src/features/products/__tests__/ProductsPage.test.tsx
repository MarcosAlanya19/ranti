// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProductsPage } from '../components/ProductsPage';

const mockUseProducts = vi.fn();
const mockUseCategoryOptions = vi.fn();

// ProductPanel's read hook (useProductPackagings) needs a stub since this
// file never provides a real PowerSync context; ProductForm's own
// usePackagingDraftEditor is likewise stubbed inert (row-editing behavior is
// covered by ProductForm.test.tsx, unmocked) since this file only cares about
// page-level wiring: which dialog opens, what each row action does.
vi.mock('@/features/products/hooks', () => ({
  useProducts: () => mockUseProducts(),
  useCategoryOptions: () => mockUseCategoryOptions(),
  usePackagingTypeOptions: () => [],
  useBrandOptions: () => [{ uuid: 'b1', name: 'Bayer' }],
  useSaleAdvisoryOptions: () => [{ code: 'receta_medica', label: 'Requiere receta médica' }],
  useProductPackagings: () => ({ rows: [], isLoading: false }),
  toDraftRow: (row: { uuid: string; packagingType: string; conversionFactor: number }) => ({
    id: row.uuid,
    isNew: false,
    removed: false,
    packagingType: row.packagingType,
    factorInput: row.conversionFactor,
    composedFrom: 'direct',
    forPurchase: true,
    forSale: true,
    unitPrice: null,
  }),
  usePackagingDraftEditor: () => ({
    rows: [],
    errors: {},
    hasBlockingErrors: false,
    addRow: vi.fn(),
    removeRow: vi.fn(),
    updateRow: vi.fn(),
    handleFactorChange: vi.fn(),
    handlePriceChange: vi.fn(),
    resolvedFactor: () => null,
    displayPrice: () => null,
    toUpsertRows: () => [],
    removedIds: [],
  }),
}));

const PRODUCT = {
  uuid: 'p1',
  code: 'C1',
  name: 'Paracetamol',
  description: null,
  unitPrice: 12.5,
  categoryUuid: 'cat1',
  categoryName: 'Analgésicos',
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
  stock: 42,
};

function baseHook(overrides: Record<string, unknown> = {}) {
  return {
    products: [],
    isLoading: false,
    search: '',
    setSearch: vi.fn(),
    categoryUuid: '',
    setCategoryFilter: vi.fn(),
    lowStockOnly: false,
    setLowStockOnly: vi.fn(),
    page: 1,
    setPage: vi.fn(),
    pageCount: 1,
    totalCount: 0,
    createProduct: vi.fn().mockResolvedValue({ ok: true, value: undefined }),
    updateProduct: vi.fn().mockResolvedValue({ ok: true, value: undefined }),
    setProductStatus: vi.fn().mockResolvedValue({ ok: true, value: undefined }),
    isCreating: false,
    isUpdating: false,
    isTogglingStatus: false,
    ...overrides,
  };
}

describe('ProductsPage', () => {
  beforeEach(() => {
    mockUseCategoryOptions.mockReturnValue([{ uuid: 'cat1', name: 'Analgésicos' }]);
  });

  it('shows the header description and empty message when there are no products', () => {
    mockUseProducts.mockReturnValue(baseHook());
    render(<ProductsPage />);
    expect(screen.getByText('Catálogo y precios de venta')).toBeInTheDocument();
    expect(screen.getByText('Todavía no hay productos')).toBeInTheDocument();
  });

  it('renders a row per product with its category name, price and stock', () => {
    mockUseProducts.mockReturnValue(baseHook({ products: [PRODUCT], totalCount: 1 }));
    render(<ProductsPage />);

    const table = screen.getByRole('table');
    expect(within(table).getByText('Paracetamol')).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Analgésicos' })).toBeInTheDocument();
    expect(within(table).getByText('S/ 12.50')).toBeInTheDocument();
    expect(within(table).getByRole('cell', { name: '42 unidades' })).toBeInTheDocument();
    expect(within(table).getByText('Activo')).toBeInTheDocument();
  });

  it('shows a Skeleton while loading', () => {
    mockUseProducts.mockReturnValue(baseHook({ isLoading: true }));
    render(<ProductsPage />);
    expect(screen.getByRole('status', { name: 'Cargando' })).toBeInTheDocument();
  });

  it('opens the create modal with an empty form when "Nuevo producto" is clicked', async () => {
    mockUseProducts.mockReturnValue(baseHook());
    const user = userEvent.setup();
    render(<ProductsPage />);

    await user.click(screen.getByRole('button', { name: 'Nuevo producto' }));

    expect(screen.getByRole('dialog', { name: 'Nuevo producto' })).toBeInTheDocument();
  });

  it('opens the edit modal pre-filled when a row\'s "Editar" is clicked', async () => {
    mockUseProducts.mockReturnValue(baseHook({ products: [PRODUCT], totalCount: 1 }));
    const user = userEvent.setup();
    render(<ProductsPage />);

    await user.click(screen.getByRole('button', { name: 'Editar Paracetamol' }));

    expect(screen.getByRole('dialog', { name: 'Editar producto' })).toBeInTheDocument();
    expect(screen.getByDisplayValue('Paracetamol')).toBeInTheDocument();
  });

  it('requires code and name before the create button is enabled', async () => {
    mockUseProducts.mockReturnValue(baseHook());
    const user = userEvent.setup();
    render(<ProductsPage />);

    await user.click(screen.getByRole('button', { name: 'Nuevo producto' }));
    await user.click(screen.getByLabelText('Código'));
    await user.tab();

    expect(await screen.findByText('El código es obligatorio')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Crear producto' })).toBeDisabled();
  });

  it('opens a confirm dialog and calls setProductStatus when "Desactivar" is confirmed', async () => {
    const setProductStatus = vi.fn().mockResolvedValue({ ok: true, value: undefined });
    mockUseProducts.mockReturnValue(baseHook({ products: [PRODUCT], setProductStatus }));
    const user = userEvent.setup();
    render(<ProductsPage />);

    await user.click(screen.getByRole('button', { name: 'Desactivar Paracetamol' }));
    expect(screen.getByText(/¿Desactivar «Paracetamol»\?/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Confirmar' }));

    expect(setProductStatus).toHaveBeenCalledWith('p1', 'inactive');
  });

  it('does not call setProductStatus when the deactivate confirm dialog is cancelled', async () => {
    const setProductStatus = vi.fn().mockResolvedValue({ ok: true, value: undefined });
    mockUseProducts.mockReturnValue(baseHook({ products: [PRODUCT], setProductStatus }));
    const user = userEvent.setup();
    render(<ProductsPage />);

    await user.click(screen.getByRole('button', { name: 'Desactivar Paracetamol' }));
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(setProductStatus).not.toHaveBeenCalled();
  });

  it('activates a product immediately, without a confirm dialog', async () => {
    const setProductStatus = vi.fn().mockResolvedValue({ ok: true, value: undefined });
    const inactiveProduct = { ...PRODUCT, status: 'inactive' };
    mockUseProducts.mockReturnValue(baseHook({ products: [inactiveProduct], setProductStatus }));
    const user = userEvent.setup();
    render(<ProductsPage />);

    await user.click(screen.getByRole('button', { name: 'Activar Paracetamol' }));

    expect(setProductStatus).toHaveBeenCalledWith('p1', 'active');
    expect(screen.queryByRole('dialog', { name: 'Desactivar producto' })).not.toBeInTheDocument();
  });

  it('seeds the search field with the current search term', () => {
    mockUseProducts.mockReturnValue(baseHook({ search: 'para' }));
    render(<ProductsPage />);
    expect(screen.getByDisplayValue('para')).toBeInTheDocument();
  });

  it('calls setCategoryFilter when the category select changes', async () => {
    const setCategoryFilter = vi.fn();
    mockUseProducts.mockReturnValue(baseHook({ setCategoryFilter }));
    const user = userEvent.setup();
    render(<ProductsPage />);

    await user.selectOptions(screen.getByLabelText('Filtrar por categoría'), 'cat1');

    expect(setCategoryFilter).toHaveBeenCalledWith('cat1');
  });

  it('calls setPage from the Pagination footer', async () => {
    const setPage = vi.fn();
    mockUseProducts.mockReturnValue(baseHook({ page: 2, pageCount: 3, setPage }));
    const user = userEvent.setup();
    render(<ProductsPage />);

    await user.click(screen.getByRole('button', { name: 'Siguiente' }));

    expect(setPage).toHaveBeenCalledWith(3);
  });

  it('creates a product with no presentations exactly as before — packagings arrive as an empty array', async () => {
    const createProduct = vi.fn().mockResolvedValue({ ok: true, value: undefined });
    mockUseProducts.mockReturnValue(baseHook({ createProduct }));
    const user = userEvent.setup();
    render(<ProductsPage />);

    await user.click(screen.getByRole('button', { name: 'Nuevo producto' }));
    await user.type(screen.getByLabelText('Nombre'), 'Ibuprofeno');
    await user.type(screen.getByLabelText('Código'), 'C2');
    await user.click(screen.getByRole('button', { name: 'Crear producto' }));

    expect(createProduct).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Ibuprofeno', code: 'C2' }),
      [],
    );
  });

  it('opens the SAME product panel from the row\'s "Presentaciones" shortcut as "Editar" does', async () => {
    mockUseProducts.mockReturnValue(baseHook({ products: [PRODUCT], totalCount: 1 }));
    const user = userEvent.setup();
    render(<ProductsPage />);

    await user.click(screen.getByRole('button', { name: 'Presentaciones de Paracetamol' }));

    // One surface for both: no separate "Presentaciones de …" dialog anymore —
    // the shortcut lands on the exact same edit panel "Editar" opens.
    expect(screen.getByRole('dialog', { name: 'Editar producto' })).toBeInTheDocument();
    expect(screen.getByDisplayValue('Paracetamol')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: /Presentaciones de/ })).not.toBeInTheDocument();
  });

  it('shows the brand, judges stock by the product minimum, and keeps both when editing', async () => {
    mockUseCategoryOptions.mockReturnValue([]);
    mockUseProducts.mockReturnValue(
      baseHook({ products: [{ ...PRODUCT, brandUuid: 'b1', brandName: 'Bayer', minStock: 50 }], totalCount: 1 }),
    );
    const user = userEvent.setup();

    render(<ProductsPage />);
    expect(screen.getByText('C1 · Bayer')).toBeInTheDocument();
    // 42 in stock is plenty for the default limit of 5, and low for a minimum of 50.
    expect(screen.getByRole('cell', { name: '42 unidades' }).className).toContain('text-warning-strong');

    await user.click(screen.getByRole('button', { name: 'Editar Paracetamol' }));
    expect(screen.getByLabelText('Marca')).toHaveValue('b1');
    expect(screen.getByLabelText('Stock mínimo (opcional)')).toHaveValue('50');
  });

  it('shows the price and minimum of the current branch', () => {
    mockUseCategoryOptions.mockReturnValue([]);
    mockUseProducts.mockReturnValue(
      baseHook({ products: [{ ...PRODUCT, branchUnitPrice: 14, branchMinStock: 60 }], totalCount: 1 }),
    );
    render(<ProductsPage />);

    expect(screen.getByText('S/ 14.00')).toBeInTheDocument();
    expect(screen.getByText('General S/ 12.50')).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: '42 unidades' }).className).toContain('text-warning-strong');
  });

  it('does not report a product the branch never handled as out of stock', () => {
    mockUseCategoryOptions.mockReturnValue([]);
    mockUseProducts.mockReturnValue(
      baseHook({ products: [{ ...PRODUCT, stock: 0, isHandled: false }], totalCount: 1 }),
    );
    render(<ProductsPage />);

    const cell = screen.getByRole('cell', { name: 'No se maneja en esta sede' });
    expect(cell.className).not.toContain('text-danger');
  });

  it('filters by low stock', async () => {
    const setLowStockOnly = vi.fn();
    mockUseCategoryOptions.mockReturnValue([]);
    mockUseProducts.mockReturnValue(baseHook({ setLowStockOnly }));
    const user = userEvent.setup();

    render(<ProductsPage />);
    await user.click(screen.getByRole('button', { name: 'Stock bajo' }));

    expect(setLowStockOnly).toHaveBeenCalledWith(true);
  });

  it('shows the advisory of a product and keeps it when editing', async () => {
    mockUseCategoryOptions.mockReturnValue([]);
    mockUseProducts.mockReturnValue(
      baseHook({
        products: [{ ...PRODUCT, saleAdvisory: 'receta_medica', saleAdvisoryName: 'Requiere receta médica' }],
        totalCount: 1,
      }),
    );
    const user = userEvent.setup();

    render(<ProductsPage />);
    expect(screen.getByText('Requiere receta médica')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Editar Paracetamol' }));
    expect(screen.getByLabelText('Advertencia al vender')).toHaveValue('receta_medica');
  });
});
