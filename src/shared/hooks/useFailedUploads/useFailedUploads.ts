import { useQuery } from '@powersync/react';
import { TABLES } from '@/shared/constants';

interface FailedUploadCountRow {
  failed_count: number;
}

// Reactive count of upload transactions the connector discarded. Reads the
// local-only table, so it works offline and never depends on the server the
// upload failed to reach.
export function useFailedUploadsCount(): number {
  const { data } = useQuery<FailedUploadCountRow>(
    `SELECT COUNT(*) AS failed_count FROM ${TABLES.FAILED_UPLOADS}`,
  );
  return data[0]?.failed_count ?? 0;
}
