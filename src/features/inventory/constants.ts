export const PHYSICAL_COUNT_STATUS = {
  Idle: 'idle',
  Loading: 'loading',
  Ready: 'ready',
  Error: 'error',
} as const;
export type PhysicalCountStatus = (typeof PHYSICAL_COUNT_STATUS)[keyof typeof PHYSICAL_COUNT_STATUS];

// "Por vencer" mirrors whether the batch has a server-generated expiry_alerts
// row (see inventory/repository.ts's stockOverviewQuery join); "Todos" shows
// every batch regardless of alert state.
export const STOCK_ALERT_FILTER = {
  PorVencer: 'por-vencer',
  Todos: 'todos',
} as const;
export type StockAlertFilter = (typeof STOCK_ALERT_FILTER)[keyof typeof STOCK_ALERT_FILTER];
