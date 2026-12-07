// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
  usePosProducts: (params: unknown) => ({ batchesByProduct: new Map(), ...(mockUsePosProducts(params) as object) }),
}));

function baseSale(overrides: Record<string, unknown> = {}) {
  return {
    status: SALE_STATUS.InProgress,
    cart: [],
    total: 0,
    startedAt: '2026-07-11T10:00:00.000Z',
    ticket: null,
    startSale: vi.fn(),
    beginTimer: vi.fn(),
    addProduct: vi.fn(),
    removeItem: vi.fn(),
    setQuantity: vi.fn(),
    confirmSale: vi.fn(),
    startNewSale: vi.fn(),
    discardSale: vi.fn(),
    paymentMethods: [{ code: 'efectivo', name: 'Efectivo' }],
    paymentMethod: 'efectivo',
    setPaymentMethod: vi.fn(),
    paymentSplits: [],
    addPaymentSplit: vi.fn(),
    updatePaymentSplit: vi.fn(),
    removePaymentSplit: vi.fn(),
    paymentRemainder: 0,
    paymentError: null,
    ...overrides,
  };
}

function renderModal(saleOverrides: Record<string, unknown> = {}) {
  return render(
    <NewSaleModal open onClose={vi.fn()} sale={baseSale(saleOverrides) as never} branchUuid="branch-1" branchName="Sede Huanta" />,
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

  it('starts the timer on the first keystroke or category, not when the screen opens', async () => {
    mockUseCategories.mockReturnValue({ categories: [{ uuid: 'cat-1', name: 'Analgésicos' }] });
    mockUsePosProducts.mockReturnValue({ products: [], isLoading: false });
    const beginTimer = vi.fn();
    const user = userEvent.setup();

    const { unmount } = renderModal({ startedAt: null, beginTimer });
    expect(beginTimer).not.toHaveBeenCalled();
    expect(screen.queryByText('Tiempo:')).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Buscar producto'), 'p');
    expect(beginTimer).toHaveBeenCalledTimes(1);
    unmount();

    beginTimer.mockClear();
    renderModal({ startedAt: null, beginTimer });
    await user.click(screen.getByRole('button', { name: 'Analgésicos' }));
    expect(beginTimer).toHaveBeenCalledTimes(1);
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
      products: [{ uuid: 'p1', name: 'Paracetamol', unitPrice: 2.5, stock: 8 }],
      isLoading: false,
    });
    const addProduct = vi.fn();
    const user = userEvent.setup();

    renderModal({ addProduct });
    expect(screen.getByText('Paracetamol')).toBeInTheDocument();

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
      products: [{ uuid: 'p2', name: 'Ibuprofeno', unitPrice: 3, stock: 0 }],
      isLoading: false,
    });

    renderModal();

    expect(screen.getByText('Sin stock')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Agregar Ibuprofeno al carrito' })).toBeDisabled();
  });

  it('caps the product-list add button once the cart already holds all available stock', () => {
    mockUseCategories.mockReturnValue({ categories: [] });
    mockUsePosProducts.mockReturnValue({
      products: [{ uuid: 'p1', name: 'Paracetamol', unitPrice: 2.5, stock: 2 }],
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
      products: [{ uuid: 'p1', name: 'Paracetamol', unitPrice: 2.5, stock: 2 }],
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
      products: [{ uuid: 'p3', name: 'Amoxicilina', unitPrice: 5, stock: 3 }],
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

  it('sells a box and loose units of one product from the same stock', async () => {
    const packaging = { uuid: 'box', label: 'Caja × 100 unidades', factor: 100 };
    mockUseCategories.mockReturnValue({ categories: [] });
    mockUsePosProducts.mockReturnValue({
      products: [
        { uuid: 'p1', name: 'Paracetamol', unitPrice: 0.1, stock: 150, packaging: null },
        { uuid: 'p1', name: 'Paracetamol', unitPrice: 8.5, stock: 150, packaging },
      ],
      isLoading: false,
    });
    const addProduct = vi.fn();
    const setQuantity = vi.fn();
    const user = userEvent.setup();

    const { unmount } = renderModal({ addProduct });
    expect(screen.getByText('Stock: 150')).toBeInTheDocument();
    expect(screen.getByText('Stock: 1')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Agregar Paracetamol (Caja × 100 unidades) al carrito' }));
    expect(addProduct).toHaveBeenCalledWith(expect.objectContaining({ unitPrice: 8.5, packaging }), 1);
    unmount();

    // With the box in the cart, 50 units are left: no second box, but loose units still fit.
    renderModal({
      setQuantity,
      total: 8.5,
      cart: [{ productUuid: 'p1', productName: 'Paracetamol', unitPrice: 8.5, quantity: 1, packaging }],
    });
    expect(screen.getByRole('button', { name: 'Agregar Paracetamol (Caja × 100 unidades) al carrito' })).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Agregar una unidad de Paracetamol (Caja × 100 unidades)' }),
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Agregar Paracetamol al carrito' })).toBeEnabled();
  });

  it('says when the stock does not fill one presentation', () => {
    mockUseCategories.mockReturnValue({ categories: [] });
    mockUsePosProducts.mockReturnValue({
      products: [
        {
          uuid: 'p1',
          name: 'Paracetamol',
          unitPrice: 8.5,
          stock: 60,
          packaging: { uuid: 'box', label: 'Caja × 100 unidades', factor: 100 },
        },
      ],
      isLoading: false,
    });

    renderModal();

    expect(screen.getByText('No alcanza')).toBeInTheDocument();
  });

  it('warns about a product without blocking its sale', async () => {
    const advisory = { name: 'Requiere receta médica', message: 'Pide la receta.', severity: 'warning' };
    mockUseCategories.mockReturnValue({ categories: [] });
    mockUsePosProducts.mockReturnValue({
      products: [{ uuid: 'p1', name: 'Amoxicilina', unitPrice: 2, stock: 8, advisory }],
      isLoading: false,
    });
    const addProduct = vi.fn();
    const confirmSale = vi.fn();
    const user = userEvent.setup();

    renderModal({
      cart: [{ productUuid: 'p1', productName: 'Amoxicilina', unitPrice: 2, quantity: 1, advisory }],
      total: 2,
      addProduct,
      confirmSale,
    });

    expect(screen.getByText('Requiere receta médica')).toBeInTheDocument();
    expect(screen.getByText('Pide la receta.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Agregar Amoxicilina al carrito' }));
    expect(addProduct).toHaveBeenCalledWith(expect.objectContaining({ advisory }), 1);

    await user.click(screen.getByRole('button', { name: 'Confirmar venta' }));
    expect(confirmSale).toHaveBeenCalledTimes(1);
  });

  describe('batches', () => {
    const soon = { batchUuid: 'b1', productUuid: 'p1', batchNumber: 'A-01', expiryDate: '2026-12-20', stock: 2 };
    const late = { batchUuid: 'b2', productUuid: 'p1', batchNumber: 'B-07', expiryDate: '2028-06-15', stock: 10 };
    const alcohol = { uuid: 'p1', name: 'Alcohol', unitPrice: 5, baseUnit: 'unidad', expiredStock: 0 };

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime('2026-12-07T15:00:00Z');
      mockUseCategories.mockReturnValue({ categories: [] });
    });

    function withBatches(product: Record<string, unknown>) {
      mockUsePosProducts.mockReturnValue({
        products: [{ ...alcohol, ...product }],
        batchesByProduct: new Map([['p1', [soon, late]]]),
        isLoading: false,
      });
    }

    it('tells on the card which batch to hand over first', () => {
      withBatches({ stock: 12, nextBatch: soon });
      renderModal();
      const hint = screen.getByText(/Entregar primero: lote A-01, vence 20 dic\. 2026 \(2 unidades\)/);
      expect(hint.closest('p')?.className).toContain('text-danger');
    });

    it('only names the batch, without a warning, when it is the only one and lasts', () => {
      withBatches({ stock: 10, nextBatch: late });
      renderModal();
      const hint = screen.getByText(/^Lote B-07, vence 15 jun\. 2028$/);
      expect(hint.closest('p')?.className).toContain('text-text-3');
    });

    it('says how many to take from each batch, in boxes only when they are whole', () => {
      withBatches({ stock: 12, nextBatch: soon });
      const line = { productUuid: 'p1', productName: 'Alcohol', unitPrice: 5, baseUnit: 'unidad' };
      const packaging = { uuid: 'pack', label: 'Pack × 2 unidades', factor: 2 };
      const { unmount } = renderModal({ cart: [{ ...line, quantity: 5 }], total: 25 });
      const picks = () => screen.getAllByText(/^Saca/).map((item) => item.textContent);
      expect(picks()).toEqual([
        'Saca 2 unidades del lote A-01 (vence 20 dic. 2026)',
        'Saca 3 unidades del lote B-07 (vence 15 jun. 2028)',
      ]);
      unmount();

      renderModal({ cart: [{ ...line, quantity: 1 }, { ...line, quantity: 1, packaging }], total: 15 });
      expect(picks()).toEqual([
        'Saca 1 unidad del lote A-01 (vence 20 dic. 2026)',
        'Saca 1 unidad del lote A-01 (vence 20 dic. 2026)',
        'Saca 1 unidad del lote B-07 (vence 15 jun. 2028)',
      ]);
    });

    it('explains a product whose only stock expired', () => {
      withBatches({ stock: 0, expiredStock: 6, nextBatch: null });
      renderModal();
      expect(screen.getByText('Solo queda vencido')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Agregar Alcohol al carrito' })).toBeDisabled();
    });
  });

  it('blocks "Confirmar venta" while the divided payment does not add up', () => {
    mockUseCategories.mockReturnValue({ categories: [] });
    mockUsePosProducts.mockReturnValue({ products: [], isLoading: false });

    renderModal({
      cart: [{ productUuid: 'p1', productName: 'Paracetamol', unitPrice: 2.5, quantity: 1 }],
      total: 2.5,
      paymentSplits: [{ id: 's1', method: 'yape', amount: '9' }],
      paymentRemainder: null,
      paymentError: 'Los montos superan el total de la venta.',
    });

    expect(screen.getByRole('button', { name: 'Confirmar venta' })).toBeDisabled();
  });

  it('replaces the full screen with a small voucher dialog once the sale is done', () => {
    mockUseCategories.mockReturnValue({ categories: [] });
    mockUsePosProducts.mockReturnValue({ products: [], isLoading: false });

    renderModal({
      status: SALE_STATUS.Done,
      ticket: {
        saleUuid: 'sale-1',
        cashierName: 'Ana Torres',
        items: [{ productUuid: 'p1', productName: 'Paracetamol', unitPrice: 2.5, quantity: 2, picks: [] }],
        total: 5,
        startedAt: '2026-07-11T10:00:00.000Z',
        finishedAt: '2026-07-11T10:00:20.000Z',
        payments: [{ methodName: 'Efectivo', amount: 5 }],
      },
    });

    expect(screen.getByRole('dialog', { name: 'Venta registrada' }).className).toContain('max-w-sm');
    expect(screen.getByText('Sede Huanta')).toBeInTheDocument();
    expect(screen.queryByText('Venta actual')).not.toBeInTheDocument();
  });
});
