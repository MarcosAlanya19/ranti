// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoredCrudEntry } from '@/lib/powersync';
import { FailedUploadsPage } from '../components/FailedUploadsPage';

// Real hook and repository; the database and the network are replaced.
const execute = vi.fn();
const retryStoredEntries = vi.fn();
const notifyError = vi.fn();
let rows: unknown[] = [];

vi.mock('@powersync/react', () => ({ useQuery: () => ({ data: rows, isLoading: false }) }));
vi.mock('@/lib/powersync', () => ({
  getPowerSync: () => ({ execute: (...args: unknown[]) => execute(...args) as unknown }),
  retryStoredEntries: (entries: StoredCrudEntry[]) => retryStoredEntries(entries) as unknown,
}));
vi.mock('@/shared/services/toast', () => ({
  notify: { success: vi.fn(), error: (message: string) => notifyError(message) as unknown },
}));

function row(id: string, total: number) {
  const payload = JSON.stringify([{ op: 'PUT', type: 'sales', id, data: { total_amount: total } }]);
  return { id, created_at: '2026-12-07T15:00:00Z', error_code: '42501', error_message: 'denied', payload };
}

const deletedIds = () =>
  execute.mock.calls.filter(([sql]) => String(sql).startsWith('DELETE')).map(([, parameters]) => (parameters as string[])[0]);

describe('FailedUploadsPage', () => {
  beforeEach(() => {
    execute.mockReset().mockResolvedValue(undefined);
    retryStoredEntries.mockReset();
    notifyError.mockReset();
    rows = [row('a', 10), row('b', 20)];
  });

  it('says so when there is nothing to recover', () => {
    rows = [];
    render(<FailedUploadsPage />);
    expect(screen.getByText('Todo está en orden')).toBeInTheDocument();
  });

  it('removes only what the server accepted', async () => {
    retryStoredEntries
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({ ok: false, isPermanent: true, code: '23503', message: 'fk' });
    const user = userEvent.setup();
    render(<FailedUploadsPage />);
    expect(screen.getByText('Venta de S/ 10.00')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Reintentar todos' }));

    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Un registro sigue siendo rechazado.'));
    expect(deletedIds()).toEqual(['a']);
  });

  it('keeps everything and stops when there is no connection', async () => {
    retryStoredEntries.mockResolvedValue({ ok: false, isPermanent: false, code: null, message: 'Failed to fetch' });
    const user = userEvent.setup();
    render(<FailedUploadsPage />);
    await user.click(screen.getByRole('button', { name: 'Reintentar todos' }));

    await waitFor(() => expect(notifyError).toHaveBeenCalledWith(expect.stringContaining('No hay conexión')));
    expect(retryStoredEntries).toHaveBeenCalledTimes(1);
    expect(execute).not.toHaveBeenCalled();
  });

  it('discards only after confirming', async () => {
    const user = userEvent.setup();
    render(<FailedUploadsPage />);
    await user.click(screen.getByRole('button', { name: 'Descartar Venta de S/ 20.00' }));
    expect(deletedIds()).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Confirmar' }));

    await waitFor(() => expect(deletedIds()).toEqual(['b']));
  });
});
