import { roundRate } from '@/shared/money';

// A presentation the product is bought in ("Caja × 100 unidades").
export interface PurchasePackaging {
  uuid: string;
  label: string;
  // Base units inside ONE of these. Always whole: the kardex counts integers.
  factor: number;
}

export interface EntryAmounts {
  quantity: number;
  unitCost: number;
}

// "2 cajas a S/ 8.50" becomes 200 units at S/ 0.085. The conversion ends here: the
// kardex receives the same base units and cost a clerk would otherwise work out by hand.
export function toBaseEntry({ quantity, unitCost }: EntryAmounts, factor: number): EntryAmounts {
  return { quantity: quantity * factor, unitCost: roundRate(unitCost / factor) };
}

// The inverse, for prefilling the cost of one presentation from a stored unit cost.
export function packagingCost(unitCost: number, factor: number): number {
  return roundRate(unitCost * factor);
}
