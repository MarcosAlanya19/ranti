// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ROLES, ROUTES } from '@/shared/constants';
import type { Role } from '@/shared/constants';
import { AUTH_STATUS } from '../constants';
import { RequireAuth } from './RequireAuth';

const mockUseAuth = vi.fn();

vi.mock('../hooks', () => ({
  useAuth: () => mockUseAuth(),
}));

function renderGuarded(role?: Role, initialEntry = '/protected') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path={ROUTES.LOGIN} element={<div>Login page</div>} />
        <Route path={ROUTES.HOME} element={<div>Home page</div>} />
        <Route
          path="/protected"
          element={
            <RequireAuth role={role}>
              <div>Protected content</div>
            </RequireAuth>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe('RequireAuth', () => {
  it('redirects to /login when unauthenticated', () => {
    mockUseAuth.mockReturnValue({ status: AUTH_STATUS.Unauthenticated, profile: null });
    renderGuarded();

    expect(screen.getByText('Login page')).toBeInTheDocument();
    expect(screen.queryByText('Protected content')).not.toBeInTheDocument();
  });

  it('renders the loading skeleton instead of protected content while status is loading', () => {
    mockUseAuth.mockReturnValue({ status: AUTH_STATUS.Loading, profile: null });
    renderGuarded();

    // RequireAuth renders two Skeletons while loading, each exposing role="status".
    expect(screen.getAllByRole('status', { name: 'Cargando' }).length).toBeGreaterThan(0);
    expect(screen.queryByText('Protected content')).not.toBeInTheDocument();
  });

  it('renders children for any authenticated role when no role prop is required', () => {
    mockUseAuth.mockReturnValue({
      status: AUTH_STATUS.Authenticated,
      profile: { uuid: 'u1', branchUuid: 'b1', role: ROLES.Seller, fullName: 'Ana' },
    });
    renderGuarded(undefined);

    expect(screen.getByText('Protected content')).toBeInTheDocument();
  });

  it('redirects an authenticated seller to home when the route requires Admin', () => {
    mockUseAuth.mockReturnValue({
      status: AUTH_STATUS.Authenticated,
      profile: { uuid: 'u1', branchUuid: 'b1', role: ROLES.Seller, fullName: 'Ana' },
    });
    renderGuarded(ROLES.Admin);

    expect(screen.getByText('Home page')).toBeInTheDocument();
    expect(screen.queryByText('Protected content')).not.toBeInTheDocument();
  });

  it('renders children for an authenticated admin on an Admin-gated route', () => {
    mockUseAuth.mockReturnValue({
      status: AUTH_STATUS.Authenticated,
      profile: { uuid: 'u1', branchUuid: 'b1', role: ROLES.Admin, fullName: 'Luz' },
    });
    renderGuarded(ROLES.Admin);

    expect(screen.getByText('Protected content')).toBeInTheDocument();
  });

  it('renders a terminal message with retry/sign-out instead of an endless skeleton when the profile is unavailable', async () => {
    const retryProfileLoad = vi.fn();
    const signOut = vi.fn();
    mockUseAuth.mockReturnValue({
      status: AUTH_STATUS.ProfileUnavailable,
      profile: null,
      retryProfileLoad,
      signOut,
    });
    renderGuarded();

    expect(screen.getByText('No pudimos cargar tu perfil')).toBeInTheDocument();
    expect(screen.queryByRole('status', { name: 'Cargando' })).not.toBeInTheDocument();
    expect(screen.queryByText('Protected content')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(retryProfileLoad).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    expect(signOut).toHaveBeenCalledTimes(1);
  });
});
