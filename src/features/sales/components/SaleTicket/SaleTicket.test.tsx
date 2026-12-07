// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { SaleTicketData } from '@/features/sales/hooks';
import { SaleTicket } from './SaleTicket';

const OLD = { batchUuid: 'b1', productUuid: 'p1', batchNumber: 'PAR-1', expiryDate: '2026-12-27', stock: 2 };
const NEW = { batchUuid: 'b2', productUuid: 'p1', batchNumber: 'PAR-2', expiryDate: '2028-06-15', stock: 9 };

const ticket: SaleTicketData = {
  saleUuid: '1a2b3c4d-0000-0000-0000-000000000000',
  cashierName: 'Ana Torres',
  items: [
    {
      productUuid: 'p1',
      productName: 'Paracetamol',
      unitPrice: 2,
      quantity: 3,
      picks: [
        { batch: OLD, quantity: 2 },
        { batch: NEW, quantity: 1 },
      ],
    },
    { productUuid: 'p2', productName: 'Ibuprofeno', unitPrice: 5, quantity: 1, picks: [{ batch: OLD, quantity: 1 }] },
  ],
  total: 11,
  startedAt: '2026-07-11T10:00:00.000Z',
  finishedAt: '2026-07-11T10:00:45.000Z',
  payments: [
    { methodName: 'Efectivo', amount: 7 },
    { methodName: 'Yape', amount: 4 },
  ],
};

function renderTicket(overrides: Partial<SaleTicketData> = {}) {
  const handlers = { onNewSale: vi.fn(), onClose: vi.fn() };
  render(<SaleTicket ticket={{ ...ticket, ...overrides }} branchName="Sede Huanta" {...handlers} />);
  return handlers;
}

describe('SaleTicket', () => {
  it('says which sale it is, where, when and who attended', () => {
    renderTicket();

    for (const text of ['Sede Huanta', 'V-1A2B3C4D', '11 jul. 2026, 5:00 a. m.', 'Ana Torres', 'Registrada en 45 s']) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
  });

  it('details each product with its quantity, price and amount, and the total', () => {
    renderTicket();

    const row = within(screen.getByText('Paracetamol').closest('li')!);
    expect(row.getByText('3 × S/ 2.00')).toBeInTheDocument();
    expect(row.getByText('S/ 6.00')).toBeInTheDocument();
    expect(screen.getByText('Total').nextElementSibling).toHaveTextContent('S/ 11.00');
  });

  it('names the batches, with quantities only when the line was split', () => {
    renderTicket();

    expect(screen.getByText('Lote PAR-1, vence 27 dic. 2026: 2 unidades')).toBeInTheDocument();
    expect(screen.getByText('Lote PAR-2, vence 15 jun. 2028: 1 unidad')).toBeInTheDocument();
    const row = within(screen.getByText('Ibuprofeno').closest('li')!);
    expect(row.getByText('Lote PAR-1, vence 27 dic. 2026')).toBeInTheDocument();
  });

  it('names the presentation that was sold', () => {
    const packaging = { uuid: 'box', label: 'Caja × 100 unidades', factor: 100 };
    renderTicket({
      items: [{ productUuid: 'p1', productName: 'Paracetamol', unitPrice: 8.5, quantity: 2, packaging, picks: [] }],
    });

    expect(screen.getByText('Caja × 100 unidades')).toBeInTheDocument();
    expect(screen.getByText('S/ 17.00')).toBeInTheDocument();
  });

  it('lists how the sale was paid', () => {
    renderTicket();

    expect(screen.getByText('Efectivo').nextElementSibling).toHaveTextContent('S/ 7.00');
    expect(screen.getByText('Yape').nextElementSibling).toHaveTextContent('S/ 4.00');
  });

  it('starts another sale or closes', async () => {
    const user = userEvent.setup();
    const { onNewSale, onClose } = renderTicket();

    await user.click(screen.getByRole('button', { name: 'Nueva venta' }));
    expect(onNewSale).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
