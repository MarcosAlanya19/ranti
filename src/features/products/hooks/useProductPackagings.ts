import { useQuery } from '@powersync/react';
import { mapProductPackagingRow, productPackagingsQuery } from '../repository';
import type { ProductPackaging } from '../repository';

export interface ProductPackagingsResult {
  rows: ProductPackaging[];
  isLoading: boolean;
}

// Pure read: filters deleted_at IS NULL in SQL (productPackagingsQuery), not
// in JS. Kept separate from usePackagingDraftEditor's draft/edit state so the
// editor hook never needs an effect to "seed state once the query resolves" —
// ProductPanel only mounts the form (and its editor) once this hook's
// isLoading is false.
export function useProductPackagings(productUuid: string): ProductPackagingsResult {
  const { sql, parameters } = productPackagingsQuery(productUuid);
  const { data, isLoading } = useQuery(sql, parameters);
  return { rows: data.map(mapProductPackagingRow), isLoading };
}
