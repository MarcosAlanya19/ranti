import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { AUTH_STATUS } from '../constants';
import type { AuthStatus } from '../constants';
import { AuthContext } from '../context/AuthContext';
import type { Profile } from '../domain/profile';
import * as repository from '../repository';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>(AUTH_STATUS.Loading);
  const [profile, setProfile] = useState<Profile | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadInitialSession() {
      const session = await repository.getSession();
      if (cancelled) return;

      if (!session) {
        setStatus(AUTH_STATUS.Unauthenticated);
        return;
      }

      const loadedProfile = await repository.fetchProfile(session.user.id);
      if (cancelled) return;

      setProfile(loadedProfile);
      setStatus(AUTH_STATUS.Authenticated);
    }

    void loadInitialSession();

    const subscription = repository.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' && session) {
        void repository.fetchProfile(session.user.id).then((loadedProfile) => {
          if (cancelled) return;
          setProfile(loadedProfile);
          setStatus(AUTH_STATUS.Authenticated);
        });
      } else if (event === 'SIGNED_OUT') {
        setProfile(null);
        setStatus(AUTH_STATUS.Unauthenticated);
      }
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  async function signIn(email: string, password: string) {
    await repository.signInWithPassword(email, password);
  }

  async function signOut() {
    await repository.signOut();
  }

  return (
    <AuthContext.Provider value={{ status, profile, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}
