// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProductsPage } from '../components/ProductsPage';

const mockUseProducts = vi.fn();
const mockUseCategoryOptions = vi.fn();

vi.mock('@/features/products/hooks', () => ({
  useProducts: () => mockUseProducts(),
  useCategoryOptions: () => mockUseCategoryOptions(),
}));

const PRODUCT = {
  uuid: 'p1',
  code: 'C1',
  name: 'Paracetamol',
  description: null,
  presentation: 'Caja x 100',
  unitPrice: 12.5,
  categoryUuid: 'cat1',
  categoryName: 'Analgésicos',
  status: 'active',
};

function baseHook(overrides: Record<string, unknown> = {}) {
  return {
    products: [],
    isLoading: false,
    search: '',
    setSearch: vi.fn(),
    categoryUuid: '',
    setCategoryFilter: vi.fn(),
    page: 1,
    setPage: vi.fn(),
    pageCount: 1,
    totalCount: 0,
    createProduct: vi.fn().mockResolvedValue(undefined),
    updateProduct: vi.fn().mockResolvedValue(undefined),
    setProductStatus: vi.fn().mockResolvedValue(undefined),
    deleteProduct: vi.fn().mockResolvedValue(undefined),
    isCreating: false,
    isUpdating: false,
    isTogglingStatus: false,
    isDeleting: false,
    ...overrides,
  };
}

describe('ProductsPage', () => {
  beforeEach(() => {
    mockUseCategoryOptions.mockReturnValue([{ uuid: 'cat1', name: 'Analgésicos' }]);
  });

  it('shows the Spanish empty message when there are no products', () => {
    mockUseProducts.mockReturnValue(baseHook());
    render(<ProductsPage />);
    expect(screen.getByText('Todavía no se registraron productos.')).toBeInTheDocument();
  });

  it('renders a row per product with its category name and formatted price', () => {
    mockUseProducts.mockReturnValue(baseHook({ products: [PRODUCT], totalCount: 1 }));
    render(<ProductsPage />);

    const table = screen.getByRole('table');
    expect(within(table).getByText('Paracetamol')).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Analgésicos' })).toBeInTheDocument();
    expect(within(table).getByText('S/ 12.50')).toBeInTheDocument();
    expect(within(table).getByText('Activo')).toBeInTheDocument();
  });

  it('shows a Skeleton while loading', () => {
    mockUseProducts.mockReturnValue(baseHook({ isLoading: true }));
    render(<ProductsPage />);
    expect(screen.getByRole('status', { name: 'Cargando' })).toBeInTheDocument();
  });

  it('requires code and name before the create button is enabled', async () => {
    mockUseProducts.mockReturnValue(baseHook());
    const user = userEvent.setup();
    render(<ProductsPage />);

    await user.click(screen.getByLabelText('Código'));
    await user.tab();

    expect(await screen.findByText('El código es obligatorio')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Crear producto' })).toBeDisabled();
  });

  it('toggles a product to inactive when "Desactivar" is clicked', async () => {
    const setProductStatus = vi.fn().mockResolvedValue(undefined);
    mockUseProducts.mockReturnValue(baseHook({ products: [PRODUCT], setProductStatus }));
    const user = userEvent.setup();
    render(<ProductsPage />);

    await user.click(screen.getByRole('button', { name: 'Desactivar' }));

    expect(setProductStatus).toHaveBeenCalledWith('p1', 'inactive');
  });

  it('calls deleteProduct when "Eliminar" is clicked', async () => {
    const deleteProduct = vi.fn().mockResolvedValue(undefined);
    mockUseProducts.mockReturnValue(baseHook({ products: [PRODUCT], deleteProduct }));
    const user = userEvent.setup();
    render(<ProductsPage />);

    await user.click(screen.getByRole('button', { name: 'Eliminar' }));

    expect(deleteProduct).toHaveBeenCalledWith('p1');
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
});
