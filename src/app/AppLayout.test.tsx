// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ROUTES } from '@/shared/constants';
import { AppLayout } from './AppLayout';

const mockSignOut = vi.fn();

vi.mock('@/features/auth/hooks', () => ({
  useAuth: () => ({
    profile: { uuid: 'u1', branchUuid: 'b1', role: 'admin', fullName: 'Ana Torres' },
    signOut: mockSignOut,
  }),
  useBranchName: () => 'Sucursal Centro',
}));

function renderLayout(initialEntry: string = ROUTES.HOME) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path={ROUTES.HOME} element={<div>Home content</div>} />
          <Route path={ROUTES.SALES} element={<div>Sales content</div>} />
          <Route path={ROUTES.INVENTORY} element={<div>Inventory content</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe('AppLayout', () => {
  it('renders the nav links, user name, role badge and branch name', () => {
    renderLayout();

    expect(screen.getByRole('link', { name: 'Inicio' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Punto de venta' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Inventario' })).toBeInTheDocument();
    expect(screen.getByText('Ana Torres')).toBeInTheDocument();
    expect(screen.getByText('Administrador')).toBeInTheDocument();
    expect(screen.getByText('Sucursal Centro')).toBeInTheDocument();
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
