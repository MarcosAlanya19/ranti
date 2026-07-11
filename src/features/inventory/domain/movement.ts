import { MOVEMENT_TYPES } from '@/shared/constants';

export type InventoryMovementType =
  | typeof MOVEMENT_TYPES.PurchaseEntry
  | typeof MOVEMENT_TYPES.Adjustment
  | typeof MOVEMENT_TYPES.Shrinkage;

export interface BuildMovementParams {
  type: InventoryMovementType;
  batchUuid: string;
  branchUuid: string;
  quantity: number;
  userUuid: string;
  referenceUuid?: string;
}

export interface InventoryMovementInput {
  uuid: string;
  batchUuid: string;
  branchUuid: string;
  movementType: InventoryMovementType;
  quantity: number;
  userUuid: string;
  referenceUuid: string | null;
}

// Signs the kardex quantity by type: purchase_entry keeps a positive input, shrinkage
// negates a positive input, adjustment keeps the caller's sign (may be +/-); zero rejected.
export function buildMovement(params: BuildMovementParams): InventoryMovementInput {
  if (params.quantity === 0) {
    throw new Error('Movement quantity cannot be zero');
  }

  let signedQuantity: number;
  switch (params.type) {
    case MOVEMENT_TYPES.PurchaseEntry:
      if (params.quantity < 0) {
        throw new Error(`Purchase entry quantity must be positive, got ${params.quantity}`);
      }
      signedQuantity = params.quantity;
      break;
    case MOVEMENT_TYPES.Shrinkage:
      if (params.quantity < 0) {
        throw new Error(`Shrinkage quantity must be positive before negation, got ${params.quantity}`);
      }
      signedQuantity = -params.quantity;
      break;
    case MOVEMENT_TYPES.Adjustment:
      signedQuantity = params.quantity;
      break;
  }

  return {
    uuid: crypto.randomUUID(),
    batchUuid: params.batchUuid,
    branchUuid: params.branchUuid,
    movementType: params.type,
    quantity: signedQuantity,
    userUuid: params.userUuid,
    referenceUuid: params.referenceUuid ?? null,
  };
}
