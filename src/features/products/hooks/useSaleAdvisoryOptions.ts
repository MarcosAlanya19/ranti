import { useQuery } from '@powersync/react';
import { mapSaleAdvisoryOptionRow, saleAdvisoryOptionsQuery } from '../repository';
import type { SaleAdvisoryOption } from '../repository';

export function useSaleAdvisoryOptions(): SaleAdvisoryOption[] {
  const { sql, parameters } = saleAdvisoryOptionsQuery();
  const { data } = useQuery(sql, parameters);
  return data.map(mapSaleAdvisoryOptionRow);
}
