// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ProfilePage } from '../components/ProfilePage';

const mockUseProfileSettings = vi.fn();

vi.mock('@/features/profile/hooks', () => ({
  useProfileSettings: () => mockUseProfileSettings(),
}));

vi.mock('@/features/auth/hooks', () => ({
  useBranchName: () => 'Sucursal Centro',
  useRoleLabel: () => 'Vendedor',
}));

const PROFILE = {
  uuid: 'user-1',
  branchUuid: 'branch-1',
  role: 'seller',
  fullName: 'Ana Torres',
};

function baseHook(overrides: Record<string, unknown> = {}) {
  return {
    profile: PROFILE,
    email: 'ana.torres@farmacia.pe',
    saveName: vi.fn().mockResolvedValue({ ok: true, value: true }),
    isSavingName: false,
    requestEmailChange: vi.fn().mockResolvedValue({ ok: true, value: true }),
    isChangingEmail: false,
    updatePassword: vi.fn().mockResolvedValue({ ok: true, value: true }),
    isChangingPassword: false,
    ...overrides,
  };
}

describe('ProfilePage', () => {
  it('shows the page title and description', () => {
    mockUseProfileSettings.mockReturnValue(baseHook());
    render(<ProfilePage />);

    expect(screen.getByRole('heading', { name: 'Mi perfil' })).toBeInTheDocument();
  });

  it('pre-fills the name field with the current full name', () => {
    mockUseProfileSettings.mockReturnValue(baseHook());
    render(<ProfilePage />);

    expect(screen.getByDisplayValue('Ana Torres')).toBeInTheDocument();
  });

  it('shows the read-only role and sede with the admin-only hint', () => {
    mockUseProfileSettings.mockReturnValue(baseHook());
    render(<ProfilePage />);

    expect(screen.getByText('Vendedor')).toBeInTheDocument();
    expect(screen.getByText('Sucursal Centro')).toBeInTheDocument();
    expect(
      screen.getByText('Solo un administrador puede cambiar estos datos.'),
    ).toBeInTheDocument();
  });

  it('shows a validation error when the name is cleared below the minimum length', async () => {
    mockUseProfileSettings.mockReturnValue(baseHook());
    const user = userEvent.setup();
    render(<ProfilePage />);

    await user.clear(screen.getByLabelText('Nombre completo'));
    await user.type(screen.getByLabelText('Nombre completo'), 'An');
    await user.tab();

    expect(
      await screen.findByText('El nombre debe tener al menos 3 caracteres'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeDisabled();
  });

  it('calls saveName with the typed name on submit', async () => {
    const saveName = vi.fn().mockResolvedValue({ ok: true, value: true });
    mockUseProfileSettings.mockReturnValue(baseHook({ saveName }));
    const user = userEvent.setup();
    render(<ProfilePage />);

    await user.clear(screen.getByLabelText('Nombre completo'));
    await user.type(screen.getByLabelText('Nombre completo'), 'Ana María Torres');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(saveName).toHaveBeenCalledWith('Ana María Torres');
  });

  it('opens the email modal with the confirmation copy when "Cambiar correo" is clicked', async () => {
    mockUseProfileSettings.mockReturnValue(baseHook());
    const user = userEvent.setup();
    render(<ProfilePage />);

    await user.click(screen.getByRole('button', { name: 'Cambiar correo' }));

    expect(screen.getByRole('dialog', { name: 'Cambiar correo' })).toBeInTheDocument();
    expect(
      screen.getByText(/enviaremos un enlace de confirmación al nuevo correo/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Requiere conexión a internet/)).toBeInTheDocument();
  });

  it('calls requestEmailChange with the new email on submit', async () => {
    const requestEmailChange = vi.fn().mockResolvedValue({ ok: true, value: true });
    mockUseProfileSettings.mockReturnValue(baseHook({ requestEmailChange }));
    const user = userEvent.setup();
    render(<ProfilePage />);

    await user.click(screen.getByRole('button', { name: 'Cambiar correo' }));
    await user.type(screen.getByLabelText('Nuevo correo electrónico'), 'nueva@farmacia.pe');
    await user.click(screen.getByRole('button', { name: 'Enviar enlace de confirmación' }));

    expect(requestEmailChange).toHaveBeenCalledWith('nueva@farmacia.pe');
  });

  it('opens the password modal and shows a mismatch error', async () => {
    mockUseProfileSettings.mockReturnValue(baseHook());
    const user = userEvent.setup();
    render(<ProfilePage />);

    await user.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));
    expect(screen.getByRole('dialog', { name: 'Cambiar contraseña' })).toBeInTheDocument();

    await user.type(screen.getByLabelText('Nueva contraseña'), 'secreta123');
    await user.type(screen.getByLabelText('Confirmar contraseña'), 'distinta456');
    await user.tab();

    expect(await screen.findByText('Las contraseñas no coinciden')).toBeInTheDocument();
  });

  it('calls updatePassword with the new password on submit', async () => {
    const updatePassword = vi.fn().mockResolvedValue({ ok: true, value: true });
    mockUseProfileSettings.mockReturnValue(baseHook({ updatePassword }));
    const user = userEvent.setup();
    render(<ProfilePage />);

    await user.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));
    await user.type(screen.getByLabelText('Nueva contraseña'), 'secreta123');
    await user.type(screen.getByLabelText('Confirmar contraseña'), 'secreta123');
    await user.click(screen.getByRole('button', { name: 'Guardar contraseña' }));

    expect(updatePassword).toHaveBeenCalledWith('secreta123');
  });
});
