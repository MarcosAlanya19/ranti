import { NavLink, Outlet } from 'react-router-dom';
import { usePendingAlertsCount } from '@/features/alerts/hooks';
import { useAuth, useBranchName } from '@/features/auth/hooks';
import { BRANDING } from '@/shared/branding';
import { Button, Logo, Text } from '@/shared/components/ui';
import { ROLES, ROUTES } from '@/shared/constants';
import { SyncStatus } from './SyncStatus';

const ROLE_LABEL: Record<string, string> = {
  [ROLES.Admin]: 'Administrador',
  [ROLES.Seller]: 'Vendedor',
};

const NAV_ITEMS = [
  { to: ROUTES.HOME, label: 'Inicio' },
  { to: ROUTES.SALES, label: 'Punto de venta' },
  { to: ROUTES.INVENTORY, label: 'Inventario' },
  { to: ROUTES.ALERTS, label: 'Alertas' },
] as const;

const DASHBOARD_NAV_ITEM = { to: ROUTES.DASHBOARD, label: 'Dashboard' } as const;

function navLinkClassName({ isActive }: { isActive: boolean }): string {
  return isActive ? 'font-medium text-primary-700' : 'text-slate-600 hover:text-primary-600';
}

export function AppLayout() {
  const { profile, signOut } = useAuth();
  const branchName = useBranchName(profile?.branchUuid);
  const pendingAlertsCount = usePendingAlertsCount();
  const navItems = profile?.role === ROLES.Admin ? [...NAV_ITEMS, DASHBOARD_NAV_ITEM] : NAV_ITEMS;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-white px-6 py-3">
        <div className="flex flex-wrap items-center gap-6">
          <div className="flex items-center gap-2 text-primary-700">
            <Logo size={22} />
            <Text as="span" variant="subheading">
              {BRANDING.name}
            </Text>
          </div>
          <nav className="flex flex-wrap gap-4">
            {navItems.map((item) => (
              <NavLink key={item.to} to={item.to} className={navLinkClassName}>
                {item.label}
                {item.to === ROUTES.ALERTS && pendingAlertsCount > 0 && (
                  <span className="ml-2 rounded-full bg-danger px-1.5 py-0.5 text-xs font-medium text-white">
                    {pendingAlertsCount}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <SyncStatus />
          <div className="flex flex-col items-end gap-1">
            <Text as="span" variant="body">
              {profile?.fullName}
            </Text>
            <div className="flex items-center gap-2">
              {profile && (
                <span className="rounded-full bg-primary-50 px-2 py-0.5 text-xs font-medium text-primary-700">
                  {ROLE_LABEL[profile.role]}
                </span>
              )}
              {branchName && (
                <Text as="span" variant="label" className="text-slate-500">
                  {branchName}
                </Text>
              )}
            </div>
          </div>
          <Button variant="ghost" size="sm" onClick={() => void signOut()}>
            Cerrar sesión
          </Button>
        </div>
      </header>

      <main className="flex flex-1 flex-col">
        <Outlet />
      </main>
    </div>
  );
}
