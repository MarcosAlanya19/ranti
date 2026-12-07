// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SalePayment } from '../domain';
import type { CreateSaleInput, CreateSaleItemInput } from '../repository';
import { useSale } from './useSale';

const getBatchesInStock = vi.fn();
type CreateSale = (
  sale: CreateSaleInput,
  items: CreateSaleItemInput[],
  movements: unknown[],
  payments: SalePayment[],
) => Promise<void>;
const createSale = vi.fn<CreateSale>();

vi.mock('../repository', () => ({
  getBatchesInStock: (...args: unknown[]) => getBatchesInStock(...args) as unknown,
  createSale: (...args: Parameters<CreateSale>) => createSale(...args),
}));
vi.mock('./usePaymentMethods', () => {
  const methods = [
    { code: 'efectivo', name: 'Efectivo' },
    { code: 'yape', name: 'Yape' },
  ];
  return { usePaymentMethods: () => methods };
});
vi.mock('@/features/auth/hooks', () => {
  const profile = { uuid: 'user-1', branchUuid: 'branch-1', fullName: 'Ana Torres' };
  return { useAuth: () => ({ profile }) };
});
const notifyError = vi.fn();
const notifyWarning = vi.fn();
vi.mock('@/shared/services/toast', () => ({
  notify: {
    success: vi.fn(),
    error: (message: string) => notifyError(message) as unknown,
    warning: (message: string) => notifyWarning(message) as unknown,
  },
}));

