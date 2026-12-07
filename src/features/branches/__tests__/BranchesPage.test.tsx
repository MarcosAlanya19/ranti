// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BranchesPage } from '../components/BranchesPage';

// Real hook and repository; only Supabase is replaced.
const rpc = vi.fn();
const TABLE_ROWS: Record<string, unknown[]> = {
  branches: [{ uuid: 'b1', name: 'Sede Centro', address: null }],
  profile_branches: [
    { profile_uuid: 'ana', branch_uuid: 'b1' },
    { profile_uuid: 'left', branch_uuid: 'b1' },
  ],
  // Only active workers: 'left' no longer works there.
  profiles: [{ uuid: 'ana' }],
};

vi.mock('@/lib/supabase', () => {
  const query = (table: string) => {
    const result = Promise.resolve({ data: TABLE_ROWS[table], error: null });
    const chain: unknown = Object.assign(result, {
      select: () => chain,
      is: () => chain,
      eq: () => chain,
      order: () => chain,
    });
    return chain;
  };
  return { supabase: { from: query, rpc: (...args: unknown[]) => rpc(...args) as unknown } };
});
vi.mock('@/shared/services/toast', () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

describe('BranchesPage', () => {
  beforeEach(() => {
    rpc.mockReset().mockResolvedValue({ error: null });
  });

  it('lists each branch with its active workers', async () => {
    render(<BranchesPage />);

    expect(await screen.findByText('Sede Centro')).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: '1' })).toBeInTheDocument();
  });

  it('creates a branch', async () => {
    const user = userEvent.setup();
    render(<BranchesPage />);
    await user.click(screen.getByRole('button', { name: 'Nueva sede' }));
    await user.type(screen.getByLabelText('Nombre'), 'Sede Norte');
    await user.click(screen.getByRole('button', { name: 'Crear sede' }));

    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith('save_branch', { p_uuid: null, p_name: 'Sede Norte', p_address: '' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('edits an existing branch by its uuid', async () => {
    const user = userEvent.setup();
    render(<BranchesPage />);
    await user.click(await screen.findByRole('button', { name: 'Editar Sede Centro' }));
    await user.type(screen.getByLabelText('Dirección (opcional)'), 'Jr. Razuhuillca 1');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith('save_branch', {
        p_uuid: 'b1',
        p_name: 'Sede Centro',
        p_address: 'Jr. Razuhuillca 1',
      }),
    );
  });

  it('keeps the form open and shows why the name was refused', async () => {
    rpc.mockResolvedValue({ error: { code: 'P0001', message: 'Ya existe una sede con ese nombre.' } });
    const user = userEvent.setup();
    render(<BranchesPage />);
    await user.click(screen.getByRole('button', { name: 'Nueva sede' }));
    await user.type(screen.getByLabelText('Nombre'), 'sede centro');
    await user.click(screen.getByRole('button', { name: 'Crear sede' }));

    expect(await screen.findByText('Ya existe una sede con ese nombre.')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Nueva sede' })).toBeInTheDocument();
  });
});
