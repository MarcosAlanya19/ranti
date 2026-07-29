export const SALE_STATUS = {
  Idle: 'idle',
  InProgress: 'in_progress',
  Saving: 'saving',
  Done: 'done',
  Error: 'error',
} as const;

export type SaleStatus = (typeof SALE_STATUS)[keyof typeof SALE_STATUS];

// POS product-list threshold: at or below this, stock is flagged with the
// warning token so the operator notices before it runs out.
export const LOW_STOCK_THRESHOLD = 5;
