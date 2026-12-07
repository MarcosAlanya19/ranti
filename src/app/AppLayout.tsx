import { useEffect, useState, type ComponentType } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { ALERT_SEVERITY, alertSeverity } from '@/features/alerts/domain';
import type { AlertSeverity } from '@/features/alerts/domain';
import { usePendingAlertsCount, usePendingAlertsPreview } from '@/features/alerts/hooks';
import { useAssignedBranches, useAuth, useBranchName, useRoleLabel } from '@/features/auth/hooks';
import { BRANDING } from '@/shared/branding';
import { Button, Logo, Text } from '@/shared/components/ui';
import { ROLES, ROUTES } from '@/shared/constants';
import { useIsDesktop, useTheme } from '@/shared/hooks';
import { FailedUploadsWarning } from './FailedUploadsWarning';
import {
  ArrowDownTrayIcon,
  BellIcon,
  BoxIcon,
  CartIcon,
  ChartIcon,
  ChevronDownIcon,
  ClipboardCheckIcon,
  LayersIcon,
  ListIcon,
  MapPinIcon,
  MenuIcon,
  SlidersIcon,
  StackIcon,
  TagIcon,
  UsersIcon,
} from './icons';
import { StoragePersistenceWarning } from './StoragePersistenceWarning';
import { SyncStatus } from './SyncStatus';

const BELL_PREVIEW_SEVERITY_CLASSES: Record<AlertSeverity, string> = {
  [ALERT_SEVERITY.Danger]: 'bg-danger/15 text-danger',
  [ALERT_SEVERITY.Warning]: 'bg-warning/15 text-warning',
  [ALERT_SEVERITY.Success]: 'bg-success/15 text-success',
  [ALERT_SEVERITY.None]: 'bg-nav-active text-nav-text-2',
};

function daysRemainingLabel(daysRemaining: number): string {
  return daysRemaining < 0
    ? `Vencido hace ${Math.abs(daysRemaining)} días`
    : `${daysRemaining} días`;
}

type NavIcon = ComponentType<{ size?: number }>;

interface SidebarNavItem {
  to: ROUTES;
  title: string;
  Icon: NavIcon;
  adminOnly?: boolean;
}

interface SidebarNavGroup {
  label: string;
  items: SidebarNavItem[];
}

const NAV_GROUPS: SidebarNavGroup[] = [
  {
    label: 'Ventas',
    items: [
      {
        to: ROUTES.SALES,
        title: 'Punto de venta',
        Icon: CartIcon,
      },
    ],
  },
  {
    label: 'Inventario',
    items: [
      {
        to: ROUTES.PRODUCTS,
        title: 'Productos',
        Icon: TagIcon,
        adminOnly: true,
      },
      {
        to: ROUTES.CATEGORIES,
        title: 'Categorías',
        Icon: LayersIcon,
        adminOnly: true,
      },
      {
        to: ROUTES.BRANDS,
        title: 'Marcas',
        Icon: BoxIcon,
        adminOnly: true,
      },
      {
        to: ROUTES.STOCK,
        title: 'Stock',
        Icon: StackIcon,
      },
      {
        to: ROUTES.ENTRIES,
        title: 'Entradas',
        Icon: ArrowDownTrayIcon,
      },
      {
        to: ROUTES.ADJUSTMENTS,
        title: 'Ajustes',
        Icon: SlidersIcon,
        adminOnly: true,
      },
      {
        to: ROUTES.AUDIT,
        title: 'Auditoría',
        Icon: ClipboardCheckIcon,
        adminOnly: true,
      },
      {
        to: ROUTES.KARDEX,
        title: 'Kardex',
        Icon: ListIcon,
      },
    ],
  },
  {
    label: 'Análisis',
    items: [
      {
        to: ROUTES.DASHBOARD,
        title: 'Dashboard',
        Icon: ChartIcon,
        adminOnly: true,
      },
    ],
  },
  {
    label: 'Administración',
    items: [
      {
        to: ROUTES.WORKERS,
        title: 'Trabajadores',
        Icon: UsersIcon,
        adminOnly: true,
      },
      {
        to: ROUTES.BRANCHES,
        title: 'Sedes',
        Icon: MapPinIcon,
        adminOnly: true,
      },
    ],
  },
];

function visibleNavGroups(isAdmin: boolean): SidebarNavGroup[] {
  return NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.adminOnly || isAdmin),
  })).filter((group) => group.items.length > 0);
}

function sidebarItemClassName(isActive: boolean): string {
  const base = 'flex items-center gap-3 rounded-lg px-2.5 py-2 transition-colors';
  return isActive
    ? `${base} bg-nav-active text-nav-text`
    : `${base} text-nav-text-2 hover:bg-nav-active/70`;
}

interface SidebarItemProps {
  item: SidebarNavItem;
  open: boolean;
  onNavigate: () => void;
}

