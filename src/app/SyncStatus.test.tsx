// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SyncStatus } from './SyncStatus';

const mockUseStatus = vi.fn();

vi.mock('@powersync/react', () => ({
  useStatus: () => mockUseStatus(),
}));

describe('SyncStatus', () => {
  it('renders the offline warning state when disconnected', () => {
    mockUseStatus.mockReturnValue({
      connected: false,
      dataFlowStatus: { uploading: false, downloading: false },
      lastSyncedAt: undefined,
    });

    render(<SyncStatus />);

    expect(screen.getByText('Sin conexión · local')).toBeInTheDocument();
  });

  it('renders the syncing state when connected and uploading/downloading', () => {
    mockUseStatus.mockReturnValue({
      connected: true,
      dataFlowStatus: { uploading: true, downloading: false },
      lastSyncedAt: undefined,
    });

    render(<SyncStatus />);

    expect(screen.getByText('Sincronizando…')).toBeInTheDocument();
  });

  it('renders the synced state, keeping the last-synced time in the tooltip only', () => {
    mockUseStatus.mockReturnValue({
      connected: true,
      dataFlowStatus: { uploading: false, downloading: false },
      lastSyncedAt: new Date('2026-07-11T20:30:00.000Z'),
    });

    render(<SyncStatus />);

    expect(screen.getByText('Sincronizado')).toBeInTheDocument();
    expect(screen.queryByText(/11 jul\. 2026/)).not.toBeInTheDocument();
    expect(screen.getByTitle(/Última sincronización: .*11 jul\. 2026/)).toBeInTheDocument();
  });
});
