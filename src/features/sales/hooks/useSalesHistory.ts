import { useQuery } from '@powersync/react';
import { useAuth } from '@/features/auth/hooks';
import { useSearchParamState } from '@/shared/hooks';
import * as repository from '../repository';

const PAGE_SIZE = 10;
const DEFAULT_PAGE = '1';

function parsePage(value: string): number {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

export function useSalesHistory() {
  const { profile } = useAuth();
  const branchUuid = profile?.branchUuid ?? '';
  const [pageParam, setPageParam] = useSearchParamState('page', DEFAULT_PAGE);
  const page = parsePage(pageParam);

  const { sql, parameters } = repository.salesPageQuery({ branchUuid, page, pageSize: PAGE_SIZE });
  const { sql: countSql, parameters: countParameters } = repository.salesCountQuery(branchUuid);
  const { data, isLoading } = useQuery(sql, parameters);
  const { data: countData } = useQuery(countSql, countParameters);

  const sales = data.map(repository.mapSaleRow);
  const totalCount = countData[0] ? repository.mapSalesCountRow(countData[0]) : 0;
  const pageCount = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  function setPage(nextPage: number) {
    setPageParam(String(nextPage));
  }

  return { sales, isLoading, page, setPage, pageCount, totalCount };
}
