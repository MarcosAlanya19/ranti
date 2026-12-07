import { calculateStockAccuracy } from './stockAccuracy';
import type { StockCountLine } from './stockAccuracy';

export interface AuditSnapshotParams {
  uuid: string;
  branchUuid: string;
  userUuid: string;
  createdAt: string;
  // Batches there were to count; countedBatches / eligibleBatches is the coverage.
  eligibleBatches: number;
}

export interface AuditSnapshot extends AuditSnapshotParams {
  countedBatches: number;
  lineAccuracy: number;
  quantityAccuracy: number;
  differences: number;
}

// Persists OE.1 (stockAccuracy.ts) as a longitudinal snapshot instead of a
// live-only indicator — reuses calculateStockAccuracy, never reimplements it.
export function buildAuditSnapshot(
  countLines: StockCountLine[],
  params: AuditSnapshotParams,
): AuditSnapshot {
  const accuracy = calculateStockAccuracy(countLines);
  const differences = accuracy.lines.filter((line) => !line.isAccurate).length;

  return {
    ...params,
    countedBatches: accuracy.totalLines,
    lineAccuracy: accuracy.lineAccuracyPercent,
    quantityAccuracy: accuracy.quantityPrecisionPercent,
    differences,
  };
}
