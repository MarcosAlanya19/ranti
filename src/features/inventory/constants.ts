export const PHYSICAL_COUNT_STATUS = {
  Idle: 'idle',
  Loading: 'loading',
  Ready: 'ready',
  Saving: 'saving',
  Error: 'error',
} as const;
export type PhysicalCountStatus = (typeof PHYSICAL_COUNT_STATUS)[keyof typeof PHYSICAL_COUNT_STATUS];

export const INVENTORY_TAB = {
  PurchaseEntry: 'purchase_entry',
  Adjustment: 'adjustment',
  Kardex: 'kardex',
  PhysicalCount: 'physical_count',
} as const;
export type InventoryTab = (typeof INVENTORY_TAB)[keyof typeof INVENTORY_TAB];
