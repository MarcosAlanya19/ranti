import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { usePendingAlertsCount } from '@/features/alerts/hooks';
import { useAuth, useBranchName } from '@/features/auth/hooks';
import { BRANDING } from '@/shared/branding';
import { Button, Logo, Text } from '@/shared/components/ui';
import { ROLES, ROUTES } from '@/shared/constants';
import { useIsDesktop, useTheme } from '@/shared/hooks';
import {
  BellIcon,
  BoxIcon,
  CartIcon,
  ChartIcon,
  ChevronDownIcon,
  HomeIcon,
  LayersIcon,
  MenuIcon,
  TagIcon,
} from './icons';
import { SyncStatus } from './SyncStatus';

const ROLE_LABEL: Record<string, string> = {
  [ROLES.Admin]: 'Administrador',
  [ROLES.Seller]: 'Vendedor',
};

const NAV_ITEMS = [
  { to: ROUTES.HOME, label: 'Inicio', Icon: HomeIcon },
  { to: ROUTES.SALES, label: 'Punto de venta', Icon: CartIcon },
  { to: ROUTES.INVENTORY, label: 'Inventario', Icon: BoxIcon },
  { to: ROUTES.ALERTS, label: 'Alertas', Icon: BellIcon },
] as const;

const DASHBOARD_NAV_ITEM = { to: ROUTES.DASHBOARD, label: 'Dashboard', Icon: ChartIcon } as const;

const ADMIN_NAV_ITEMS = [
  { to: ROUTES.PRODUCTS, label: 'Productos', Icon: TagIcon },
  { to: ROUTES.CATEGORIES, label: 'Categorías', Icon: LayersIcon },
] as const;

function sidebarLinkClassName({ isActive }: { isActive: boolean }): string {
  const base =
    'flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors';
  return isActive ? `${base} bg-primary-tint text-primary` : `${base} text-text hover:bg-surface-2`;
}

function initials(fullName?: string): string {
  if (!fullName) return '';
  return fullName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

export function AppLayout() {
  const { profile, signOut } = useAuth();
  const branchName = useBranchName(profile?.branchUuid);
  const pendingAlertsCount = usePendingAlertsCount();
  const isDesktop = useIsDesktop();
  const location = useLocation();
  const { theme, toggleTheme } = useTheme();

  const [sidebarOpen, setSidebarOpen] = useState(isDesktop);
  const [avatarOpen, setAvatarOpen] = useState(false);

  const navItems =
    profile?.role === ROLES.Admin ? [...NAV_ITEMS, ...ADMIN_NAV_ITEMS, DASHBOARD_NAV_ITEM] : NAV_ITEMS;
  const currentLabel =
    navItems.find((item) => item.to === location.pathname)?.label ?? navItems[0].label;
  const userMenuLabel = profile
    ? `Menú de usuario: ${profile.fullName}${branchName ? ` · ${branchName}` : ''}`
    : 'Menú de usuario';

  const mobileSidebarOpen = sidebarOpen && !isDesktop;
  const showBackdrop = avatarOpen || mobileSidebarOpen;

  function closeMenus() {
    setAvatarOpen(false);
    if (!isDesktop) setSidebarOpen(false);
  }

  return (
    <div className="flex min-h-screen flex-col bg-page text-text">
      {showBackdrop && (
        <div
          className={`fixed inset-0 z-20 ${mobileSidebarOpen ? 'bg-slate-900/30' : ''}`}
          onClick={closeMenus}
        />
      )}

      <header className="sticky top-0 z-40 border-b border-border bg-surface">
        <div className="flex h-14 items-center gap-3 px-5">
          <button
            type="button"
            aria-label="Mostrar u ocultar módulos"
            onClick={() => {
              setSidebarOpen((open) => !open);
              setAvatarOpen(false);
            }}
            className="flex h-9 w-9 flex-none items-center justify-center rounded-lg text-text-2 hover:bg-surface-2"
          >
            <MenuIcon />
          </button>

          <div className="flex flex-none items-center gap-2 text-primary">
            <Logo size={22} />
            <Text as="span" variant="subheading">
              {BRANDING.name}
            </Text>
          </div>

          <Text as="span" variant="label" className="min-w-0 flex-1 truncate text-text-3">
            {currentLabel}
          </Text>

          <div className="flex flex-none items-center gap-1">
            <SyncStatus />

            <div className="relative">
              <button
                type="button"
                aria-label={userMenuLabel}
                aria-expanded={avatarOpen}
                onClick={() => {
                  setAvatarOpen((open) => !open);
                  if (!isDesktop) setSidebarOpen(false);
                }}
                className="flex items-center gap-2 rounded-lg px-1.5 py-1 text-text-3 hover:bg-surface-2"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-tint text-xs font-semibold text-primary">
                  {initials(profile?.fullName)}
                </span>
                <ChevronDownIcon />
              </button>

              {avatarOpen && (
                <div className="absolute right-0 top-11 z-10 w-64 overflow-hidden rounded-xl border border-border bg-surface shadow-lg">
                  <div className="flex flex-col gap-1.5 border-b border-border px-4 py-3">
                    <Text as="span" variant="body" className="font-semibold text-text">
                      {profile?.fullName}
                    </Text>
                    <div className="flex flex-wrap gap-1.5">
                      {profile && (
                        <span className="rounded-full bg-primary-tint px-2 py-0.5 text-xs font-medium text-primary">
                          {ROLE_LABEL[profile.role]}
                        </span>
                      )}
                      {branchName && (
                        <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs font-medium text-text-2">
                          {branchName}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col gap-0.5 p-1.5">
                    <button
                      type="button"
                      onClick={toggleTheme}
                      className="rounded-lg px-2.5 py-2 text-left text-sm text-text hover:bg-surface-2"
                    >
                      {theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}
                    </button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="justify-start"
                      onClick={() => void signOut()}
                    >
                      Cerrar sesión
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <div className="flex flex-1 items-start">
        {sidebarOpen && (
          <aside
            aria-label="Módulos"
            className={`z-30 flex w-64 flex-none flex-col gap-1 border-r border-border bg-surface p-2.5 ${
              isDesktop
                ? 'sticky top-14 h-[calc(100vh-56px)]'
                : 'fixed inset-y-14 left-0 h-[calc(100vh-56px)] overflow-y-auto'
            }`}
          >
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === ROUTES.HOME}
                className={sidebarLinkClassName}
              >
                <item.Icon />
                <span className="flex-1">{item.label}</span>
                {item.to === ROUTES.ALERTS && pendingAlertsCount > 0 && (
                  <span className="rounded-full bg-danger px-1.5 py-0.5 text-xs font-medium text-white">
                    {pendingAlertsCount}
                  </span>
                )}
              </NavLink>
            ))}
          </aside>
        )}

        <main className="flex min-w-0 flex-1 flex-col gap-6 px-5 py-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
