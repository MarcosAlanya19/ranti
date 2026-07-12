// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ROUTES } from '@/shared/constants';
import { HomePage } from './HomePage';

const mockUsePendingAlertsCount = vi.fn();
const mockUseTodaySalesTotal = vi.fn();
const mockUseActiveProductsCount = vi.fn();
let mockProfile: { branchUuid: string; role: string; fullName: string } | undefined;

vi.mock('@/features/auth/hooks', () => ({
  useAuth: () => ({ profile: mockProfile }),
  useBranchName: () => 'Sucursal Centro',
}));

vi.mock('@/features/alerts/hooks', () => ({
  usePendingAlertsCount: () => mockUsePendingAlertsCount() as number,
}));

vi.mock('@/features/sales/hooks', () => ({
  useTodaySalesTotal: () => mockUseTodaySalesTotal() as number,
}));

vi.mock('@/features/inventory/hooks', () => ({
  useActiveProductsCount: () => mockUseActiveProductsCount() as number,
}));

function renderHomePage() {
  return render(
    <MemoryRouter initialEntries={[ROUTES.HOME]}>
      <Routes>
        <Route path={ROUTES.HOME} element={<HomePage />} />
        <Route path={ROUTES.SALES} element={<div>Sales content</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('HomePage', () => {
  beforeEach(() => {
    mockProfile = { branchUuid: 'b1', role: 'seller', fullName: 'Ana Torres' };
    mockUsePendingAlertsCount.mockReturnValue(0);
    mockUseTodaySalesTotal.mockReturnValue(125.5);
    mockUseActiveProductsCount.mockReturnValue(42);
  });

  it('greets the user by first name', () => {
    renderHomePage();

    expect(screen.getByRole('heading', { name: /Ana/ })).toBeInTheDocument();
  });

  it('shows the KPI values', () => {
    renderHomePage();

    expect(screen.getByText('S/ 125.50')).toBeInTheDocument();
    expect(screen.getByText('42')).toBeInTheDocument();
  });

  it('does not show the Dashboard card for a seller', () => {
    renderHomePage();

    expect(screen.queryByRole('button', { name: /Dashboard/ })).not.toBeInTheDocument();
  });

  it('shows the Dashboard card for an admin', () => {
    mockProfile = { branchUuid: 'b1', role: 'admin', fullName: 'Ana Torres' };
    renderHomePage();

    expect(screen.getByRole('button', { name: /Dashboard/ })).toBeInTheDocument();
  });

  it('navigates to the module route when a card is clicked', async () => {
    const user = userEvent.setup();
    renderHomePage();

    await user.click(screen.getByRole('button', { name: /Punto de venta/ }));

    expect(screen.getByText('Sales content')).toBeInTheDocument();
  });
});
