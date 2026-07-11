import type {
  AbstractPowerSyncDatabase,
  CrudEntry,
  PowerSyncBackendConnector,
  PowerSyncCredentials,
} from '@powersync/web';
import { supabase } from '@/lib/supabase';
import {
  isDuplicateKeyError,
  isFatalPostgrestError,
  toUploadOperation,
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

async function applyOperation(operation: UploadOperation): Promise<void> {
  switch (operation.kind) {
    case 'insert': {
      const { error } = await supabase.from(operation.table).insert(operation.payload);
      if (!error) return;
      // duplicate-PK on retry = already applied, treat as success
      if (isDuplicateKeyError(error.code)) return;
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
        console.error('Discarding CRUD transaction after a permanent Postgres error:', error.cause);
        await transaction.complete();
        return;
      }
      // do not complete() on retryable errors — PowerSync must retry
      throw error;
    }
  }
}
