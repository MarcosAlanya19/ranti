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

interface TwoFieldValues {
  email: string;
  password: string;
}

const twoFieldSchema = z.object({
  email: z.string().min(1, 'El correo es obligatorio'),
  password: z.string().min(1, 'La contraseña es obligatoria'),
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

  it('renders helperText below the input and references it via aria-describedby', () => {
    renderWithForm(
      <TextField name="code" label="Código" helperText="Debe ser único en el catálogo" />,
    );

    const helper = screen.getByText('Debe ser único en el catálogo');
    expect(screen.getByLabelText('Código')).toHaveAttribute('aria-describedby', helper.id);
  });

  it('gives two TextFields sharing the same `name` distinct ids, so each label focuses its OWN input', () => {
    // Reproduces the shape of a repeating row rendering the same shared
    // field twice on one page (e.g. two presentations, each with a "Precio"
    // field) — id={name} would collide and break both label associations.
    renderWithForm(
      <>
        <TextField name="price" label="Precio (fila 1)" />
        <TextField name="price" label="Precio (fila 2)" />
      </>,
    );

    const first = screen.getByLabelText('Precio (fila 1)');
    const second = screen.getByLabelText('Precio (fila 2)');
    expect(first.id).not.toBe(second.id);

    first.focus();
    expect(first).toHaveFocus();
    expect(second).not.toHaveFocus();
  });

  // Regression test: RHF's default shouldFocusError only works if register()'s
  // ref actually reaches the <input> — verifies TextField doesn't break that.
  it('focuses the first invalid field on submit (RHF shouldFocusError)', async () => {
    const user = userEvent.setup();
    renderWithForm<TwoFieldValues>(
      <>
        <TextField name="email" label="Correo electrónico" />
        <TextField name="password" label="Contraseña" type="password" />
        <button type="submit">Enviar</button>
      </>,
      {
        defaultValues: { email: '', password: '' },
        resolver: zodResolver(twoFieldSchema),
      },
    );

    await user.click(screen.getByRole('button', { name: 'Enviar' }));

    expect(await screen.findByText('El correo es obligatorio')).toBeInTheDocument();
    expect(screen.getByLabelText('Correo electrónico')).toHaveFocus();
  });
});
