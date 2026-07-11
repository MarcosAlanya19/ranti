// Mirrors the Postgres check constraint on inventory_movements.movement_type (PROJECT_SPEC.md section 4).
export const MOVEMENT_TYPES = {
  PurchaseEntry: 'purchase_entry',
  Sale: 'sale',
  Adjustment: 'adjustment',
  Shrinkage: 'shrinkage',
} as const;

export type MovementType = (typeof MOVEMENT_TYPES)[keyof typeof MOVEMENT_TYPES];
