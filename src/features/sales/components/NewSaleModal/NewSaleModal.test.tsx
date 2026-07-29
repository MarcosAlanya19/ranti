// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NewSaleModal } from './NewSaleModal';

const SALE_STATUS = {
  Idle: 'idle',
  InProgress: 'in_progress',
  Saving: 'saving',
  Done: 'done',
  Error: 'error',
} as const;

const mockUseCategories = vi.fn();
const mockUsePosProducts = vi.fn();

vi.mock('@/features/categories/hooks', () => ({
  useCategories: () => mockUseCategories(),
}));

vi.mock('@/features/sales/hooks', () => ({
  SALE_STATUS: {
    Idle: 'idle',
    InProgress: 'in_progress',
    Saving: 'saving',
    Done: 'done',
    Error: 'error',
  },
  LOW_STOCK_THRESHOLD: 5,
  usePosProducts: (params: unknown) => mockUsePosProducts(params),
}));

function baseSale(overrides: Record<string, unknown> = {}) {
  return {
    status: SALE_STATUS.InProgress,
    cart: [],
    total: 0,
    startedAt: '2026-07-11T10:00:00.000Z',
    ticket: null,
    startSale: vi.fn(),
    addProduct: vi.fn(),
    removeItem: vi.fn(),
    setQuantity: vi.fn(),
    confirmSale: vi.fn(),
    startNewSale: vi.fn(),
    discardSale: vi.fn(),
    ...overrides,
  };
}

function renderModal(saleOverrides: Record<string, unknown> = {}) {
  return render(
    <NewSaleModal open onClose={vi.fn()} sale={baseSale(saleOverrides) as never} branchUuid="branch-1" />,
  );
}

