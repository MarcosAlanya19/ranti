import { ROLES } from '@/shared/constants';
import type { Role } from '@/shared/constants';

export type { Role };

export interface Profile {
  uuid: string;
  branchUuid: string;
  role: Role;
  fullName: string;
}

const VALID_ROLES: readonly Role[] = Object.values(ROLES);

function isRole(value: string): value is Role {
  return (VALID_ROLES as readonly string[]).includes(value);
}

export class InvalidProfileError extends Error {
  constructor(public readonly invalidRole: string) {
    super(`Invalid profile role: "${invalidRole}". Expected one of: ${VALID_ROLES.join(', ')}`);
    this.name = 'InvalidProfileError';
  }
}

interface ProfileRow {
  uuid: string;
  branch_uuid: string;
  role: string;
  full_name: string;
}

export function parseProfile(row: ProfileRow): Profile {
  if (!isRole(row.role)) {
    throw new InvalidProfileError(row.role);
  }

  return {
    uuid: row.uuid,
    branchUuid: row.branch_uuid,
    role: row.role,
    fullName: row.full_name,
  };
}

export function isAdmin(profile: Profile): boolean {
  return profile.role === ROLES.Admin;
}
