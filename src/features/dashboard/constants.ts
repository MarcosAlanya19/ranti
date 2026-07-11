export const DASHBOARD_VIEW = {
  Stock: 'stock',
  Expired: 'expired',
  SaleTime: 'sale_time',
} as const;

export type DashboardView = (typeof DASHBOARD_VIEW)[keyof typeof DASHBOARD_VIEW];

// Maps each dashboard tab to the Postgres view it reads (PROJECT_SPEC.md section 4).
export const DASHBOARD_SOURCE_VIEW: Record<DashboardView, string> = {
  [DASHBOARD_VIEW.Stock]: 'current_stock',
  [DASHBOARD_VIEW.Expired]: 'weekly_expired_products',
  [DASHBOARD_VIEW.SaleTime]: 'avg_sale_registration_time',
};

export const ALL_BRANCHES_VALUE = '';
