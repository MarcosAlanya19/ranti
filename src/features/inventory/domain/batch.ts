import { compareIsoDates, formatDate, isExpired } from '@/shared/datetime';

export interface NewBatchInput {
  productUuid: string;
  branchUuid: string;
  batchNumber: string;
  expiryDate: string;
  unitCost: number;
}

export interface NewBatch extends NewBatchInput {
  uuid: string;
}

// Pure: takes today's date as an argument instead of reading the clock itself.
export function buildBatch(input: NewBatchInput, todayIso: string): NewBatch {
  if (!input.batchNumber.trim()) {
    throw new Error('Batch number is required');
  }
  if (compareIsoDates(input.expiryDate, todayIso) <= 0) {
    throw new Error(`Expiry date must be in the future, got ${input.expiryDate}`);
  }
  if (input.unitCost < 0) {
    throw new Error(`Unit cost cannot be negative, got ${input.unitCost}`);
  }

  return { ...input, batchNumber: input.batchNumber.trim(), uuid: crypto.randomUUID() };
}

interface RegisteredBatch {
  batchNumber: string;
  expiryDate: string;
}

// Mirrors unique (product_uuid, branch_uuid, batch_number) in 001_initial_schema.sql.
// Local SQLite does not enforce it, so a repeated batch would be accepted here and the
// whole purchase rejected by the server. Upper and lower case name the same batch.
export function findBatchByNumber<T extends RegisteredBatch>(batches: T[], batchNumber: string): T | undefined {
  const normalized = batchNumber.trim().toLowerCase();
  return batches.find((batch) => batch.batchNumber.trim().toLowerCase() === normalized);
}

export function repeatedBatchMessage({ batchNumber, expiryDate }: RegisteredBatch, today: string): string {
  return isExpired(expiryDate, today)
    ? `El lote ${batchNumber} ya está registrado y venció el ${formatDate(expiryDate)}. Revisa el número.`
    : `El lote ${batchNumber} ya está registrado y vence el ${formatDate(expiryDate)}. Si es el mismo, agrégalo como lote existente.`;
}
