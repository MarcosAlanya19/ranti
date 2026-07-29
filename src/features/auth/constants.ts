export const AUTH_STATUS = {
  Loading: 'loading',
  Authenticated: 'authenticated',
  Unauthenticated: 'unauthenticated',
  // Session exists but neither the local nor the network profile could be
  // read — a terminal state so the UI never hangs on an endless skeleton.
  ProfileUnavailable: 'profile-unavailable',
} as const;

export type AuthStatus = (typeof AUTH_STATUS)[keyof typeof AUTH_STATUS];
