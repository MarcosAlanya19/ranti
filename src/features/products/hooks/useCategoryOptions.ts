import { useQuery } from '@powersync/react';
import { categoryOptionsQuery, mapCategoryOptionRow } from '../repository';

export function useCategoryOptions() {
  const { sql, parameters } = categoryOptionsQuery();
  const { data } = useQuery(sql, parameters);
  return data.map(mapCategoryOptionRow);
}
