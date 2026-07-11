export const ALERTS_FILTER = {
  Pending: 'pending',
  All: 'all',
} as const;
export type AlertsFilter = (typeof ALERTS_FILTER)[keyof typeof ALERTS_FILTER];
