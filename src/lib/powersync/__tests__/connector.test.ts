import type { AbstractPowerSyncDatabase } from '@powersync/web';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { retryStoredEntries, SupabaseConnector } from '../connector';

const insert = vi.fn();
vi.mock('@/lib/supabase', () => ({
  supabase: { from: (table: string) => ({ insert: (row: unknown) => insert(table, row) as unknown }) },
}));

const PKEY = { code: '23505', message: 'duplicate key value violates unique constraint "sales_pkey"' };
const SAME_CODE = { code: '23505', message: 'duplicate key value violates unique constraint "products_org_code_key"' };
const DENIED = { code: '42501', message: 'new row violates row-level security policy' };

function entry(table: string, id: string) {
  const stored = { op: 'PUT', type: table, id, data: { note: id } };
  return { id, table, op: 'PUT', opData: stored.data, toJSON: () => stored };
}

function databaseWith(crud: ReturnType<typeof entry>[]) {
  const complete = vi.fn().mockResolvedValue(undefined);
  const execute = vi.fn().mockResolvedValue(undefined);
  const database = { getNextCrudTransaction: () => Promise.resolve({ crud, complete }), execute };
  return { database: database as unknown as AbstractPowerSyncDatabase, complete, execute };
}

describe('uploadData', () => {
  beforeEach(() => {
    insert.mockReset().mockResolvedValue({ error: null });
  });

  it('completes a transaction whose rows were already there', async () => {
    insert.mockResolvedValue({ error: PKEY });
    const { database, complete, execute } = databaseWith([entry('sales', 's1')]);
    await new SupabaseConnector().uploadData(database);

    expect(complete).toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
  });

  it('keeps a copy of the whole transaction when the server refuses it', async () => {
    insert.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: DENIED });
    const { database, complete, execute } = databaseWith([entry('sales', 's1'), entry('sale_items', 'i1')]);
    await new SupabaseConnector().uploadData(database);

    const parameters = execute.mock.calls[0][1] as string[];
    expect(JSON.parse(parameters[5])).toHaveLength(2);
    expect(complete).toHaveBeenCalled();
  });

  it('also keeps a real duplicate instead of calling it a success', async () => {
    insert.mockResolvedValue({ error: SAME_CODE });
    const { database, execute } = databaseWith([entry('products', 'p1')]);
    await new SupabaseConnector().uploadData(database);

    expect((execute.mock.calls[0][1] as string[])[3]).toBe('23505');
  });

  it('never drops a transaction whose copy could not be saved', async () => {
    insert.mockResolvedValue({ error: DENIED });
    const { database, complete, execute } = databaseWith([entry('sales', 's1')]);
    execute.mockRejectedValue(new Error('disk full'));

    await expect(new SupabaseConnector().uploadData(database)).rejects.toThrow('disk full');
    expect(complete).not.toHaveBeenCalled();
  });
});

describe('retryStoredEntries', () => {
  const ENTRIES = [entry('sales', 's1').toJSON(), entry('sale_items', 'i1').toJSON()];

  beforeEach(() => {
    insert.mockReset();
  });

  it('skips what had arrived and sends the rest, in order', async () => {
    insert.mockResolvedValueOnce({ error: PKEY }).mockResolvedValueOnce({ error: null });

    expect(await retryStoredEntries(ENTRIES)).toEqual({ ok: true });
    expect(insert.mock.calls.map(([table]) => table as string)).toEqual(['sales', 'sale_items']);
    expect(insert.mock.calls[1][1]).toEqual({ uuid: 'i1', note: 'i1' });
  });

  it('tells a refusal from a connection problem', async () => {
    insert.mockResolvedValue({ error: DENIED });
    expect(await retryStoredEntries(ENTRIES)).toMatchObject({ ok: false, isPermanent: true, code: '42501' });

    insert.mockResolvedValue({ error: { code: '', message: 'TypeError: Failed to fetch' } });
    expect(await retryStoredEntries(ENTRIES)).toMatchObject({ ok: false, isPermanent: false });
  });
});
