// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useForm } from 'react-hook-form';
import { describe, expect, it, vi } from 'vitest';
import { Form } from './Form';

interface Values {
  email: string;
}

function Wrapper({ onSubmit }: { onSubmit: (values: Values) => void }) {
  const form = useForm<Values>({ defaultValues: { email: '' } });
  return (
    <Form form={form} onSubmit={onSubmit}>
      <input {...form.register('email')} aria-label="Correo" />
      <button type="submit">Enviar</button>
    </Form>
  );
}

describe('Form', () => {
  it('calls onSubmit with the current form values', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Wrapper onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText('Correo'), 'ana@example.com');
    await user.click(screen.getByRole('button', { name: 'Enviar' }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0]).toEqual({ email: 'ana@example.com' });
  });

  it('disables native browser validation', () => {
    render(<Wrapper onSubmit={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Enviar' }).closest('form')).toHaveAttribute(
      'novalidate',
    );
  });
});
