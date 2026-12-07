// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { createContext } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type * as AuthComponents from '@/features/auth/components';
import { AUTH_STATUS } from '@/features/auth/constants';
import { ROLES, ROUTES } from '@/shared/constants';
import type { Role } from '@/shared/constants';
import type * as SharedHooks from '@/shared/hooks';
import { App } from './App';

// Renders the REAL App.tsx route tree (real RequireAuth + real route wiring) so a
// future edit that drops a `role={ROLES.Admin}` guard from App.tsx fails this suite.
// Everything else (page bodies, PowerSync, AuthProvider's own supabase session
// bootstrapping) is mocked out — those aren't what this suite is proving.
const mockUseAuth = vi.fn();
const mockUseIsDesktop = vi.fn(() => true);

vi.mock('@/features/auth/hooks', () => ({
  useAuth: () => mockUseAuth(),
  useBranchName: () => 'Sucursal Centro',
  useAssignedBranches: () => [],
  useRoleLabel: () => 'Rol',
  AUTH_STATUS,
}));

vi.mock('@/features/auth/components', async (importOriginal) => {
  const actual = await importOriginal<typeof AuthComponents>();
  return {
    ...actual,
    AuthProvider: ({ children }: { children: ReactNode }) => children,
    LoginPage: () => <div>Login page</div>,
  };
});

vi.mock('@/features/alerts/hooks', () => ({
  usePendingAlerts: () => ({ alerts: [], isLoading: false }),
  usePendingAlertsCount: () => 0,
  usePendingAlertsPreview: () => [],
}));

vi.mock('@/shared/hooks', async (importOriginal) => {
  const actual = await importOriginal<typeof SharedHooks>();
  return { ...actual, useIsDesktop: () => mockUseIsDesktop() };
});

vi.mock('@powersync/react', () => ({
  PowerSyncContext: createContext(null),
  useQuery: () => ({ data: [{ failed_count: 0 }], isLoading: false }),
  useStatus: () => ({
    connected: true,
    dataFlowStatus: { uploading: false, downloading: false },
    lastSyncedAt: undefined,
  }),
}));

vi.mock('@/lib/powersync', () => ({
  getPowerSync: () => ({}),
  connectPowerSync: () => Promise.resolve(),
  disconnectPowerSync: () => Promise.resolve(),
}));

vi.mock('@/features/uploads/components', () => ({ FailedUploadsPage: () => <div>Failed uploads page</div> }));
vi.mock('@/features/branches/components', () => ({ BranchesPage: () => <div>Branches page</div> }));
vi.mock('@/features/workers/components', () => ({ WorkersPage: () => <div>Workers page</div> }));
vi.mock('@/features/brands/components', () => ({ BrandsPage: () => <div>Brands page</div> }));
vi.mock('@/features/categories/components', () => ({
  CategoriesPage: () => <div>Categories page</div>,
}));
vi.mock('@/features/dashboard/components', () => ({ DashboardPage: () => <div>Dashboard page</div> }));
vi.mock('@/features/inventory/components', () => ({
  AdjustmentsPage: () => <div>Adjustments page</div>,
  AuditPage: () => <div>Audit page</div>,
  EntriesPage: () => <div>Entries page</div>,
  KardexPage: () => <div>Kardex page</div>,
  StockView: () => <div>Stock page</div>,
}));
vi.mock('@/features/products/components', () => ({ ProductsPage: () => <div>Products page</div> }));
vi.mock('@/features/profile/components', () => ({ ProfilePage: () => <div>Profile page</div> }));
vi.mock('@/features/sales/components', () => ({ PosPage: () => <div>Sales page</div> }));

function mockAuthAs(role: Role) {
  mockUseAuth.mockReturnValue({
    status: AUTH_STATUS.Authenticated,
    profile: { uuid: 'u1', branchUuid: 'b1', role, fullName: 'Test User' },
  });
}

function renderAppAt(path: string) {
  window.history.pushState({}, '', path);
  return render(<App />);
}

const PAGE_LABEL: Record<string, string> = {
  [ROUTES.SALES]: 'Sales page',
  [ROUTES.STOCK]: 'Stock page',
  [ROUTES.ENTRIES]: 'Entries page',
  [ROUTES.KARDEX]: 'Kardex page',
  [ROUTES.PROFILE]: 'Profile page',
  [ROUTES.FAILED_UPLOADS]: 'Failed uploads page',
  [ROUTES.ADJUSTMENTS]: 'Adjustments page',
  [ROUTES.AUDIT]: 'Audit page',
  [ROUTES.PRODUCTS]: 'Products page',
  [ROUTES.CATEGORIES]: 'Categories page',
  [ROUTES.BRANDS]: 'Brands page',
  [ROUTES.WORKERS]: 'Workers page',
  [ROUTES.BRANCHES]: 'Branches page',
  [ROUTES.DASHBOARD]: 'Dashboard page',
};

const SELLER_ALLOWED_ROUTES = [
  ROUTES.SALES,
  ROUTES.STOCK,
  ROUTES.ENTRIES,
  ROUTES.KARDEX,
  ROUTES.PROFILE,
  ROUTES.FAILED_UPLOADS,
];

const ADMIN_ONLY_ROUTES = [
  ROUTES.ADJUSTMENTS,
  ROUTES.AUDIT,
  ROUTES.PRODUCTS,
  ROUTES.CATEGORIES,
  ROUTES.BRANDS,
  ROUTES.WORKERS,
  ROUTES.BRANCHES,
  ROUTES.DASHBOARD,
];

describe('route access matrix (real App routes)', () => {
  it.each(SELLER_ALLOWED_ROUTES)('a seller reaches %s', (route) => {
    mockAuthAs(ROLES.Seller);
    renderAppAt(route);

    expect(screen.getByText(PAGE_LABEL[route])).toBeInTheDocument();
  });

  it.each(ADMIN_ONLY_ROUTES)('a seller is redirected away from admin-only %s', (route) => {
    mockAuthAs(ROLES.Seller);
    renderAppAt(route);

    expect(screen.queryByText(PAGE_LABEL[route])).not.toBeInTheDocument();
    expect(screen.getByText('Sales page')).toBeInTheDocument();
  });

  it.each([...SELLER_ALLOWED_ROUTES, ...ADMIN_ONLY_ROUTES])('an admin reaches %s', (route) => {
    mockAuthAs(ROLES.Admin);
    renderAppAt(route);

    expect(screen.getByText(PAGE_LABEL[route])).toBeInTheDocument();
  });

  it.each([
    [ROUTES.HOME, 'Sales page'],
    [ROUTES.INVENTORY, 'Entries page'],
    [ROUTES.ALERTS, 'Stock page'],
    ['/this-route-does-not-exist', 'Sales page'],
  ])('redirects %s to the expected destination', (path, expectedLabel) => {
    mockAuthAs(ROLES.Seller);
    renderAppAt(path);

    expect(screen.getByText(expectedLabel)).toBeInTheDocument();
  });
});
