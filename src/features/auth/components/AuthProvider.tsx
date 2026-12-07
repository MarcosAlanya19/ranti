import type { ReactNode } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AUTH_STATUS } from '../constants';
import type { AuthStatus } from '../constants';
import { AuthContext } from '../context/AuthContext';
import type { Profile } from '../domain/profile';
import * as repository from '../repository';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>(AUTH_STATUS.Loading);
  const [ownProfile, setProfile] = useState<Profile | null>(null);
  const [selectedBranchUuid, setSelectedBranchUuid] = useState<string | null>(null);
  // Every screen reads the branch from the profile, so overriding it here switches the
  // whole app at once. Nothing ever writes profile.branchUuid back to the database.
  const profile = useMemo(
    () => (ownProfile && selectedBranchUuid ? { ...ownProfile, branchUuid: selectedBranchUuid } : ownProfile),
    [ownProfile, selectedBranchUuid],
  );
  const userUuidRef = useRef<string | null>(null);

  // Local-first: the local PowerSync row (already synced) is authoritative
  // for unblocking the UI offline. Network is a best-effort refresh unless
  // there is no local row yet (first-ever login), in which case it's required.
  const loadProfileForUser = useCallback(async (userUuid: string, isCancelled: () => boolean) => {
    userUuidRef.current = userUuid;

    let localProfile: Profile | null = null;
    try {
      localProfile = await repository.fetchLocalProfile(userUuid);
    } catch {
      localProfile = null;
    }
    let selectedBranch: string | null = null;
    try {
      selectedBranch = await repository.loadSelectedBranch(userUuid);
    } catch {
      selectedBranch = null;
    }
    if (isCancelled()) return;
    setSelectedBranchUuid(selectedBranch);

    if (localProfile) {
      setProfile(localProfile);
      setStatus(AUTH_STATUS.Authenticated);

      try {
        const remoteProfile = await repository.fetchProfile(userUuid);
        if (!isCancelled()) setProfile(remoteProfile);
      } catch {
        // Offline or network failure — keep the local profile, never regress the status.
      }
      return;
    }

    try {
      const remoteProfile = await repository.fetchProfile(userUuid);
      if (isCancelled()) return;
      setProfile(remoteProfile);
      setStatus(AUTH_STATUS.Authenticated);
    } catch {
      if (!isCancelled()) setStatus(AUTH_STATUS.ProfileUnavailable);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const isCancelled = () => cancelled;

    async function loadInitialSession() {
      let session;
      try {
        session = await repository.getSession();
      } catch {
        if (!cancelled) setStatus(AUTH_STATUS.Unauthenticated);
        return;
      }
      if (cancelled) return;

      if (!session) {
        setStatus(AUTH_STATUS.Unauthenticated);
        return;
      }

      try {
        await loadProfileForUser(session.user.id, isCancelled);
      } catch {
        if (!cancelled) setStatus(AUTH_STATUS.ProfileUnavailable);
      }
    }

    void loadInitialSession();

    const subscription = repository.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' && session) {
        loadProfileForUser(session.user.id, isCancelled).catch(() => {
          if (!cancelled) setStatus(AUTH_STATUS.ProfileUnavailable);
        });
      } else if (event === 'SIGNED_OUT') {
        userUuidRef.current = null;
        setProfile(null);
        setSelectedBranchUuid(null);
        setStatus(AUTH_STATUS.Unauthenticated);
      }
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [loadProfileForUser]);

  async function signIn(email: string, password: string) {
    await repository.signInWithPassword(email, password);
  }

  async function signOut() {
    await repository.signOut();
  }

  function selectBranch(branchUuid: string) {
    if (!profile) return;
    repository.saveSelectedBranch(profile.uuid, branchUuid);
    setSelectedBranchUuid(branchUuid);
  }

  async function refreshProfile() {
    if (!profile) return;
    const refreshed = await repository.fetchLocalProfile(profile.uuid);
    setProfile(refreshed);
  }

  async function retryProfileLoad() {
    const userUuid = userUuidRef.current;
    if (!userUuid) return;
    setStatus(AUTH_STATUS.Loading);
    try {
      await loadProfileForUser(userUuid, () => false);
    } catch {
      setStatus(AUTH_STATUS.ProfileUnavailable);
    }
  }

  return (
    <AuthContext.Provider
      value={{ status, profile, selectBranch, signIn, signOut, refreshProfile, retryProfileLoad }}
    >
      {children}
    </AuthContext.Provider>
  );
}
