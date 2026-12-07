import { ROLES } from '@/shared/constants';
import type { Role } from '@/shared/constants';

export const ROLE_LABELS: Record<Role, string> = {
  [ROLES.Seller]: 'Vendedor',
  [ROLES.Admin]: 'Administrador',
};
