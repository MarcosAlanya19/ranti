export const SALE_STATUS = {
  Idle: 'idle',
  InProgress: 'in_progress',
  Saving: 'saving',
  Done: 'done',
  Error: 'error',
} as const;

export type SaleStatus = (typeof SALE_STATUS)[keyof typeof SALE_STATUS];

// Preselected so an ordinary cash sale takes no extra step (OE.3). The code is seeded
// by 019_sale_payments.sql; the name is only the label until the catalog syncs.
export const DEFAULT_PAYMENT_METHOD = { code: 'efectivo', name: 'Efectivo' };
