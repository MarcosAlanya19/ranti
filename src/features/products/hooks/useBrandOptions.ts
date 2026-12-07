import { useQuery } from '@powersync/react';
import { brandOptionsQuery, mapBrandOptionRow } from '../repository';
import type { BrandOption } from '../repository';

export function useBrandOptions(): BrandOption[] {
  const { sql, parameters } = brandOptionsQuery();
  const { data } = useQuery(sql, parameters);
  return data.map(mapBrandOptionRow);
}
