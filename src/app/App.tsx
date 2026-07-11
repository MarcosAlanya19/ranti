import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, LoginPage, RequireAuth } from '@/features/auth/components';
import { InventoryPage } from '@/features/inventory/components';
import { PosPage } from '@/features/sales/components';
import { ROUTES } from '@/shared/constants';
import { Toaster } from '@/shared/services/toast';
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
              path={ROUTES.HOME}
              element={
                <RequireAuth>
                  <HomePage />
                </RequireAuth>
              }
            />
            <Route
              path={ROUTES.SALES}
              element={
                <RequireAuth>
                  <PosPage />
                </RequireAuth>
              }
            />
            <Route
              path={ROUTES.INVENTORY}
              element={
                <RequireAuth>
                  <InventoryPage />
                </RequireAuth>
              }
            />
            <Route path="*" element={<Navigate to={ROUTES.HOME} replace />} />
          </Routes>
        </SystemProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
