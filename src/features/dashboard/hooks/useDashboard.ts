import { useCallback, useEffect, useState } from 'react';
import { useAsyncAction, useSearchParamState } from '@/shared/hooks';
import { ALL_BRANCHES_VALUE, DASHBOARD_VIEW } from '../constants';
import type { DashboardView } from '../constants';
import { aggregateStockValueByProduct } from '../domain';
import * as repository from '../repository';
import type { AvgSaleTimeRow, Branch, CurrentStockRow, Product, WeeklyExpiredRow } from '../repository';

const DEFAULT_VIEW: DashboardView = DASHBOARD_VIEW.Stock;
const VALID_VIEWS: string[] = Object.values(DASHBOARD_VIEW);
const UNKNOWN_LABEL = '(desconocido)';

function isDashboardView(value: string): value is DashboardView {
  return VALID_VIEWS.includes(value);
}

export interface StockDisplayRow {
  key: string;
  branchName: string;
  productName: string;
  lotes: number;
  stock: number;
  valorizado: number;
}

export interface ExpiredDisplayRow {
  key: string;
  branchName: string;
  weekStart: string;
  expiredBatches: number;
}

export interface SaleTimeDisplayRow {
  key: string;
  branchName: string;
  weekStart: string;
  avgSeconds: number;
  salesCount: number;
}

function branchNameOf(branches: Branch[], branchUuid: string): string {
  return branches.find((branch) => branch.uuid === branchUuid)?.name ?? UNKNOWN_LABEL;
}

function productNameOf(products: Product[], productUuid: string): string {
  return products.find((product) => product.uuid === productUuid)?.name ?? UNKNOWN_LABEL;
}

// Resolves branch/product names per batch row, then folds batches into the
// per-(branch,product) shape the Stock actual table/chart/CSV all share.
function toStockRows(rows: CurrentStockRow[], branches: Branch[], products: Product[]): StockDisplayRow[] {
  const perBatch = rows.map((row) => ({
    branchName: branchNameOf(branches, row.branchUuid),
    productName: productNameOf(products, row.productUuid),
    stock: row.stock,
    valorizado: row.value,
  }));
  return aggregateStockValueByProduct(perBatch).map((row) => ({
    key: JSON.stringify([row.branchName, row.productName]),
    ...row,
  }));
}

function toExpiredRows(rows: WeeklyExpiredRow[], branches: Branch[]): ExpiredDisplayRow[] {
  return rows.map((row) => ({
    key: `${row.branchUuid}-${row.weekStart}`,
    branchName: branchNameOf(branches, row.branchUuid),
    weekStart: row.weekStart,
    expiredBatches: row.expiredBatches,
  }));
}

function toSaleTimeRows(rows: AvgSaleTimeRow[], branches: Branch[]): SaleTimeDisplayRow[] {
  return rows.map((row) => ({
    key: `${row.branchUuid}-${row.weekStart}`,
    branchName: branchNameOf(branches, row.branchUuid),
    weekStart: row.weekStart,
    avgSeconds: row.avgSeconds,
    salesCount: row.salesCount,
  }));
}

export function useDashboard() {
  const [viewParam, setView] = useSearchParamState('view', DEFAULT_VIEW);
  const [branchUuid, setBranchUuid] = useSearchParamState('branch', ALL_BRANCHES_VALUE);
  const view = isDashboardView(viewParam) ? viewParam : DEFAULT_VIEW;

  const [branches, setBranches] = useState<Branch[]>([]);
  const [stockRows, setStockRows] = useState<StockDisplayRow[]>([]);
  const [expiredRows, setExpiredRows] = useState<ExpiredDisplayRow[]>([]);
  const [saleTimeRows, setSaleTimeRows] = useState<SaleTimeDisplayRow[]>([]);

  const fetchActiveDataset = useCallback(async () => {
    const branchFilter = branchUuid || undefined;
    const loadedBranches = await repository.fetchBranches();
    setBranches(loadedBranches);

    if (view === DASHBOARD_VIEW.Stock) {
      const [rows, products] = await Promise.all([
        repository.fetchCurrentStock(branchFilter),
        repository.fetchProducts(),
      ]);
      setStockRows(toStockRows(rows, loadedBranches, products));
      return;
    }

    if (view === DASHBOARD_VIEW.Expired) {
      const rows = await repository.fetchWeeklyExpired(branchFilter);
      setExpiredRows(toExpiredRows(rows, loadedBranches));
      return;
    }

    const rows = await repository.fetchAvgSaleTime(branchFilter);
    setSaleTimeRows(toSaleTimeRows(rows, loadedBranches));
  }, [view, branchUuid]);

  const { execute: load, isLoading, error } = useAsyncAction(fetchActiveDataset);

  // External-system sync (Supabase, not a user mutation): reloads on mount
  // and whenever the URL-persisted view/branch filter changes.
  useEffect(() => {
    void load();
  }, [load]);

  return {
    view,
    setView,
    branchUuid,
    setBranchUuid,
    branches,
    stockRows,
    expiredRows,
    saleTimeRows,
    isLoading,
    error,
    reload: load,
  };
}
