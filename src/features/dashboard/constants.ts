export const DASHBOARD_VIEW = {
  Stock: 'stock',
  Expired: 'expired',
  SaleTime: 'sale_time',
  Margin: 'margin',
  Payments: 'payments',
} as const;

export type DashboardView = (typeof DASHBOARD_VIEW)[keyof typeof DASHBOARD_VIEW];

// Maps each dashboard tab to the Postgres view it reads (PROJECT_SPEC.md section 4).
export const DASHBOARD_SOURCE_VIEW: Record<DashboardView, string> = {
  [DASHBOARD_VIEW.Stock]: 'current_stock',
  [DASHBOARD_VIEW.Expired]: 'weekly_expired_products',
  [DASHBOARD_VIEW.SaleTime]: 'avg_sale_registration_time',
  [DASHBOARD_VIEW.Margin]: 'weekly_gross_margin',
  [DASHBOARD_VIEW.Payments]: 'weekly_payments',
};

// The margin tab also reads this one: shrinkage is reported next to the margin.
export const SHRINKAGE_SOURCE_VIEW = 'weekly_shrinkage_cost';

// The payments tab also reads this one: sales whose payments do not add up.
export const UNRECONCILED_SOURCE_VIEW = 'unreconciled_sales';
export const UNRECONCILED_LIMIT = 20;

export const ALL_BRANCHES_VALUE = '';
