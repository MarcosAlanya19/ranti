import { describe, expect, it } from 'vitest';
import { newWorkerSchema, workerSchema } from '../domain';

const WORKER = { fullName: 'Ana Torres', role: 'seller', branchUuids: ['b1'] };

describe('worker schemas', () => {
  it('requires a name and at least one branch', () => {
    expect(workerSchema.safeParse(WORKER).success).toBe(true);
    expect(workerSchema.safeParse({ ...WORKER, fullName: '  ' }).success).toBe(false);
    expect(workerSchema.safeParse({ ...WORKER, branchUuids: [] }).success).toBe(false);
  });

  it('also requires a valid email and a password of 8 characters for a new account', () => {
    const account = { ...WORKER, email: 'ana@botica.pe', password: '12345678' };
    expect(newWorkerSchema.safeParse(account).success).toBe(true);
    expect(newWorkerSchema.safeParse({ ...account, email: 'ana' }).success).toBe(false);
    expect(newWorkerSchema.safeParse({ ...account, password: '1234567' }).success).toBe(false);
  });
});
