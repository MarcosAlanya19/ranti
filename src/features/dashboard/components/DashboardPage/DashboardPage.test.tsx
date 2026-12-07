// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as HooksModule from '@/features/dashboard/hooks';
import { DashboardPage } from './DashboardPage';

const mockUseDashboard = vi.fn();
const mockUsePendingAlertsCount = vi.fn();
const mockUseTodaySalesTotal = vi.fn();
const mockUseActiveProductsCount = vi.fn();

vi.mock('@/features/dashboard/hooks', async () => {
  const actual = await vi.importActual<typeof HooksModule>('@/features/dashboard/hooks');
  return { ...actual, useDashboard: () => mockUseDashboard() };
});

vi.mock('@/features/alerts/hooks', () => ({
  usePendingAlertsCount: () => mockUsePendingAlertsCount() as number,
}));

vi.mock('@/features/sales/hooks', () => ({
  useTodaySalesTotal: () => mockUseTodaySalesTotal() as number,
}));

vi.mock('@/features/inventory/hooks', () => ({
  useActiveProductsCount: () => mockUseActiveProductsCount() as number,
}));

const BASE_HOOK_RESULT = {
  view: 'stock',
  setView: vi.fn(),
  branchUuid: '',
  setBranchUuid: vi.fn(),
  branches: [{ uuid: 'b1', name: 'Sede Centro' }],
  stockRows: [],
  expiredRows: [],
  saleTimeRows: [],
  marginRows: [],
  expiredValue: 0,
  paymentRows: [],
  unreconciled: { rows: [], totalCount: 0 },
  isLoading: false,
  error: null,
  reload: vi.fn(),
};

