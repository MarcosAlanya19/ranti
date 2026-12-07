// @vitest-environment jsdom
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WorkersPage } from '../components/WorkersPage';

const mockUseWorkers = vi.fn();
vi.mock('@/features/workers/hooks', () => ({ useWorkers: () => mockUseWorkers() }));
vi.mock('@/features/auth/hooks', () => ({ useAuth: () => ({ profile: { uuid: 'me' } }) }));

const ok = () => vi.fn().mockResolvedValue({ ok: true });
const ME = { uuid: 'me', fullName: 'Luis', role: 'admin', isActive: true, branchUuids: ['b1', 'b2'], email: 'l@x.pe' };
const ANA = { uuid: 'ana', fullName: 'Ana', role: 'seller', isActive: true, branchUuids: ['b1'], email: null };

function setup(overrides: Record<string, unknown> = {}) {
  const hook = {
    workers: [ME, ANA],
    branches: [
      { uuid: 'b1', name: 'Sede Centro' },
      { uuid: 'b2', name: 'Sede Mercado' },
    ],
    isLoading: false,
    error: null,
    reload: vi.fn(),
    isSaving: false,
    actionError: null,
    clearActionError: vi.fn(),
    createWorker: ok(),
    updateWorker: ok(),
    setWorkerActive: ok(),
    setWorkerPassword: ok(),
    ...overrides,
  };
  mockUseWorkers.mockReturnValue(hook);
  render(<WorkersPage />);
  return { hook, user: userEvent.setup() };
}

describe('WorkersPage', () => {
  beforeEach(() => mockUseWorkers.mockReset());

  it('lists role and branches, and never offers to deactivate yourself', () => {
    setup();

    expect(screen.getByRole('cell', { name: 'Sede Centro, Sede Mercado' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Desactivar a Ana' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Desactivar a Luis' })).not.toBeInTheDocument();
  });

  it('creates a worker with a role and branches', async () => {
    const { hook, user } = setup();
    await user.click(screen.getByRole('button', { name: 'Nuevo trabajador' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Nuevo trabajador' }));

    await user.type(dialog.getByLabelText('Nombre y apellido'), 'Rosa Quispe');
    await user.type(dialog.getByLabelText('Correo electrónico'), 'rosa@botica.pe');
    await user.type(dialog.getByLabelText('Contraseña temporal'), 'temporal-1');
    expect(dialog.getByRole('button', { name: 'Crear trabajador' })).toBeDisabled();
    await user.click(dialog.getByRole('checkbox', { name: 'Sede Mercado' }));
    await user.click(dialog.getByRole('button', { name: 'Crear trabajador' }));

    await waitFor(() =>
      expect(hook.createWorker).toHaveBeenCalledWith({
        fullName: 'Rosa Quispe',
        email: 'rosa@botica.pe',
        password: 'temporal-1',
        role: 'seller',
        branchUuids: ['b2'],
      }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('edits role and branches without asking for email or password', async () => {
    const { hook, user } = setup();
    await user.click(screen.getByRole('button', { name: 'Editar a Ana' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Editar trabajador' }));

    expect(dialog.queryByLabelText('Correo electrónico')).not.toBeInTheDocument();
    await user.selectOptions(dialog.getByLabelText('Rol'), 'admin');
    await user.click(dialog.getByRole('checkbox', { name: 'Sede Mercado' }));
    await user.click(dialog.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() =>
      expect(hook.updateWorker).toHaveBeenCalledWith('ana', {
        fullName: 'Ana',
        role: 'admin',
        branchUuids: ['b1', 'b2'],
      }),
    );
  });

  it('asks before deactivating', async () => {
    const { hook, user } = setup();
    await user.click(screen.getByRole('button', { name: 'Desactivar a Ana' }));
    expect(hook.setWorkerActive).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Confirmar' }));

    expect(hook.setWorkerActive).toHaveBeenCalledWith('ana', false);
  });

  it('keeps the form open with the reason when saving fails', async () => {
    const { user } = setup({
      updateWorker: vi.fn().mockResolvedValue({ ok: false }),
      actionError: new Error('Asigna al menos una sede.'),
    });
    await user.click(screen.getByRole('button', { name: 'Editar a Ana' }));
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    const dialog = within(screen.getByRole('dialog', { name: 'Editar trabajador' }));
    expect(dialog.getByRole('alert')).toHaveTextContent('Asigna al menos una sede.');
  });
});
