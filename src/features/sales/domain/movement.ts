import { MOVEMENT_TYPES } from '@/shared/constants';

export interface SaleMovementInput {
  uuid: string;
  batchUuid: string;
  branchUuid: string;
  movementType: typeof MOVEMENT_TYPES.Sale;
  quantity: number;
  userUuid: string;
  referenceUuid: string;
}

export interface BuildSaleMovementParams {
  uuid: string;
  batchUuid: string;
  branchUuid: string;
  quantity: number;
  userUuid: string;
  saleItemUuid: string;
}

// Builds the negative-quantity kardex entry for one sale item — quantity comes in
// positive (the allocated amount sold) and is negated here for the append-only ledger.
export function buildSaleMovement(params: BuildSaleMovementParams): SaleMovementInput {
  if (params.quantity <= 0) {
    throw new Error(`Sale quantity must be positive before negation, got ${params.quantity}`);
  }
  return {
    uuid: params.uuid,
    batchUuid: params.batchUuid,
    branchUuid: params.branchUuid,
    movementType: MOVEMENT_TYPES.Sale,
    quantity: -params.quantity,
    userUuid: params.userUuid,
    referenceUuid: params.saleItemUuid,
  };
}
