// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AdjustmentForm } from './AdjustmentForm';

function renderForm() {
  return render(
    <MemoryRouter>
      <AdjustmentForm />
    </MemoryRouter>,
  );
}

const mockUseAdjustment = vi.fn();

vi.mock('@/features/inventory/hooks', () => ({
  useAdjustment: (type: string) => mockUseAdjustment(type),
}));

vi.mock('@powersync/react', () => ({
  useQuery: () => ({ data: [], isLoading: false }),
}));

function baseHook() {
  return { batches: [], loadBatches: vi.fn(), submit: vi.fn(), isLoading: false, error: null };
}

describe('AdjustmentForm', () => {
  it('shows the Spanish "cannot be zero" message for a zero adjustment quantity', async () => {
    mockUseAdjustment.mockReturnValue(baseHook());
    const user = userEvent.setup();
    renderForm();

    await user.click(screen.getByLabelText('Cantidad de ajuste (+/-)'));
    await user.tab();

    expect(await screen.findByText('La cantidad no puede ser cero')).toBeInTheDocument();
  });

  it('requires a strictly positive quantity once switched to Merma', async () => {
    mockUseAdjustment.mockReturnValue(baseHook());
    const user = userEvent.setup();
    renderForm();

    await user.click(screen.getByRole('button', { name: 'Merma' }));
    await user.click(screen.getByLabelText('Cantidad mermada'));
    await user.tab();

    expect(await screen.findByText('La cantidad debe ser mayor a 0')).toBeInTheDocument();
  });

  it('requires a product and a batch before submitting', async () => {
    mockUseAdjustment.mockReturnValue(baseHook());
    const user = userEvent.setup();
    renderForm();

    await user.click(screen.getByLabelText('Lote'));
    await user.tab();

    expect(await screen.findByText('Selecciona un lote')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Registrar ajuste' })).toBeDisabled();
  });
});
