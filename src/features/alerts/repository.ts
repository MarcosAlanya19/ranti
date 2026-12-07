import { getPowerSync } from '@/lib/powersync';
import { TABLES } from '@/shared/constants';

// Only module in this feature allowed to import lib/ (PROJECT_SPEC.md section 6).

interface AlertRow {
  uuid: string;
  batch_uuid: string;
  batch_number: string;
  expiry_date: string;
  product_name: string;
  product_code: string;
  days_remaining: number;
  acknowledged: number;
  generated_at: string;
}

export interface Alert {
  uuid: string;
  batchUuid: string;
  batchNumber: string;
  productName: string;
  productCode: string;
  expiryDate: string;
  daysRemaining: number;
  acknowledged: boolean;
  generatedAt: string;
}

// Shared by the list and the badge count: an alert whose batch or product is gone
// must be missing from both, or the bell shows a number its list cannot explain.
const ALERT_FROM = `
  FROM ${TABLES.EXPIRY_ALERTS} a
  JOIN ${TABLES.BATCHES} b ON b.id = a.batch_uuid
  JOIN ${TABLES.PRODUCTS} p ON p.id = b.product_uuid
`;

const ALERT_SELECT = `
  SELECT a.id AS uuid, a.batch_uuid AS batch_uuid, b.batch_number AS batch_number,
         b.expiry_date AS expiry_date, p.name AS product_name, p.code AS product_code,
         a.days_remaining AS days_remaining, a.acknowledged AS acknowledged,
         a.generated_at AS generated_at
  ${ALERT_FROM}
`;

export function pendingAlertsQuery(branchUuid: string): { sql: string; parameters: string[] } {
  return {
    sql: `${ALERT_SELECT} WHERE a.branch_uuid = ? AND a.acknowledged = 0 ORDER BY a.days_remaining ASC`,
    parameters: [branchUuid],
  };
}

export function recentPendingAlertsQuery(
  branchUuid: string,
  limit: number,
): { sql: string; parameters: (string | number)[] } {
  return {
    sql: `${ALERT_SELECT} WHERE a.branch_uuid = ? AND a.acknowledged = 0 ORDER BY a.days_remaining ASC LIMIT ?`,
    parameters: [branchUuid, limit],
  };
}

export function mapAlertRow(row: AlertRow): Alert {
  return {
    uuid: row.uuid,
    batchUuid: row.batch_uuid,
    batchNumber: row.batch_number,
    productName: row.product_name,
    productCode: row.product_code,
    expiryDate: row.expiry_date,
    daysRemaining: row.days_remaining,
    acknowledged: row.acknowledged === 1,
    generatedAt: row.generated_at,
  };
}

interface AlertsCountRow {
  pending_count: number;
}

export function pendingAlertsCountQuery(branchUuid: string): { sql: string; parameters: string[] } {
  return {
    sql: `SELECT COUNT(*) AS pending_count ${ALERT_FROM} WHERE a.branch_uuid = ? AND a.acknowledged = 0`,
    parameters: [branchUuid],
  };
}

export function mapAlertsCountRow(row: AlertsCountRow): number {
  return row.pending_count;
}

// PowerSync uploads this local UPDATE as a PATCH; RLS policy expiry_alerts_ack
// (branch-scoped) is what actually authorizes it server-side.
export async function acknowledgeAlert(alertUuid: string): Promise<void> {
  await getPowerSync().execute(`UPDATE ${TABLES.EXPIRY_ALERTS} SET acknowledged = 1 WHERE id = ?`, [
    alertUuid,
  ]);
}
