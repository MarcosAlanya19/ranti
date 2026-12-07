// Exact reference algorithm from PROJECT_SPEC.md section 7.1 — do not deviate.
export interface BatchStock {
  batchUuid: string;
  productUuid: string;
  batchNumber: string;
  expiryDate: string; // ISO 'YYYY-MM-DD'
  stock: number;
}

export interface BatchAllocation {
  batchUuid: string;
  quantity: number;
}

export class InsufficientStockError extends Error {
  constructor(
    public readonly productUuid: string,
    public readonly requested: number,
    public readonly available: number,
  ) {
    super(
      `Insufficient stock for product ${productUuid}: ` +
        `requested ${requested}, available ${available}`,
    );
    this.name = 'InsufficientStockError';
  }
}

// What is left after an allocation. Two cart lines of one product (a box and some
// loose units) must not both take the same stock.
export function subtractAllocations<T extends BatchStock>(batches: T[], allocations: BatchAllocation[]): T[] {
  const taken = new Map(allocations.map((allocation) => [allocation.batchUuid, allocation.quantity]));
  return batches.map((batch) => ({ ...batch, stock: batch.stock - (taken.get(batch.batchUuid) ?? 0) }));
}

export function pickBatchesFEFO(batches: BatchStock[], quantity: number): BatchAllocation[] {
  if (quantity <= 0) throw new Error(`Quantity must be positive, got ${quantity}`);

  const available = batches
    .filter((b) => b.stock > 0)
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

  const totalStock = available.reduce((sum, b) => sum + b.stock, 0);
  if (totalStock < quantity) {
    throw new InsufficientStockError(batches[0]?.productUuid ?? 'unknown', quantity, totalStock);
  }

  const allocations: BatchAllocation[] = [];
  let remaining = quantity;
  for (const batch of available) {
    if (remaining === 0) break;
    const take = Math.min(batch.stock, remaining);
    allocations.push({ batchUuid: batch.batchUuid, quantity: take });
    remaining -= take;
  }
  return allocations;
}
