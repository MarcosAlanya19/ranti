import { describe, expect, it } from 'vitest';
import { MOVEMENT_TYPES } from '@/shared/constants';
import { buildMovement } from '../domain/movement';

describe('buildMovement', () => {
  it('keeps a positive purchase_entry quantity as-is', () => {
    const movement = buildMovement({
      type: MOVEMENT_TYPES.PurchaseEntry,
      batchUuid: 'batch-1',
      branchUuid: 'branch-1',
      quantity: 10,
      userUuid: 'user-1',
    });

    expect(movement.movementType).toBe(MOVEMENT_TYPES.PurchaseEntry);
    expect(movement.quantity).toBe(10);
    expect(movement.referenceUuid).toBeNull();
    expect(typeof movement.uuid).toBe('string');
  });

  it('rejects a negative purchase_entry quantity', () => {
    expect(() =>
      buildMovement({
        type: MOVEMENT_TYPES.PurchaseEntry,
        batchUuid: 'batch-1',
        branchUuid: 'branch-1',
        quantity: -5,
        userUuid: 'user-1',
      }),
    ).toThrow('must be positive');
  });

  it('negates a positive shrinkage input quantity for storage', () => {
    const movement = buildMovement({
      type: MOVEMENT_TYPES.Shrinkage,
      batchUuid: 'batch-1',
      branchUuid: 'branch-1',
      quantity: 4,
      userUuid: 'user-1',
    });

    expect(movement.quantity).toBe(-4);
  });

  it('rejects a negative shrinkage input quantity', () => {
    expect(() =>
      buildMovement({
        type: MOVEMENT_TYPES.Shrinkage,
        batchUuid: 'batch-1',
        branchUuid: 'branch-1',
        quantity: -4,
        userUuid: 'user-1',
      }),
    ).toThrow('must be positive');
  });

  it('keeps a positive adjustment quantity as given', () => {
    const movement = buildMovement({
      type: MOVEMENT_TYPES.Adjustment,
      batchUuid: 'batch-1',
      branchUuid: 'branch-1',
      quantity: 7,
      userUuid: 'user-1',
    });

    expect(movement.quantity).toBe(7);
  });

  it('keeps a negative adjustment quantity as given', () => {
    const movement = buildMovement({
      type: MOVEMENT_TYPES.Adjustment,
      batchUuid: 'batch-1',
      branchUuid: 'branch-1',
      quantity: -7,
      userUuid: 'user-1',
    });

    expect(movement.quantity).toBe(-7);
  });

  it('rejects a zero quantity for any movement type', () => {
    expect(() =>
      buildMovement({
        type: MOVEMENT_TYPES.Adjustment,
        batchUuid: 'batch-1',
        branchUuid: 'branch-1',
        quantity: 0,
        userUuid: 'user-1',
      }),
    ).toThrow('cannot be zero');
  });

  it('records the unit cost of a purchase entry and leaves it empty otherwise', () => {
    const base = { batchUuid: 'batch-1', branchUuid: 'branch-1', quantity: 1, userUuid: 'user-1' };

    expect(buildMovement({ ...base, type: MOVEMENT_TYPES.PurchaseEntry, unitCost: 2.5 }).unitCost).toBe(2.5);
    expect(buildMovement({ ...base, type: MOVEMENT_TYPES.Shrinkage }).unitCost).toBeNull();
    expect(() => buildMovement({ ...base, type: MOVEMENT_TYPES.Shrinkage, unitCost: 2.5 })).toThrow('Only a purchase entry');
    expect(() => buildMovement({ ...base, type: MOVEMENT_TYPES.PurchaseEntry, unitCost: -1 })).toThrow('cannot be negative');
  });

  it('carries the optional referenceUuid through when provided', () => {
    const movement = buildMovement({
      type: MOVEMENT_TYPES.PurchaseEntry,
      batchUuid: 'batch-1',
      branchUuid: 'branch-1',
      quantity: 1,
      userUuid: 'user-1',
      referenceUuid: 'ref-1',
    });

    expect(movement.referenceUuid).toBe('ref-1');
  });
});
