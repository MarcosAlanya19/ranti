// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SalePayment } from '../domain';
import type { CreateSaleInput, CreateSaleItemInput } from '../repository';
import { useSale } from './useSale';

const getAvailableBatches = vi.fn();
type CreateSale = (
  sale: CreateSaleInput,
  items: CreateSaleItemInput[],
  movements: unknown[],
  payments: SalePayment[],
) => Promise<void>;
const createSale = vi.fn<CreateSale>();

vi.mock('../repository', () => ({
  getAvailableBatches: (...args: unknown[]) => getAvailableBatches(...args) as unknown,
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
  const profile = { uuid: 'user-1', branchUuid: 'branch-1' };
  return { useAuth: () => ({ profile }) };
});
vi.mock('@/shared/services/toast', () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

describe('useSale', () => {
  beforeEach(() => {
    createSale.mockReset().mockResolvedValue(undefined);
    getAvailableBatches.mockResolvedValue([
      { batchUuid: 'late', productUuid: 'p1', batchNumber: 'L2', expiryDate: '2027-12-01', stock: 10, unitCost: 1.5 },
      { batchUuid: 'soon', productUuid: 'p1', batchNumber: 'L1', expiryDate: '2027-01-01', stock: 2, unitCost: 1 },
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
});
