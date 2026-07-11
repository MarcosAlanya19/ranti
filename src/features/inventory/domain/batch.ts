import { compareIsoDates } from '@/shared/datetime';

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

  return { ...input, uuid: crypto.randomUUID() };
}
