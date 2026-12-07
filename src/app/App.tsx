import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, LoginPage, RequireAuth } from '@/features/auth/components';
import { BranchesPage } from '@/features/branches/components';
import { BrandsPage } from '@/features/brands/components';
import { CategoriesPage } from '@/features/categories/components';
import { DashboardPage } from '@/features/dashboard/components';
import {
  AdjustmentsPage,
  AuditPage,
  EntriesPage,
  KardexPage,
  StockView,
} from '@/features/inventory/components';
import { ProductsPage } from '@/features/products/components';
import { ProfilePage } from '@/features/profile/components';
import { PosPage } from '@/features/sales/components';
import { FailedUploadsPage } from '@/features/uploads/components';
import { WorkersPage } from '@/features/workers/components';
import { ROLES, ROUTES } from '@/shared/constants';
import { Toaster } from '@/shared/services/toast';
import { AppLayout } from './AppLayout';
import { SystemProvider } from './SystemProvider';

export function App() {
  return (
    <BrowserRouter>
      <Toaster richColors position="top-right" />
      <AuthProvider>
        <SystemProvider>
          <Routes>
            <Route path={ROUTES.LOGIN} element={<LoginPage />} />
            <Route
              element={
                <RequireAuth>
                  <AppLayout />
                </RequireAuth>
              }
            >
              {/* Inicio was redundant with Punto de venta — land there instead. */}
              <Route path={ROUTES.HOME} element={<Navigate to={ROUTES.SALES} replace />} />
              <Route path={ROUTES.SALES} element={<PosPage />} />
              <Route path={ROUTES.STOCK} element={<StockView />} />
              <Route path={ROUTES.ENTRIES} element={<EntriesPage />} />
              <Route
                path={ROUTES.ADJUSTMENTS}
                element={
                  <RequireAuth role={ROLES.Admin}>
                    <AdjustmentsPage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.AUDIT}
                element={
                  <RequireAuth role={ROLES.Admin}>
                    <AuditPage />
                  </RequireAuth>
                }
              />
              <Route path={ROUTES.KARDEX} element={<KardexPage />} />
              <Route path={ROUTES.PROFILE} element={<ProfilePage />} />
              <Route path={ROUTES.FAILED_UPLOADS} element={<FailedUploadsPage />} />
              {/* Old tab-hub bookmark — redirects to the first of the four destinations. */}
              <Route path={ROUTES.INVENTORY} element={<Navigate to={ROUTES.ENTRIES} replace />} />
              {/* Alertas is fused into Stock's Alerta column/action now — redirect old bookmarks. */}
              <Route path={ROUTES.ALERTS} element={<Navigate to={ROUTES.STOCK} replace />} />
              <Route
                path={ROUTES.DASHBOARD}
                element={
                  <RequireAuth role={ROLES.Admin}>
                    <DashboardPage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.PRODUCTS}
                element={
                  <RequireAuth role={ROLES.Admin}>
                    <ProductsPage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.BRANCHES}
                element={
                  <RequireAuth role={ROLES.Admin}>
                    <BranchesPage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.WORKERS}
                element={
                  <RequireAuth role={ROLES.Admin}>
                    <WorkersPage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.BRANDS}
                element={
                  <RequireAuth role={ROLES.Admin}>
                    <BrandsPage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.CATEGORIES}
                element={
                  <RequireAuth role={ROLES.Admin}>
                    <CategoriesPage />
                  </RequireAuth>
                }
              />
            </Route>
            <Route path="*" element={<Navigate to={ROUTES.HOME} replace />} />
          </Routes>
        </SystemProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
