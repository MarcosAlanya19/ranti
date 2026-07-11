import { describe, expect, it } from 'vitest';
import { InvalidProfileError, isAdmin, parseProfile } from '../domain/profile';

describe('parseProfile', () => {
  it('maps a valid admin row from snake_case to camelCase', () => {
    const profile = parseProfile({
      uuid: 'user-1',
      branch_uuid: 'branch-1',
      role: 'admin',
      full_name: 'Ana Torres',
    });

    expect(profile).toEqual({
      uuid: 'user-1',
      branchUuid: 'branch-1',
      role: 'admin',
      fullName: 'Ana Torres',
    });
  });

  it('maps a valid seller row from snake_case to camelCase', () => {
    const profile = parseProfile({
      uuid: 'user-2',
      branch_uuid: 'branch-2',
      role: 'seller',
      full_name: 'Luis Vega',
    });

    expect(profile).toEqual({
      uuid: 'user-2',
      branchUuid: 'branch-2',
      role: 'seller',
      fullName: 'Luis Vega',
    });
  });

  it('throws InvalidProfileError for an unrecognized role', () => {
    expect(() =>
      parseProfile({
        uuid: 'user-3',
        branch_uuid: 'branch-1',
        role: 'superadmin',
        full_name: 'Rol Invalido',
      }),
    ).toThrow(InvalidProfileError);
  });
});

describe('isAdmin', () => {
  it('returns true for an admin profile', () => {
    const profile = parseProfile({
      uuid: 'user-1',
      branch_uuid: 'branch-1',
      role: 'admin',
      full_name: 'Ana Torres',
    });

    expect(isAdmin(profile)).toBe(true);
  });

  it('returns false for a seller profile', () => {
    const profile = parseProfile({
      uuid: 'user-2',
      branch_uuid: 'branch-2',
      role: 'seller',
      full_name: 'Luis Vega',
    });

    expect(isAdmin(profile)).toBe(false);
  });
});
