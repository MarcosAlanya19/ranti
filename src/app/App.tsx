import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, LoginPage, RequireAuth } from '@/features/auth/components';
import { ROUTES } from '@/shared/constants';
import { Toaster } from '@/shared/services/toast';
import { HomePage } from './HomePage';

export function App() {
  return (
    <BrowserRouter>
      <Toaster richColors position="top-right" />
      <AuthProvider>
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
          <Route path="*" element={<Navigate to={ROUTES.HOME} replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
