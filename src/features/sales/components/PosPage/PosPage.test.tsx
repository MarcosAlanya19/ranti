// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PosPage } from './PosPage';

const mockUseAuth = vi.fn();
const mockUseSale = vi.fn();
const mockUseSalesHistory = vi.fn();
const mockUseSaleDetail = vi.fn();

vi.mock('@/features/auth/hooks', () => ({
  useAuth: () => mockUseAuth(),
  useBranchName: () => 'Sede Central',
}));

vi.mock('@/features/sales/hooks', () => ({
  useSale: () => mockUseSale(),
  useSalesHistory: () => mockUseSalesHistory(),
  useSaleDetail: (saleUuid: string | null) => mockUseSaleDetail(saleUuid),
}));

vi.mock('../NewSaleModal', () => ({
  NewSaleModal: ({ open }: { open: boolean }) => (open ? <div>Modal abierto</div> : null),
}));

function baseSale(overrides: Record<string, unknown> = {}) {
  return {
    status: 'idle',
    cart: [],
    total: 0,
    startedAt: null,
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

function baseHistory(overrides: Record<string, unknown> = {}) {
  return {
    sales: [],
    isLoading: false,
    page: 1,
    setPage: vi.fn(),
    pageCount: 1,
    totalCount: 0,
    ...overrides,
  };
}

const SAMPLE_SALE = {
  uuid: '1a2b3c4d-0000-0000-0000-000000000000',
  startedAt: '2026-07-11T10:00:00.000Z',
  finishedAt: '2026-07-11T10:00:41.000Z',
  totalAmount: 12.5,
  branchUuid: 'branch-1',
  branchName: 'Sede Central',
  cashierName: 'Ana Torres',
  itemCount: 3,
};

const SAMPLE_ITEM = {
  uuid: 'item-1',
  productName: 'Paracetamol 500mg',
  batchNumber: 'L-2026-01',
  quantity: 2,
  unitPrice: 5,
  subtotal: 10,
};

describe('PosPage', () => {
  beforeEach(() => {
    mockUseSaleDetail.mockReturnValue({ payments: [], items: [], isLoading: false });
  });

  it('shows the loading skeleton while the history query is loading', () => {
    mockUseAuth.mockReturnValue({ profile: { role: 'seller', branchUuid: 'branch-1' } });
    mockUseSale.mockReturnValue(baseSale());
    mockUseSalesHistory.mockReturnValue(baseHistory({ isLoading: true }));

    render(<PosPage />);

    expect(screen.getByRole('status', { name: 'Cargando' })).toBeInTheDocument();
  });

  it('shows the empty-state invitation when there are no sales', () => {
    mockUseAuth.mockReturnValue({ profile: { role: 'seller', branchUuid: 'branch-1' } });
    mockUseSale.mockReturnValue(baseSale());
    mockUseSalesHistory.mockReturnValue(baseHistory());

    render(<PosPage />);

    expect(screen.getByText('Aún no hay ventas registradas.')).toBeInTheDocument();
  });

  it('renders a sale row with its reference, item count, total and duration', () => {
    mockUseAuth.mockReturnValue({ profile: { role: 'seller', branchUuid: 'branch-1' } });
    mockUseSale.mockReturnValue(baseSale());
    mockUseSalesHistory.mockReturnValue(baseHistory({ sales: [SAMPLE_SALE], totalCount: 1 }));

    render(<PosPage />);

    expect(screen.getByText('V-1A2B3C4D')).toBeInTheDocument();
    expect(screen.getByText('S/ 12.50')).toBeInTheDocument();
    expect(screen.getByText('0:41')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
  });

  it('hides the Sede column for a seller', () => {
    mockUseAuth.mockReturnValue({ profile: { role: 'seller', branchUuid: 'branch-1' } });
    mockUseSale.mockReturnValue(baseSale());
    mockUseSalesHistory.mockReturnValue(baseHistory({ sales: [SAMPLE_SALE], totalCount: 1 }));

    render(<PosPage />);

    expect(screen.queryByText('Sede Central')).not.toBeInTheDocument();
  });

  it('shows the Sede column for an admin', () => {
    mockUseAuth.mockReturnValue({ profile: { role: 'admin', branchUuid: 'branch-1' } });
    mockUseSale.mockReturnValue(baseSale());
    mockUseSalesHistory.mockReturnValue(baseHistory({ sales: [SAMPLE_SALE], totalCount: 1 }));

    render(<PosPage />);

    expect(screen.getByText('Sede Central')).toBeInTheDocument();
  });

  it('starts the sale and opens the modal when "Nueva venta" is clicked', async () => {
    const startSale = vi.fn();
    mockUseAuth.mockReturnValue({ profile: { role: 'seller', branchUuid: 'branch-1' } });
    mockUseSale.mockReturnValue(baseSale({ startSale }));
    mockUseSalesHistory.mockReturnValue(baseHistory());
    const user = userEvent.setup();

    render(<PosPage />);
    await user.click(screen.getByRole('button', { name: 'Nueva venta' }));

    expect(startSale).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Modal abierto')).toBeInTheDocument();
  });

  it('paginates via the shared Pagination component', () => {
    mockUseAuth.mockReturnValue({ profile: { role: 'seller', branchUuid: 'branch-1' } });
    mockUseSale.mockReturnValue(baseSale());
    mockUseSalesHistory.mockReturnValue(
      baseHistory({ sales: [SAMPLE_SALE], page: 2, pageCount: 3, totalCount: 25 }),
    );

    render(<PosPage />);

    expect(screen.getByText('Página 2 de 3')).toBeInTheDocument();
    expect(screen.getByText('25 ventas')).toBeInTheDocument();
  });

  it('opens the sale detail drawer with the sale reference when a row is clicked', async () => {
    mockUseAuth.mockReturnValue({ profile: { role: 'seller', branchUuid: 'branch-1' } });
    mockUseSale.mockReturnValue(baseSale());
    mockUseSalesHistory.mockReturnValue(baseHistory({ sales: [SAMPLE_SALE], totalCount: 1 }));
    mockUseSaleDetail.mockReturnValue({ payments: [], items: [SAMPLE_ITEM], isLoading: false });
    const user = userEvent.setup();

    render(<PosPage />);
    await user.click(screen.getByText('V-1A2B3C4D'));

    const drawer = screen.getByRole('dialog', { name: 'Venta V-1A2B3C4D' });
    expect(drawer).toBeInTheDocument();
    expect(mockUseSaleDetail).toHaveBeenCalledWith(SAMPLE_SALE.uuid);
    expect(screen.getByText('Paracetamol 500mg')).toBeInTheDocument();
    expect(screen.getByText('S/ 10.00')).toBeInTheDocument();
  });

  it('closes the sale detail drawer on Escape', async () => {
    mockUseAuth.mockReturnValue({ profile: { role: 'seller', branchUuid: 'branch-1' } });
    mockUseSale.mockReturnValue(baseSale());
    mockUseSalesHistory.mockReturnValue(baseHistory({ sales: [SAMPLE_SALE], totalCount: 1 }));
    mockUseSaleDetail.mockReturnValue({ payments: [], items: [SAMPLE_ITEM], isLoading: false });
    const user = userEvent.setup();

    render(<PosPage />);
    await user.click(screen.getByText('V-1A2B3C4D'));
    expect(screen.getByRole('dialog', { name: 'Venta V-1A2B3C4D' })).toBeInTheDocument();

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows a loading skeleton in the drawer while the sale detail query is loading', async () => {
    mockUseAuth.mockReturnValue({ profile: { role: 'seller', branchUuid: 'branch-1' } });
    mockUseSale.mockReturnValue(baseSale());
    mockUseSalesHistory.mockReturnValue(baseHistory({ sales: [SAMPLE_SALE], totalCount: 1 }));
    mockUseSaleDetail.mockReturnValue({ payments: [], items: [], isLoading: true });
    const user = userEvent.setup();

    render(<PosPage />);
    await user.click(screen.getByText('V-1A2B3C4D'));

    expect(screen.getByRole('status', { name: 'Cargando' })).toBeInTheDocument();
  });

  it('shows an empty message in the drawer when the sale has no items', async () => {
    mockUseAuth.mockReturnValue({ profile: { role: 'seller', branchUuid: 'branch-1' } });
    mockUseSale.mockReturnValue(baseSale());
    mockUseSalesHistory.mockReturnValue(baseHistory({ sales: [SAMPLE_SALE], totalCount: 1 }));
    mockUseSaleDetail.mockReturnValue({ payments: [], items: [], isLoading: false });
    const user = userEvent.setup();

    render(<PosPage />);
    await user.click(screen.getByText('V-1A2B3C4D'));

    expect(screen.getByText('Sin ítems')).toBeInTheDocument();
  });
});
