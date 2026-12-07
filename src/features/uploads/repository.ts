import { getPowerSync, retryStoredEntries } from '@/lib/powersync';
import type { RetryOutcome } from '@/lib/powersync';
import { TABLES } from '@/shared/constants';
import type { FailedUpload, StoredOperation } from './domain';

// Only module in this feature allowed to import lib/. failed_uploads is LOCAL-ONLY: each
// device sees, and can recover, only what it failed to send.

interface FailedUploadRow {
  id: string;
  created_at: string;
  error_code: string | null;
  error_message: string | null;
  payload: string;
}

export function failedUploadsQuery(): { sql: string; parameters: [] } {
  return {
    sql: `SELECT id, created_at, error_code, error_message, payload
          FROM ${TABLES.FAILED_UPLOADS} ORDER BY created_at ASC`,
    parameters: [],
  };
}

export function mapFailedUploadRow(row: FailedUploadRow): FailedUpload {
  return {
    uuid: row.id,
    createdAt: row.created_at,
    errorCode: row.error_code,
    errorMessage: row.error_message ?? '',
    operations: JSON.parse(row.payload) as StoredOperation[],
  };
}

// The copy is deleted only after the server has everything.
export async function retryFailedUpload(upload: FailedUpload): Promise<RetryOutcome> {
  const outcome = await retryStoredEntries(upload.operations);
  if (outcome.ok) {
    await discardFailedUpload(upload.uuid);
  } else if (outcome.isPermanent) {
    await getPowerSync().execute(
      `UPDATE ${TABLES.FAILED_UPLOADS} SET error_code = ?, error_message = ? WHERE id = ?`,
      [outcome.code, outcome.message, upload.uuid],
    );
  }
  return outcome;
}

export async function discardFailedUpload(uuid: string): Promise<void> {
  await getPowerSync().execute(`DELETE FROM ${TABLES.FAILED_UPLOADS} WHERE id = ?`, [uuid]);
}
