import { useQuery } from '@powersync/react';
import { useMemo } from 'react';
import { todayIsoDate } from '@/shared/datetime';
import { splitExpired } from '../domain';
import * as repository from '../repository';
import type { AvailableBatch } from '../repository';

export interface UsePosProductsParams {
  branchUuid: string;
  search: string;
  categoryUuid: string;
}

function groupByProduct(batches: AvailableBatch[]): Map<string, AvailableBatch[]> {
  const groups = new Map<string, AvailableBatch[]>();
  for (const batch of batches) {
    groups.set(batch.productUuid, [...(groups.get(batch.productUuid) ?? []), batch]);
  }
  return groups;
}

export function usePosProducts({ branchUuid, search, categoryUuid }: UsePosProductsParams) {
  const productsQuery = repository.posProductListQuery({ branchUuid, search, categoryUuid });
  const { data: productRows, isLoading: productsLoading } = useQuery(productsQuery.sql, productsQuery.parameters);

  // The whole branch and not only the listed products: the cart keeps products that the
  // search has already filtered out.
  const batchesQuery = repository.batchesInStockQuery(branchUuid);
  const { data: batchRows, isLoading: batchesLoading } = useQuery(batchesQuery.sql, batchesQuery.parameters);

  const today = todayIsoDate();
  const { batchesByProduct, expiredByProduct } = useMemo(() => {
    const { sellable, expired } = splitExpired(batchRows.map(repository.mapBatchStockRow), today);
    return { batchesByProduct: groupByProduct(sellable), expiredByProduct: groupByProduct(expired) };
  }, [batchRows, today]);

  return {
    products: productRows.map((row) =>
      repository.mapPosProductRow(row, {
        sellable: batchesByProduct.get(row.id) ?? [],
        expired: expiredByProduct.get(row.id) ?? [],
      }),
    ),
    // Sellable batches of every product in the branch, in FEFO order.
    batchesByProduct,
    isLoading: productsLoading || batchesLoading,
  };
}
