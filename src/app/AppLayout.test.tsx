// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ROUTES } from '@/shared/constants';
import { AppLayout } from './AppLayout';

const mockSignOut = vi.fn();
const mockUsePendingAlertsCount = vi.fn();

vi.mock('@/features/auth/hooks', () => ({
  useAuth: () => ({
    profile: { uuid: 'u1', branchUuid: 'b1', role: 'admin', fullName: 'Ana Torres' },
    signOut: mockSignOut,
  }),
  useBranchName: () => 'Sucursal Centro',
}));

vi.mock('@/features/alerts/hooks', () => ({
  usePendingAlertsCount: () => mockUsePendingAlertsCount() as number,
}));

vi.mock('@powersync/react', () => ({
  useStatus: () => ({
    connected: true,
    dataFlowStatus: { uploading: false, downloading: false },
    lastSyncedAt: undefined,
  }),
}));

function renderLayout(initialEntry: string = ROUTES.HOME) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path={ROUTES.HOME} element={<div>Home content</div>} />
          <Route path={ROUTES.SALES} element={<div>Sales content</div>} />
          <Route path={ROUTES.INVENTORY} element={<div>Inventory content</div>} />
          <Route path={ROUTES.ALERTS} element={<div>Alerts content</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe('AppLayout', () => {
  beforeEach(() => {
    mockUsePendingAlertsCount.mockReturnValue(0);
  });

  it('renders the nav links, user name, role badge and branch name', () => {
    renderLayout();

    expect(screen.getByRole('link', { name: 'Inicio' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Punto de venta' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Inventario' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Alertas' })).toBeInTheDocument();
    expect(screen.getByText('Ana Torres')).toBeInTheDocument();
    expect(screen.getByText('Administrador')).toBeInTheDocument();
    expect(screen.getByText('Sucursal Centro')).toBeInTheDocument();
  });

  it('does not render a badge on the Alertas link when the pending count is 0', () => {
    renderLayout();

    expect(screen.getByRole('link', { name: 'Alertas' })).toBeInTheDocument();
    expect(screen.queryByText('3')).not.toBeInTheDocument();
  });

  it('renders the pending count as a badge on the Alertas nav link when > 0', () => {
    mockUsePendingAlertsCount.mockReturnValue(3);

    renderLayout();

    const alertsLink = screen.getByRole('link', { name: /Alertas/ });
    expect(within(alertsLink).getByText('3')).toBeInTheDocument();
  });

  it('marks the current route\'s NavLink as active', () => {
    renderLayout(ROUTES.INVENTORY);

    expect(screen.getByRole('link', { name: 'Inventario' })).toHaveClass('text-primary-700');
    expect(screen.getByRole('link', { name: 'Inicio' })).not.toHaveClass('text-primary-700');
  });

  it('renders the matched child route inside the outlet', () => {
    renderLayout(ROUTES.SALES);

    expect(screen.getByText('Sales content')).toBeInTheDocument();
  });

  it('calls signOut when "Cerrar sesión" is clicked', async () => {
    const user = userEvent.setup();
    renderLayout();

    await user.click(screen.getByRole('button', { name: 'Cerrar sesión' }));

    expect(mockSignOut).toHaveBeenCalledOnce();
  });
});
