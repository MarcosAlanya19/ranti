// @vitest-environment jsdom
import { zodResolver } from '@hookform/resolvers/zod';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { renderWithForm } from '../testUtils';
import { TextField } from './TextField';

interface Values {
  email: string;
}

const schema = z.object({
  email: z.string().min(1, 'El correo es obligatorio'),
});

describe('TextField', () => {
  it('associates the label with the input', () => {
    renderWithForm(<TextField name="email" label="Correo electrónico" />);
    expect(screen.getByLabelText('Correo electrónico')).toBeInTheDocument();
  });

  it('shows the Spanish validation error from formState and marks aria-invalid', async () => {
    const user = userEvent.setup();
    renderWithForm<Values>(
      <>
        <TextField name="email" label="Correo electrónico" />
        <button type="submit">Enviar</button>
      </>,
      { defaultValues: { email: '' }, resolver: zodResolver(schema) },
    );

    await user.click(screen.getByRole('button', { name: 'Enviar' }));

    expect(await screen.findByText('El correo es obligatorio')).toBeInTheDocument();
    expect(screen.getByLabelText('Correo electrónico')).toHaveAttribute('aria-invalid', 'true');
  });

  it('renders the trailing slot', () => {
    renderWithForm(
      <TextField name="password" label="Contraseña" trailing={<span>slot</span>} />,
    );
    expect(screen.getByText('slot')).toBeInTheDocument();
  });
});
