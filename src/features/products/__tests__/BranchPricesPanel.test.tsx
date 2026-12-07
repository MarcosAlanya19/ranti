// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BranchPricesPanel } from '../components/BranchPrices';

const save = vi.fn();
vi.mock('@/features/auth/hooks', () => ({
  useAuth: () => ({ profile: { uuid: 'me' } }),
  useAssignedBranches: () => [
    { uuid: 'centro', name: 'Sede Centro' },
    { uuid: 'mercado', name: 'Sede Mercado' },
  ],
}));
vi.mock('@/features/products/hooks', () => ({
  usePackagingTypeOptions: () => [{ code: 'caja', label: 'Caja' }],
  useProductPackagings: () => ({
    isLoading: false,
    rows: [
      { uuid: 'box', packagingType: 'caja', conversionFactor: 100, label: null, forSale: true, unitPrice: null },
      { uuid: 'buy', packagingType: 'caja', conversionFactor: 500, label: null, forSale: false, unitPrice: null },
    ],
  }),
  useBranchSettings: () => ({ settings: [], isLoading: false, save, isSaving: false, error: null }),
}));

const PRODUCT = { uuid: 'p1', name: 'Paracetamol', unitPrice: 0.1, minStock: null, baseUnit: 'unidad' };

describe('BranchPricesPanel', () => {
  it('prices one branch without touching the other, and shows what applies when empty', async () => {
    save.mockResolvedValue({ ok: true });
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<BranchPricesPanel product={PRODUCT as never} onClose={onClose} />);

    // The purchase-only presentation has no sale price to set.
    expect(screen.queryByText('Caja × 500 unidades')).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Precio Por unidad en Sede Mercado'), '0.12');

    // A box without its own price follows the unit price of each branch.
    expect(screen.getByLabelText('Precio Caja × 100 unidades en Sede Centro')).toHaveAttribute('placeholder', '10.00');
    expect(screen.getByLabelText('Precio Caja × 100 unidades en Sede Mercado')).toHaveAttribute('placeholder', '12.00');

    await user.type(screen.getByLabelText('Stock mínimo en Sede Centro'), '30');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(save).toHaveBeenCalledWith({
      inserts: [
        { branchUuid: 'centro', packagingUuid: null, unitPrice: null, minStock: 30 },
        { branchUuid: 'mercado', packagingUuid: null, unitPrice: 0.12, minStock: null },
      ],
      updates: [],
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('does not save an invalid price', async () => {
    const user = userEvent.setup();
    render(<BranchPricesPanel product={PRODUCT as never} onClose={vi.fn()} />);
    await user.type(screen.getByLabelText('Precio Por unidad en Sede Centro'), 'x');

    expect(screen.getByText('Escribe un precio válido')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled();
  });
});
