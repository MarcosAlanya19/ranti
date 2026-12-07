// @vitest-environment jsdom
import { zodResolver } from '@hookform/resolvers/zod';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { renderWithForm } from '../testUtils';
import { FormField } from './FormField';

interface Values {
  email: string;
}

const schema = z.object({
  email: z.string().min(1, 'El correo es obligatorio'),
});

// A minimal control, the same shape TextField/SelectField supply: FormField
// only owns label/helper/error, never the control itself.
function EmailControl({ id, ...aria }: { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string }) {
  return <input {...aria} id={id} />;
}

describe('FormField', () => {
  it('links the error message to the control via aria-describedby and announces it', async () => {
    const user = userEvent.setup();
    renderWithForm<Values>(
      <>
        <FormField name="email" label="Correo electrónico">
          {(control) => <EmailControl {...control} />}
        </FormField>
        <button type="submit">Enviar</button>
      </>,
      { defaultValues: { email: '' }, resolver: zodResolver(schema) },
    );

    await user.click(screen.getByRole('button', { name: 'Enviar' }));

    const error = await screen.findByText('El correo es obligatorio');
    const input = screen.getByLabelText('Correo electrónico');

    expect(input).toHaveAttribute('aria-describedby', error.id);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    // Announced independently of focus — role="alert" is an implicit
    // aria-live="assertive" region, not just a describedby pointer.
    expect(screen.getByRole('alert')).toHaveTextContent('El correo es obligatorio');
  });

  it('renders helperText and references it via aria-describedby even with no error', () => {
    renderWithForm(
      <FormField name="email" label="Correo electrónico" helperText="Usaremos este correo para notificarte">
        {(control) => <EmailControl {...control} />}
      </FormField>,
    );

    const helper = screen.getByText('Usaremos este correo para notificarte');
    const input = screen.getByLabelText('Correo electrónico');
    expect(input).toHaveAttribute('aria-describedby', helper.id);
  });

  it('describedby includes BOTH helper and error ids once a field with a helper also errors', async () => {
    const user = userEvent.setup();
    renderWithForm<Values>(
      <>
        <FormField name="email" label="Correo electrónico" helperText="Ejemplo: nombre@dominio.com">
          {(control) => <EmailControl {...control} />}
        </FormField>
        <button type="submit">Enviar</button>
      </>,
      { defaultValues: { email: '' }, resolver: zodResolver(schema) },
    );

    await user.click(screen.getByRole('button', { name: 'Enviar' }));

    const error = await screen.findByText('El correo es obligatorio');
    const helper = screen.getByText('Ejemplo: nombre@dominio.com');
    const input = screen.getByLabelText('Correo electrónico');

    expect(input.getAttribute('aria-describedby')).toBe(`${helper.id} ${error.id}`);
  });

  it('gives two fields sharing the same `name` on one page distinct ids, so each label focuses its OWN input', () => {
    renderWithForm(
      <>
        <FormField name="email" label="Correo (fila 1)">
          {(control) => <EmailControl {...control} />}
        </FormField>
        <FormField name="email" label="Correo (fila 2)">
          {(control) => <EmailControl {...control} />}
        </FormField>
      </>,
    );

    const first = screen.getByLabelText('Correo (fila 1)');
    const second = screen.getByLabelText('Correo (fila 2)');

    expect(first.id).not.toBe(second.id);

    first.focus();
    expect(first).toHaveFocus();
    expect(second).not.toHaveFocus();

    second.focus();
    expect(second).toHaveFocus();
    expect(first).not.toHaveFocus();
  });
});
