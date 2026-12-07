import { TABLES } from './tables';

export type SupabaseTableName = (typeof TABLES)[keyof typeof TABLES];

const KNOWN_TABLES: ReadonlySet<string> = new Set(Object.values(TABLES));

export interface UploadCrudEntry {
  id: string;
  table: string;
  op: string;
  opData?: Record<string, unknown>;
}

export type UploadOperation =
  | { kind: 'insert'; table: SupabaseTableName; payload: Record<string, unknown> }
  | { kind: 'update'; table: SupabaseTableName; uuid: string; payload: Record<string, unknown> }
  | { kind: 'delete'; table: SupabaseTableName; uuid: string };

export function assertKnownTable(table: string): SupabaseTableName {
  if (!KNOWN_TABLES.has(table)) {
    throw new Error(`uploadData: unknown local table "${table}" has no Supabase mapping`);
  }
  return table as SupabaseTableName;
}

// SQLite has no boolean type (stores 0/1); these Postgres columns are boolean
// and PostgREST rejects JSON numbers for them — coerce on upload.
const BOOLEAN_COLUMNS: Readonly<Partial<Record<SupabaseTableName, readonly string[]>>> = {
  [TABLES.EXPIRY_ALERTS]: ['acknowledged'],
  [TABLES.PRODUCT_PACKAGINGS]: ['for_purchase', 'for_sale'],
};

function coerceBooleanColumns(table: SupabaseTableName, data: Record<string, unknown>): Record<string, unknown> {
  const columns = BOOLEAN_COLUMNS[table];
  if (!columns) return data;
  const result = { ...data };
  for (const column of columns) {
    if (column in result && result[column] !== null && result[column] !== undefined) {
      result[column] = result[column] === 1 || result[column] === '1' || result[column] === true;
    }
  }
  return result;
}

// PowerSync's local PK is `id`; Postgres's is `uuid` — strip both defensively.
function omitIdKeys(data: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!data) return {};
  const rest: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (key === 'id' || key === 'uuid') continue;
    rest[key] = value;
  }
  return rest;
}

export function buildInsertPayload(
  entry: Pick<UploadCrudEntry, 'id' | 'opData'>,
  table: SupabaseTableName,
): Record<string, unknown> {
  return { uuid: entry.id, ...coerceBooleanColumns(table, omitIdKeys(entry.opData)) };
}

export function buildUpdatePayload(
  entry: Pick<UploadCrudEntry, 'opData'>,
  table: SupabaseTableName,
): Record<string, unknown> {
  return coerceBooleanColumns(table, omitIdKeys(entry.opData));
}

export function toUploadOperation(entry: UploadCrudEntry): UploadOperation {
  const table = assertKnownTable(entry.table);
  switch (entry.op) {
    case 'PUT':
      return { kind: 'insert', table, payload: buildInsertPayload(entry, table) };
    case 'PATCH':
      return { kind: 'update', table, uuid: entry.id, payload: buildUpdatePayload(entry, table) };
    case 'DELETE':
      return { kind: 'delete', table, uuid: entry.id };
    default:
      throw new Error(`uploadData: unknown CRUD op "${entry.op}" for table "${entry.table}"`);
  }
}

// 23505 on the primary key of a retry = row already applied, treat as success. Class 22/23
// (other) and 42501 (RLS) are permanent — never retry.
//
// PGRST204/205 (unknown column / unknown table) are PostgREST codes, not
// Postgres ones, and are just as permanent: the same payload against the same
// schema can never succeed. Treating them as retryable once wedged a queued
// transaction at the head of the FIFO upload queue, silently blocking every
// later write while the UI still showed "Sincronizando…". Discarding is the
// lesser evil — a client writing columns the server does not have is already
// running code that no longer matches its database.
const DUPLICATE_KEY_CODE = '23505';
const FATAL_CODE_PATTERNS = [/^22\d{3}$/, /^23\d{3}$/, /^42501$/, /^PGRST20[45]$/];

export interface PostgrestLikeError {
  code?: string | null;
  message?: string | null;
}

// The row of a retry is already there when its PRIMARY KEY (a uuid made on this device)
// repeats. A 23505 on any other constraint — two products with one code, two brands with
// one name — is a different row the server refused: calling that a success would leave
// it on this device only until the next sync erased it, without a word.
export function isAlreadyApplied(error: PostgrestLikeError): boolean {
  return error.code === DUPLICATE_KEY_CODE && /_pkey"/.test(error.message ?? '');
}

export function isFatalPostgrestError(code: string | null | undefined): boolean {
  if (!code) return false;
  return FATAL_CODE_PATTERNS.some((pattern) => pattern.test(code));
}
