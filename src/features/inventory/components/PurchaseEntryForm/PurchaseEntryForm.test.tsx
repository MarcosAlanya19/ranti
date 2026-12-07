// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PurchaseEntryForm } from './PurchaseEntryForm';

const submit = vi.fn();

vi.mock('@/features/inventory/hooks', () => ({
  usePurchaseEntry: () => ({
    batches: [{ batchUuid: 'b1', batchNumber: 'L-1', expiryDate: '2027-01-01', stock: 4, lastUnitCost: 2.5 }],
    packagings: [{ uuid: 'box', label: 'Caja × 100 unidades', factor: 100 }],
    loadProduct: vi.fn(),
    submit,
    isLoading: false,
  }),
}));
vi.mock('../ProductPicker', () => ({
  ProductPicker: ({ onSelect, onClear }: { onSelect: (product: unknown) => void; onClear: () => void }) => (
    <>
      <button type="button" onClick={() => onSelect({ uuid: 'p1', name: 'Paracetamol', baseUnit: 'unidad' })}>
        pick
      </button>
      <button type="button" onClick={onClear}>
        clear
      </button>
    </>
  ),
}));

describe('PurchaseEntryForm', () => {
  it('asks for the cost when restocking an existing batch, starting from its last cost', async () => {
    submit.mockResolvedValue({ ok: true, value: undefined });
    const user = userEvent.setup();
    render(<PurchaseEntryForm />);

    await user.click(screen.getByRole('button', { name: 'pick' }));
    await user.click(screen.getByRole('button', { name: 'Lote existente' }));
    await user.selectOptions(screen.getByLabelText('Lote'), 'b1');
    const cost = screen.getByLabelText('Costo unitario (S/)');
    expect(cost).toHaveValue(2.5);

    await user.clear(cost);
    await user.type(cost, '3.2');
    await user.click(screen.getByRole('button', { name: 'Registrar entrada' }));

    await waitFor(() =>
      expect(submit).toHaveBeenCalledWith(
        expect.objectContaining({ batchMode: 'existing', batchUuid: 'b1', unitCost: 3.2 }),
      ),
    );
  });

  it('cannot be submitted after the product is cleared, and forgets its batch and presentation', async () => {
    const user = userEvent.setup();
    render(<PurchaseEntryForm />);

    await user.click(screen.getByRole('button', { name: 'pick' }));
    await user.click(screen.getByRole('button', { name: 'Lote existente' }));
    await user.selectOptions(screen.getByLabelText('Lote'), 'b1');
    await user.selectOptions(screen.getByLabelText('¿Cómo lo compras?'), 'box');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Registrar entrada' })).toBeEnabled());

    await user.click(screen.getByRole('button', { name: 'clear' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Registrar entrada' })).toBeDisabled());
    expect(screen.queryByLabelText('¿Cómo lo compras?')).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /L-1/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'pick' }));
    expect(screen.getByLabelText('Lote')).toHaveValue('');
    expect(screen.getByLabelText('¿Cómo lo compras?')).toHaveValue('');
  });

  it('buys by box: asks the cost of a box and shows what enters the stock', async () => {
    submit.mockResolvedValue({ ok: true, value: undefined });
    const user = userEvent.setup();
    render(<PurchaseEntryForm />);

    await user.click(screen.getByRole('button', { name: 'pick' }));
    await user.click(screen.getByRole('button', { name: 'Lote existente' }));
    await user.selectOptions(screen.getByLabelText('Lote'), 'b1');
    await user.selectOptions(screen.getByLabelText('¿Cómo lo compras?'), 'box');

    // 2.50 per unit is 250 per box of 100.
    expect(screen.getByLabelText('Costo de 1 Caja × 100 unidades (S/)')).toHaveValue(250);

    await user.clear(screen.getByLabelText('Cantidad'));
    await user.type(screen.getByLabelText('Cantidad'), '2');
    expect(screen.getByText(/Ingresan 200 unidades a S\/ 2\.5 por unidad\./)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Registrar entrada' }));
    await waitFor(() =>
      expect(submit).toHaveBeenLastCalledWith(
        expect.objectContaining({ packagingUuid: 'box', quantity: 2, unitCost: 250 }),
      ),
    );
  });
});
