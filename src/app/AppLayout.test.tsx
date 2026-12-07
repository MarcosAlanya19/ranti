// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ROUTES } from '@/shared/constants';
import type * as SharedHooks from '@/shared/hooks';
import { AppLayout } from './AppLayout';

const mockSignOut = vi.fn();
const mockUsePendingAlertsCount = vi.fn();
const mockUsePendingAlertsPreview = vi.fn();
const mockUseIsDesktop = vi.fn(() => true);
const mockUseAuth = vi.fn();
const mockUseRoleLabel = vi.fn();
const mockUseAssignedBranches = vi.fn(() => [{ uuid: 'b1', name: 'Sucursal Centro' }]);
const mockSelectBranch = vi.fn();

vi.mock('@/features/auth/hooks', () => ({
  useAuth: () => mockUseAuth(),
  useBranchName: () => 'Sucursal Centro',
  useAssignedBranches: () => mockUseAssignedBranches(),
  useRoleLabel: () => mockUseRoleLabel(),
}));

function mockProfile(role: 'admin' | 'seller') {
  mockUseAuth.mockReturnValue({
    profile: { uuid: 'u1', branchUuid: 'b1', role, fullName: 'Ana Torres' },
    signOut: mockSignOut,
    selectBranch: mockSelectBranch,
  });
  mockUseRoleLabel.mockReturnValue(role === 'admin' ? 'Administrador' : 'Vendedor');
}

vi.mock('@/features/alerts/hooks', () => ({
  usePendingAlerts: () => ({ alerts: [], isLoading: false }),
  usePendingAlertsCount: () => mockUsePendingAlertsCount() as number,
  usePendingAlertsPreview: () => mockUsePendingAlertsPreview(),
}));

const mockUseLowStockProducts = vi.fn();
vi.mock('@/features/products/hooks', () => ({
  LOW_STOCK_SEARCH: '?stock=bajo',
  useLowStockProducts: () => ({ products: mockUseLowStockProducts() as unknown, isLoading: false }),
}));

vi.mock('@powersync/react', () => ({
  // FailedUploadsWarning reads the local-only failed_uploads table; zero rows
  // is the normal state these suites assert against.
  useQuery: () => ({ data: [{ failed_count: 0 }], isLoading: false }),
  useStatus: () => ({
    connected: true,
    dataFlowStatus: { uploading: false, downloading: false },
    lastSyncedAt: undefined,
  }),
}));

vi.mock('@/shared/hooks', async (importOriginal) => {
  const actual = await importOriginal<typeof SharedHooks>();
  return { ...actual, useIsDesktop: () => mockUseIsDesktop() };
});

// Sidebar labels live in AppLayout's NAV_GROUPS; mirrored here so a wording
// change touches one place in this file instead of every assertion.
const NAV = {
  sales: 'Punto de venta',
  products: 'Productos',
  categories: 'Categorías',
  brands: 'Marcas',
  stock: 'Stock',
  entries: 'Entradas',
  adjustments: 'Ajustes',
  audit: 'Auditoría',
  kardex: 'Kardex',
  dashboard: 'Dashboard',
} as const;

function renderLayout(initialEntry: string = ROUTES.SALES) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path={ROUTES.SALES} element={<div>Sales content</div>} />
          <Route path={ROUTES.ENTRIES} element={<div>Entries content</div>} />
          <Route path={ROUTES.STOCK} element={<div>Stock content</div>} />
          <Route path={ROUTES.PROFILE} element={<div>Profile content</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

async function openUserMenu() {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: /Menú de usuario/ }));
  return user;
}

function toggleSidebar() {
  return userEvent.setup().click(screen.getByRole('button', { name: 'Mostrar u ocultar módulos' }));
}