describe('DashboardPage', () => {
  beforeEach(() => {
    mockUsePendingAlertsCount.mockReturnValue(0);
    mockUseTodaySalesTotal.mockReturnValue(125.5);
    mockUseActiveProductsCount.mockReturnValue(42);
  });

  it('shows the Spanish empty message when the active view has no rows', () => {
    mockUseDashboard.mockReturnValue(BASE_HOOK_RESULT);

    render(<DashboardPage />);

    expect(screen.getByText('No hay datos de stock para mostrar.')).toBeInTheDocument();
  });

  it('shows the "Resumen del día" KPI tiles above the view tabs', () => {
    mockUseDashboard.mockReturnValue(BASE_HOOK_RESULT);

    render(<DashboardPage />);

    expect(screen.getByText('Resumen del día')).toBeInTheDocument();
    expect(screen.getByText('S/ 125.50')).toBeInTheDocument();
    expect(screen.getByText('42')).toBeInTheDocument();
  });

  it('renders stock rows in the table', () => {
    mockUseDashboard.mockReturnValue({
      ...BASE_HOOK_RESULT,
      stockRows: [
        { key: 'row-1', branchName: 'Sede Centro', productName: 'Paracetamol', lotes: 2, stock: 40, valorizado: 120 },
      ],
    });

    render(<DashboardPage />);

    expect(screen.getByText('Paracetamol')).toBeInTheDocument();
    expect(screen.getByText('40')).toBeInTheDocument();
    expect(screen.getByText('S/ 120.00')).toBeInTheDocument();
  });

  it('calls setView when a different tab is clicked', async () => {
    const user = userEvent.setup();
    mockUseDashboard.mockReturnValue(BASE_HOOK_RESULT);

    render(<DashboardPage />);
    await user.click(screen.getByRole('button', { name: 'Vencidos por semana' }));

    expect(BASE_HOOK_RESULT.setView).toHaveBeenCalledWith('expired');
  });

  it('calls setBranchUuid when the branch filter changes', async () => {
    const user = userEvent.setup();
    mockUseDashboard.mockReturnValue(BASE_HOOK_RESULT);

    render(<DashboardPage />);
    await user.selectOptions(screen.getByLabelText('Filtrar por sede'), 'b1');

    expect(BASE_HOOK_RESULT.setBranchUuid).toHaveBeenCalledWith('b1');
  });

  it('calls reload when "Actualizar" is clicked', async () => {
    const user = userEvent.setup();
    mockUseDashboard.mockReturnValue(BASE_HOOK_RESULT);

    render(<DashboardPage />);
    await user.click(screen.getByRole('button', { name: 'Actualizar' }));

    expect(BASE_HOOK_RESULT.reload).toHaveBeenCalled();
  });

  it('shows the offline message and a retry button when loading failed', async () => {
    const user = userEvent.setup();
    mockUseDashboard.mockReturnValue({ ...BASE_HOOK_RESULT, error: new Error('network down') });

    render(<DashboardPage />);
    expect(screen.getByText('El dashboard requiere conexión a internet.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(BASE_HOOK_RESULT.reload).toHaveBeenCalled();
  });

  it('shows a Skeleton while loading', () => {
    mockUseDashboard.mockReturnValue({ ...BASE_HOOK_RESULT, isLoading: true });

    render(<DashboardPage />);

    expect(screen.getByRole('status', { name: 'Cargando' })).toBeInTheDocument();
  });

  it('downloads a CSV via Blob + createObjectURL when "Exportar CSV" is clicked', async () => {
    const user = userEvent.setup();
    mockUseDashboard.mockReturnValue({
      ...BASE_HOOK_RESULT,
      stockRows: [
        { key: 'row-1', branchName: 'Sede Centro', productName: 'Paracetamol', lotes: 2, stock: 40, valorizado: 120 },
      ],
    });
    const createObjectURL = vi.fn().mockReturnValue('blob:mock-url');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    render(<DashboardPage />);
    await user.click(screen.getByRole('button', { name: 'Exportar CSV' }));

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');

    clickSpy.mockRestore();
    vi.unstubAllGlobals();
  });

  it('renders the stock chart above the table without breaking it', async () => {
    mockUseDashboard.mockReturnValue({
      ...BASE_HOOK_RESULT,
      stockRows: [
        { key: 'row-1', branchName: 'Sede Centro', productName: 'Paracetamol', lotes: 2, stock: 40, valorizado: 120 },
      ],
    });

    render(<DashboardPage />);

    expect(await screen.findByRole('img', { name: 'Valorizado por sede' })).toBeInTheDocument();
    expect(screen.getByText('Paracetamol')).toBeInTheDocument();
  });

  it('renders the expired-batches chart for the "Vencidos por semana" view', async () => {
    mockUseDashboard.mockReturnValue({
      ...BASE_HOOK_RESULT,
      view: 'expired',
      expiredRows: [{ key: 'b1-2026-06-01', branchName: 'Sede Centro', weekStart: '2026-06-01', expiredProducts: 2, expiredBatches: 3, expiredUnits: 41 }],
    });

    render(<DashboardPage />);

    expect(await screen.findByRole('img', { name: 'Lotes vencidos por semana' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: '2' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: '3' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: '41' })).toBeInTheDocument();
  });

  it('shows profit, margin and losses as separate figures in the "Margen" view', async () => {
    mockUseDashboard.mockReturnValue({
      ...BASE_HOOK_RESULT,
      view: 'margin',
      expiredValue: 7,
      marginRows: [
        {
          key: 'b1-2026-06-01',
          branchName: 'Sede Centro',
          weekStart: '2026-06-01',
          revenue: 150,
          uncostedRevenue: 50,
          cost: 60,
          grossProfit: 40,
          marginPct: 40,
          shrinkageCost: 5,
        },
      ],
    });

    render(<DashboardPage />);

    expect(await screen.findByRole('img', { name: 'Utilidad bruta por semana' })).toBeInTheDocument();
    expect(screen.getAllByText('S/ 40.00')).toHaveLength(2);
    expect(screen.getAllByText('40.0 %')).toHaveLength(2);
    expect(screen.getAllByText('S/ 5.00')).toHaveLength(2);
    expect(screen.getByText('S/ 7.00')).toBeInTheDocument();
    expect(screen.getByText(/S\/ 50\.00 en ventas no tienen costo registrado/)).toBeInTheDocument();
  });

  it('shows payments by method and flags sales that do not add up in the "Pagos" view', async () => {
    mockUseDashboard.mockReturnValue({
      ...BASE_HOOK_RESULT,
      view: 'payments',
      paymentRows: [
        { key: 'p1', branchName: 'Sede Centro', weekStart: '2026-06-01', methodName: 'Yape', amount: 30, salesCount: 4 },
      ],
      unreconciled: {
        totalCount: 1,
        rows: [
          {
            key: 's1',
            saleUuid: '1a2b3c4d-0000-0000-0000-000000000000',
            branchName: 'Sede Centro',
            startedAt: '2026-06-01T15:00:00.000Z',
            totalAmount: 10,
            paidAmount: 0,
          },
        ],
      },
    });

    render(<DashboardPage />);

    expect(await screen.findByRole('img', { name: 'Cobrado por método de pago' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Yape' })).toBeInTheDocument();
    expect(screen.getByText('Ventas cuyos pagos no cuadran: 1')).toBeInTheDocument();
    expect(screen.getByText('V-1A2B3C4D')).toBeInTheDocument();
  });

  it('renders the sale-time chart for the "Tiempo de venta" view', async () => {
    mockUseDashboard.mockReturnValue({
      ...BASE_HOOK_RESULT,
      view: 'sale_time',
      saleTimeRows: [{ key: 'b1-2026-06-01', branchName: 'Sede Centro', weekStart: '2026-06-01', avgSeconds: 92, salesCount: 5 }],
    });

    render(<DashboardPage />);

    expect(
      await screen.findByRole('img', { name: 'Tiempo promedio de registro de venta por semana' }),
    ).toBeInTheDocument();
    expect(screen.getByText('1 min 32 s')).toBeInTheDocument();
  });
});
