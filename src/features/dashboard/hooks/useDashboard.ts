import { useCallback, useEffect, useState } from 'react';
import { startOfTodayIso } from '@/shared/datetime';
import { useAsyncAction, useSearchParamState } from '@/shared/hooks';
import { ALL_BRANCHES_VALUE, DASHBOARD_VIEW } from '../constants';
import type { DashboardView } from '../constants';
import {
  aggregateStockValueByProduct,
  expiredStockValue,
  grossProfit,
  marginPct,
  mergeWeeklyMargin,
} from '../domain';
import type { WeeklyMargin } from '../domain';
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
  expiredProducts: number;
  expiredUnits: number;
}

export interface SaleTimeDisplayRow {
  key: string;
  branchName: string;
  weekStart: string;
  avgSeconds: number;
  salesCount: number;
}

export interface MarginDisplayRow {
  key: string;
  branchName: string;
  weekStart: string;
  revenue: number;
  uncostedRevenue: number;
  cost: number;
  grossProfit: number;
  marginPct: number | null;
  shrinkageCost: number;
}

export interface PaymentDisplayRow {
  key: string;
  branchName: string;
  weekStart: string;
  methodName: string;
  amount: number;
  salesCount: number;
}

export interface UnreconciledDisplayRow {
  key: string;
  saleUuid: string;
  branchName: string;
  startedAt: string;
  totalAmount: number;
  paidAmount: number;
}

export interface UnreconciledSummary {
  rows: UnreconciledDisplayRow[];
  totalCount: number;
}

const NO_UNRECONCILED: UnreconciledSummary = { rows: [], totalCount: 0 };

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
    expiredProducts: row.expiredProducts,
    expiredUnits: row.expiredUnits,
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

function toMarginRows(rows: WeeklyMargin[], branches: Branch[]): MarginDisplayRow[] {
  return rows.map(({ branchUuid, ...row }) => ({
    ...row,
    key: `${branchUuid}-${row.weekStart}`,
    branchName: branchNameOf(branches, branchUuid),
    grossProfit: grossProfit(row),
    marginPct: marginPct(row),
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
  const [marginRows, setMarginRows] = useState<MarginDisplayRow[]>([]);
  const [expiredValue, setExpiredValue] = useState(0);
  const [paymentRows, setPaymentRows] = useState<PaymentDisplayRow[]>([]);
  const [unreconciled, setUnreconciled] = useState<UnreconciledSummary>(NO_UNRECONCILED);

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

    if (view === DASHBOARD_VIEW.Margin) {
      const [margins, shrinkages, stock] = await Promise.all([
        repository.fetchWeeklyMargin(branchFilter),
        repository.fetchWeeklyShrinkage(branchFilter),
        repository.fetchCurrentStock(branchFilter),
      ]);
      setMarginRows(toMarginRows(mergeWeeklyMargin(margins, shrinkages), loadedBranches));
      setExpiredValue(expiredStockValue(stock, startOfTodayIso().slice(0, 10)));
      return;
    }

    if (view === DASHBOARD_VIEW.Payments) {
      const [payments, methodNames, pending] = await Promise.all([
        repository.fetchWeeklyPayments(branchFilter),
        repository.fetchPaymentMethodNames(),
        repository.fetchUnreconciledSales(branchFilter),
      ]);
      setPaymentRows(
        payments.map(({ branchUuid: rowBranch, methodCode, ...row }) => ({
          ...row,
          key: `${rowBranch}-${row.weekStart}-${methodCode}`,
          branchName: branchNameOf(loadedBranches, rowBranch),
          methodName: methodNames.get(methodCode) ?? methodCode,
        })),
      );
      setUnreconciled({
        totalCount: pending.totalCount,
        rows: pending.sales.map(({ branchUuid: rowBranch, ...sale }) => ({
          ...sale,
          key: sale.saleUuid,
          branchName: branchNameOf(loadedBranches, rowBranch),
        })),
      });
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
    marginRows,
    expiredValue,
    paymentRows,
    unreconciled,
    isLoading,
    error,
    reload: load,
  };
}
