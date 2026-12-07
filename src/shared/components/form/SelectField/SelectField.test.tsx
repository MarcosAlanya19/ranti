// @vitest-environment jsdom
import { zodResolver } from '@hookform/resolvers/zod';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { renderWithForm } from '../testUtils';
import { SelectField } from './SelectField';

interface Values {
  batchUuid: string;
}

const OPTIONS = [
  { value: 'b1', label: 'Lote 1' },
  { value: 'b2', label: 'Lote 2' },
];

const schema = z.object({
  batchUuid: z.string().min(1, 'Selecciona un lote'),
});

describe('SelectField', () => {
  it('associates the label with the select and renders each option', () => {
    renderWithForm(<SelectField name="batchUuid" label="Lote" options={OPTIONS} />);

    expect(screen.getByLabelText('Lote')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Lote 1' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Lote 2' })).toBeInTheDocument();
  });

  it('renders a disabled placeholder option with the consumer-supplied text', () => {
    renderWithForm(
      <SelectField name="batchUuid" label="Lote" options={OPTIONS} placeholder="-- Selecciona un lote --" />,
    );

    expect(screen.getByRole('option', { name: '-- Selecciona un lote --' })).toBeDisabled();
  });

  it('shows the Spanish validation error from formState and marks aria-invalid', async () => {
    const user = userEvent.setup();
    renderWithForm<Values>(
      <>
        <SelectField name="batchUuid" label="Lote" options={OPTIONS} />
        <button type="submit">Enviar</button>
      </>,
      { defaultValues: { batchUuid: '' }, resolver: zodResolver(schema) },
    );

    await user.click(screen.getByRole('button', { name: 'Enviar' }));

    expect(await screen.findByText('Selecciona un lote')).toBeInTheDocument();
    expect(screen.getByLabelText('Lote')).toHaveAttribute('aria-invalid', 'true');
  });

  it('links the error to the select via aria-describedby and announces it', async () => {
    const user = userEvent.setup();
    renderWithForm<Values>(
      <>
        <SelectField name="batchUuid" label="Lote" options={OPTIONS} />
        <button type="submit">Enviar</button>
      </>,
      { defaultValues: { batchUuid: '' }, resolver: zodResolver(schema) },
    );

    await user.click(screen.getByRole('button', { name: 'Enviar' }));

    const error = await screen.findByText('Selecciona un lote');
    expect(screen.getByLabelText('Lote')).toHaveAttribute('aria-describedby', error.id);
    expect(screen.getByRole('alert')).toHaveTextContent('Selecciona un lote');
  });

  it('renders helperText below the select and references it via aria-describedby', () => {
    renderWithForm(
      <SelectField name="batchUuid" label="Lote" options={OPTIONS} helperText="Ordenados por vencimiento" />,
    );

    const helper = screen.getByText('Ordenados por vencimiento');
    expect(screen.getByLabelText('Lote')).toHaveAttribute('aria-describedby', helper.id);
  });

  it('gives two SelectFields sharing the same `name` distinct ids, so each label focuses its OWN select', () => {
    renderWithForm(
      <>
        <SelectField name="batchUuid" label="Lote (fila 1)" options={OPTIONS} />
        <SelectField name="batchUuid" label="Lote (fila 2)" options={OPTIONS} />
      </>,
    );

    const first = screen.getByLabelText('Lote (fila 1)');
    const second = screen.getByLabelText('Lote (fila 2)');
    expect(first.id).not.toBe(second.id);
  });
});
