import { describe, expect, it } from 'vitest';
import {
  assertKnownTable,
  buildInsertPayload,
  buildUpdatePayload,
  isAlreadyApplied,
  isFatalPostgrestError,
  toUploadOperation,
} from '../uploadMapping';

describe('assertKnownTable', () => {
  it('returns the table name when it is a known Supabase table', () => {
    expect(assertKnownTable('sales')).toBe('sales');
  });

  it('accepts the categories table added by the catalog expansion', () => {
    expect(assertKnownTable('categories')).toBe('categories');
  });

  it('throws for a table with no Supabase mapping', () => {
    expect(() => assertKnownTable('unknown_table')).toThrow(/unknown local table/);
  });
});

describe('buildInsertPayload', () => {
  it('maps the local id to the Postgres uuid column', () => {
    const payload = buildInsertPayload({ id: 'row-1', opData: { name: 'Paracetamol' } }, 'products');
    expect(payload).toEqual({ uuid: 'row-1', name: 'Paracetamol' });
  });

  it('excludes any id/uuid keys carried in opData itself', () => {
    const payload = buildInsertPayload(
      {
        id: 'row-1',
        opData: { id: 'stale', uuid: 'stale', quantity: 5 },
      },
      'sale_items',
    );
    expect(payload).toEqual({ uuid: 'row-1', quantity: 5 });
  });

  it('handles missing opData (all-null-column inserts)', () => {
    expect(buildInsertPayload({ id: 'row-1' }, 'products')).toEqual({ uuid: 'row-1' });
  });

  it('coerces SQLite integer booleans for boolean Postgres columns', () => {
    const payload = buildInsertPayload(
      { id: 'alert-1', opData: { acknowledged: 0, days_remaining: 12 } },
      'expiry_alerts',
    );
    expect(payload).toEqual({ uuid: 'alert-1', acknowledged: false, days_remaining: 12 });
  });
});

describe('buildUpdatePayload', () => {
  it('passes through only the changed columns, excluding id', () => {
    const payload = buildUpdatePayload({ opData: { id: 'stale', quantity: 3 } }, 'sale_items');
    expect(payload).toEqual({ quantity: 3 });
  });

  it('returns an empty object when opData is missing', () => {
    expect(buildUpdatePayload({}, 'products')).toEqual({});
  });

  it('coerces acknowledged 1/0 to true/false for expiry_alerts', () => {
    expect(buildUpdatePayload({ opData: { acknowledged: 1 } }, 'expiry_alerts')).toEqual({
      acknowledged: true,
    });
    expect(buildUpdatePayload({ opData: { acknowledged: '1' } }, 'expiry_alerts')).toEqual({
      acknowledged: true,
    });
    expect(buildUpdatePayload({ opData: { acknowledged: 0 } }, 'expiry_alerts')).toEqual({
      acknowledged: false,
    });
  });

  it('leaves null boolean columns and other tables untouched', () => {
    expect(buildUpdatePayload({ opData: { acknowledged: null } }, 'expiry_alerts')).toEqual({
      acknowledged: null,
    });
    expect(buildUpdatePayload({ opData: { quantity: 1 } }, 'inventory_movements')).toEqual({
      quantity: 1,
    });
  });
});

describe('toUploadOperation', () => {
  it('maps a PUT entry to a categories insert operation, unchanged', () => {
    const operation = toUploadOperation({
      id: 'category-1',
      table: 'categories',
      op: 'PUT',
      opData: { name: 'Analgesicos' },
    });
    expect(operation).toEqual({
      kind: 'insert',
      table: 'categories',
      payload: { uuid: 'category-1', name: 'Analgesicos' },
    });
  });

  it('maps a PATCH entry with the catalog-expansion product columns unchanged (no coercion)', () => {
    const operation = toUploadOperation({
      id: 'product-1',
      table: 'products',
      op: 'PATCH',
      opData: { category_uuid: 'category-1', status: 'inactive' },
    });
    expect(operation).toEqual({
      kind: 'update',
      table: 'products',
      uuid: 'product-1',
      payload: { category_uuid: 'category-1', status: 'inactive' },
    });
  });

  it('maps a PUT entry to an inventory_audits insert, unchanged (numeric/real/integer columns pass through with no coercion)', () => {
    const operation = toUploadOperation({
      id: 'audit-1',
      table: 'inventory_audits',
      op: 'PUT',
      opData: {
        branch_uuid: 'branch-1',
        user_uuid: 'user-1',
        counted_batches: 12,
        line_accuracy: 91.67,
        quantity_accuracy: 88.5,
        differences: 3,
        created_at: '2026-07-11T10:00:00.000Z',
      },
    });
    expect(operation).toEqual({
      kind: 'insert',
      table: 'inventory_audits',
      payload: {
        uuid: 'audit-1',
        branch_uuid: 'branch-1',
        user_uuid: 'user-1',
        counted_batches: 12,
        line_accuracy: 91.67,
        quantity_accuracy: 88.5,
        differences: 3,
        created_at: '2026-07-11T10:00:00.000Z',
      },
    });
  });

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

  it('maps a PATCH entry to an update operation keyed by uuid, coercing booleans', () => {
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
      payload: { acknowledged: true },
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

describe('isAlreadyApplied', () => {
  it('recognizes a retry by its repeated primary key', () => {
    const message = 'duplicate key value violates unique constraint "sales_pkey"';
    expect(isAlreadyApplied({ code: '23505', message })).toBe(true);
  });

  it('does not take a real duplicate for a success', () => {
    const message = 'duplicate key value violates unique constraint "products_org_code_key"';
    expect(isAlreadyApplied({ code: '23505', message })).toBe(false);
    expect(isAlreadyApplied({ code: '23503', message: 'x_pkey"' })).toBe(false);
    expect(isAlreadyApplied({})).toBe(false);
  });
});

describe('isFatalPostgrestError', () => {
  it('treats a duplicate that is not a retry as fatal (isAlreadyApplied is asked first)', () => {
    expect(isFatalPostgrestError('23505')).toBe(true);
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