describe('useSale', () => {
  beforeEach(() => {
    createSale.mockReset().mockResolvedValue(undefined);
    notifyWarning.mockClear();
    getBatchesInStock.mockResolvedValue([
      { batchUuid: 'late', productUuid: 'p1', batchNumber: 'L2', expiryDate: '2099-12-01', stock: 10, unitCost: 1.5 },
      { batchUuid: 'soon', productUuid: 'p1', batchNumber: 'L1', expiryDate: '2099-01-01', stock: 2, unitCost: 1 },
    ]);
  });

  it('saves on each sale line the cost of the batch that supplied it', async () => {
    const { result } = renderHook(() => useSale());

    act(() => result.current.startSale());
    await act(() => result.current.addProduct({ productUuid: 'p1', productName: 'Paracetamol', unitPrice: 2 }, 5));
    await act(() => result.current.confirmSale());

    const items = createSale.mock.calls[0][1];
    expect(items.map((item) => [item.batchUuid, item.quantity, item.unitCost])).toEqual([
      ['soon', 2, 1],
      ['late', 3, 1.5],
    ]);
    // The voucher names the same batches that were discounted.
    expect(result.current.ticket?.cashierName).toBe('Ana Torres');
    expect(result.current.ticket?.items[0].picks.map((pick) => [pick.batch.batchNumber, pick.quantity])).toEqual([
      ['L1', 2],
      ['L2', 3],
    ]);
  });

  it('never sells an expired batch, not even when it is all there is', async () => {
    const expired = { batchUuid: 'expired', productUuid: 'p1', batchNumber: 'L0', expiryDate: '2020-01-01', stock: 50, unitCost: 1 };
    const good = { ...expired, batchUuid: 'good', batchNumber: 'L1', expiryDate: '2099-01-01', stock: 2 };
    const product = { productUuid: 'p1', productName: 'Paracetamol', unitPrice: 2 };
    getBatchesInStock.mockResolvedValue([expired, good]);
    const { result } = renderHook(() => useSale());
    act(() => result.current.startSale());
    await act(() => result.current.addProduct(product, 3));
    expect(notifyError).toHaveBeenCalledWith('Stock insuficiente: se pidieron 3 y hay 2 disponibles.');
    await act(() => result.current.addProduct(product, 2));
    await act(() => result.current.confirmSale());
    expect(createSale.mock.calls[0][1].map((item) => [item.batchUuid, item.quantity])).toEqual([['good', 2]]);

    // It expires between filling the cart and confirming.
    createSale.mockClear();
    act(() => result.current.startNewSale());
    await act(() => result.current.addProduct(product, 1));
    getBatchesInStock.mockResolvedValue([expired]);
    await act(() => result.current.confirmSale());
    expect(createSale).not.toHaveBeenCalled();
  });

  it('says when the sale takes the last units of a product, and only then', async () => {
    const product = { productUuid: 'p1', productName: 'Paracetamol', unitPrice: 2 };
    const { result } = renderHook(() => useSale());
    act(() => result.current.startSale());
    await act(() => result.current.addProduct(product, 11));
    await act(() => result.current.confirmSale());
    expect(notifyWarning).not.toHaveBeenCalled();

    act(() => result.current.startNewSale());
    await act(() => result.current.addProduct(product, 8));
    const packaging = { uuid: 'box', label: 'Caja × 4 unidades', factor: 4 };
    await act(() => result.current.addProduct({ ...product, unitPrice: 7, packaging }, 1));
    await act(() => result.current.confirmSale());
    expect(notifyWarning).toHaveBeenCalledExactlyOnceWith('Se agotó: Paracetamol. Hay que reponer.');
  });

  async function cartOfTen() {
    const { result } = renderHook(() => useSale());
    act(() => result.current.startSale());
    await act(() => result.current.addProduct({ productUuid: 'p1', productName: 'Paracetamol', unitPrice: 2 }, 5));
    return result;
  }

  it('records an ordinary sale as cash without any payment step', async () => {
    const result = await cartOfTen();
    await act(() => result.current.confirmSale());

    expect(createSale.mock.calls[0][3]).toEqual([{ method: 'efectivo', amount: 10 }]);
    expect(result.current.ticket?.payments).toEqual([{ methodName: 'Efectivo', amount: 10 }]);
  });

  it('records a divided payment that adds up to the total', async () => {
    const result = await cartOfTen();
    act(() => result.current.addPaymentSplit('yape'));
    act(() => result.current.updatePaymentSplit(result.current.paymentSplits[0].id, { amount: '3.5' }));
    await act(() => result.current.confirmSale());

    expect(createSale.mock.calls[0][3]).toEqual([
      { method: 'efectivo', amount: 6.5 },
      { method: 'yape', amount: 3.5 },
    ]);
  });

  it('saves nothing while the divided payment is invalid', async () => {
    const result = await cartOfTen();
    act(() => result.current.addPaymentSplit('yape'));
    await act(() => result.current.confirmSale());

    expect(createSale).not.toHaveBeenCalled();
    expect(result.current.paymentError).not.toBeNull();
  });

  it('goes back to undivided cash on the next sale', async () => {
    const result = await cartOfTen();
    act(() => result.current.addPaymentSplit('efectivo'));
    act(() => result.current.setPaymentMethod('yape'));
    act(() => result.current.startNewSale());

    expect(result.current.paymentMethod).toBe('efectivo');
    expect(result.current.paymentSplits).toEqual([]);
  });

  it('stores a box and loose units in base units without reusing the same stock', async () => {
    const packaging = { uuid: 'box', label: 'Caja × 4 unidades', factor: 4 };
    const { result } = renderHook(() => useSale());
    act(() => result.current.startSale());
    const product = { productUuid: 'p1', productName: 'Paracetamol' };
    await act(() => result.current.addProduct({ ...product, unitPrice: 7, packaging }, 1));
    await act(() => result.current.addProduct({ ...product, unitPrice: 2 }, 3));
    await act(() => result.current.confirmSale());

    const [sale, items, movements] = createSale.mock.calls[0];
    expect(sale.totalAmount).toBe(13);
    // The box takes the 2 units that expire first plus 2 of the next batch; the loose
    // units can only come from that next batch.
    expect(items.map((item) => [item.batchUuid, item.quantity, item.unitPrice, item.lineTotal, item.packagingUuid])).toEqual([
      ['soon', 2, 1.75, 3.5, 'box'],
      ['late', 2, 1.75, 3.5, 'box'],
      ['late', 3, 2, 6, null],
    ]);
    expect(movements.map((movement) => (movement as { quantity: number }).quantity)).toEqual([-2, -2, -3]);
  });

  it('changes the quantity of one presentation by its line key', async () => {
    const packaging = { uuid: 'box', label: 'Caja × 4 unidades', factor: 4 };
    const { result } = renderHook(() => useSale());
    act(() => result.current.startSale());
    const line = { productUuid: 'p1', productName: 'Paracetamol', unitPrice: 7, packaging };
    await act(() => result.current.addProduct(line, 1));
    await act(() => result.current.setQuantity('p1:box', 3));
    expect(result.current.cart[0].quantity).toBe(3);

    // 4 boxes are 16 units and only 12 exist: it is reported and the line stays as it was.
    await act(() => result.current.setQuantity('p1:box', 4));
    expect(notifyError).toHaveBeenCalledWith(expect.stringContaining('Stock insuficiente'));
    expect(result.current.cart[0].quantity).toBe(3);
  });

  it('measures from the first action of the sale, not from opening the screen', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime('2026-12-07T15:00:00Z');
      const { result } = renderHook(() => useSale());
      act(() => result.current.startSale());
      expect(result.current.startedAt).toBeNull();

      // Ten minutes waiting for a customer, then a 30-second sale.
      vi.setSystemTime('2026-12-07T15:10:00Z');
      act(() => result.current.beginTimer());
      vi.setSystemTime('2026-12-07T15:10:20Z');
      await act(() => result.current.addProduct({ productUuid: 'p1', productName: 'Paracetamol', unitPrice: 2 }, 1));
      vi.setSystemTime('2026-12-07T15:10:30Z');
      await act(() => result.current.confirmSale());

      const sale = createSale.mock.calls[0][0];
      expect([sale.startedAt, sale.finishedAt]).toEqual(['2026-12-07T15:10:00.000Z', '2026-12-07T15:10:30.000Z']);

      act(() => result.current.startNewSale());
      expect(result.current.startedAt).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
