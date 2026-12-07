import { roundMoney } from '@/shared/money';

export interface StockCountLine {
  batchUuid: string;
  calculatedStock: number;
  countedStock: number;
}

export interface StockCountLineResult extends StockCountLine {
  difference: number;
  isAccurate: boolean;
}

export interface StockAccuracyResult {
  lines: StockCountLineResult[];
  totalLines: number;
  accurateLines: number;
  // OE.1: % de precisión de inventario. Two metrics on purpose (see DESIGN_NOTES.md):
  // lineAccuracyPercent counts whole matching lines; quantityPrecisionPercent weighs
  // the magnitude of each discrepancy.
  lineAccuracyPercent: number;
  quantityPrecisionPercent: number;
}

interface CountableBatch {
  batchUuid: string;
  calculatedStock: number;
}

// Which batches enter OE.1: only the ones somebody counted. An untouched batch is
// unknown, not exact. A sold-out batch confirmed as empty is left out too — it is
// always right and would raise the percentage for free — but finding units in one is
// a real discrepancy and counts.
export function toCountLines(
  batches: CountableBatch[],
  countedByBatch: Record<string, number | undefined>,
): StockCountLine[] {
  return batches.flatMap(({ batchUuid, calculatedStock }) => {
    const countedStock = countedByBatch[batchUuid];
    if (countedStock === undefined || (countedStock === 0 && calculatedStock === 0)) return [];
    return [{ batchUuid, calculatedStock, countedStock }];
  });
}

// How many batches there were to count: everything the system believes is in stock,
// plus what turned up without being expected. Never below the counted lines.
export function countEligibleBatches(batches: CountableBatch[], lines: StockCountLine[]): number {
  const counted = new Set(lines.map((line) => line.batchUuid));
  return batches.filter((batch) => batch.calculatedStock !== 0 || counted.has(batch.batchUuid)).length;
}

export function calculateStockAccuracy(lines: StockCountLine[]): StockAccuracyResult {
  const results: StockCountLineResult[] = lines.map((line) => {
    const difference = line.countedStock - line.calculatedStock;
    return { ...line, difference, isAccurate: difference === 0 };
  });

  const totalLines = results.length;
  const accurateLines = results.filter((line) => line.isAccurate).length;
  const lineAccuracyPercent =
    totalLines === 0 ? 100 : roundMoney((accurateLines / totalLines) * 100);

  const totalCalculated = results.reduce((sum, line) => sum + line.calculatedStock, 0);
  const totalAbsoluteDifference = results.reduce((sum, line) => sum + Math.abs(line.difference), 0);

  let quantityPrecisionPercent: number;
  if (totalLines === 0) {
    quantityPrecisionPercent = 100;
  } else if (totalCalculated === 0) {
    quantityPrecisionPercent = totalAbsoluteDifference === 0 ? 100 : 0;
  } else {
    quantityPrecisionPercent = Math.max(
      0,
      roundMoney((1 - totalAbsoluteDifference / totalCalculated) * 100),
    );
  }

  return {
    lines: results,
    totalLines,
    accurateLines,
    lineAccuracyPercent,
    quantityPrecisionPercent,
  };
}
