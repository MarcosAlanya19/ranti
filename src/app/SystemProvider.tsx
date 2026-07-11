import { PowerSyncContext } from '@powersync/react';
import type { ReactNode } from 'react';
import { useEffect } from 'react';
import { AUTH_STATUS, useAuth } from '@/features/auth/hooks';
import { connectPowerSync, disconnectPowerSync, getPowerSync } from '@/lib/powersync';

// Must be rendered inside AuthProvider (see app/App.tsx) — depends on useAuth().
export function SystemProvider({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const db = getPowerSync();

  useEffect(() => {
    if (status === AUTH_STATUS.Authenticated) {
      void connectPowerSync();
    } else if (status === AUTH_STATUS.Unauthenticated) {
      // keep local data on sign-out — never disconnectAndClear()
      void disconnectPowerSync();
    }
  }, [status]);

  return <PowerSyncContext.Provider value={db}>{children}</PowerSyncContext.Provider>;
}
