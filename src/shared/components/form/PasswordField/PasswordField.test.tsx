// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderWithForm } from '../testUtils';
import { PasswordField } from './PasswordField';

describe('PasswordField', () => {
  it('starts masked as type="password"', () => {
    renderWithForm(<PasswordField name="password" label="Contraseña" />);
    expect(screen.getByLabelText('Contraseña')).toHaveAttribute('type', 'password');
  });

  it('toggles visibility via the "Mostrar contraseña" button and back', async () => {
    const user = userEvent.setup();
    renderWithForm(<PasswordField name="password" label="Contraseña" />);

    await user.click(screen.getByRole('button', { name: 'Mostrar contraseña' }));
    expect(screen.getByLabelText('Contraseña')).toHaveAttribute('type', 'text');

    await user.click(screen.getByRole('button', { name: 'Ocultar contraseña' }));
    expect(screen.getByLabelText('Contraseña')).toHaveAttribute('type', 'password');
  });

  it('defaults autoComplete to "current-password"', () => {
    renderWithForm(<PasswordField name="password" label="Contraseña" />);
    expect(screen.getByLabelText('Contraseña')).toHaveAttribute('autocomplete', 'current-password');
  });
});
