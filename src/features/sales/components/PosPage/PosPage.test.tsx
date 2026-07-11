// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { PosPage } from './PosPage';

function renderPage(initialEntry = '/sales') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <PosPage />
    </MemoryRouter>,
  );
}

const mockUseSale = vi.fn();

vi.mock('@/features/sales/hooks', () => ({
  SALE_STATUS: {
    Idle: 'idle',
    InProgress: 'in_progress',
    Saving: 'saving',
    Done: 'done',
    Error: 'error',
  },
  useSale: () => mockUseSale(),
}));

const SALE_STATUS = {
  Idle: 'idle',
  InProgress: 'in_progress',
  Saving: 'saving',
  Done: 'done',
  Error: 'error',
} as const;

vi.mock('@/features/sales/repository', () => ({
  searchProductsQuery: () => ({ sql: '', parameters: [] }),
  mapProductRow: (row: unknown) => row,
}));

vi.mock('@powersync/react', () => ({
  useQuery: () => ({ data: [], isLoading: false, isFetching: false, error: undefined }),
}));

function baseSale(overrides: Partial<ReturnType<typeof mockUseSale>> = {}) {
  return {
    status: SALE_STATUS.Idle,
    cart: [],
    total: 0,
    ticket: null,
    startSale: vi.fn(),
    addProduct: vi.fn(),
    removeItem: vi.fn(),
    setQuantity: vi.fn(),
    confirmSale: vi.fn(),
    startNewSale: vi.fn(),
    ...overrides,
  };
}

describe('PosPage', () => {
  it('shows "Nueva venta" before a sale has started', () => {
    mockUseSale.mockReturnValue(baseSale());

    renderPage();

    expect(screen.getByRole('button', { name: 'Nueva venta' })).toBeInTheDocument();
  });

  it('starts the timer via the click handler, not an effect', async () => {
    const startSale = vi.fn();
    mockUseSale.mockReturnValue(baseSale({ startSale }));
    const user = userEvent.setup();

    renderPage();
    await user.click(screen.getByRole('button', { name: 'Nueva venta' }));

    expect(startSale).toHaveBeenCalledTimes(1);
  });

  it('renders cart lines and the running total once a sale is in progress', () => {
    mockUseSale.mockReturnValue(
      baseSale({
        status: SALE_STATUS.InProgress,
        cart: [{ productUuid: 'p1', productName: 'Paracetamol', unitPrice: 2.5, quantity: 2 }],
        total: 5,
      }),
    );

    renderPage();

    expect(screen.getByText('Paracetamol')).toBeInTheDocument();
    expect(screen.getByText('Total: S/ 5.00')).toBeInTheDocument();
  });

  it('calls setQuantity and removeItem from the cart panel controls', async () => {
    const setQuantity = vi.fn();
    const removeItem = vi.fn();
    mockUseSale.mockReturnValue(
      baseSale({
        status: SALE_STATUS.InProgress,
        cart: [{ productUuid: 'p1', productName: 'Paracetamol', unitPrice: 2.5, quantity: 2 }],
        total: 5,
        setQuantity,
        removeItem,
      }),
    );
    const user = userEvent.setup();

    renderPage();
    await user.click(screen.getByRole('button', { name: 'Agregar una unidad de Paracetamol' }));
    await user.click(screen.getByRole('button', { name: 'Quitar' }));

    expect(setQuantity).toHaveBeenCalledWith('p1', 3);
    expect(removeItem).toHaveBeenCalledWith('p1');
  });

  it('calls confirmSale when confirming the sale', async () => {
    const confirmSale = vi.fn();
    mockUseSale.mockReturnValue(
      baseSale({
        status: SALE_STATUS.InProgress,
        cart: [{ productUuid: 'p1', productName: 'Paracetamol', unitPrice: 2.5, quantity: 2 }],
        total: 5,
        confirmSale,
      }),
    );
    const user = userEvent.setup();

    renderPage();
    await user.click(screen.getByRole('button', { name: 'Confirmar venta' }));

    expect(confirmSale).toHaveBeenCalledTimes(1);
  });

  it('renders the SaleTicket once the sale is done', () => {
    mockUseSale.mockReturnValue(
      baseSale({
        status: SALE_STATUS.Done,
        ticket: {
          saleUuid: 'sale-1',
          items: [{ productUuid: 'p1', productName: 'Paracetamol', unitPrice: 2.5, quantity: 2 }],
          total: 5,
          startedAt: '2026-07-11T10:00:00.000Z',
          finishedAt: '2026-07-11T10:00:20.000Z',
        },
      }),
    );

    renderPage();

    expect(screen.getByText('Venta registrada')).toBeInTheDocument();
  });

  it('seeds the product search field from ?q= on reload', () => {
    mockUseSale.mockReturnValue(baseSale({ status: SALE_STATUS.InProgress }));

    renderPage('/sales?q=para');

    expect(screen.getByDisplayValue('para')).toBeInTheDocument();
  });
});
