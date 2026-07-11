import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { Skeleton } from '@/shared/components';
import { ROUTES, ROLES } from '@/shared/constants';
import { AUTH_STATUS } from '../constants';
import type { Role } from '../domain/profile';
import { isAdmin } from '../domain/profile';
import { useAuth } from '../hooks';

interface RequireAuthProps {
  children: ReactNode;
  role?: Role;
}

export function RequireAuth({ children, role }: RequireAuthProps) {
  const { status, profile } = useAuth();

  if (status === AUTH_STATUS.Loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-8">
        <div className="w-full max-w-sm space-y-4">
          <Skeleton className="h-8 w-2/3" />
          <Skeleton lines={3} />
        </div>
      </div>
    );
  }

  if (status === AUTH_STATUS.Unauthenticated || !profile) {
    return <Navigate to={ROUTES.LOGIN} replace />;
  }

  const roleMismatch =
    role !== undefined && (role === ROLES.Admin ? !isAdmin(profile) : profile.role !== role);
  if (roleMismatch) {
    return <Navigate to={ROUTES.HOME} replace />;
  }

  return <>{children}</>;
}