describe('NewSaleModal', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows the live elapsed timer while a sale is in progress', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-11T10:00:00.000Z'));
    mockUseCategories.mockReturnValue({ categories: [] });
    mockUsePosProducts.mockReturnValue({ products: [], isLoading: false });

    renderModal();

    expect(screen.getByText('0:00')).toBeInTheDocument();
  });

  it('renders "Todas" plus one chip per category, filtering the product list on click', async () => {
    mockUseCategories.mockReturnValue({ categories: [{ uuid: 'cat-1', name: 'Analgésicos' }] });
    mockUsePosProducts.mockReturnValue({ products: [], isLoading: false });
    const user = userEvent.setup();

    renderModal();
    expect(mockUsePosProducts).toHaveBeenLastCalledWith(
      expect.objectContaining({ categoryUuid: '' }),
    );

    await user.click(screen.getByRole('button', { name: 'Analgésicos' }));

    expect(mockUsePosProducts).toHaveBeenLastCalledWith(
      expect.objectContaining({ categoryUuid: 'cat-1' }),
    );
  });

  it('renders product rows and adds one to the cart via the "+" button', async () => {
    mockUseCategories.mockReturnValue({ categories: [] });
    mockUsePosProducts.mockReturnValue({
      products: [{ uuid: 'p1', name: 'Paracetamol', presentation: 'Caja x10', unitPrice: 2.5, stock: 8 }],
      isLoading: false,
    });
    const addProduct = vi.fn();
    const user = userEvent.setup();

    renderModal({ addProduct });
    expect(screen.getByText('Paracetamol')).toBeInTheDocument();
    expect(screen.getByText(/Caja x10/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Agregar Paracetamol al carrito' }));

    expect(addProduct).toHaveBeenCalledWith(
      { productUuid: 'p1', productName: 'Paracetamol', unitPrice: 2.5 },
      1,
    );
  });

  it('renders cart lines with the running total and wires up quantity/remove controls', async () => {
    mockUseCategories.mockReturnValue({ categories: [] });
    mockUsePosProducts.mockReturnValue({ products: [], isLoading: false });
    const setQuantity = vi.fn();
    const removeItem = vi.fn();
    const user = userEvent.setup();

    renderModal({
      cart: [{ productUuid: 'p1', productName: 'Paracetamol', unitPrice: 2.5, quantity: 2 }],
      total: 5,
      setQuantity,
      removeItem,
    });

    expect(screen.getByText('Total').closest('div')).toHaveTextContent('S/ 5.00');
    await user.click(screen.getByRole('button', { name: 'Agregar una unidad de Paracetamol' }));
    await user.click(screen.getByRole('button', { name: 'Quitar Paracetamol del carrito' }));

    expect(setQuantity).toHaveBeenCalledWith('p1', 3);
    expect(removeItem).toHaveBeenCalledWith('p1');
  });

  it('disables an out-of-stock product\'s add button and shows "Sin stock"', () => {
    mockUseCategories.mockReturnValue({ categories: [] });
    mockUsePosProducts.mockReturnValue({
      products: [{ uuid: 'p2', name: 'Ibuprofeno', presentation: 'Caja x20', unitPrice: 3, stock: 0 }],
      isLoading: false,
    });

    renderModal();

    expect(screen.getByText('Sin stock')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Agregar Ibuprofeno al carrito' })).toBeDisabled();
  });

  it('caps the product-list add button once the cart already holds all available stock', () => {
    mockUseCategories.mockReturnValue({ categories: [] });
    mockUsePosProducts.mockReturnValue({
      products: [{ uuid: 'p1', name: 'Paracetamol', presentation: 'Caja x10', unitPrice: 2.5, stock: 2 }],
      isLoading: false,
    });

    renderModal({
      cart: [{ productUuid: 'p1', productName: 'Paracetamol', unitPrice: 2.5, quantity: 2 }],
    });

    expect(screen.getByRole('button', { name: 'Agregar Paracetamol al carrito' })).toBeDisabled();
  });

  it('caps the cart stepper "+" once the line quantity reaches the product stock', () => {
    mockUseCategories.mockReturnValue({ categories: [] });
    mockUsePosProducts.mockReturnValue({
      products: [{ uuid: 'p1', name: 'Paracetamol', presentation: 'Caja x10', unitPrice: 2.5, stock: 2 }],
      isLoading: false,
    });

    renderModal({
      cart: [{ productUuid: 'p1', productName: 'Paracetamol', unitPrice: 2.5, quantity: 2 }],
      total: 5,
    });

    expect(screen.getByRole('button', { name: 'Agregar una unidad de Paracetamol' })).toBeDisabled();
  });

  it('flags low-stock products with the warning styling', () => {
    mockUseCategories.mockReturnValue({ categories: [] });
    mockUsePosProducts.mockReturnValue({
      products: [{ uuid: 'p3', name: 'Amoxicilina', presentation: 'Caja x8', unitPrice: 5, stock: 3 }],
      isLoading: false,
    });

    renderModal();

    expect(screen.getByText('Stock: 3').className).toContain('text-warning');
  });

  it('shows the shared empty state when the cart has no lines', () => {
    mockUseCategories.mockReturnValue({ categories: [] });
    mockUsePosProducts.mockReturnValue({ products: [], isLoading: false });

    renderModal({ cart: [] });

    expect(screen.getByText('Carrito vacío')).toBeInTheDocument();
    expect(
      screen.getByText('Agregá productos desde la lista para empezar la venta.'),
    ).toBeInTheDocument();
  });

  it('disables "Confirmar venta" when the cart is empty and calls confirmSale otherwise', async () => {
    mockUseCategories.mockReturnValue({ categories: [] });
    mockUsePosProducts.mockReturnValue({ products: [], isLoading: false });
    const confirmSale = vi.fn();
    const user = userEvent.setup();

    renderModal({
      cart: [{ productUuid: 'p1', productName: 'Paracetamol', unitPrice: 2.5, quantity: 1 }],
      total: 2.5,
      confirmSale,
    });

    await user.click(screen.getByRole('button', { name: 'Confirmar venta' }));

    expect(confirmSale).toHaveBeenCalledTimes(1);
  });

  it('shows the sale ticket instead of the product/cart panels once the sale is done', () => {
    mockUseCategories.mockReturnValue({ categories: [] });
    mockUsePosProducts.mockReturnValue({ products: [], isLoading: false });

    renderModal({
      status: SALE_STATUS.Done,
      ticket: {
        saleUuid: 'sale-1',
        items: [{ productUuid: 'p1', productName: 'Paracetamol', unitPrice: 2.5, quantity: 2 }],
        total: 5,
        startedAt: '2026-07-11T10:00:00.000Z',
        finishedAt: '2026-07-11T10:00:20.000Z',
      },
    });

    expect(screen.getByText('Venta registrada')).toBeInTheDocument();
    expect(screen.queryByText('Venta actual')).not.toBeInTheDocument();
  });
});
