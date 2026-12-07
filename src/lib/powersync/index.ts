import { SupabaseConnector } from './connector';
import { getPowerSync } from './database';

export { getPowerSync } from './database';
export { retryStoredEntries, SupabaseConnector } from './connector';
export type { RetryOutcome, StoredCrudEntry } from './connector';
export { AppSchema } from './schema';
export type { Database } from './schema';

let connector: SupabaseConnector | null = null;

function getConnector(): SupabaseConnector {
  connector ??= new SupabaseConnector();
  return connector;
}

export function connectPowerSync(): Promise<void> {
  return getPowerSync().connect(getConnector());
}

// Disconnect only — never disconnectAndClear(), which would wipe local data.
export function disconnectPowerSync(): Promise<void> {
  return getPowerSync().disconnect();
}
