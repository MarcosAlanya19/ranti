import { describe, expect, it } from 'vitest';
import {
  assertKnownTable,
  buildInsertPayload,
  buildUpdatePayload,
  isDuplicateKeyError,
  isFatalPostgrestError,
  toUploadOperation,
} from '../uploadMapping';

describe('assertKnownTable', () => {
  it('returns the table name when it is a known Supabase table', () => {
    expect(assertKnownTable('sales')).toBe('sales');
  });

  it('throws for a table with no Supabase mapping', () => {
    expect(() => assertKnownTable('unknown_table')).toThrow(/unknown local table/);
  });
});

describe('buildInsertPayload', () => {
  it('maps the local id to the Postgres uuid column', () => {
    const payload = buildInsertPayload({ id: 'row-1', opData: { name: 'Paracetamol' } });
    expect(payload).toEqual({ uuid: 'row-1', name: 'Paracetamol' });
  });

  it('excludes any id/uuid keys carried in opData itself', () => {
    const payload = buildInsertPayload({
      id: 'row-1',
      opData: { id: 'stale', uuid: 'stale', quantity: 5 },
    });
    expect(payload).toEqual({ uuid: 'row-1', quantity: 5 });
  });

  it('handles missing opData (all-null-column inserts)', () => {
    expect(buildInsertPayload({ id: 'row-1' })).toEqual({ uuid: 'row-1' });
  });
});

describe('buildUpdatePayload', () => {
  it('passes through only the changed columns, excluding id', () => {
    const payload = buildUpdatePayload({ opData: { id: 'stale', acknowledged: 1 } });
    expect(payload).toEqual({ acknowledged: 1 });
  });

  it('returns an empty object when opData is missing', () => {
    expect(buildUpdatePayload({})).toEqual({});
  });
});

describe('toUploadOperation', () => {
  it('maps a PUT entry to an insert operation', () => {
    const operation = toUploadOperation({
      id: 'sale-1',
      table: 'sales',
      op: 'PUT',
      opData: { branch_uuid: 'branch-1', total_amount: 12.5 },
    });
    expect(operation).toEqual({
      kind: 'insert',
      table: 'sales',
      payload: { uuid: 'sale-1', branch_uuid: 'branch-1', total_amount: 12.5 },
    });
  });

  it('maps a PATCH entry to an update operation keyed by uuid', () => {
    const operation = toUploadOperation({
      id: 'alert-1',
      table: 'expiry_alerts',
      op: 'PATCH',
      opData: { acknowledged: 1 },
    });
    expect(operation).toEqual({
      kind: 'update',
      table: 'expiry_alerts',
      uuid: 'alert-1',
      payload: { acknowledged: 1 },
    });
  });

  it('maps a DELETE entry to a delete operation keyed by uuid', () => {
    const operation = toUploadOperation({ id: 'branch-1', table: 'branches', op: 'DELETE' });
    expect(operation).toEqual({ kind: 'delete', table: 'branches', uuid: 'branch-1' });
  });

  it('throws for an entry referencing an unmapped table', () => {
    expect(() => toUploadOperation({ id: '1', table: 'not_a_table', op: 'PUT' })).toThrow(
      /unknown local table/,
    );
  });

  it('throws for an unrecognized op', () => {
    expect(() => toUploadOperation({ id: '1', table: 'sales', op: 'UPSERT' })).toThrow(
      /unknown CRUD op/,
    );
  });
});

describe('isDuplicateKeyError', () => {
  it('recognizes Postgres unique_violation (23505)', () => {
    expect(isDuplicateKeyError('23505')).toBe(true);
  });

  it('rejects other codes', () => {
    expect(isDuplicateKeyError('23503')).toBe(false);
    expect(isDuplicateKeyError(null)).toBe(false);
    expect(isDuplicateKeyError(undefined)).toBe(false);
  });
});

describe('isFatalPostgrestError', () => {
  it('treats duplicate key as NOT fatal (handled as idempotent success)', () => {
    expect(isFatalPostgrestError('23505')).toBe(false);
  });

  it('treats other class 23 constraint violations as fatal', () => {
    expect(isFatalPostgrestError('23503')).toBe(true); // foreign_key_violation
    expect(isFatalPostgrestError('23502')).toBe(true); // not_null_violation
  });

  it('treats class 22 data exceptions as fatal', () => {
    expect(isFatalPostgrestError('22001')).toBe(true); // string_data_right_truncation
  });

  it('treats RLS insufficient privilege (42501) as fatal', () => {
    expect(isFatalPostgrestError('42501')).toBe(true);
  });

  it('treats missing/unknown codes as retryable (not fatal)', () => {
    expect(isFatalPostgrestError(null)).toBe(false);
    expect(isFatalPostgrestError(undefined)).toBe(false);
    expect(isFatalPostgrestError('08006')).toBe(false); // connection_failure
  });
});
