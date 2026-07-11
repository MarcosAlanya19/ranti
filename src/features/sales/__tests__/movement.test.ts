import { describe, expect, it } from 'vitest';
import { MOVEMENT_TYPES } from '@/shared/constants';
import { buildSaleMovement } from '../domain/movement';

describe('buildSaleMovement', () => {
  it('builds a negative-quantity sale movement referencing the sale item', () => {
    const movement = buildSaleMovement({
      uuid: 'movement-1',
      batchUuid: 'batch-1',
      branchUuid: 'branch-1',
      quantity: 3,
      userUuid: 'user-1',
      saleItemUuid: 'item-1',
    });

    expect(movement).toEqual({
      uuid: 'movement-1',
      batchUuid: 'batch-1',
      branchUuid: 'branch-1',
      movementType: MOVEMENT_TYPES.Sale,
      quantity: -3,
      userUuid: 'user-1',
      referenceUuid: 'item-1',
    });
  });

  it('rejects a non-positive input quantity', () => {
    expect(() =>
      buildSaleMovement({
        uuid: 'movement-1',
        batchUuid: 'batch-1',
        branchUuid: 'branch-1',
        quantity: 0,
        userUuid: 'user-1',
        saleItemUuid: 'item-1',
      }),
    ).toThrow('must be positive');
  });
});
