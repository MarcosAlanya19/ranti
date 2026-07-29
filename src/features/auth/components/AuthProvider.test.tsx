// @vitest-environment jsdom
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ROLES } from '@/shared/constants';
import { AUTH_STATUS } from '../constants';
import { useAuth } from '../hooks';
import { AuthProvider } from './AuthProvider';

const mockGetSession = vi.fn();
const mockFetchLocalProfile = vi.fn();
const mockFetchProfile = vi.fn();
const mockOnAuthStateChange = vi.fn();

vi.mock('../repository', () => ({
  getSession: () => mockGetSession(),
  fetchLocalProfile: (uuid: string) => mockFetchLocalProfile(uuid),
  fetchProfile: (uuid: string) => mockFetchProfile(uuid),
  onAuthStateChange: (cb: (event: AuthChangeEvent, session: Session | null) => void) =>
    mockOnAuthStateChange(cb),
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
}));

const SESSION = { user: { id: 'u1' } } as unknown as Session;

function Probe() {
  const { status, profile } = useAuth();
  return (
    <div>
      <span data-testid="status">{status}</span>
      <span data-testid="profile">{profile?.fullName ?? ''}</span>
    </div>
  );
}

function renderProvider() {
  return render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mockOnAuthStateChange.mockReturnValue({ unsubscribe: vi.fn() });
});

describe('AuthProvider boot flow', () => {
  it('authenticates from the local profile when the network fetch fails (offline)', async () => {
    mockGetSession.mockResolvedValue(SESSION);
    mockFetchLocalProfile.mockResolvedValue({
      uuid: 'u1',
      branchUuid: 'b1',
      role: ROLES.Seller,
      fullName: 'Ana Local',
    });
    mockFetchProfile.mockRejectedValue(new Error('network down'));

    renderProvider();

    await waitFor(() =>
      expect(screen.getByTestId('status')).toHaveTextContent(AUTH_STATUS.Authenticated),
    );
    expect(screen.getByTestId('profile')).toHaveTextContent('Ana Local');
  });

  it('reaches ProfileUnavailable (never an endless loading state) when neither local nor network resolve', async () => {
    mockGetSession.mockResolvedValue(SESSION);
    mockFetchLocalProfile.mockRejectedValue(new Error('no local row'));
    mockFetchProfile.mockRejectedValue(new Error('network down'));

    renderProvider();

    await waitFor(() =>
      expect(screen.getByTestId('status')).toHaveTextContent(AUTH_STATUS.ProfileUnavailable),
    );
  });

  it('falls back to the network profile on first-ever login with no local row yet', async () => {
    mockGetSession.mockResolvedValue(SESSION);
    mockFetchLocalProfile.mockRejectedValue(new Error('no local row'));
    mockFetchProfile.mockResolvedValue({
      uuid: 'u1',
      branchUuid: 'b1',
      role: ROLES.Seller,
      fullName: 'Ana Remote',
    });

    renderProvider();

    await waitFor(() =>
      expect(screen.getByTestId('status')).toHaveTextContent(AUTH_STATUS.Authenticated),
    );
    expect(screen.getByTestId('profile')).toHaveTextContent('Ana Remote');
  });
});
