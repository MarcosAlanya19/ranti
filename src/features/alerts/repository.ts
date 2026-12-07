import { getPowerSync } from '@/lib/powersync';
import { TABLES } from '@/shared/constants';
import { daysUntil } from '@/shared/datetime';
import { EXPIRY_ALERT_DAYS } from './domain';

// Only module in this feature allowed to import lib/ (PROJECT_SPEC.md section 6).

interface AlertRow {
  batch_uuid: string;
  batch_number: string;
  expiry_date: string;
  product_name: string;
}

export interface Alert {
  batchUuid: string;
  batchNumber: string;
  productName: string;
  expiryDate: string;
  daysRemaining: number;
}

export interface AlertScope {
  branchUuid: string;
  // 'YYYY-MM-DD' in Lima.
  today: string;
}

type SqlQuery = { sql: string; parameters: (string | number)[] };

// Derived from the batches on the device, so a purchase is alerted at once and without
// internet. The server's expiry_alerts row only says whether someone attended it, and a
// batch that does not have one yet is pending. Same rule as alertStage (domain), and
// shared by the list and the badge count so that the bell never shows a number its list
// cannot explain.
const PENDING_ALERTS = `
  FROM ${TABLES.BATCHES} b
  JOIN ${TABLES.PRODUCTS} p ON p.id = b.product_uuid
  LEFT JOIN ${TABLES.EXPIRY_ALERTS} a ON a.batch_uuid = b.id
  WHERE b.branch_uuid = ? AND p.deleted_at IS NULL
    AND b.expiry_date <= date(?, '+${EXPIRY_ALERT_DAYS} days')
    AND COALESCE(a.acknowledged, 0) = 0
    AND COALESCE((SELECT SUM(m.quantity) FROM ${TABLES.INVENTORY_MOVEMENTS} m WHERE m.batch_uuid = b.id), 0) > 0
`;

export function pendingAlertsQuery({ branchUuid, today }: AlertScope): SqlQuery {
  return {
    sql: `SELECT b.id AS batch_uuid, b.batch_number AS batch_number, b.expiry_date AS expiry_date,
                 p.name AS product_name
          ${PENDING_ALERTS} ORDER BY b.expiry_date ASC, p.name ASC`,
    parameters: [branchUuid, today],
  };
}

export function recentPendingAlertsQuery(scope: AlertScope, limit: number): SqlQuery {
  const { sql, parameters } = pendingAlertsQuery(scope);
  return { sql: `${sql} LIMIT ?`, parameters: [...parameters, limit] };
}

export function mapAlertRow(row: AlertRow, today: string): Alert {
  return {
    batchUuid: row.batch_uuid,
    batchNumber: row.batch_number,
    productName: row.product_name,
    expiryDate: row.expiry_date,
    daysRemaining: daysUntil(row.expiry_date, today),
  };
}

interface AlertsCountRow {
  pending_count: number;
}

export function pendingAlertsCountQuery({ branchUuid, today }: AlertScope): SqlQuery {
  return { sql: `SELECT COUNT(*) AS pending_count ${PENDING_ALERTS}`, parameters: [branchUuid, today] };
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
