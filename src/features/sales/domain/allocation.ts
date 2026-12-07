import { isExpired } from '@/shared/datetime';
import { baseQuantity, baseQuantityInCart, cartLineKey } from './cart';
import type { CartLine } from './cart';
import { InsufficientStockError, pickBatchesFEFO, subtractAllocations } from './fefo';
import type { BatchStock } from './fefo';

export interface BatchPick<T extends BatchStock = BatchStock> {
  batch: T;
  // Base units.
  quantity: number;
}

// An expired batch stays in the kardex until it is written off, but it is never sold
// nor counted as available. It can still be sold on its expiry date, the same limit
// the alerts and OE.2 use.
export function splitExpired<T extends BatchStock>(batches: T[], today: string): { sellable: T[]; expired: T[] } {
  return {
    sellable: batches.filter((batch) => !isExpired(batch.expiryDate, today)),
    expired: batches.filter((batch) => isExpired(batch.expiryDate, today)),
  };
}

// Which batches supply each cart line, in cart order. A line takes its stock before the
// next line of the same product picks.
export function allocateCart<T extends BatchStock>(
  cart: CartLine[],
  batchesByProduct: ReadonlyMap<string, T[]>,
): BatchPick<T>[][] {
  const remaining = new Map(batchesByProduct);
  return cart.map((line) => {
    const batches = remaining.get(line.productUuid) ?? [];
    const allocations = pickBatchesFEFO(batches, baseQuantity(line));
    remaining.set(line.productUuid, subtractAllocations(batches, allocations));
    return allocations.flatMap(({ batchUuid, quantity }) =>
      batches.filter((batch) => batch.batchUuid === batchUuid).map((batch) => ({ batch, quantity })),
    );
  });
}

// Names of the products this cart leaves without anything to sell.
export function soldOutProducts(cart: CartLine[], batchesByProduct: ReadonlyMap<string, BatchStock[]>): string[] {
  const names = new Map(cart.map((line) => [line.productUuid, line.productName]));
  return [...names]
    .filter(([productUuid]) => {
      const stock = (batchesByProduct.get(productUuid) ?? []).reduce((sum, batch) => sum + batch.stock, 0);
      return stock <= baseQuantityInCart(cart, productUuid);
    })
    .map(([, name]) => name);
}

// The same allocation for the screen, by cart line key. A product that ran out meanwhile
// is left without picks instead of failing: confirming the sale is what reports it.
export function previewPicks<T extends BatchStock>(
  cart: CartLine[],
  batchesByProduct: ReadonlyMap<string, T[]>,
): Map<string, BatchPick<T>[]> {
  const picks = new Map<string, BatchPick<T>[]>();
  for (const productUuid of new Set(cart.map((line) => line.productUuid))) {
    const lines = cart.filter((line) => line.productUuid === productUuid);
    try {
      allocateCart(lines, batchesByProduct).forEach((linePicks, index) => {
        picks.set(cartLineKey(lines[index]), linePicks);
      });
    } catch (caught) {
      if (!(caught instanceof InsufficientStockError)) throw caught;
    }
  }
  return picks;
}
