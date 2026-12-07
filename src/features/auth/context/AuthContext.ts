import { createContext } from 'react';
import type { AuthStatus } from '../constants';
import type { Profile } from '../domain/profile';

export interface AuthContextValue {
  status: AuthStatus;
  // branchUuid is the branch the user is WORKING in: the one chosen with selectBranch
  // if they have several, their own otherwise.
  profile: Profile | null;
  selectBranch: (branchUuid: string) => void;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  // Re-reads the local profile row — called after a successful profile edit
  // (e.g. renaming) so the AppLayout dropdown reflects it immediately.
  refreshProfile: () => Promise<void>;
  // Re-runs the local-first/network-refresh profile load for the current
  // session — used by the ProfileUnavailable terminal state's "Reintentar".
  retryProfileLoad: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
