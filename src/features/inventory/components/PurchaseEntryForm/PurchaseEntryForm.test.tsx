// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PurchaseEntryForm } from './PurchaseEntryForm';

const submit = vi.fn();

vi.mock('@/features/inventory/hooks', () => ({
  usePurchaseEntry: () => ({
    batches: [{ batchUuid: 'b1', batchNumber: 'L-1', expiryDate: '2027-01-01', stock: 4, lastUnitCost: 2.5 }],
    loadBatches: vi.fn(),
    submit,
    isLoading: false,
  }),
}));
vi.mock('../ProductPicker', () => ({
  ProductPicker: ({ onSelect }: { onSelect: (product: unknown) => void }) => (
    <button type="button" onClick={() => onSelect({ uuid: 'p1', name: 'Paracetamol', baseUnit: 'unidad' })}>
      pick
    </button>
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
});
