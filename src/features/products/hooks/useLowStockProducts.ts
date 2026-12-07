import { useQuery } from '@powersync/react';
import { useAuth } from '@/features/auth/hooks';
import { todayIsoDate } from '@/shared/datetime';
import { lowStockProductsQuery, mapLowStockProductRow } from '../repository';
import type { LowStockProduct } from '../repository';

// For the bell and the entry notice (app/). Read from the local kardex, so it changes as soon as
// a sale is saved, without internet, and clears by itself when the product is restocked.
export function useLowStockProducts(): { products: LowStockProduct[]; isLoading: boolean } {
  const { profile } = useAuth();
  const { sql, parameters } = lowStockProductsQuery({ branchUuid: profile?.branchUuid ?? '', today: todayIsoDate() });
  const { data, isLoading } = useQuery(sql, parameters);
  return { products: data.map(mapLowStockProductRow), isLoading };
}
