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
});
