import { useQuery } from '@powersync/react';
import { useMemo } from 'react';
import { mapPackagingTypeRow, packagingTypesQuery } from '../repository';
import type { PackagingTypeOption } from '../repository';

export function usePackagingTypeOptions(): PackagingTypeOption[] {
  const { sql, parameters } = packagingTypesQuery();
  const { data } = useQuery(sql, parameters);
  return useMemo(() => data.map(mapPackagingTypeRow), [data]);
}
