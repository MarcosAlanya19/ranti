import { supabase } from '@/lib/supabase';
import { TABLES } from '@/shared/constants';
import {
  DASHBOARD_SOURCE_VIEW,
  DASHBOARD_VIEW,
  SHRINKAGE_SOURCE_VIEW,
  UNRECONCILED_LIMIT,
  UNRECONCILED_SOURCE_VIEW,
} from './constants';
import type { WeeklyMarginInput, WeeklyShrinkageInput } from './domain';

// Only file in this feature allowed to import lib/supabase — the admin dashboard is
// online-only and reads Postgres views/tables directly (PROJECT_SPEC.md section 5).

export interface Branch {
  uuid: string;
  name: string;
}

export interface Product {
  uuid: string;
  code: string;
  name: string;
}

export interface CurrentStockRow {
  branchUuid: string;
  productUuid: string;
  batchUuid: string;
  batchNumber: string;
  expiryDate: string;
  stock: number;
  unitCost: number;
  value: number;
}

export interface WeeklyExpiredRow {
  branchUuid: string;
  weekStart: string;
  expiredBatches: number;
  expiredProducts: number;
  expiredUnits: number;
}

export interface AvgSaleTimeRow {
  branchUuid: string;
  weekStart: string;
  avgSeconds: number;
  salesCount: number;
}

export interface WeeklyPaymentRow {
  branchUuid: string;
  weekStart: string;
  methodCode: string;
  amount: number;
  salesCount: number;
}

export interface UnreconciledSale {
  saleUuid: string;
  branchUuid: string;
  startedAt: string;
  totalAmount: number;
  paidAmount: number;
}

interface PaymentMethodRawRow {
  code: string;
  display_name: string;
}

interface WeeklyPaymentRawRow {
  branch_uuid: string;
  week_start: string;
  payment_method: string;
  amount: number;
  sales_count: number;
}

interface UnreconciledSaleRawRow {
  sale_uuid: string;
  branch_uuid: string;
  started_at: string;
  total_amount: number;
  paid_amount: number;
}

interface BranchRawRow {
  uuid: string;
  name: string;
}

interface ProductRawRow {
  uuid: string;
  code: string;
  name: string;
}

interface CurrentStockRawRow {
  branch_uuid: string;
  product_uuid: string;
  batch_uuid: string;
  batch_number: string;
  expiry_date: string;
  stock: number;
  unit_cost: number;
  value: number;
}

interface WeeklyExpiredRawRow {
  branch_uuid: string;
  week_start: string;
  expired_batches: number;
  expired_products: number;
  expired_units: number;
}

interface AvgSaleTimeRawRow {
  branch_uuid: string;
  week_start: string;
  avg_seconds: number;
  sales_count: number;
}

interface WeeklyMarginRawRow {
  branch_uuid: string;
  week_start: string;
  revenue: number;
  uncosted_revenue: number;
  cost: number;
}

interface WeeklyShrinkageRawRow {
  branch_uuid: string;
  week_start: string;
  shrinkage_cost: number;
}

export async function fetchBranches(): Promise<Branch[]> {
  const { data, error } = await supabase
    .from(TABLES.BRANCHES)
    .select('uuid, name')
    .order('name', { ascending: true });

  if (error) throw new Error(`Failed to fetch branches: ${error.message}`);
  return (data as BranchRawRow[] | null ?? []).map((row) => ({ uuid: row.uuid, name: row.name }));
}

export async function fetchProducts(): Promise<Product[]> {
  const { data, error } = await supabase
    .from(TABLES.PRODUCTS)
    .select('uuid, code, name')
    .order('name', { ascending: true });

  if (error) throw new Error(`Failed to fetch products: ${error.message}`);
  return (data as ProductRawRow[] | null ?? []).map((row) => ({
    uuid: row.uuid,
    code: row.code,
    name: row.name,
  }));
}

export async function fetchCurrentStock(branchUuid?: string): Promise<CurrentStockRow[]> {
  let query = supabase
    .from(DASHBOARD_SOURCE_VIEW[DASHBOARD_VIEW.Stock])
    .select('branch_uuid, product_uuid, batch_uuid, batch_number, expiry_date, stock, unit_cost, value');
  if (branchUuid) query = query.eq('branch_uuid', branchUuid);

  const { data, error } = await query.order('expiry_date', { ascending: true });
  if (error) throw new Error(`Failed to fetch current stock: ${error.message}`);

  return (data as CurrentStockRawRow[] | null ?? []).map((row) => ({
    branchUuid: row.branch_uuid,
    productUuid: row.product_uuid,
    batchUuid: row.batch_uuid,
    batchNumber: row.batch_number,
    expiryDate: row.expiry_date,
    stock: row.stock,
    unitCost: row.unit_cost,
    value: row.value,
  }));
}