function SidebarItem({ item, open, onNavigate }: SidebarItemProps) {
  return (
    <NavLink
      to={item.to}
      tabIndex={open ? undefined : -1}
      onClick={onNavigate}
      className={({ isActive }) => sidebarItemClassName(isActive)}
    >
      {({ isActive }) => (
        <>
          <span
            className={`flex h-9 w-9 flex-none items-center justify-center rounded-lg ${isActive ? 'text-nav-text' : 'text-nav-text-2'}`}
          >
            <item.Icon size={18} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <Text
              as="span"
              variant="label"
              className={`truncate font-medium ${isActive ? 'text-nav-text!' : 'text-nav-text-2!'}`}
            >
              {item.title}
            </Text>
          </span>
        </>
      )}
    </NavLink>
  );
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
  const { profile, selectBranch, signOut } = useAuth();
  const assignedBranches = useAssignedBranches(profile?.uuid);
  const branchName = useBranchName(profile?.branchUuid);
  const roleLabel = useRoleLabel(profile?.role);
  const pendingAlertsCount = usePendingAlertsCount();
  const pendingAlertsPreview = usePendingAlertsPreview();
  const { theme, toggleTheme } = useTheme();
  const isDesktop = useIsDesktop();

  const [sidebarOpen, setSidebarOpen] = useState(isDesktop);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);

  const isAdmin = profile?.role === ROLES.Admin;
  const navGroups = visibleNavGroups(isAdmin);
  const userMenuLabel = profile
    ? `Menú de usuario: ${profile.fullName}${branchName ? ` · ${branchName}` : ''}`
    : 'Menú de usuario';

  const overlaySidebarOpen = sidebarOpen && !isDesktop;
  const showBackdrop = avatarOpen || bellOpen || overlaySidebarOpen;

  function closeMenus() {
    setAvatarOpen(false);
    setBellOpen(false);
    setSidebarOpen(false);
  }

  function closeSidebarOnMobile() {
    if (!isDesktop) setSidebarOpen(false);
  }

  useEffect(() => {
    if (!avatarOpen && !bellOpen && !overlaySidebarOpen) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setAvatarOpen(false);
        setBellOpen(false);
        if (!isDesktop) setSidebarOpen(false);
      }
    }
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [avatarOpen, bellOpen, overlaySidebarOpen, isDesktop]);

  return (
    <div className="flex min-h-screen flex-col bg-page text-text">
      {showBackdrop && (
        <div
          className={`fixed inset-0 z-20 ${sidebarOpen ? 'animate-backdrop-in bg-slate-900/30 motion-reduce:animate-none' : ''}`}
          onClick={closeMenus}
        />
      )}

      <header className="sticky top-0 z-40 border-b border-nav-border bg-nav">
        <div className="flex h-14 justify-between items-center gap-3 px-5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Mostrar u ocultar módulos"
              onClick={() => {
                setSidebarOpen((open) => !open);
                setAvatarOpen(false);
              }}
              className="flex h-9 w-9 flex-none items-center justify-center rounded-lg text-nav-text-2 hover:bg-nav-active hover:text-nav-text"
            >
              <MenuIcon />
            </button>

            <div className="flex flex-none items-center gap-2 text-nav-text">
              <Logo size={22} />
              <Text as="span" variant="subheading" className="text-nav-text!">
                {BRANDING.name}
              </Text>
            </div>
          </div>

          <div className="flex flex-none items-center gap-1">
            <div className="relative">
              <Button
                variant="ghost"
                size="icon"
                aria-label="Notificaciones"
                aria-expanded={bellOpen}
                className="relative text-nav-text-2! hover:bg-nav-active! hover:text-nav-text"
                onClick={() => {
                  setBellOpen((open) => !open);
                  setAvatarOpen(false);
                  closeSidebarOnMobile();
                }}
              >
                <BellIcon />
                {pendingAlertsCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-medium text-white">
                    {pendingAlertsCount}
                  </span>
                )}
              </Button>

              {bellOpen && (
                <div className="absolute right-0 top-11 z-10 w-72 origin-top-right animate-dropdown-in overflow-hidden rounded-xl border border-nav-border bg-nav-2 shadow-lg motion-reduce:animate-none">
                  <div className="flex flex-col gap-0.5 p-1.5">
                    {pendingAlertsPreview.length === 0 ? (
                      <Text
                        as="p"
                        variant="label"
                        className="px-2.5 py-3 text-center font-normal text-nav-text-2!"
                      >
                        No hay alertas pendientes
                      </Text>
                    ) : (
                      pendingAlertsPreview.map((alert) => (
                        <div
                          key={alert.uuid}
                          className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2"
                        >
                          <span className="min-w-0 flex-1 truncate text-sm text-nav-text">
                            {alert.productName}
                          </span>
                          <span
                            className={`flex-none rounded-full px-2 py-0.5 text-xs font-medium ${BELL_PREVIEW_SEVERITY_CLASSES[alertSeverity(alert.daysRemaining)]}`}
                          >
                            {daysRemainingLabel(alert.daysRemaining)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                  <NavLink
                    to={ROUTES.STOCK}
                    onClick={closeMenus}
                    className="block border-t border-nav-border px-3 py-2 text-center text-sm font-medium text-nav-text hover:bg-nav-active"
                  >
                    Ver todas las alertas
                  </NavLink>
                </div>
              )}
            </div>

            <FailedUploadsWarning />
            <StoragePersistenceWarning />
            <SyncStatus />

            {branchName && (
              <div className="hidden flex-none items-center gap-1.5 rounded-lg bg-nav-active px-2.5 py-1.5 text-nav-text-2 md:flex">
                <MapPinIcon size={13} />
                <Text as="span" variant="label" className="text-nav-text! font-medium">
                  {branchName}
                </Text>
              </div>
            )}

            <div className="relative">
              <button
                type="button"
                aria-label={userMenuLabel}
                aria-expanded={avatarOpen}
                onClick={() => {
                  setAvatarOpen((open) => !open);
                  setBellOpen(false);
                  closeSidebarOnMobile();
                }}
                className="flex items-center gap-2 rounded-lg px-1.5 py-1 text-nav-text-2 hover:bg-nav-active hover:text-nav-text"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-nav-active text-xs font-semibold text-nav-text">
                  {initials(profile?.fullName)}
                </span>
                <ChevronDownIcon />
              </button>

              {avatarOpen && (
                <div className="absolute right-0 top-11 z-10 w-64 origin-top-right animate-dropdown-in overflow-hidden rounded-xl border border-nav-border bg-nav-2 shadow-lg motion-reduce:animate-none">
                  <div className="flex flex-col gap-1.5 border-b border-nav-border px-4 py-3">
                    <Text as="span" variant="body" className="font-semibold text-nav-text!">
                      {profile?.fullName}
                    </Text>
                    <div className="flex flex-wrap gap-1.5">
                      {profile && (
                        <span className="rounded-full bg-nav-active px-2 py-0.5 text-xs font-medium text-nav-text">
                          {roleLabel}
                        </span>
                      )}
                      {branchName && (
                        <span className="rounded-full bg-nav-active/60 px-2 py-0.5 text-xs font-medium text-nav-text-2">
                          {branchName}
                        </span>
                      )}
                    </div>
                  </div>
                  {assignedBranches.length > 1 && (
                    <div
                      role="group"
                      aria-label="Cambiar de sede"
                      className="flex flex-col gap-0.5 border-b border-nav-border p-1.5"
                    >
                      {assignedBranches.map((branch) => {
                        const isCurrent = branch.uuid === profile?.branchUuid;
                        return (
                          <button
                            key={branch.uuid}
                            type="button"
                            aria-pressed={isCurrent}
                            onClick={() => {
                              selectBranch(branch.uuid);
                              setAvatarOpen(false);
                            }}
                            className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-nav-active ${
                              isCurrent ? 'bg-nav-active font-medium text-nav-text' : 'text-nav-text-2'
                            }`}
                          >
                            <MapPinIcon size={13} />
                            {branch.name}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <div className="flex flex-col gap-0.5 p-1.5">
                    <Link
                      to={ROUTES.PROFILE}
                      onClick={() => setAvatarOpen(false)}
                      className="rounded-lg px-2.5 py-2 text-left text-sm text-nav-text hover:bg-nav-active"
                    >
                      Mi perfil
                    </Link>
                    <button
                      type="button"
                      onClick={toggleTheme}
                      className="rounded-lg px-2.5 py-2 text-left text-sm text-nav-text hover:bg-nav-active"
                    >
                      {theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}
                    </button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="justify-start text-nav-text-2! hover:bg-nav-active! hover:text-nav-text"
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

      <div className="flex flex-1">
        <aside
          aria-label="Módulos"
          aria-hidden={!sidebarOpen}
          className={`z-30 overflow-hidden bg-nav transition-[width,transform] duration-300 ease-in-out motion-reduce:transition-none ${
            isDesktop
              ? `sticky top-14 h-[calc(100vh-56px)] flex-none ${sidebarOpen ? 'w-72' : 'w-0'}`
              : `fixed inset-y-14 left-0 h-[calc(100vh-56px)] w-72 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full pointer-events-none'}`
          }`}
        >
          <nav className="flex h-full w-72 flex-col gap-4 overflow-y-auto border-r border-nav-border p-3">
            {navGroups.map((group) => (
              <div key={group.label} className="flex flex-col gap-1">
                <Text
                  as="span"
                  variant="label"
                  className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-nav-text-2!"
                >
                  {group.label}
                </Text>
                {group.items.map((item) => (
                  <SidebarItem
                    key={item.to}
                    item={item}
                    open={sidebarOpen}
                    onNavigate={closeSidebarOnMobile}
                  />
                ))}
              </div>
            ))}
          </nav>
        </aside>

        <main className="flex min-w-0 flex-1 flex-col gap-6 px-5 py-6">
          {/* Remounts on a branch change: a half-filled form or cart of one branch must
              never be saved in another. */}
          <Outlet key={profile?.branchUuid} />
        </main>
      </div>
    </div>
  );
}
