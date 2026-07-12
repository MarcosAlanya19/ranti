export const PRODUCT_STATUS = { Active: 'active', Inactive: 'inactive' } as const;
export type ProductStatus = (typeof PRODUCT_STATUS)[keyof typeof PRODUCT_STATUS];
