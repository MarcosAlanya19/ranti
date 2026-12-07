import type {
  AbstractPowerSyncDatabase,
  CrudEntry,
  PowerSyncBackendConnector,
  PowerSyncCredentials,
} from '@powersync/web';
import { supabase } from '@/lib/supabase';
import { TABLES } from './tables';
import {
  isAlreadyApplied,
  isFatalPostgrestError,
  toUploadOperation,
  type PostgrestLikeError,
  type UploadOperation,
} from './uploadMapping';

const powerSyncUrl = import.meta.env.VITE_POWERSYNC_URL;

if (!powerSyncUrl) {
  throw new Error('Missing required environment variable: VITE_POWERSYNC_URL');
}

class FatalUploadError extends Error {
  constructor(message: string, cause: unknown) {
    super(message, { cause });
    this.name = 'FatalUploadError';
  }
}


async function recordDiscardedTransaction(
  database: AbstractPowerSyncDatabase,
  transaction: { crud: CrudEntry[] },
  error: FatalUploadError,
): Promise<void> {
  const cause = (error.cause ?? {}) as PostgrestLikeError;
  const first = transaction.crud[0];
  await database.execute(
    `INSERT INTO ${TABLES.FAILED_UPLOADS}
       (id, table_name, op, error_code, error_message, payload, created_at)
     VALUES (?, ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`,
    [
      crypto.randomUUID(),
      first?.table ?? 'desconocida',
      first?.op ?? 'desconocida',
      cause.code ?? null,
      cause.message ?? error.message,
      JSON.stringify(transaction.crud.map((entry) => entry.toJSON())),
    ],
  );
}

async function applyOperation(operation: UploadOperation): Promise<void> {
  switch (operation.kind) {
    case 'insert': {
      const { error } = await supabase.from(operation.table).insert(operation.payload);
      if (!error) return;
      // duplicate-PK on retry = already applied, treat as success
      if (isAlreadyApplied(error)) return;
      if (isFatalPostgrestError(error.code)) {
        throw new FatalUploadError(`Insert into "${operation.table}" failed permanently`, error);
      }
      throw error;
    }
    case 'update': {
      const { error } = await supabase
        .from(operation.table)
        .update(operation.payload)
        .eq('uuid', operation.uuid);
      if (!error) return;
      if (isFatalPostgrestError(error.code)) {
        throw new FatalUploadError(`Update on "${operation.table}" failed permanently`, error);
      }
      throw error;
    }
    case 'delete': {
      const { error } = await supabase.from(operation.table).delete().eq('uuid', operation.uuid);
      if (!error) return;
      if (isFatalPostgrestError(error.code)) {
        throw new FatalUploadError(`Delete on "${operation.table}" failed permanently`, error);
      }
      throw error;
    }
  }
}

async function applyEntry(entry: CrudEntry): Promise<void> {
  const operation = toUploadOperation(entry);
  await applyOperation(operation);
}

// The shape CrudEntry.toJSON() gives each operation of a discarded transaction.
export interface StoredCrudEntry {
  op: string;
  type: string;
  id: string;
  data?: Record<string, unknown> | null;
}

export type RetryOutcome = { ok: true } | { ok: false; isPermanent: boolean; code: string | null; message: string };

// Sends a discarded transaction again, in its original order. Whatever reached the server
// the first time answers "already applied" and is skipped, so repeating is safe.
export async function retryStoredEntries(entries: StoredCrudEntry[]): Promise<RetryOutcome> {
  try {
    for (const entry of entries) {
      await applyOperation(
        toUploadOperation({ id: entry.id, table: entry.type, op: entry.op, opData: entry.data ?? undefined }),
      );
    }
    return { ok: true };
  } catch (error) {
    const isPermanent = error instanceof FatalUploadError;
    const cause = ((isPermanent ? error.cause : error) ?? {}) as PostgrestLikeError;
    return { ok: false, isPermanent, code: cause.code ?? null, message: cause.message ?? String(error) };
  }
}

export class SupabaseConnector implements PowerSyncBackendConnector {
  async fetchCredentials(): Promise<PowerSyncCredentials | null> {
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      throw new Error(`Failed to fetch Supabase session for PowerSync credentials: ${error.message}`);
    }
    if (!data.session) {
      return null;
    }
    return {
      endpoint: powerSyncUrl,
      token: data.session.access_token,
    };
  }

  async uploadData(database: AbstractPowerSyncDatabase): Promise<void> {
    const transaction = await database.getNextCrudTransaction();
    if (!transaction) return;

    try {
      for (const entry of transaction.crud) {
        await applyEntry(entry);
      }
      await transaction.complete();
    } catch (error) {
      if (error instanceof FatalUploadError) {
        // Retrying forever would wedge the whole FIFO queue, so the transaction
        // leaves it — but only once its copy is safe in failed_uploads, from where it
        // can be sent again (features/uploads). If recording throws, the error
        // propagates and the transaction stays queued: a stuck queue can be fixed
        // later, a lost sale cannot.
        await recordDiscardedTransaction(database, transaction, error);
        await transaction.complete();
        return;
      }
      // do not complete() on retryable errors — PowerSync must retry
      throw error;
    }
  }
}