describe('AppLayout', () => {
  beforeEach(() => {
    mockUsePendingAlertsCount.mockReturnValue(0);
    mockUsePendingAlertsPreview.mockReturnValue([]);
    mockUseLowStockProducts.mockReturnValue([]);
    mockUseIsDesktop.mockReturnValue(true);
    mockProfile('admin');
    localStorage.clear();
    delete document.documentElement.dataset.theme;
  });

  it('shows the sidebar nav links (open by default on desktop)', () => {
    renderLayout();

    expect(screen.getByRole('link', { name: NAV.sales })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: NAV.entries })).toBeInTheDocument();
  });

  it('no longer renders a separate "Alertas" nav item — Stock owns the alert workflow', () => {
    renderLayout();

    expect(screen.queryByRole('link', { name: /Alertas/ })).not.toBeInTheDocument();
  });

  it('opens the user menu to reveal the name, role badge and branch name', async () => {
    renderLayout();
    await openUserMenu();

    // Scoped to the avatar's own wrapper: the branch name also appears in the
    // always-visible topbar chip (see the test below), so an unscoped query
    // would match twice.
    const dropdown = screen.getByRole('button', { name: /Menú de usuario/ }).parentElement as HTMLElement;
    expect(within(dropdown).getByText('Ana Torres')).toBeInTheDocument();
    expect(within(dropdown).getByText('Administrador')).toBeInTheDocument();
    expect(within(dropdown).getByText('Sucursal Centro')).toBeInTheDocument();
  });

  it('shows the branch name in the topbar chrome for at-a-glance orientation', () => {
    renderLayout();

    expect(screen.getByText('Sucursal Centro')).toBeInTheDocument();
  });

  it("marks the current route's NavLink as active", () => {
    renderLayout(ROUTES.ENTRIES);

    expect(screen.getByRole('link', { name: NAV.entries })).toHaveClass('bg-nav-active', 'text-nav-text');
    expect(screen.getByRole('link', { name: NAV.sales })).not.toHaveClass('bg-nav-active', 'text-nav-text');
  });

  it('renders the matched child route inside the outlet', () => {
    renderLayout(ROUTES.SALES);

    expect(screen.getByText('Sales content')).toBeInTheDocument();
  });

  it('navigates to the profile page and closes the menu when "Mi perfil" is clicked', async () => {
    renderLayout();
    const user = await openUserMenu();

    await user.click(screen.getByRole('link', { name: 'Mi perfil' }));

    expect(screen.getByText('Profile content')).toBeInTheDocument();
    expect(screen.queryByText('Ana Torres')).not.toBeInTheDocument();
  });

  it('calls signOut when "Cerrar sesión" is clicked', async () => {
    renderLayout();
    const user = await openUserMenu();

    await user.click(screen.getByRole('button', { name: 'Cerrar sesión' }));

    expect(mockSignOut).toHaveBeenCalledOnce();
  });

  it('renders the group headers', () => {
    renderLayout();

    expect(screen.getByText('Ventas')).toBeInTheDocument();
    expect(screen.getByText('Análisis')).toBeInTheDocument();
  });

  it('toggles the sidebar closed and open again on desktop', async () => {
    renderLayout();
    expect(screen.getByRole('link', { name: NAV.sales })).toBeInTheDocument();

    await toggleSidebar();
    expect(screen.queryByRole('link', { name: NAV.sales })).not.toBeInTheDocument();

    await toggleSidebar();
    expect(screen.getByRole('link', { name: NAV.sales })).toBeInTheDocument();
  });

  it('keeps the sidebar open on desktop when a menu is closed by clicking outside', async () => {
    const { container } = renderLayout();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Notificaciones' }));
    expect(screen.getByText('No hay alertas pendientes')).toBeInTheDocument();

    await user.click(container.querySelector('.fixed.inset-0')!);

    expect(screen.queryByText('No hay alertas pendientes')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: NAV.sales })).toBeInTheDocument();
  });

  it('keeps the sidebar open after navigating on desktop', async () => {
    renderLayout();
    const user = userEvent.setup();

    await user.click(screen.getByRole('link', { name: NAV.entries }));

    expect(screen.getByRole('link', { name: NAV.sales })).toBeInTheDocument();
  });

  it('is closed by default on mobile', () => {
    mockUseIsDesktop.mockReturnValue(false);
    renderLayout();

    expect(screen.queryByRole('link', { name: NAV.sales })).not.toBeInTheDocument();
  });

  it('closes the overlay drawer after navigating on mobile', async () => {
    mockUseIsDesktop.mockReturnValue(false);
    renderLayout();

    await toggleSidebar();
    expect(screen.getByRole('link', { name: NAV.sales })).toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole('link', { name: NAV.entries }));
    expect(screen.queryByRole('link', { name: NAV.sales })).not.toBeInTheDocument();
  });

  it('toggles the theme and applies it to <html data-theme>', async () => {
    renderLayout();
    const user = await openUserMenu();

    await user.click(screen.getByRole('button', { name: 'Modo oscuro' }));

    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it("exposes the user's name and branch in the trigger's accessible name without opening the menu", () => {
    renderLayout();

    expect(
      screen.getByRole('button', { name: 'Menú de usuario: Ana Torres · Sucursal Centro' }),
    ).toBeInTheDocument();
  });

  it('does not show a badge on the notifications bell when the pending count is 0', () => {
    renderLayout();

    expect(screen.getByRole('button', { name: 'Notificaciones' })).toBeInTheDocument();
  });

  it('shows the pending count as a badge on the notifications bell when > 0', () => {
    mockUsePendingAlertsCount.mockReturnValue(3);
    renderLayout();

    const bell = screen.getByRole('button', { name: 'Notificaciones' });
    expect(within(bell).getByText('3')).toBeInTheDocument();
  });

  it('does not render the pending count badge on the Stock nav link — the bell is the only place it shows', () => {
    mockUsePendingAlertsCount.mockReturnValue(3);
    renderLayout();

    const stockLink = screen.getByRole('link', { name: NAV.stock });
    expect(within(stockLink).queryByText('3')).not.toBeInTheDocument();
  });

  it('shows "No hay alertas pendientes" in the bell dropdown when there are none', async () => {
    const user = userEvent.setup();
    renderLayout();

    await user.click(screen.getByRole('button', { name: 'Notificaciones' }));

    expect(screen.getByText('No hay alertas pendientes')).toBeInTheDocument();
  });

  it('lists pending alerts with days remaining in the bell dropdown and links to Stock', async () => {
    mockUsePendingAlertsPreview.mockReturnValue([
      { batchUuid: 'a1', productName: 'Paracetamol 500mg', daysRemaining: 15 },
      { batchUuid: 'a2', productName: 'Ibuprofeno 400mg', daysRemaining: -2 },
    ]);
    const user = userEvent.setup();
    renderLayout();

    await user.click(screen.getByRole('button', { name: 'Notificaciones' }));

    expect(screen.getByText('Paracetamol 500mg')).toBeInTheDocument();
    expect(screen.getByText('15 días')).toBeInTheDocument();
    expect(screen.getByText('Vencido hace 2 días')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver lotes por vencer' })).toHaveAttribute(
      'href',
      ROUTES.STOCK,
    );
  });

  it('warns in the bell about products that ran out or are running low', async () => {
    mockUsePendingAlertsCount.mockReturnValue(3);
    mockUseLowStockProducts.mockReturnValue([
      { uuid: 'p1', name: 'Alcohol', baseUnit: 'unidad', stock: 0 },
      { uuid: 'p2', name: 'Gasa', baseUnit: 'unidad', stock: 4 },
    ]);
    const user = userEvent.setup();
    const { unmount } = renderLayout();
    const bell = screen.getByRole('button', { name: 'Notificaciones' });
    expect(within(bell).getByText('5')).toBeInTheDocument();

    await user.click(bell);
    const section = within(screen.getByRole('region', { name: 'Por reponer' }));
    expect(section.getByText('Alcohol').parentElement).toHaveTextContent('Agotado');
    expect(section.getByText('Gasa').parentElement).toHaveTextContent('Stock: 4 unidades');
    expect(screen.getByRole('link', { name: 'Ver productos por reponer' })).toHaveAttribute(
      'href',
      `${ROUTES.PRODUCTS}?stock=bajo`,
    );
    unmount();

    // A seller cannot open Productos but reads the same list.
    mockProfile('seller');
    renderLayout();
    await user.click(screen.getByRole('button', { name: 'Notificaciones' }));
    expect(screen.getByText('Agotado')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Ver productos por reponer' })).not.toBeInTheDocument();
  });

  it('closes the open dropdown when Escape is pressed', async () => {
    const user = userEvent.setup();
    renderLayout();
    await openUserMenu();
    expect(screen.getByText('Ana Torres')).toBeInTheDocument();

    await user.keyboard('{Escape}');

    expect(screen.queryByText('Ana Torres')).not.toBeInTheDocument();
  });

  it("keeps a seller's Inventario group non-empty (Stock, Entradas, Kardex still show)", () => {
    mockProfile('seller');
    renderLayout();

    expect(screen.getByText('Inventario')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: NAV.stock })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: NAV.entries })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: NAV.kardex })).toBeInTheDocument();
  });

  it('hides Ajustes and Auditoría from a seller', () => {
    mockProfile('seller');
    renderLayout();

    expect(screen.queryByRole('link', { name: NAV.adjustments })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: NAV.audit })).not.toBeInTheDocument();
  });

  it('shows Ajustes and Auditoría to an admin', () => {
    renderLayout();

    expect(screen.getByRole('link', { name: NAV.adjustments })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: NAV.audit })).toBeInTheDocument();
  });

  it.each([
    [
      'seller' as const,
      [NAV.sales, NAV.stock, NAV.entries, NAV.kardex],
      [NAV.products, NAV.categories, NAV.adjustments, NAV.audit, NAV.dashboard],
    ],
    [
      'admin' as const,
      [
        NAV.sales,
        NAV.products,
        NAV.categories,
        NAV.stock,
        NAV.entries,
        NAV.adjustments,
        NAV.audit,
        NAV.kardex,
        NAV.dashboard,
      ],
      [],
    ],
  ])('%s sees exactly the expected nav items', (role, visible, hidden) => {
    mockProfile(role);
    renderLayout();

    for (const label of visible) {
      expect(screen.getByRole('link', { name: label })).toBeInTheDocument();
    }
    for (const label of hidden) {
      expect(screen.queryByRole('link', { name: label })).not.toBeInTheDocument();
    }
  });

  it('renders the DB-driven role label for a seller', async () => {
    mockProfile('seller');
    renderLayout();

    await openUserMenu();

    expect(screen.getByText('Vendedor')).toBeInTheDocument();
  });

  it('closes the user menu when the notifications bell is opened', async () => {
    const user = userEvent.setup();
    renderLayout();
    await openUserMenu();
    expect(screen.getByText('Ana Torres')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Notificaciones' }));

    expect(screen.queryByText('Ana Torres')).not.toBeInTheDocument();
  });
});

describe('branch selector', () => {
  beforeEach(() => {
    mockUsePendingAlertsCount.mockReturnValue(0);
    mockUsePendingAlertsPreview.mockReturnValue([]);
    mockProfile('seller');
  });

  it('is not offered to a user with a single branch', async () => {
    renderLayout();
    await openUserMenu();

    expect(screen.queryByRole('group', { name: 'Cambiar de sede' })).not.toBeInTheDocument();
  });

  it('switches branch from the user menu', async () => {
    mockUseAssignedBranches.mockReturnValue([
      { uuid: 'b1', name: 'Sede Centro' },
      { uuid: 'b2', name: 'Sede Mercado' },
    ]);
    renderLayout();
    const user = await openUserMenu();

    expect(screen.getByRole('button', { name: 'Sede Centro' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Sede Mercado' }));

    expect(mockSelectBranch).toHaveBeenCalledWith('b2');
  });
});