export async function fetchWeeklyExpired(branchUuid?: string): Promise<WeeklyExpiredRow[]> {
  let query = supabase
    .from(DASHBOARD_SOURCE_VIEW[DASHBOARD_VIEW.Expired])
    .select('branch_uuid, week_start, expired_batches, expired_products, expired_units');
  if (branchUuid) query = query.eq('branch_uuid', branchUuid);

  const { data, error } = await query.order('week_start', { ascending: false });
  if (error) throw new Error(`Failed to fetch weekly expired products: ${error.message}`);

  return (data as WeeklyExpiredRawRow[] | null ?? []).map((row) => ({
    branchUuid: row.branch_uuid,
    weekStart: row.week_start,
    expiredBatches: row.expired_batches,
    expiredProducts: row.expired_products,
    expiredUnits: row.expired_units,
  }));
}

export async function fetchAvgSaleTime(branchUuid?: string): Promise<AvgSaleTimeRow[]> {
  let query = supabase
    .from(DASHBOARD_SOURCE_VIEW[DASHBOARD_VIEW.SaleTime])
    .select('branch_uuid, week_start, avg_seconds, sales_count');
  if (branchUuid) query = query.eq('branch_uuid', branchUuid);

  const { data, error } = await query.order('week_start', { ascending: false });
  if (error) throw new Error(`Failed to fetch average sale registration time: ${error.message}`);

  return (data as AvgSaleTimeRawRow[] | null ?? []).map((row) => ({
    branchUuid: row.branch_uuid,
    weekStart: row.week_start,
    avgSeconds: row.avg_seconds,
    salesCount: row.sales_count,
  }));
}

export async function fetchWeeklyMargin(branchUuid?: string): Promise<WeeklyMarginInput[]> {
  let query = supabase
    .from(DASHBOARD_SOURCE_VIEW[DASHBOARD_VIEW.Margin])
    .select('branch_uuid, week_start, revenue, uncosted_revenue, cost');
  if (branchUuid) query = query.eq('branch_uuid', branchUuid);

  const { data, error } = await query.order('week_start', { ascending: false });
  if (error) throw new Error(`Failed to fetch weekly gross margin: ${error.message}`);

  return (data as WeeklyMarginRawRow[] | null ?? []).map((row) => ({
    branchUuid: row.branch_uuid,
    weekStart: row.week_start,
    revenue: row.revenue,
    uncostedRevenue: row.uncosted_revenue,
    cost: row.cost,
  }));
}

export async function fetchWeeklyShrinkage(branchUuid?: string): Promise<WeeklyShrinkageInput[]> {
  let query = supabase.from(SHRINKAGE_SOURCE_VIEW).select('branch_uuid, week_start, shrinkage_cost');
  if (branchUuid) query = query.eq('branch_uuid', branchUuid);

  const { data, error } = await query.order('week_start', { ascending: false });
  if (error) throw new Error(`Failed to fetch weekly shrinkage cost: ${error.message}`);

  return (data as WeeklyShrinkageRawRow[] | null ?? []).map((row) => ({
    branchUuid: row.branch_uuid,
    weekStart: row.week_start,
    shrinkageCost: row.shrinkage_cost,
  }));
}

export async function fetchPaymentMethodNames(): Promise<Map<string, string>> {
  const { data, error } = await supabase.from(TABLES.PAYMENT_METHODS).select('code, display_name');
  if (error) throw new Error(`Failed to fetch payment methods: ${error.message}`);
  return new Map((data as PaymentMethodRawRow[] | null ?? []).map((row) => [row.code, row.display_name]));
}

export async function fetchWeeklyPayments(branchUuid?: string): Promise<WeeklyPaymentRow[]> {
  let query = supabase
    .from(DASHBOARD_SOURCE_VIEW[DASHBOARD_VIEW.Payments])
    .select('branch_uuid, week_start, payment_method, amount, sales_count');
  if (branchUuid) query = query.eq('branch_uuid', branchUuid);

  const { data, error } = await query
    .order('week_start', { ascending: false })
    .order('amount', { ascending: false });
  if (error) throw new Error(`Failed to fetch weekly payments: ${error.message}`);

  return (data as WeeklyPaymentRawRow[] | null ?? []).map((row) => ({
    branchUuid: row.branch_uuid,
    weekStart: row.week_start,
    methodCode: row.payment_method,
    amount: row.amount,
    salesCount: row.sales_count,
  }));
}

// The newest few plus the exact total: one row here is already a defect to look at.
export async function fetchUnreconciledSales(
  branchUuid?: string,
): Promise<{ sales: UnreconciledSale[]; totalCount: number }> {
  let query = supabase
    .from(UNRECONCILED_SOURCE_VIEW)
    .select('sale_uuid, branch_uuid, started_at, total_amount, paid_amount', { count: 'exact' });
  if (branchUuid) query = query.eq('branch_uuid', branchUuid);

  const { data, error, count } = await query.order('started_at', { ascending: false }).limit(UNRECONCILED_LIMIT);
  if (error) throw new Error(`Failed to fetch unreconciled sales: ${error.message}`);

  const sales = (data as UnreconciledSaleRawRow[] | null ?? []).map((row) => ({
    saleUuid: row.sale_uuid,
    branchUuid: row.branch_uuid,
    startedAt: row.started_at,
    totalAmount: row.total_amount,
    paidAmount: row.paid_amount,
  }));
  return { sales, totalCount: count ?? sales.length };
}
