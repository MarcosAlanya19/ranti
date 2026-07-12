import { useQuery } from '@powersync/react';
import { activeProductsCountQuery, mapProductsCountRow } from '../repository';

export function useActiveProductsCount(): number {
  const { sql, parameters } = activeProductsCountQuery();
  const { data } = useQuery(sql, parameters);
  return data.map(mapProductsCountRow)[0] ?? 0;
}
