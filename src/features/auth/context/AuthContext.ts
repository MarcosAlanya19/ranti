import { createContext } from 'react';
import type { AuthStatus } from '../constants';
import type { Profile } from '../domain/profile';

export interface AuthContextValue {
  status: AuthStatus;
  profile: Profile | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
