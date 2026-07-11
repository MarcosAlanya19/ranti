export const ROLES = {
  Admin: 'admin',
  Seller: 'seller',
} as const;

export type Role = (typeof ROLES)[keyof typeof ROLES];
