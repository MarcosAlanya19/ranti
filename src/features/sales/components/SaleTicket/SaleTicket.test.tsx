// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { SaleTicketData } from '@/features/sales/hooks';
import { SaleTicket } from './SaleTicket';

const ticket: SaleTicketData = {
  saleUuid: 'sale-1',
  items: [
    { productUuid: 'p1', productName: 'Paracetamol', unitPrice: 2, quantity: 3 },
    { productUuid: 'p2', productName: 'Ibuprofeno', unitPrice: 5, quantity: 1 },
  ],
  total: 11,
  startedAt: '2026-07-11T10:00:00.000Z',
  finishedAt: '2026-07-11T10:00:45.000Z',
  payments: [
    { methodName: 'Efectivo', amount: 7 },
    { methodName: 'Yape', amount: 4 },
  ],
};

describe('SaleTicket', () => {
  it('renders every item, its line total, and the sale total', () => {
    render(<SaleTicket ticket={ticket} onNewSale={vi.fn()} />);

    expect(screen.getByText('Paracetamol x3')).toBeInTheDocument();
    expect(screen.getByText('S/ 6.00')).toBeInTheDocument();
    expect(screen.getByText('Ibuprofeno x1')).toBeInTheDocument();
    expect(screen.getByText('Total: S/ 11.00')).toBeInTheDocument();
  });

  it('shows the registration duration derived from started/finished timestamps', () => {
    render(<SaleTicket ticket={ticket} onNewSale={vi.fn()} />);

    expect(screen.getByText(/Registrada en 45 s/)).toBeInTheDocument();
  });

  it('names the presentation that was sold', () => {
    const packaging = { uuid: 'box', label: 'Caja × 100 unidades', factor: 100 };
    const items = [{ productUuid: 'p1', productName: 'Paracetamol', unitPrice: 8.5, quantity: 2, packaging }];
    render(<SaleTicket ticket={{ ...ticket, items }} onNewSale={vi.fn()} />);

    expect(screen.getByText('Paracetamol (Caja × 100 unidades) x2')).toBeInTheDocument();
    expect(screen.getByText('S/ 17.00')).toBeInTheDocument();
  });

  it('lists how the sale was paid', () => {
    render(<SaleTicket ticket={ticket} onNewSale={vi.fn()} />);

    expect(screen.getByText('Efectivo: S/ 7.00')).toBeInTheDocument();
    expect(screen.getByText('Yape: S/ 4.00')).toBeInTheDocument();
  });

  it('calls onNewSale when the action button is clicked', async () => {
    const user = userEvent.setup();
    const onNewSale = vi.fn();
    render(<SaleTicket ticket={ticket} onNewSale={onNewSale} />);

    await user.click(screen.getByRole('button', { name: 'Nueva venta' }));

    expect(onNewSale).toHaveBeenCalledTimes(1);
  });
});
