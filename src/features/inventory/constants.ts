export const PHYSICAL_COUNT_STATUS = {
  Idle: 'idle',
  Loading: 'loading',
  Ready: 'ready',
  Error: 'error',
} as const;
export type PhysicalCountStatus = (typeof PHYSICAL_COUNT_STATUS)[keyof typeof PHYSICAL_COUNT_STATUS];

// "Por vencer" keeps the batches with an alert, attended or not (alertStage in
// features/alerts/domain); "Todos" shows every batch.
export const STOCK_ALERT_FILTER = {
  PorVencer: 'por-vencer',
  Todos: 'todos',
} as const;
export type StockAlertFilter = (typeof STOCK_ALERT_FILTER)[keyof typeof STOCK_ALERT_FILTER];
