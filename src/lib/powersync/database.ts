import { PowerSyncDatabase } from '@powersync/web';
import { AppSchema } from './schema';

// SDK requires exactly one PowerSyncDatabase instance per dbFilename.
let instance: PowerSyncDatabase | null = null;

export function getPowerSync(): PowerSyncDatabase {
  if (!instance) {
    instance = new PowerSyncDatabase({
      schema: AppSchema,
      database: {
        dbFilename: 'pharmacy.db',
      },
    });
  }
  return instance;
}
