import { useQuery } from '@powersync/react';
import * as repository from '../repository';

// Mirrors useBranchName's null-safe shape: an empty saleUuid matches no rows,
// so passing null (no sale selected) never needs a conditional hook call.
export function useSaleDetail(saleUuid: string | null) {
  const { sql, parameters } = repository.saleDetailQuery(saleUuid ?? '');
  const { data, isLoading } = useQuery(sql, parameters);

  return { items: data.map(repository.mapSaleItemDetailRow), isLoading };
}
