// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PaymentPicker } from './PaymentPicker';

function baseSale(overrides: Record<string, unknown> = {}) {
  return {
    paymentMethods: [
      { code: 'efectivo', name: 'Efectivo' },
      { code: 'yape', name: 'Yape' },
      { code: 'plin', name: 'Plin' },
    ],
    paymentMethod: 'efectivo',
    setPaymentMethod: vi.fn(),
    paymentSplits: [],
    addPaymentSplit: vi.fn(),
    updatePaymentSplit: vi.fn(),
    removePaymentSplit: vi.fn(),
    paymentRemainder: 10,
    paymentError: null,
    ...overrides,
  };
}

const DIVIDED = { paymentSplits: [{ id: 's1', method: 'yape', amount: '4' }], paymentRemainder: 6 };

describe('PaymentPicker', () => {
  it('starts with cash selected and changes method in one tap', async () => {
    const sale = baseSale();
    const user = userEvent.setup();
    render(<PaymentPicker sale={sale} />);

    expect(screen.getByRole('button', { name: 'Efectivo' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Yape' }));

    expect(sale.setPaymentMethod).toHaveBeenCalledWith('yape');
  });

  it('divides the payment starting from the first unused method', async () => {
    const sale = baseSale();
    const user = userEvent.setup();
    render(<PaymentPicker sale={sale} />);

    await user.click(screen.getByRole('button', { name: 'Dividir pago' }));

    expect(sale.addPaymentSplit).toHaveBeenCalledWith('yape');
  });

  it('shows what is left for the main method and never offers a method twice', () => {
    render(<PaymentPicker sale={baseSale(DIVIDED)} />);

    expect(screen.getByText('Resto en Efectivo: S/ 6.00')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Yape' })).toBeDisabled();
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['Yape', 'Plin']);
  });

  it('shows why a division is not valid', () => {
    const error = 'Los montos superan el total de la venta.';
    render(<PaymentPicker sale={baseSale({ ...DIVIDED, paymentRemainder: null, paymentError: error })} />);

    expect(screen.getByText(error)).toBeInTheDocument();
    expect(screen.queryByText(/Resto en/)).not.toBeInTheDocument();
  });
});
