import { supabase } from '@/lib/supabase';
import { TABLES } from '@/shared/constants';
import { DASHBOARD_SOURCE_VIEW, DASHBOARD_VIEW } from './constants';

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
}

export interface AvgSaleTimeRow {
  branchUuid: string;
  weekStart: string;
  avgSeconds: number;
  salesCount: number;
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
}

interface AvgSaleTimeRawRow {
  branch_uuid: string;
  week_start: string;
  avg_seconds: number;
  sales_count: number;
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
    .select('branch_uuid, week_start, expired_batches');
  if (branchUuid) query = query.eq('branch_uuid', branchUuid);

  const { data, error } = await query.order('week_start', { ascending: false });
  if (error) throw new Error(`Failed to fetch weekly expired products: ${error.message}`);

  return (data as WeeklyExpiredRawRow[] | null ?? []).map((row) => ({
    branchUuid: row.branch_uuid,
    weekStart: row.week_start,
    expiredBatches: row.expired_batches,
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
