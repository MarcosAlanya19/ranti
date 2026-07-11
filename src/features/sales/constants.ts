export const SALE_STATUS = {
  Idle: 'idle',
  InProgress: 'in_progress',
  Saving: 'saving',
  Done: 'done',
  Error: 'error',
} as const;

export type SaleStatus = (typeof SALE_STATUS)[keyof typeof SALE_STATUS];
