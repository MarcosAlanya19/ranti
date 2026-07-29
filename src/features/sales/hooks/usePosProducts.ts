import { useQuery } from '@powersync/react';
import * as repository from '../repository';

export interface UsePosProductsParams {
  branchUuid: string;
  search: string;
  categoryUuid: string;
}

export function usePosProducts({ branchUuid, search, categoryUuid }: UsePosProductsParams) {
  const { sql, parameters } = repository.posProductListQuery({ branchUuid, search, categoryUuid });
  const { data, isLoading } = useQuery(sql, parameters);
  return { products: data.map(repository.mapPosProductRow), isLoading };
}
