export const ROUTES = {
  LOGIN: '/login',
  HOME: '/',
  SALES: '/sales',
  STOCK: '/stock',
  INVENTORY: '/inventory',
  ENTRIES: '/entries',
  ADJUSTMENTS: '/adjustments',
  AUDIT: '/audit',
  KARDEX: '/kardex',
  ALERTS: '/alerts',
  DASHBOARD: '/dashboard',
  PRODUCTS: '/products',
  CATEGORIES: '/categories',
  BRANDS: '/brands',
  WORKERS: '/workers',
  BRANCHES: '/branches',
  FAILED_UPLOADS: '/failed-uploads',
  PROFILE: '/profile',
} as const;

export type ROUTES = (typeof ROUTES)[keyof typeof ROUTES];
