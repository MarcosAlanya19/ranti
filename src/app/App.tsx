import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AlertsInbox } from '@/features/alerts/components';
import { AuthProvider, LoginPage, RequireAuth } from '@/features/auth/components';
import { InventoryPage } from '@/features/inventory/components';
import { PosPage } from '@/features/sales/components';
import { ROUTES } from '@/shared/constants';
import { Toaster } from '@/shared/services/toast';
import { AppLayout } from './AppLayout';
import { HomePage } from './HomePage';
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
              <Route path={ROUTES.HOME} element={<HomePage />} />
              <Route path={ROUTES.SALES} element={<PosPage />} />
              <Route path={ROUTES.INVENTORY} element={<InventoryPage />} />
              <Route path={ROUTES.ALERTS} element={<AlertsInbox />} />
            </Route>
            <Route path="*" element={<Navigate to={ROUTES.HOME} replace />} />
          </Routes>
        </SystemProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
