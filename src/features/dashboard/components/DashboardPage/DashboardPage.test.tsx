// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type * as HooksModule from '@/features/dashboard/hooks';
import { DashboardPage } from './DashboardPage';

const mockUseDashboard = vi.fn();

vi.mock('@/features/dashboard/hooks', async () => {
  const actual = await vi.importActual<typeof HooksModule>('@/features/dashboard/hooks');
  return { ...actual, useDashboard: () => mockUseDashboard() };
});

const BASE_HOOK_RESULT = {
  view: 'stock',
  setView: vi.fn(),
  branchUuid: '',
  setBranchUuid: vi.fn(),
  branches: [{ uuid: 'b1', name: 'Sede Centro' }],
  stockRows: [],
  expiredRows: [],
  saleTimeRows: [],
  isLoading: false,
  error: null,
  reload: vi.fn(),
};

describe('DashboardPage', () => {
  it('shows the Spanish empty message when the active view has no rows', () => {
    mockUseDashboard.mockReturnValue(BASE_HOOK_RESULT);

    render(<DashboardPage />);

    expect(screen.getByText('No hay datos de stock para mostrar.')).toBeInTheDocument();
  });

  it('renders stock rows in the table', () => {
    mockUseDashboard.mockReturnValue({
      ...BASE_HOOK_RESULT,
      stockRows: [
        { key: 'batch-1', branchName: 'Sede Centro', productName: 'Paracetamol', batchNumber: 'L1', expiryDate: '2026-08-01', stock: 40 },
      ],
    });

    render(<DashboardPage />);

    expect(screen.getByText('Paracetamol')).toBeInTheDocument();
    expect(screen.getByText('40')).toBeInTheDocument();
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
        { key: 'batch-1', branchName: 'Sede Centro', productName: 'Paracetamol', batchNumber: 'L1', expiryDate: '2026-08-01', stock: 40 },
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
});
