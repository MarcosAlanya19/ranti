// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PurchaseEntryFormValues } from '../domain';
import type { CreatePurchaseEntryInput } from '../repository';
import { usePurchaseEntry } from './usePurchaseEntry';

const getBatchesWithStock = vi.fn<() => Promise<unknown[]>>();
const createPurchaseEntry = vi.fn<(input: CreatePurchaseEntryInput) => Promise<void>>();

vi.mock('../repository', () => ({
  getBatchesWithStock: () => getBatchesWithStock(),
  getPurchasePackagings: () => Promise.resolve([{ uuid: 'box', label: 'Caja × 100 unidades', factor: 100 }]),
  createPurchaseEntry: (input: CreatePurchaseEntryInput) => createPurchaseEntry(input),
}));
vi.mock('@/features/auth/hooks', () => {
  const profile = { uuid: 'user-1', branchUuid: 'branch-1' };
  return { useAuth: () => ({ profile }) };
});
vi.mock('@/shared/services/toast', () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

const VALUES: PurchaseEntryFormValues = {
  batchMode: 'new',
  productUuid: 'p1',
  batchUuid: '',
  packagingUuid: 'box',
  batchNumber: 'L1',
  expiryDate: '2099-01-01',
  unitCost: 8.5,
  quantity: 2,
};

describe('usePurchaseEntry', () => {
  beforeEach(() => {
    createPurchaseEntry.mockReset().mockResolvedValue(undefined);
    getBatchesWithStock.mockReset().mockResolvedValue([]);
  });

  it('stores a purchase by box in base units, on the batch and on the movement', async () => {
    const { result } = renderHook(() => usePurchaseEntry());
    await act(() => result.current.loadProduct('p1'));
    await act(() => result.current.submit(VALUES));

    const { batch, movement } = createPurchaseEntry.mock.calls[0][0];
    expect(batch?.unitCost).toBe(0.085);
    expect([movement.quantity, movement.unitCost]).toEqual([200, 0.085]);
  });

  it('refuses a batch that another device registered while the form was open', async () => {
    const { result } = renderHook(() => usePurchaseEntry());
    await act(() => result.current.loadProduct('p1'));
    getBatchesWithStock.mockResolvedValue([{ batchUuid: 'b1', batchNumber: 'L1', expiryDate: '2099-01-01' }]);
    await act(() => result.current.submit(VALUES));

    expect(createPurchaseEntry).not.toHaveBeenCalled();
    expect(result.current.error?.message).toContain('El lote L1 ya está registrado');
  });

  it('refuses a presentation it does not know instead of counting boxes as units', async () => {
    const { result } = renderHook(() => usePurchaseEntry());
    await act(() => result.current.loadProduct('p1'));
    await act(() => result.current.submit({ ...VALUES, packagingUuid: 'gone' }));

    expect(createPurchaseEntry).not.toHaveBeenCalled();
  });
});
